"use client";

import { useId, useState } from "react";
import { useDemo } from "../store";

export default function SettingsPage() {
  const id = useId();
  const { settings, setSettings, reset } = useDemo();
  const [wasReset, setWasReset] = useState(false);
  return (
    <>
      <div className="d-head">
        <div>
          <h1>Settings</h1>
          <p className="muted">Try: &ldquo;Turn off the weekly digest and set the currency to NZD&rdquo;.</p>
        </div>
      </div>
      <div className="d-form panel">
        <div className="mini-grid">
          <div className="field">
            <label htmlFor={`${id}-week`}>Week starts on</label>
            <select id={`${id}-week`} className="select" value={settings.weekStart} onChange={(e) => setSettings({ weekStart: e.target.value as "Monday" | "Sunday" })}>
              <option>Monday</option>
              <option>Sunday</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor={`${id}-currency`}>Currency</label>
            <select id={`${id}-currency`} className="select" value={settings.currency} onChange={(e) => setSettings({ currency: e.target.value as "AUD" | "NZD" })}>
              <option value="AUD">AUD</option>
              <option value="NZD">NZD</option>
            </select>
          </div>
        </div>
        <div className="d-switch-row">
          <span id={`${id}-digest`} className="lbl">
            Weekly digest
          </span>
          <button type="button" role="switch" className="d-switch" aria-checked={settings.digest} aria-labelledby={`${id}-digest`} onClick={() => setSettings({ digest: !settings.digest })}>
            <span aria-hidden="true" />
          </button>
          <span className="muted">{settings.digest ? "On: a summary every Monday" : "Off"}</span>
        </div>
        <hr className="d-rule" />
        <div className="row">
          <button
            type="button"
            className="btn danger"
            onClick={() => {
              reset();
              setWasReset(true);
            }}
          >
            Reset demo data
          </button>
          <span className="muted" role="status">
            {wasReset ? "Back to the starting projects and clients." : "Puts back the starting projects and clients."}
          </span>
        </div>
      </div>
    </>
  );
}
