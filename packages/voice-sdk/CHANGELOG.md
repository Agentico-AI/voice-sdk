# @agentico-ai/voice-sdk

## 0.1.0-beta.3

### Patch Changes

- [#13](https://github.com/Agentico-AI/voice-sdk/pull/13) [`c21ef82`](https://github.com/Agentico-AI/voice-sdk/commit/c21ef82573b988cb4ef2a67e2801e57d54fb2451) Thanks [@roblineker](https://github.com/roblineker)! - Hooks for apps with their own rules, from the Launcha trial review:
  
  - `beforeSend` now also checks the page title and path (`page`), the app's commands (`commands`), and the whole speak text before it's cut to length.
  - `reserve` can return `{ status, error }` to refuse, and `{ fail }` to hear when a call fails after the reservation.
  - `tools.prepare(name, args, request)` runs on the server before the user is asked. It can resolve names to exact records, set the exact confirm question, and attach `meta` that comes back to `callTool`. `ToolInfo.label` gives tools a friendly name.
  - `planSettings` passes extra settings to the planning call.
  - In the browser, `beforePlan` can trim or skip the planner request, and a refused `/plan` now says the server's own message instead of a generic one.

## 0.1.0-beta.2

### Patch Changes

- [#11](https://github.com/Agentico-AI/voice-sdk/pull/11) [`536e007`](https://github.com/Agentico-AI/voice-sdk/commit/536e007b87c9476572606c048f960a801eb2aa8f) Thanks [@roblineker](https://github.com/roblineker)! - Fixes from the first real trial:
  
  - Recordings are converted to 16 kHz mono WAV in the browser before upload. Microsoft MAI-Transcribe rejected the browser's webm audio, so speech to text failed every time.
  - Hold V to talk, and press Alt+V to turn hands-free listening on and off. New `talkKey` and `toggleKey` options. Plain keys are ignored while typing in a field.
  - Clicking or typing in the voice panel no longer closes the app's open dialog.
  - `uiPosition` moves the panel to another corner.
  - `speech: "gateway"` never falls back to the browser's speech.
  - Hooks can throw `VoiceRefusal` (or a `Response`) to refuse with their own message and status, instead of a generic 502.
  - `VOICE_*_MODEL` env vars no longer override models the app set.

## 0.1.0-beta.1

### Patch Changes

- [`4361d9e`](https://github.com/Agentico-AI/voice-sdk/commit/4361d9ee8ca5e84d668c14f9012195b0e098f366) Thanks [@roblineker](https://github.com/roblineker)! - Link the package to its GitHub repo, and publish from GitHub Actions with npm provenance.
