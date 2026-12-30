---
"@agentico-ai/voice-sdk": patch
---

From Launcha testing: a download progress bar for local speech; a dialog's Cancel or Close never needs a yes; voice won't offer to submit a dialog whose text fields are all empty; dropdown values are said once in the read-back; "cancelled" counts as no; `--voice-highlight` themes the ring; and `record: true` emits a `turn` event (recording, raw and repaired text, plan, outcomes, errors, timings) for debugging on preview builds.
