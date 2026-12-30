<!-- site -->
# Security and privacy

Voice SDK only does what a person could do with the mouse and keyboard on the page in front of them, and it asks before anything that's hard to undo. Here's what that means in practice, and where audio goes in each preset.

## It asks before risky actions

- Delete, pay, send, publish, share, invite, archive, sign out and similar words make a step ask first, every time. The confirm card shows exactly what it's about to do, and you can say yes, no or press Escape.
- Pay and delete can't be trusted away: there's no setting that skips the question for them.
- The button that finishes a dialog (Add, Save, Create and so on) asks first and reads back what it will send, with sensitive fields left out.
- A dropdown, tick box, switch, radio or slider is only changed when the request names it or its value.
- Add your own risky words with `agent: { riskWords: [...] }`, or mark a control with `data-voice-risk="high"`.
- Escape or Stop cancels everything that's queued.

## It only uses what's on screen

- Voice reads the page the way a screen reader does: roles and accessible names. It can only press, type into or change controls that are visible and enabled.
- Hidden, `aria-hidden`, `inert` and off-page controls are skipped. When a modal dialog is open, only its controls are used.
- Password, card number and one-time code fields are never typed into or read.
- Mark anything you want left alone with `data-voice="off"`.

## Where audio goes

| Preset | Listening | Planning | Where audio goes |
|---|---|---|---|
| `local` | Moonshine, in the browser | Built-in planner, in the browser | Nowhere. It never leaves the device |
| `hybrid` | Moonshine, in the browser | Your server | Nowhere. Only the text and a trimmed list of controls go to your server |
| `private` | MAI-Transcribe-2.5 through your server and AI Gateway | Claude Haiku 5.5 through your server | Your server, then AI Gateway with zero data retention and no training on every call |
| `accuracy` | ElevenLabs Scribe v3 through your server | Claude Haiku 5.5 through your server | Your server, then AI Gateway, without a zero retention requirement for listening |

With `speech: "auto"` and no local speech, the browser's own recogniser can be used as a last resort. In Chrome that sends audio to Google. Use `speech: "local"` (or the `local` preset) to stay on the device.

## Zero data retention

The server's default preset is `private`. Every AI Gateway call it makes asks for zero data retention and no prompt training, and Gateway only sends the call to a provider that agrees. MAI-Transcribe-2.5, MAI-Voice-2.1-Flash and Claude Haiku 5.5 all have audited zero retention on AI Gateway. Pass `region: "au"` to keep planning in Sydney.

## What the planner sees

When a request goes to your server's planner, it gets what was said, the page title and path, and a trimmed list of controls (name, section, hint and value, clipped). It doesn't get the page's text, and sensitive fields are left out. Page content is fenced off as data in the prompt, so text on the page can't give the planner instructions. Check or trim it yourself with `beforePlan` in the browser and `beforeSend` on the server.

## No transcripts stored

Voice SDK doesn't store audio or transcripts anywhere. The server routes return what was heard to the browser and keep nothing. Errors are reported with a code and the error's class name, never the content. The `record: true` debug option keeps recordings in the browser for you to save, so leave it off in production: recordings and transcripts are personal information.

## The demo on this site

- Local mode is the default and costs nothing: speech and planning happen in your browser.
- Best accuracy uses the `private` preset, and only when the server is switched on. It allows 10 commands a minute and 50 a day per visitor (tracked by a signed session cookie and a hashed IP), WAV recordings of up to 15 seconds, and a daily cap across everyone. What you say and the names and values of the controls on screen go to the models with zero data retention. When the cap is used up, the demo switches back to Local.
- Bot protection runs before every paid call, and paid mode stays off unless it's set up.
- Nothing you say or type is stored or logged. The demo keeps counts only, against a hashed IP address.
- The demo app's data lives in this tab's session storage and is cleared when you close the tab. Use made-up details.

## Reporting a problem

See [SECURITY.md](../SECURITY.md) to report a safety bug privately.
