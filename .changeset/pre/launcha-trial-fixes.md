---
"@agentico-ai/voice-sdk": patch
---

Fixes from the first real trial:

- Recordings are converted to 16 kHz mono WAV in the browser before upload. Microsoft MAI-Transcribe rejected the browser's webm audio, so speech to text failed every time.
- Hold V to talk, and press Alt+V to turn hands-free listening on and off. New `talkKey` and `toggleKey` options. Plain keys are ignored while typing in a field.
- Clicking or typing in the voice panel no longer closes the app's open dialog.
- `uiPosition` moves the panel to another corner.
- `speech: "gateway"` never falls back to the browser's speech.
- Hooks can throw `VoiceRefusal` (or a `Response`) to refuse with their own message and status, instead of a generic 502.
- `VOICE_*_MODEL` env vars no longer override models the app set.
