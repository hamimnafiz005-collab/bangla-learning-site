import logging
import os
import time
from collections import defaultdict
from typing import Literal

import uvicorn
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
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

RATE_LIMIT = 12
RATE_WINDOW_SECONDS = 60
request_times: dict[str, list[float]] = defaultdict(list)


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=1000)


class ChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=12)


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
    }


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


if __name__ == "__main__":
    uvicorn.run(
        app,
        host="0.0.0.0",
        port=int(os.getenv("PORT", "8080")),
    )
