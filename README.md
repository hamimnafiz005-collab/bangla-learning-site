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
- শ্রেণি ১–১০-এর NCTB বই ক্যাটালগ লিংক
- নিজস্ব শেখার কাজ ও সংরক্ষিত বিভাগ; ব্রাউজারের local storage-এ থাকে
- PWA install এবং offline app shell
- AI চ্যাট UI ও নিরাপদ same-origin API সংযোগের প্রস্তুতি

## AI backend সংযোগ

`ai-config.js`-এ `window.SHIKHUN_AI_ENDPOINT`-কে নিজের same-origin API route-এ সেট করুন, যেমন `/api/ai`। সার্ভারকে নিচের চুক্তি অনুসরণ করতে হবে:

```http
POST /api/ai
Content-Type: application/json

{"messages":[{"role":"user","content":"প্রশ্ন"}]}
```

সফল প্রতিক্রিয়া:

```json
{"reply":"সহজ ভাষায় উত্তর"}
```

AI provider-এর API key কেবল server-side environment secret-এ রাখুন। `ai-config.js`, browser JavaScript বা GitHub Pages-এ secret রাখবেন না। GitHub Pages নিজে server/API চালায় না; API route-এর জন্য আলাদা backend hosting প্রয়োজন।

## সীমাবদ্ধতা

- Google/Facebook বাটনগুলো এখনো demo sign-in; প্রকৃত OAuth credentials ও server-side session যোগ করতে হবে।
- NCTB ক্যাটালগে শ্রেণিভিত্তিক বই নির্বাচন হয়; প্রকাশিত প্রতিটি PDF URL আলাদা করে যাচাই করা হয়নি।
- তালিকা ও অগ্রগতি শুধু বর্তমান browser-এ সংরক্ষিত; login/account sync নয়।
