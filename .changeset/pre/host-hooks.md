---
"@agentico-ai/voice-sdk": patch
---

Hooks for apps with their own rules, from the Launcha trial review:

- `beforeSend` now also checks the page title and path (`page`), the app's commands (`commands`), and the whole speak text before it's cut to length.
- `reserve` can return `{ status, error }` to refuse, and `{ fail }` to hear when a call fails after the reservation.
- `tools.prepare(name, args, request)` runs on the server before the user is asked. It can resolve names to exact records, set the exact confirm question, and attach `meta` that comes back to `callTool`. `ToolInfo.label` gives tools a friendly name.
- `planSettings` passes extra settings to the planning call.
- In the browser, `beforePlan` can trim or skip the planner request, and a refused `/plan` now says the server's own message instead of a generic one.
