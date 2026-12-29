---
"@agentico-ai/voice-sdk": patch
---

`voiceRoutes({ useEnv: false })` ignores the VOICE_STT_MODEL, VOICE_TTS_MODEL, VOICE_TTS_VOICE and VOICE_PLAN_MODEL env vars, for apps that set models and voices themselves (for example inside their own `ai` wrappers).
