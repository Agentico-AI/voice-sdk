---
"@agentico-ai/voice-sdk": patch
---

Local speech: pin the model with `local.revision`, `voiceRoutes({ speech: false })` switches off /transcribe and /speak, `preloadLocalSpeech` is exported from `/react`, and the panel no longer says "type instead" when `typing: false`.
