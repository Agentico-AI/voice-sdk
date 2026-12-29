---
"@agentico-ai/voice-sdk": patch
---

Voice only does what's on screen. When a modal dialog or sheet is open, the snapshot and every target are limited to the topmost one, and off-page or screen-reader-only controls are skipped. A request that opens a dialog first is planned again on the new page (up to three rounds), so "add domain example.com" opens the dialog and fills it. The button that finishes a dialog (Add, Save, Create, a submit) now asks for a yes. Server tools are off unless the page opts in with `tools: "read"` or `tools: true`, and the planner prefers page controls. New `beforeSpeak` hook sees the whole reply before it's spoken. In `planner: "model"` the model's plan is always used.
