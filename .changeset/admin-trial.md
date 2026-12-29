---
"@agentico-ai/voice-sdk": patch
---

From the Agentico admin trial:
- CommonJS builds alongside ESM, so `require()` and tsx can load the package.
- `beforeStep(step, control)` lets the app veto a step before it runs: false skips, a string stops with that message.
- "email", "emailing" and "resend" ask first.
- `useVoice({ onReady })` gets the controller before its first state change.
- A tool can return `open: "/path"` to take the user to a same-site page (`navigate` option for client-side routing). The server drops anything that isn't a same-site path.
