---
"@agentico-ai/voice-sdk": patch
---

From the Dispatch Eve trial: `agent.riskWords` adds an app's own ask-first words, `placeholder` changes the panel's typing hint, an `auth` hook that throws now refuses with 401 (reported as `voice.auth`) instead of a raw 500, and letting go of V before the mic is ready says "Mic's on. Hold V while you talk." instead of nothing.
