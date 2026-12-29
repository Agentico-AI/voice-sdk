---
"@agentico-ai/voice-sdk": patch
---

From the Eve and Agentico admin trials:
- An `auth` hook can refuse with its own message by throwing a `VoiceRefusal` or `Response` (it was escaping as a raw 500).
- Before the core loads, only letting go of the talk key ends a hold (any key up did).
- A command's `run(ctx)` gets `ctx.callTool(name, args)` and `ctx.navigate(path)` (same-site only).
- The `done` event has `results`, with each step's outcome: done, declined or failed.
- `speakErrors: true` speaks failures and refusals in quiet mode.
- A `beforeStep` that throws stops with its message instead of a quiet "OK, I didn't do that".
