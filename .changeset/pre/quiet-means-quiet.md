---
"@agentico-ai/voice-sdk": patch
---

Quiet mode (`feedback: "sounds"`) no longer reads out the model's summary ("Opening the brand page."). It plays the ding or dull tone and shows the summary in the panel. Only answers the user asked for (a command's say(), a read-only tool's reply such as what's due) and confirm questions are spoken.
