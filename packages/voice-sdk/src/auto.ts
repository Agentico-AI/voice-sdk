// Script-tag build: <script src=".../voice.js"></script> then <voice-button></voice-button>.
import { defineVoiceElement } from "./element";
import { setAssetBase } from "./local";
export * from "./index";
// So local speech can find local-worker.js next to this script.
if (typeof document !== "undefined") setAssetBase((document.currentScript as HTMLScriptElement | null)?.src || undefined);
defineVoiceElement();
