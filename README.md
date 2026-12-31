# Voice SDK

[![npm](https://img.shields.io/npm/v/@agentico-ai/voice-sdk/beta?label=npm%20beta)](https://www.npmjs.com/package/@agentico-ai/voice-sdk) [![CI](https://github.com/Agentico-AI/voice-sdk/actions/workflows/ci.yml/badge.svg)](https://github.com/Agentico-AI/voice-sdk/actions/workflows/ci.yml) [![MIT](https://img.shields.io/badge/licence-MIT-blue)](./LICENSE)

Voice navigation and form filling for any web app. Say "open the brand, set creativity to wild and click Generate" and it does it: it reads your page the way a screen reader does, plans the steps, asks before anything risky, and tells you what it did. It's for moving around your app and filling in fields, not for generating content: your app's own features do that. MIT licensed.

> Beta. Install with `@beta` until 0.1.0 ships.

## Quickstart: no server (1 step)

```html
<script src="https://unpkg.com/@agentico-ai/voice-sdk@beta/dist/voice.global.js"></script>
<voice-button speech="local"></voice-button>
```

That's it. Speech is turned into text on the user's own machine by [Moonshine](https://huggingface.co/onnx-community/moonshine-base-ONNX), running in the browser, and the built-in planner works out the clicks and typing. No server, no keys, no cost, and audio never leaves the machine. The model downloads once on first use (about 60 MB, or 26 MB with `local: { model: "moonshine-tiny" }`) and the browser caches it. English only. For better accuracy and 75 languages, use Telegram's [TinyASR](https://huggingface.co/TelegramMessenger/TinyASR) with `local: { model: "tinyasr" }` (about 34 MB).

In React, `<VoiceButton speech="local" />` does the same. With the default `speech: "auto"`, local speech is used whenever your server has no speech set up.

## Quickstart with your server (Next.js, 3 steps)

For multi-step requests in your own words, and the best accuracy, add a server route with AI Gateway.

```bash
npm i @agentico-ai/voice-sdk@beta ai zod
```
```ts
// app/api/voice/[action]/route.ts
import { voiceRoutes } from "@agentico-ai/voice-sdk/next";
export const { GET, POST } = voiceRoutes();
```
```tsx
<VoiceButton />  // from "@agentico-ai/voice-sdk/react", in any client component
```

In production, pass `voiceRoutes({ auth: (req) => ... })` so only signed-in users can spend your Gateway credit (calls are refused without it). Set `AI_GATEWAY_API_KEY` for AI Gateway speech and planning. Without it, Voice SDK uses local speech in the browser and its built-in planner.

## Recommended models and presets

Pick a preset instead of choosing models. The server default is `"private"`.

```ts
export const { GET, POST } = voiceRoutes({ preset: "private", region: "au", auth });  // server
<VoiceButton preset="private" />                                                    // client
```

| Preset | Listening | Speaking | Planning | Use it when |
|---|---|---|---|---|
| `private` (default) | MAI-Transcribe-2.5 | MAI-Voice-2.1-Flash | Claude Haiku 5.5 | Most apps. Zero data retention and no training are required on every call |
| `accuracy` | ElevenLabs Scribe v3 | MAI-Voice-2.1-Flash | Claude Haiku 5.5 | You want the last fraction of accuracy and don't need zero retention |
| `hybrid` (client) | Moonshine (or TinyASR), in the browser | the device's voice | your server | Audio must never leave the device |
| `local` (client) | Moonshine (or TinyASR), in the browser | the device's voice | built-in planner | No server at all: demos, prototypes, static sites |

Why these models (checked 30 December 2026, local speech rerun 31 December 2026):

| Speech to text | Word error rate, [Artificial Analysis](https://artificialanalysis.ai/speech-to-text/non-streaming/) | Our 20 app commands | Zero retention on AI Gateway | Cost per hour |
|---|---|---|---|---|
| MAI-Transcribe-2.5 | 1.88% | 2.2% (19 of 20 exact) | Yes, audited | US$0.10 |
| ElevenLabs Scribe v3 | 1.87% | not run (no ZDR) | No | US$0.20 |
| AssemblyAI STT-3.7 | 2.44% | not run (no ZDR) | No | US$0.21 |
| OpenAI GPT Transcribe | 3.25% | not run (no ZDR) | No | US$0.27 |
| Mistral Voxtral Mini 3.1 | | 10% (17 of 20) | Yes | US$0.21 |
| TinyASR (Telegram), in the browser, with on-screen hints | 7.8% on FLEURS English (vendor) | 8.9% (17 of 20) | Never leaves the device | free |
| TinyASR (Telegram), in the browser, no hints | 7.8% on FLEURS English (vendor) | 15.6% (14 of 20) | Never leaves the device | free |
| Moonshine Base, in the browser | about 10% (vendor) | 17.8% (11 of 20) | Never leaves the device | free |
| Moonshine Tiny, in the browser | about 12.7% (vendor) | 16.7% (12 of 20) | Never leaves the device | free |

Local speech on one Windows laptop, headless Chromium, one CPU thread, an empty cache, 31 December 2026 (all three in the same run):

| Local model | Download (all files) | First load | Load from cache | Per command (median) | Languages |
|---|---|---|---|---|---|
| TinyASR, `local: { model: "tinyasr" }` | 34 MB | 4.0 s | 1.0 s | 0.7 s | 75 |
| Moonshine Base (default) | 65 MB | 10.3 s | 4.2 s | 0.4 s | English |
| Moonshine Tiny | 32 MB | 7.8 s | 3.3 s | 0.2 s | English |

- **Listening:** MAI-Transcribe-2.5 is level with the best model on the public benchmark, costs half as much, and is the only top model with audited zero retention. It also takes keyword hints: Voice SDK sends the words on screen and in your commands (`speechHints`, on by default, with emails, links and long numbers left out), plus any `keywords` you pass to `voiceRoutes`.
- **Speaking:** MAI-Voice-2.1-Flash has audited zero retention at US$15 per million characters. In `feedback: "sounds"` mode only answers and confirm questions are spoken, so it costs very little.
- **Planning:** Claude Haiku 5.5 has audited zero retention, US$0.10 per million tokens in and US$0.50 out, about half a second to first token, and runs in Sydney with `region: "au"`. No speech model has an Australian region yet, so speech runs in the US.
- **Local speech** with Moonshine makes about 8 times as many mistakes on app commands as MAI, and downloads about 60 MB once. TinyASR halves that: it gets the same on-screen hints as MAI (`speechHints`), which fixed names like "Saltbush Holdings" and "Harbour Kite" in our test, downloads 34 MB and loads faster, but takes about 0.3 s longer per command. Use local speech when audio must stay on the device, not for accuracy.
- Our test used 20 commands read by a synthetic voice, so treat the ranking as reliable and the exact numbers as rough. Microsoft (Azure) meets Vercel's Standard audited ZDR, not Strict.

## Any frontend, one script tag

```html
<script src="https://unpkg.com/@agentico-ai/voice-sdk/dist/voice.global.js"></script>
<voice-button></voice-button>
```

Works in plain HTML, Vue, Svelte, Angular, Tauri and Rust/WASM frontends (Leptos, Yew, Dioxus), because it's a standard custom element over the DOM.

## What it does

- **Reads the page by itself.** Links, buttons, tabs, inputs, selects, checkboxes, native and ARIA sliders (Radix included), headings and sections, from roles and accessible names. No annotations needed. Optional hints: `data-voice-hint`, `data-voice-risk="high"`, `data-voice-ticks`, `data-voice="off"`.
- **Plans from one sentence.** A built-in planner handles "go to X", "click X", "set X to Y", "type Y into X", "steer it Y" and chains with "and then". If it isn't sure, your server's model plans from a trimmed list of controls (no page text, no sensitive fields).
- **Your commands first.** `commands: [{ id, phrases: ["create (a) quote for {client}"], run }]`, or `registerAction({ id, label, run })`.
- **Safe by rules.** Delete, pay, send, publish and similar ask first, every time. Pay and delete can't be trusted away. Password, card and one-time-code fields are never typed into. Escape or Stop cancels everything.
- **Push-to-talk and hands-free.** Hold **V** to talk and let go to send. Press **Alt+V** to turn hands-free listening on, so it keeps responding to commands until you press Alt+V again. V still types normally in text fields. Change them with `talkKey` and `toggleKey`, or set either to `false`. `mode: "push"` makes the button hold-to-talk.
- **Any AI provider.** Model id strings go through Vercel AI Gateway. Or pass any AI SDK provider model, e.g. OpenRouter for planning: `voiceRoutes({ models: { plan: createOpenRouter()("anthropic/claude-haiku-5.5") } })`. Speech needs a provider with speech models (Gateway, OpenAI, ElevenLabs and others).
- **Hands-free.** End-of-turn detection from the mic level and talking over a reply to interrupt it (Gateway mode), or Web Speech recognition (browser mode). A visible indicator whenever the mic is on.
- **Falls back, or doesn't.** With `speech: "auto"`, if the Gateway speech call fails it switches to the browser's speech for the rest of the session. `speech: "gateway"` never uses the browser's speech.
- **Hears your app's words.** If the speech model hears "add venture" as "adventure", it's fixed before anything runs, using the words on screen and in your commands. Words your app really uses are left alone. Add more with `vocabulary`, or fix specific ones with `corrections`. Turn it off with `autoCorrect: false`.
- **Quiet mode.** `feedback: "sounds"` plays a ding when something worked and a dull tone when it didn't, with no running commentary. Answers you asked for (like "what's due") and confirm questions are still spoken.
- **Only what's on screen.** Voice works the page the way you would. When a modal dialog or sheet is open, only its controls are read and used. Hidden, `aria-hidden`, `inert` and off-page controls are skipped. "Add domain example.com" clicks Add, waits for the dialog, then fills it in. The button that finishes a dialog (Add, Save, Create and so on) asks first, and reads back what it will send: "Add domain with Domain coffeeshop.com.au?" (sensitive fields left out).
- **Dropdowns.** Native selects and custom ones (Radix Select and the like) are read with their choices and set by name: it opens the list and clicks the option.
- **Only what you mentioned.** A dropdown, tick box, switch, radio or slider is only changed when the request names it or the value. "It's registered for GST" ticks the GST box and leaves Type alone. Turn it off with `agent: { requireMention: false }`. Add your app's own risky words with `agent: { riskWords: ["pause all"] }` (they cover clicks and toggles, not typing into a field), change the panel's typing hint with `placeholder`, or hide the text box and Go button with `typing: false`.
- **Plays well with dialogs.** Clicking or typing in the voice panel doesn't close an open Radix, shadcn or similar dialog. Move the panel with `uiPosition: "bottom-left"`.
- **Themeable.** Set CSS variables on `voice-overlay`: `--voice-bg`, `--voice-fg`, `--voice-muted`, `--voice-accent`, `--voice-danger`, `--voice-radius`, `--voice-font`, and `--voice-highlight` for the ring drawn round what it's about to press (match your own focus ring).
- **Debug recording.** `record: true` emits a `turn` event per request with the recording (16 kHz WAV), the raw and repaired text, the plan, step outcomes, errors and timings, so you can save sessions on a preview build. Keep it off in production: recordings and transcripts are personal information.

## Server hooks

`voiceRoutes()` options for apps with their own rules:

| Option | What it does |
|---|---|
| `auth(request)` | Return false to refuse. Production refuses everything without it. If it throws, the call is refused (401) and `onError` hears `voice.auth` |
| `beforeSend(text, kind)` | Check everything before it goes to a model: `plan` (what was said), `page` (title, path and controls), `commands` and `speak` (the whole text, before it's cut to length). Return a string to refuse |
| `reserve(kind, request, info)` | Reserve usage first. Return `{ record, fail }` to hear how it went, or `{ status, error }` to refuse. `info.size` is the characters to speak or bytes of audio. For `/speak`, `info.reply`, `info.chunk` and `info.chunks` say which reply a chunk belongs to (see below) |
| `tools` | `{ listTools, prepare?, callTool }`. Off unless the page opts in with `createVoice({ tools: "read" })` (read-only tools) or `tools: true` (all, each change confirmed). The page can only narrow what the server offers. `prepare` runs before the user is asked: resolve names to exact records, and return the exact question plus any `meta` (e.g. a signed proposal) that comes back to `callTool`. `ToolInfo.label` gives a friendly name |
| `planSettings` | Extra settings for the planning call, e.g. `{ temperature: 0 }` |
| `useEnv` | Set false to ignore the `VOICE_STT_MODEL`, `VOICE_TTS_MODEL`, `VOICE_TTS_VOICE` and `VOICE_PLAN_MODEL` env vars. They only fill in models the app didn't set |
| `VoiceRefusal` | Throw `new VoiceRefusal(message, status)` from any hook to answer with your own message |

**Reserving once per reply.** A spoken reply is split into chunks, each its own `/speak` call with the same `info.reply` id. The id and chunk numbers come from the browser, so they're claims, not proof. To reserve once per reply safely: keep a short-lived record per user and reply id. On the first chunk you see for an id (whatever its number), reserve enough for `info.chunks` chunks at your maximum chunk length. Count each chunk's `info.size` against it, and refuse when it runs out, the id has expired (a minute is plenty), or the id belongs to another user. Never skip reserving just because a chunk says it isn't the first.

In the browser, `beforePlan(request, page)` runs before anything goes to the planner. `page.controls` has every control's name, section, hint and value at full length, plus its element. Only the `controls` text in the request is clipped (80 characters for names and values, 60 for sections). Return a changed request, a message to refuse with (it's said to the user), or false. `beforeStep(step, control)` is the last check before each step runs: return false to skip the rest, or a message to stop with it. A tool's `callTool` can return `open: "/some/path"` to take the user to a page on the same site (pass `navigate` to use your router). A command's `run(ctx)` gets `ctx.callTool(name, args)` and `ctx.navigate(path)`. The `done` event lists each step's outcome (`done`, `declined` or `failed`). In quiet mode, `speakErrors: true` also speaks why something failed. In React, `useVoice({ onReady })` hands you the controller before anything happens. `beforeSpeak(text)` gets the whole reply, and every confirm question, before it's split up and spoken: return a new text, false to stay quiet (the panel shows "That wasn't read out."), or `{ say, show }` to choose what's spoken and what the panel shows.

Names are worked out like a screen reader does. They include the text of `aria-labelledby` and `aria-describedby` targets, which can sit anywhere on the page, outside the control. So a check for secrets has to look at the resolved names in `page.controls`, not just the control's own text.

## Local speech

| Option | What it does |
|---|---|
| `speech: "local"` | Always local. `"auto"` uses your server's speech if it's set up, else local, else the browser's recogniser |
| `local: { model }` | `"moonshine-base"` (default, about 60 MB), `"moonshine-tiny"` (about 26 MB), `"tinyasr"` (Telegram's TinyASR, about 34 MB, the most accurate, 75 languages), or a Hugging Face model id |
| `local: { language }` | TinyASR only: the language to listen for, such as `"en"` or `"fr-FR"`. Default: the voice's `lang`, else English. It picks the matching language pack |
| `local: { device }` | Moonshine only: `"auto"` (GPU via WebGPU when available, else CPU), `"webgpu"` or `"wasm"`. TinyASR runs on the CPU |
| `local: { revision }` | Pin the model to a Hugging Face commit or tag, so an upstream change can't alter it. Default `main` (TinyASR: a pinned commit) |
| `local: { transformersUrl }` | Moonshine only: where transformers.js loads from. Default: a pinned jsDelivr URL. Self-host it for a strict CSP |
| `local: { modelUrl }`, `local: { wasmUrl }` | TinyASR only: your own copies of its files. `modelUrl` is a folder with `models/<pack>.tzf.gz` and `models/silero_vad.onnx.gz`; `wasmUrl` a folder with `tinyasr.wasm` and `tinyasr-relaxed.wasm`. Default: Hugging Face and a pinned jsDelivr URL |
| `local: { worker }` | Make the worker yourself, if your bundler needs it (`@agentico-ai/voice-sdk/local-worker`, or `/tinyasr-worker` for TinyASR) |
| `local: false` | No local speech, so `"auto"` falls back to the browser's recogniser |

`preloadLocalSpeech()` (from the core or `/react`) starts the download early, for example when someone turns voice on. If the app only uses local speech, pass `speech: false` to `voiceRoutes` so `/transcribe` and `/speak` are switched off. The model files come from Hugging Face and transformers.js from jsDelivr, so a strict `connect-src` or `script-src` needs those (or your own copies). The CPU runs faster when the page is cross-origin isolated (COOP and COEP headers). If local speech can't load in `"auto"` mode, it falls back to the browser's recogniser, which sends audio to Google or Microsoft: pass `local` options with `speech: "local"` to stay fully local. The Moonshine English models are MIT licensed, and transformers.js is Apache-2.0.

TinyASR is by Telegram ([model card](https://huggingface.co/TelegramMessenger/TinyASR), [source](https://github.com/dkaraush/tinyasr)), Apache-2.0, and was trained mainly on YODAS (CC BY 3.0). Its recogniser, features, tokeniser and decoder all live in one WebAssembly file of about 0.9 MB, so nothing else is needed. Voice SDK loads the language pack from Telegram's Hugging Face repo and the WebAssembly build from jsDelivr, each pinned to a commit, and keeps the pack in the browser's Cache API. It needs WebAssembly SIMD and `DecompressionStream` (Chrome 91, Firefox 113, Safari 16.4 or later). With TinyASR, the words on screen and in your commands are sent to the model as hints, on the device (`speechHints: false` turns that off). See [third-party notices](./packages/voice-sdk/THIRD_PARTY_NOTICES.md).

## Imports (one package)

| Package | What |
|---|---|
| `@agentico-ai/voice-sdk` | Framework-free core, `<voice-button>`, script-tag bundle |
| `@agentico-ai/voice-sdk/react` | `useVoice()` and `<VoiceButton>`, lazy-loads the core on first press |
| `@agentico-ai/voice-sdk/next` | `voiceRoutes()`: transcribe, speak, plan and tools via the AI SDK and AI Gateway. Plain Fetch handlers, so Hono, SvelteKit and Remix work too |

ESM and CommonJS builds are both included, so `require()` and loaders like tsx work too.

## Browser support

Gateway mode works wherever `MediaRecorder` does (Chrome, Edge, Safari, Firefox). Local mode needs `MediaRecorder`, Web Workers and WebAssembly, so it also works in Firefox; WebGPU (Chrome, Edge, recent Safari) makes it faster. Browser mode needs the Web Speech API: Chrome, Edge and Safari yes; **Firefox has no speech recognition**, so it falls back to typing. Chrome's recognition sends audio to Google unless on-device recognition is available.

## Develop

```bash
npm install
npm run build        # packages
npm test             # unit tests (Vitest)
npm run test:e2e     # the Launcha acceptance script in the demo (Playwright)
npm run demo         # http://localhost:3077
```

See [ROADMAP.md](./ROADMAP.md) for what is next, [CONTRIBUTING.md](./CONTRIBUTING.md) to help, and [SECURITY.md](./SECURITY.md) to report a safety bug.
