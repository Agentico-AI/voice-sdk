# @agentico-ai/voice-sdk

## 0.1.0-beta.19

### Patch Changes

- [#46](https://github.com/Agentico-AI/voice-sdk/pull/46) [`b0c14fa`](https://github.com/Agentico-AI/voice-sdk/commit/b0c14fa4319b7ae656d8819a99b0585ea5cb691e) Thanks [@roblineker](https://github.com/roblineker)! - Presets: `voiceRoutes({ preset: "private" | "accuracy" | "open", region })` and `createVoice({ preset: "private" | "accuracy" | "local" | "hybrid" })`. The server default is now `"private"`, which requires zero data retention and no training on every Gateway call. Speech hints: the client sends the words on screen and in its commands with each recording, and MAI-Transcribe gets them as keyword hints. README gains a "Recommended models and presets" section with benchmarks.

## 0.1.0-beta.18

### Patch Changes

- [#44](https://github.com/Agentico-AI/voice-sdk/pull/44) [`bd0ddbd`](https://github.com/Agentico-AI/voice-sdk/commit/bd0ddbdd7070f8229de5b45b6abf0f1e5d656385) Thanks [@roblineker](https://github.com/roblineker)! - From Launcha testing: a download progress bar for local speech; a dialog's Cancel or Close never needs a yes; voice won't offer to submit a dialog whose text fields are all empty; dropdown values are said once in the read-back; "cancelled" counts as no; `--voice-highlight` themes the ring; and `record: true` emits a `turn` event (recording, raw and repaired text, plan, outcomes, errors, timings) for debugging on preview builds.

## 0.1.0-beta.17

### Patch Changes

- [#42](https://github.com/Agentico-AI/voice-sdk/pull/42) [`d7fb9d0`](https://github.com/Agentico-AI/voice-sdk/commit/d7fb9d0bfc20cd55bd61ff5ac11c467eada4ac84) Thanks [@roblineker](https://github.com/roblineker)! - Push-to-talk: between presses the panel says "Asleep" with a grey dot, and "Listening" only while the key is held. Hands-free keeps "Listening" and "Hearing you". The server's transcribe error no longer says "or type it".

## 0.1.0-beta.16

### Patch Changes

- [#40](https://github.com/Agentico-AI/voice-sdk/pull/40) [`b2b939e`](https://github.com/Agentico-AI/voice-sdk/commit/b2b939ebea74ef0347a389bb3fbb0d3f26d835bb) Thanks [@roblineker](https://github.com/roblineker)! - Local speech: pin the model with `local.revision`, `voiceRoutes({ speech: false })` switches off /transcribe and /speak, `preloadLocalSpeech` is exported from `/react`, and the panel no longer says "type instead" when `typing: false`.

## 0.1.0-beta.15

### Patch Changes

- [#37](https://github.com/Agentico-AI/voice-sdk/pull/37) [`a1c15f1`](https://github.com/Agentico-AI/voice-sdk/commit/a1c15f16ab7b07c02cf80dd5e4255ec08cfa6acb) Thanks [@roblineker](https://github.com/roblineker)! - Local speech: `speech: "local"` turns speech into text on the user's machine with Moonshine (transformers.js in a worker). There's no server, no key and no cost, and audio never leaves the machine. The default `speech: "auto"` now uses it whenever the server has no speech set up, before the browser's recogniser. The model downloads once (about 60 MB for Base, or 26 MB for Tiny) and is cached. Recordings are trimmed of silence before transcribing. New exports: `LocalEar`, `localSpeechSupport`, `preloadLocalSpeech`, `closeLocalSpeech` and the `./local-worker` file. The script-tag bundle is now pure ASCII, so it loads on pages served without a UTF-8 charset.

## 0.1.0-beta.14

### Patch Changes

- [#35](https://github.com/Agentico-AI/voice-sdk/pull/35) [`1978232`](https://github.com/Agentico-AI/voice-sdk/commit/19782329babe2d05cc6615f611c46c0491ea9084) Thanks [@roblineker](https://github.com/roblineker)! - From the Eve and Agentico admin trials:
  - An `auth` hook can refuse with its own message by throwing a `VoiceRefusal` or `Response` (it was escaping as a raw 500).
  - Before the core loads, only letting go of the talk key ends a hold (any key up did).
  - A command's `run(ctx)` gets `ctx.callTool(name, args)` and `ctx.navigate(path)` (same-site only).
  - The `done` event has `results`, with each step's outcome: done, declined or failed.
  - `speakErrors: true` speaks failures and refusals in quiet mode.
  - A `beforeStep` that throws stops with its message instead of a quiet "OK, I didn't do that".

## 0.1.0-beta.13

### Patch Changes

- [#33](https://github.com/Agentico-AI/voice-sdk/pull/33) [`accffd3`](https://github.com/Agentico-AI/voice-sdk/commit/accffd398591e0ef53d2372ca58560902b712ea9) Thanks [@roblineker](https://github.com/roblineker)! - `typing: false` hides the voice panel's text box and Go button, for voice-only apps.

## 0.1.0-beta.12

### Patch Changes

- [#31](https://github.com/Agentico-AI/voice-sdk/pull/31) [`3510f39`](https://github.com/Agentico-AI/voice-sdk/commit/3510f39ec9b17972f11230a4908a62eb04eb648a) Thanks [@roblineker](https://github.com/roblineker)! - Spoken replies are split into sentences only where a space or the end of the text follows the full stop, so domains like kelp.com.au and numbers like 3.5 are no longer broken across two speech calls.

## 0.1.0-beta.11

### Patch Changes

- [#29](https://github.com/Agentico-AI/voice-sdk/pull/29) [`64a692a`](https://github.com/Agentico-AI/voice-sdk/commit/64a692a0d89a1b06ad1d4a1e8c64bc4205c852e0) Thanks [@roblineker](https://github.com/roblineker)! - Quiet mode (`feedback: "sounds"`) no longer reads out the model's summary ("Opening the brand page."). It plays the ding or dull tone and shows the summary in the panel. Only answers the user asked for (a command's say(), a read-only tool's reply such as what's due) and confirm questions are spoken.

## 0.1.0-beta.10

### Patch Changes

- [#27](https://github.com/Agentico-AI/voice-sdk/pull/27) [`af79342`](https://github.com/Agentico-AI/voice-sdk/commit/af793426a905e8eb5849d558e33ec51c2b06b6ba) Thanks [@roblineker](https://github.com/roblineker)! - `voiceRoutes({ useEnv: false })` ignores the VOICE_STT_MODEL, VOICE_TTS_MODEL, VOICE_TTS_VOICE and VOICE_PLAN_MODEL env vars, for apps that set models and voices themselves (for example inside their own `ai` wrappers).

## 0.1.0-beta.9

### Patch Changes

- [#25](https://github.com/Agentico-AI/voice-sdk/pull/25) [`85bfb77`](https://github.com/Agentico-AI/voice-sdk/commit/85bfb779157f47c3447e298584ea1d18ad1f065f) Thanks [@roblineker](https://github.com/roblineker)! - From the Agentico admin trial:
  - CommonJS builds alongside ESM, so `require()` and tsx can load the package.
  - `beforeStep(step, control)` lets the app veto a step before it runs: false skips, a string stops with that message.
  - "email", "emailing" and "resend" ask first.
  - `useVoice({ onReady })` gets the controller before its first state change.
  - A tool can return `open: "/path"` to take the user to a same-site page (`navigate` option for client-side routing). The server drops anything that isn't a same-site path.

## 0.1.0-beta.8

### Patch Changes

- [#23](https://github.com/Agentico-AI/voice-sdk/pull/23) [`22930a4`](https://github.com/Agentico-AI/voice-sdk/commit/22930a49a0eeebdce491d20ec84d8e32c0e55a2d) Thanks [@roblineker](https://github.com/roblineker)! - Dropdowns that swap their trigger when first opened (a stand-in button replaced by the real Radix trigger) now work: the chooser follows the new trigger by focus, data-testid, id or name, and looks up the hidden native select before clicking.

## 0.1.0-beta.7

### Patch Changes

- [#21](https://github.com/Agentico-AI/voice-sdk/pull/21) [`fba2468`](https://github.com/Agentico-AI/voice-sdk/commit/fba24680ddfc3dcc74b49f34d7a35289eeacc556) Thanks [@roblineker](https://github.com/roblineker)! - From the Dispatch Eve trial: `agent.riskWords` adds an app's own ask-first words, `placeholder` changes the panel's typing hint, an `auth` hook that throws now refuses with 401 (reported as `voice.auth`) instead of a raw 500, and letting go of V before the mic is ready says "Mic's on. Hold V while you talk." instead of nothing.

## 0.1.0-beta.6

### Patch Changes

- [#19](https://github.com/Agentico-AI/voice-sdk/pull/19) [`e93a8bc`](https://github.com/Agentico-AI/voice-sdk/commit/e93a8bcc38c1b9adabe882f44b6fcf8b60a84ec5) Thanks [@roblineker](https://github.com/roblineker)! - From wiring beta.5 into Launcha:
  - Custom dropdowns (Radix Select and the like) are read with their choices ("options A|B|C") and set by opening them and clicking the option. Native selects list their options too. "check" on a dropdown now fails instead of clicking it.
  - A dropdown, tick box, switch, radio or slider is only changed when the request names it or the value (`agent.requireMention`, default true).
  - A dialog submit's confirm reads back the filled fields: "Add domain with Domain coffeeshop.com.au?". Sensitive fields are left out.
  - `beforeSpeak` now also sees confirm questions. Returning false shows "That wasn't read out.", and `{ say, show }` picks what's spoken and shown.
  - `reserve(kind, request, info)` gets the size, plus the reply id and chunk for `/speak`, with a README note on reserving once per reply safely.

## 0.1.0-beta.5

### Patch Changes

- [#17](https://github.com/Agentico-AI/voice-sdk/pull/17) [`75d494a`](https://github.com/Agentico-AI/voice-sdk/commit/75d494ae086c77ac1a10c2e13cd4ec0f3afc1973) Thanks [@roblineker](https://github.com/roblineker)! - Voice only does what's on screen. When a modal dialog or sheet is open, the snapshot and every target are limited to the topmost one, and off-page or screen-reader-only controls are skipped. A request that opens a dialog first is planned again on the new page (up to three rounds), so "add domain example.com" opens the dialog and fills it. The button that finishes a dialog (Add, Save, Create, a submit) now asks for a yes. Server tools are off unless the page opts in with `tools: "read"` or `tools: true`, and the planner prefers page controls. New `beforeSpeak` hook sees the whole reply before it's spoken. In `planner: "model"` the model's plan is always used.

## 0.1.0-beta.4

### Patch Changes

- [#15](https://github.com/Agentico-AI/voice-sdk/pull/15) [`98040e8`](https://github.com/Agentico-AI/voice-sdk/commit/98040e86a3aa318b6294cddb99c6d005c27f8c26) Thanks [@roblineker](https://github.com/roblineker)! - From the Launcha trial:
  
  - Hears your app's words: a phrase heard as something that sounds the same, like "adventure" for "add venture", is repaired using the words on screen and in the app's commands. Words the app really uses are left alone. New `vocabulary`, `corrections` and `autoCorrect` options.
  - `feedback: "sounds"`: a ding when something worked and a dull tone when it didn't, instead of a spoken read-back. Answers and confirm questions are still spoken.
  - The voice panel keeps focus while a modal dialog is open (Radix focus traps no longer pull it back), and isn't aria-hidden by the dialog.
  - `beforePlan(request, page)` gets the full page snapshot. Names, sections, hints and values are whole there, and only the sent text is clipped. It can return a message to refuse with.
  - All the `/speak` calls for one reply share an `x-voice-reply` header, so the server can reserve once per reply.
  - The default `configured()` check counts Vercel's per-request OIDC token. An app that names a speech model or no voice beats `VOICE_TTS_VOICE`.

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
