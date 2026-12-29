---
"@agentico-ai/voice-sdk": patch
---

From wiring beta.5 into Launcha:
- Custom dropdowns (Radix Select and the like) are read with their choices ("options A|B|C") and set by opening them and clicking the option. Native selects list their options too. "check" on a dropdown now fails instead of clicking it.
- A dropdown, tick box, switch, radio or slider is only changed when the request names it or the value (`agent.requireMention`, default true).
- A dialog submit's confirm reads back the filled fields: "Add domain with Domain coffeeshop.com.au?". Sensitive fields are left out.
- `beforeSpeak` now also sees confirm questions. Returning false shows "That wasn't read out.", and `{ say, show }` picks what's spoken and shown.
- `reserve(kind, request, info)` gets the size, plus the reply id and chunk for `/speak`, with a README note on reserving once per reply safely.
