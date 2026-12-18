# শিখুন — বাংলা ভাষা শিক্ষা

একটি স্ট্যাটিক, মোবাইল-উপযোগী বাংলা শেখার PWA। কোনো build tool বা package install দরকার নেই।

## চালানো

`index.html` খুলুন, অথবা লোকাল সার্ভার চালান:

```sh
python3 -m http.server 4173
```

তারপর `http://localhost:4173` খুলুন। PWA install ও offline caching-এর জন্য HTTPS বা localhost ব্যবহার করুন।

## সুবিধা

- অনুশীলন কুইজ, XP ও অগ্রগতি
- শিক্ষার্থী প্রোফাইল এবং বিষয়ভিত্তিক ফল/দৈনিক শেখার রিপোর্ট
- শ্রেণি ১–১০-এর NCTB বই ক্যাটালগ লিংক
- নিজস্ব শেখার কাজ ও সংরক্ষিত বিভাগ; ব্রাউজারের local storage-এ থাকে
- PWA install এবং offline app shell
- AI চ্যাট UI ও নিরাপদ same-origin API সংযোগের প্রস্তুতি

## Gemini AI backend

`api/`-তে FastAPI backend আছে। এটি Google GenAI SDK-এর `client.interactions.create()` ব্যবহার করে এবং আপনার দেয়া `gemini-4-neon` model-কে default হিসেবে নেয়। আলাদা model access থাকলে `GEMINI_MODEL` environment variable দিয়ে বদলান।

1. `api/`-এর `Dockerfile` দিয়ে API-টি HTTPS-সহ সমর্থিত container host-এ deploy করুন।
2. Hosting platform-এ `GEMINI_API_KEY` secret যোগ করুন। ঐচ্ছিকভাবে `GEMINI_MODEL` এবং `SHIKHUN_FRONTEND_ORIGINS` (GitHub Pages origin) নির্ধারণ করুন।
3. `ai-config.js`-এ `window.SHIKHUN_AI_ENDPOINT`-কে deployed HTTPS API-এর `/api/ai` URL-এ সেট করুন।
4. `GET /health`-এ `ai_configured: true` দেখে secret server-এ পৌঁছেছে কিনা যাচাই করুন।

চ্যাট endpoint সর্বোচ্চ ১২টি message নেয়, প্রতিটি ১,০০০ অক্ষর পর্যন্ত; IP-ভিত্তিক rate limit প্রতি মিনিটে ১২টি request। সফল response `{ "reply": "..." }` আকারে ফেরে।

AI provider-এর API key কেবল server-side environment secret-এ রাখুন। `ai-config.js`, browser JavaScript বা GitHub Pages-এ secret রাখবেন না। GitHub Pages নিজে Python API চালায় না; backend আলাদা host-এ চালাতে হবে।

## সীমাবদ্ধতা

- Google/Facebook login এখনো কনফিগার করা নেই; বাটনগুলো স্পষ্টভাবে জানায় যে OAuth সংযুক্ত নয়।
- NCTB ক্যাটালগে শ্রেণিভিত্তিক বই নির্বাচন হয়; প্রকাশিত প্রতিটি PDF URL আলাদা করে যাচাই করা হয়নি।
- প্রোফাইল, তালিকা ও অগ্রগতি শুধু বর্তমান browser-এ সংরক্ষিত; login/account sync নয়।
