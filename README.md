# শিখুন — বাংলা ভাষা শিক্ষা

একটি মোবাইল-উপযোগী বাংলা শেখার PWA। Static preview-এর জন্য build tool লাগে না; production OTP/AI-এর জন্য `api/` backend দরকার।

## লোকাল preview

```sh
python3 -m http.server 4173
```

তারপর `http://localhost:4173` খুলুন। OTP API চালু করতে Docker/backend এবং নিচের secrets ও Redis configuration দরকার।

## সুবিধা

- অনুশীলন কুইজ, XP ও অগ্রগতি
- শিক্ষার্থী প্রোফাইল এবং বিষয়ভিত্তিক ফল/দৈনিক শেখার রিপোর্ট
- শ্রেণি ১–১০-এর NCTB বই ক্যাটালগ লিংক
- নিজস্ব শেখার কাজ ও সংরক্ষিত বিভাগ; ব্রাউজারের local storage-এ থাকে
- PWA install এবং offline app shell
- Gemini AI চ্যাট ও SSL Wireless SMS OTP login

## Render-এ সাইট ও OTP backend

`render.yaml` Blueprint দিয়ে app ও API একই HTTPS origin-এ deploy করুন:

1. Render-এ repository connect করে Blueprint deploy করুন।
2. Redis-compatible managed store তৈরি করে `REDIS_URL` Render secret-এ যোগ করুন। OTP challenge ও login session Redis-এ রাখা হয়।
3. SSL Wireless SMS Plus portal-এর API Token ও অনুমোদিত SID Render secrets-এ `SSLW_API_TOKEN`, `SSLW_SID` নামে যোগ করুন। Sender ID সক্রিয় এবং account-এ SMS balance থাকতে হবে।
4. `OTP_HMAC_SECRET`-এ কমপক্ষে ৩২ অক্ষরের random secret যোগ করুন। API token, SID ও secret এখানে বা source code-এ দেবেন না।
5. `/health`-এ `otp_configured: true` হলে OTP form সক্রিয় হবে। বাংলাদেশি নম্বর `+8801XXXXXXXXX` ফরম্যাটে দিতে হবে।

SMS Plus HTTPS v3 endpoint-এ `status: SUCCESS` না এলে OTP পাঠানো হয়েছে বলে দেখানো হয় না। OTP Redis-এ HMAC করা অবস্থায় থাকে, পাঁচ মিনিটে মেয়াদ শেষ হয়; পাঠানো ও যাচাই উভয় ক্ষেত্রেই rate/attempt limit আছে। SMS পাঠালে provider-এর চার্জ প্রযোজ্য।

## Gemini AI

`api/` FastAPI backend Google GenAI SDK-এর `client.interactions.create()` ব্যবহার করে। `gemini-4-neon` default model; account-এ model access না থাকলে `GEMINI_MODEL` বদলান। AI চালাতে Render secrets-এ `GEMINI_API_KEY` যোগ করুন। `/health`-এ `ai_configured: true` দেখুন। API key কেবল backend environment-এ থাকবে।

AI endpoint সর্বোচ্চ ১২টি message নেয়, প্রতিটি ১,০০০ অক্ষর পর্যন্ত; IP-ভিত্তিক rate limit প্রতি মিনিটে ১২টি request। সফল response `{ "reply": "..." }`।

## সীমাবদ্ধতা

- GitHub Pages শুধু static app চালায়; Python API ও SMS OTP-এর জন্য Render-এর মতো backend host লাগবে।
- OTP activate করতে SSL Wireless credentials, Redis ও HTTPS deployment প্রয়োজন; এগুলো না থাকলে বাস্তব SMS পাঠানো হবে না।
- Google/Facebook OAuth নেই; লগইন কেবল SMS OTP backend চালু হলে কাজ করবে।
- NCTB তালিকায় শ্রেণি নির্বাচন হয়; প্রতিটি বইয়ের পৃথক PDF URL আলাদাভাবে যাচাই করা হয়নি।
- প্রোফাইল, তালিকা ও অগ্রগতি ব্রাউজারে সংরক্ষিত; account-to-account sync এখনও নেই। ুবপুনডরডড ড্চ
