import hashlib
import hmac
import json
import logging
import os
import secrets
import time
import urllib.error
import urllib.request
from collections import defaultdict
from pathlib import Path
from typing import Literal

import redis
import uvicorn
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from google import genai
from pydantic import BaseModel, Field

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
logger = logging.getLogger("shikhun-ai")

frontend_origins = [
    origin.strip()
    for origin in os.getenv(
        "SHIKHUN_FRONTEND_ORIGINS",
        "http://localhost:4173,http://127.0.0.1:4173",
    ).split(",")
    if origin.strip()
]

app = FastAPI(title="Shikhun AI API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=frontend_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


@app.middleware("http")
async def disable_auth_caching(request: Request, call_next):
    response = await call_next(request)
    if request.url.path.startswith("/api/auth/"):
        response.headers["Cache-Control"] = "no-store, private"
    return response


RATE_LIMIT = 12
RATE_WINDOW_SECONDS = 60
request_times: dict[str, list[float]] = defaultdict(list)
OTP_TTL_SECONDS = 300
OTP_SESSION_TTL_SECONDS = 60 * 60 * 24 * 30
OTP_MAX_ATTEMPTS = 5
OTP_VERIFY_SCRIPT = """
local stored_hash = redis.call('HGET', KEYS[1], 'otp_hash')
if not stored_hash then return 0 end
if stored_hash == ARGV[1] then
  redis.call('DEL', KEYS[1])
  return 1
end
local attempts = redis.call('HINCRBY', KEYS[1], 'attempts', 1)
if attempts >= tonumber(ARGV[2]) then
  redis.call('DEL', KEYS[1])
  return -1
end
return 0
"""
redis_client: redis.Redis | None = None


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=1000)


class ChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=12)


class PhoneRequest(BaseModel):
    phone: str = Field(pattern=r"^\+8801[3-9][0-9]{8}$")


class OtpVerifyRequest(PhoneRequest):
    code: str = Field(pattern=r"^[0-9]{6}$")


def get_redis() -> redis.Redis:
    global redis_client
    redis_url = os.getenv("REDIS_URL", "")
    if not redis_url:
        raise HTTPException(status_code=503, detail="OTP storage এখনো কনফিগার করা হয়নি।")
    if redis_client is None:
        redis_client = redis.Redis.from_url(redis_url, decode_responses=True)
    try:
        redis_client.ping()
    except redis.RedisError as error:
        logger.error("OTP storage is unavailable: %s", type(error).__name__)
        raise HTTPException(status_code=503, detail="OTP সেবা সাময়িকভাবে অনুপলব্ধ।") from error
    return redis_client


def required_otp_secrets() -> tuple[str, str, str]:
    token = os.getenv("SSLW_API_TOKEN", "")
    sender_id = os.getenv("SSLW_SID", "")
    hmac_secret = os.getenv("OTP_HMAC_SECRET", "")
    if not token or not sender_id or len(hmac_secret) < 32:
        raise HTTPException(status_code=503, detail="SMS OTP credentials এখনো সার্ভারে কনফিগার করা হয়নি।")
    return token, sender_id, hmac_secret


def identifier_hash(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def otp_digest(phone: str, code: str, secret: str) -> str:
    message = f"{phone}:{code}".encode("utf-8")
    return hmac.new(secret.encode("utf-8"), message, hashlib.sha256).hexdigest()


def increment_with_expiry(store: redis.Redis, key: str, ttl: int) -> int:
    count = store.incr(key)
    if count == 1:
        store.expire(key, ttl)
    return count


def send_sslwireless_otp(phone: str, code: str, token: str, sender_id: str) -> None:
    endpoint = os.getenv(
        "SSLW_API_URL",
        "https://smsplus.sslwireless.com/api/v3/send-sms",
    )
    if not endpoint.startswith("https://"):
        raise HTTPException(status_code=503, detail="SMS Gateway endpoint HTTPS হতে হবে।")

    payload = json.dumps({
        "api_token": token,
        "sid": sender_id,
        "msisdn": phone.removeprefix("+"),
        "sms": f"Shikhun verification code: {code}. Valid for 5 minutes. Do not share it.",
        "csms_id": secrets.token_hex(12),
    }).encode("utf-8")
    provider_request = urllib.request.Request(
        endpoint,
        data=payload,
        headers={"Content-Type": "application/json", "Accept": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(provider_request, timeout=12) as result:
            response_body = json.loads(result.read().decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, UnicodeDecodeError) as error:
        logger.error("SSL Wireless request failed: %s", type(error).__name__)
        raise HTTPException(status_code=502, detail="SMS পাঠানো যায়নি; পরে আবার চেষ্টা করুন।") from error

    sms_status = response_body.get("status") if isinstance(response_body, dict) else None
    if sms_status != "SUCCESS":
        logger.warning("SSL Wireless rejected SMS with status %s", sms_status)
        raise HTTPException(status_code=502, detail="SMS Gateway OTP গ্রহণ করেনি।")


def masked_phone(phone: str) -> str:
    return f"{phone[:6]}••••{phone[-3:]}"


def check_rate_limit(client_ip: str, now: float | None = None) -> None:
    current_time = now if now is not None else time.monotonic()
    if client_ip not in request_times and len(request_times) >= 10_000:
        stale_clients = [
            ip
            for ip, timestamps in request_times.items()
            if not any(current_time - timestamp < RATE_WINDOW_SECONDS for timestamp in timestamps)
        ]
        for ip in stale_clients:
            del request_times[ip]
        if len(request_times) >= 10_000:
            raise HTTPException(status_code=503, detail="AI সেবা এখন ব্যস্ত। পরে আবার চেষ্টা করুন।")

    recent = [
        timestamp
        for timestamp in request_times[client_ip]
        if current_time - timestamp < RATE_WINDOW_SECONDS
    ]
    if len(recent) >= RATE_LIMIT:
        request_times[client_ip] = recent
        raise HTTPException(status_code=429, detail="অনুগ্রহ করে এক মিনিট পরে আবার চেষ্টা করুন।")
    recent.append(current_time)
    request_times[client_ip] = recent


def make_prompt(messages: list[ChatMessage]) -> str:
    conversation = "\n".join(
        f'{"শিক্ষার্থী" if message.role == "user" else "শিক্ষক"}: {message.content.strip()}'
        for message in messages
    )
    return (
        "তুমি শিখুন অ্যাপের একজন সহায়ক বাংলা শিক্ষক। সহজ, বয়স-উপযোগী বাংলায় "
        "সংক্ষিপ্ত ও উৎসাহব্যঞ্জক উত্তর দাও। বাংলা ভাষা, ব্যাকরণ ও পড়াশোনায় সহায়তা করো। "
        "নিশ্চিত না হলে তা স্পষ্ট করে বলো; পাঠ্যবইয়ের উদ্ধৃতি বা তথ্য বানিয়ে বলো না।\n\n"
        f"কথোপকথন:\n{conversation}\n\nশিক্ষক:"
    )


@app.get("/health")
def health() -> dict[str, str | bool]:
    return {
        "status": "ok",
        "ai_configured": bool(os.getenv("GEMINI_API_KEY")),
        "otp_configured": bool(
            os.getenv("SSLW_API_TOKEN")
            and os.getenv("SSLW_SID")
            and len(os.getenv("OTP_HMAC_SECRET", "")) >= 32
            and os.getenv("REDIS_URL")
        ),
    }


@app.post("/api/auth/otp/request")
def request_otp(payload: PhoneRequest, request: Request) -> dict[str, str]:
    token, sender_id, hmac_secret = required_otp_secrets()
    store = get_redis()
    phone_key = identifier_hash(payload.phone)
    client_ip = request.client.host if request.client else "unknown"
    ip_key = identifier_hash(client_ip)

    try:
        if increment_with_expiry(store, f"otp:cooldown:{phone_key}", 60) > 1:
            raise HTTPException(status_code=429, detail="এই নম্বরে OTP পাঠানো হয়েছে; এক মিনিট পরে চেষ্টা করুন।")
        if increment_with_expiry(store, f"otp:hourly:phone:{phone_key}", 3600) > 5:
            raise HTTPException(status_code=429, detail="এই নম্বরে আপাতত OTP পাঠানোর সীমা পূর্ণ হয়েছে।")
        if increment_with_expiry(store, f"otp:hourly:ip:{ip_key}", 3600) > 10:
            raise HTTPException(status_code=429, detail="অতিরিক্ত অনুরোধ হয়েছে; পরে আবার চেষ্টা করুন।")
    except redis.RedisError as error:
        logger.error("OTP rate limiter failed: %s", type(error).__name__)
        raise HTTPException(status_code=503, detail="OTP সেবা সাময়িকভাবে অনুপলব্ধ।") from error

    code = f"{secrets.randbelow(1_000_000):06d}"
    challenge_key = f"otp:challenge:{phone_key}"
    try:
        store.hset(challenge_key, mapping={
            "otp_hash": otp_digest(payload.phone, code, hmac_secret),
            "attempts": 0,
        })
        store.expire(challenge_key, OTP_TTL_SECONDS)
        send_sslwireless_otp(payload.phone, code, token, sender_id)
    except HTTPException:
        store.delete(challenge_key)
        raise
    except redis.RedisError as error:
        logger.error("Could not save OTP challenge: %s", type(error).__name__)
        store.delete(challenge_key)
        raise HTTPException(status_code=503, detail="OTP সেবা সাময়িকভাবে অনুপলব্ধ।") from error

    return {"message": "OTP পাঠানো হয়েছে। কোডটি ৫ মিনিটের মধ্যে ব্যবহার করুন।"}


@app.post("/api/auth/otp/verify")
def verify_otp(payload: OtpVerifyRequest, request: Request, response: Response) -> dict[str, str | bool]:
    _, _, hmac_secret = required_otp_secrets()
    store = get_redis()
    phone_key = identifier_hash(payload.phone)
    client_ip = request.client.host if request.client else "unknown"
    ip_key = identifier_hash(client_ip)

    try:
        if increment_with_expiry(store, f"otp:verify:ip:{ip_key}", 600) > 20:
            raise HTTPException(status_code=429, detail="অতিরিক্ত চেষ্টা হয়েছে; পরে আবার চেষ্টা করুন।")
        result = store.eval(
            OTP_VERIFY_SCRIPT,
            1,
            f"otp:challenge:{phone_key}",
            otp_digest(payload.phone, payload.code, hmac_secret),
            OTP_MAX_ATTEMPTS,
        )
    except redis.RedisError as error:
        logger.error("OTP verification storage failed: %s", type(error).__name__)
        raise HTTPException(status_code=503, detail="OTP যাচাই করা যাচ্ছে না।") from error

    if result == -1:
        raise HTTPException(status_code=429, detail="অনেকবার ভুল কোড দেওয়া হয়েছে; নতুন OTP নিন।")
    if result != 1:
        raise HTTPException(status_code=400, detail="OTP ভুল বা মেয়াদোত্তীর্ণ।")

    session_token = secrets.token_urlsafe(32)
    session_key = f"auth:session:{identifier_hash(session_token)}"
    try:
        store.set(session_key, payload.phone, ex=OTP_SESSION_TTL_SECONDS)
    except redis.RedisError as error:
        logger.error("Could not create authenticated session: %s", type(error).__name__)
        raise HTTPException(status_code=503, detail="লগইন সম্পন্ন করা যায়নি।") from error

    response.set_cookie(
        key="shikhun_session",
        value=session_token,
        max_age=OTP_SESSION_TTL_SECONDS,
        httponly=True,
        secure=os.getenv("COOKIE_SECURE", "true").lower() != "false",
        samesite="lax",
        path="/",
    )
    return {"authenticated": True, "phone": masked_phone(payload.phone)}


@app.get("/api/auth/me")
def current_user(request: Request) -> dict[str, str | bool]:
    session_token = request.cookies.get("shikhun_session")
    if not session_token:
        return {"authenticated": False}
    store = get_redis()
    try:
        phone = store.get(f"auth:session:{identifier_hash(session_token)}")
    except redis.RedisError as error:
        logger.error("Could not read authenticated session: %s", type(error).__name__)
        raise HTTPException(status_code=503, detail="লগইন অবস্থা যাচাই করা যাচ্ছে না।") from error
    if not phone:
        return {"authenticated": False}
    return {"authenticated": True, "phone": masked_phone(phone)}


@app.post("/api/auth/logout")
def logout(request: Request, response: Response) -> dict[str, bool]:
    session_token = request.cookies.get("shikhun_session")
    if session_token:
        store = get_redis()
        try:
            store.delete(f"auth:session:{identifier_hash(session_token)}")
        except redis.RedisError as error:
            logger.error("Could not remove authenticated session: %s", type(error).__name__)
            raise HTTPException(status_code=503, detail="লগআউট সম্পন্ন করা যায়নি।") from error
    response.delete_cookie(
        "shikhun_session",
        path="/",
        httponly=True,
        secure=os.getenv("COOKIE_SECURE", "true").lower() != "false",
        samesite="lax",
    )
    return {"authenticated": False}


@app.post("/api/ai")
def answer(request: ChatRequest, http_request: Request) -> dict[str, str]:
    if not os.getenv("GEMINI_API_KEY"):
        raise HTTPException(status_code=503, detail="AI সেবা এখনো সার্ভারে কনফিগার করা হয়নি।")

    client_ip = http_request.client.host if http_request.client else "unknown"
    check_rate_limit(client_ip)
    model = os.getenv("GEMINI_MODEL", "gemini-4-neon")

    try:
        client = genai.Client()
        interaction = client.interactions.create(
            model=model,
            input=make_prompt(request.messages),
        )
        reply = interaction.output_text
        if not isinstance(reply, str) or not reply.strip():
            raise ValueError("Gemini returned an empty response")
        return {"reply": reply.strip()}
    except Exception as error:
        logger.exception("Gemini interaction failed")
        raise HTTPException(
            status_code=502,
            detail="AI থেকে উত্তর পাওয়া যায়নি। পরে আবার চেষ্টা করুন।",
        ) from error


site_directory = Path(os.getenv("STATIC_DIR", Path(__file__).resolve().parent.parent))
app.mount("/", StaticFiles(directory=site_directory, html=True), name="site")


if __name__ == "__main__":
    uvicorn.run(
        app,
        host="0.0.0.0",
        port=int(os.getenv("PORT", "8080")),
    )
