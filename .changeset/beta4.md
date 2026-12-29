---
"@agentico-ai/voice-sdk": patch
---

From the Launcha trial:

- Hears your app's words: a phrase heard as something that sounds the same, like "adventure" for "add venture", is repaired using the words on screen and in the app's commands. Words the app really uses are left alone. New `vocabulary`, `corrections` and `autoCorrect` options.
- `feedback: "sounds"`: a ding when something worked and a dull tone when it didn't, instead of a spoken read-back. Answers and confirm questions are still spoken.
- The voice panel keeps focus while a modal dialog is open (Radix focus traps no longer pull it back), and isn't aria-hidden by the dialog.
- `beforePlan(request, page)` gets the full page snapshot. Names, sections, hints and values are whole there, and only the sent text is clipped. It can return a message to refuse with.
- All the `/speak` calls for one reply share an `x-voice-reply` header, so the server can reserve once per reply.
- The default `configured()` check counts Vercel's per-request OIDC token. An app that names a speech model or no voice beats `VOICE_TTS_VOICE`.
