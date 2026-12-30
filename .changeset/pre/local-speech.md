---
"@agentico-ai/voice-sdk": patch
---

Local speech: `speech: "local"` turns speech into text on the user's machine with Moonshine (transformers.js in a worker). There's no server, no key and no cost, and audio never leaves the machine. The default `speech: "auto"` now uses it whenever the server has no speech set up, before the browser's recogniser. The model downloads once (about 60 MB for Base, or 26 MB for Tiny) and is cached. Recordings are trimmed of silence before transcribing. New exports: `LocalEar`, `localSpeechSupport`, `preloadLocalSpeech`, `closeLocalSpeech` and the `./local-worker` file. The script-tag bundle is now pure ASCII, so it loads on pages served without a UTF-8 charset.
