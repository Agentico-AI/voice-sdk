---
"@agentico-ai/voice-sdk": patch
---

Presets: `voiceRoutes({ preset: "private" | "accuracy" | "open", region })` and `createVoice({ preset: "private" | "accuracy" | "local" | "hybrid" })`. The server default is now `"private"`, which requires zero data retention and no training on every Gateway call. Speech hints: the client sends the words on screen and in its commands with each recording, and MAI-Transcribe gets them as keyword hints. README gains a "Recommended models and presets" section with benchmarks.
