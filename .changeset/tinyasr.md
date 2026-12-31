---
"@agentico-ai/voice-sdk": patch
---

Local speech can now use Telegram's TinyASR: `local: { model: "tinyasr" }`. It runs in the browser on WebAssembly in its own lazily loaded worker (`/tinyasr-worker`), downloads about 34 MB once (language pack from Telegram's Hugging Face repo and the WebAssembly build from jsDelivr, both pinned to a commit), covers 75 languages (`local: { language }`, default the voice's `lang`), and gets the on-screen words as hints (`speechHints`). On our 20 app commands it scored 8.9% word error rate (17 of 20 exact) against 17.8% for Moonshine Base and 16.7% for Moonshine Tiny. Moonshine stays the default. Adds THIRD_PARTY_NOTICES.md.
