---
"@agentico-ai/voice-sdk": patch
---

Dropdowns that swap their trigger when first opened (a stand-in button replaced by the real Radix trigger) now work: the chooser follows the new trigger by focus, data-testid, id or name, and looks up the hidden native select before clicking.
