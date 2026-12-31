# Third-party notices

Voice SDK is MIT licensed. Its local speech option can load the third-party files below at run time. None of them are bundled in this package: they are fetched by the browser from the pinned URLs (or from your own copies) only when local speech is used.

## TinyASR (Telegram)

Used with `local: { model: "tinyasr" }`. Licensed under the Apache License, Version 2.0: https://www.apache.org/licenses/LICENSE-2.0

| File | Pinned source | SHA-256 |
|---|---|---|
| `models/en-ru-uk.tzf.gz` (English pack; other packs load the same way) | https://huggingface.co/TelegramMessenger/TinyASR at commit `0b8ad96c026b90e3d47e20fa2b3d7b0c87a68239` | `5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53` |
| `models/silero_vad.onnx.gz` (Silero VAD, MIT) | same repo and commit | `4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13` |
| `web/tinyasr-relaxed.wasm` | https://github.com/dkaraush/tinyasr (the source linked from Telegram's model card) at commit `c2e03f26442ab2e4b9e14c3919a85eede2f86d84`, via jsDelivr | `02f5b68c069a71596817992adfdfeb1657e979b39fdb9463c48ecbef7acf1e1d` |
| `web/tinyasr.wasm` | same repo and commit | `feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7` |

The English pack on Hugging Face and the copy in the GitHub repo are the same file (same git blob). TinyASR's models were trained mainly on YODAS (ESPnet), CC BY 3.0, with per-source attribution on the dataset card. `src/tinyasr-worker.ts` in this package is our own code, written against TinyASR's C API (`include/tinyasr.h`) and following its web demo.

## Moonshine and transformers.js

Used with `local: { model: "moonshine-base" }` (the default) or `"moonshine-tiny"`. The Moonshine English models (https://huggingface.co/onnx-community/moonshine-base-ONNX, `moonshine-tiny-ONNX`) are MIT licensed. transformers.js (`@huggingface/transformers` 4.3.2, loaded from jsDelivr) is Apache-2.0.
