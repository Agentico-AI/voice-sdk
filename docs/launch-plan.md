# Voice SDK launch plan

A plan only. Nothing here has been posted, submitted or changed on Vercel, DNS, npm, X or Hacker News.

- Package: `@agentico-ai/voice-sdk` (MIT), latest `0.1.0-beta.19`
- Repo: https://github.com/Agentico-AI/voice-sdk
- Site: https://voicesdk.dev, live demo at https://voicesdk.dev/demo (later https://demo.voicesdk.dev)
- Credits: Created by Rob Lineker, Director. Built by Agentico (https://agentico.com.au)

## 1. 30-second demo video

Rob drives Launcha (his venture app) by voice. One take if possible, no cuts in the middle of a command, so people can see it's real.

### Shot list

| Time | On screen | Rob says | Caption |
|---|---|---|---|
| 0:00 to 0:03 | Launcha venture page, voice panel open bottom right, "Asleep" | (nothing) | Voice SDK: voice control for any web app |
| 0:03 to 0:07 | Holds V, panel says "Listening", then the brand page opens | "Open the brand page" | Goes where you say |
| 0:07 to 0:11 | Creativity slider moves to Wild, ring highlights it | "Set creativity to wild" | Sets sliders, dropdowns and fields |
| 0:11 to 0:16 | Style field fills in with the words | "Steer it sporty, funky, black and red" | Types into the right field |
| 0:16 to 0:19 | Ring on Generate, it clicks, generation starts | "Click Generate" | Clicks what's on screen |
| 0:19 to 0:23 | Domains section, Add clicked, dialog opens, field fills | "Add domain coffeeshop.com.au" | Opens the dialog and fills it in |
| 0:23 to 0:27 | Panel asks: "Add domain with Domain coffeeshop.com.au?" | "Yes" | Asks before a risky action |
| 0:27 to 0:30 | Domain shows in the list. End card: voicesdk.dev, `npm i @agentico-ai/voice-sdk@beta` | (nothing) | Free and on-device in Local mode. MIT. |

### Recording notes

- Screen: 1920 x 1080 browser window at 100% zoom (or 1440 x 900 at 125% so text reads on a phone). Hide bookmarks, extensions and notifications. Use a demo workspace with no real client data.
- Mic: a headset or USB mic close to the mouth, in a quiet room. No laptop mic, no fan noise.
- Keep the voice panel in shot the whole time so viewers see "Listening", the transcript, the highlight ring and the confirm question.
- Accuracy: record with the `private` preset (MAI-Transcribe, best accuracy). Local mode makes more mistakes on app words, so don't use it for the hero take. Say in the caption or end card that Local mode is the free, on-device option.
- Turn on `feedback: "sounds"` or keep spoken read-backs short so the 30 seconds isn't eaten by talking. The confirm question should still be heard.
- Record a second take with Local mode for the Show HN post, so people can see the honest gap.
- Export 1080p MP4, plus a 1:1 crop for X. Burn in captions (lots of people watch muted).

## 2. Vercel template submission (draft)

- **Name:** Voice SDK Next.js Starter
- **Short description:** Add voice navigation and form filling to a Next.js app. Users say what they want, Voice SDK reads the page, plans the clicks and typing, and asks first before risky actions like delete, pay or send.
- **Use case:** AI, accessibility, productivity. For SaaS dashboards, admin panels and internal tools where people fill in the same forms often or can't use a mouse easily.
- **Framework:** Next.js (App Router)
- **Demo URL:** https://demo.voicesdk.dev
- **Repo:** https://github.com/Agentico-AI/voice-sdk (template folder to be confirmed before submitting)
- **CSS:** whatever the starter uses, no extra libraries needed for Voice SDK
- **Integrations:** AI Gateway (speech to text, speech, planning)

**Env vars:**

| Name | Needed | Notes |
|---|---|---|
| `AI_GATEWAY_API_KEY` | Only off Vercel | On Vercel, the project's OIDC token is used, so no key is needed |
| `VOICE_STT_MODEL`, `VOICE_TTS_MODEL`, `VOICE_TTS_VOICE`, `VOICE_PLAN_MODEL` | No | Override the preset's models |

**Deploy button notes:**

- Button URL: `https://vercel.com/new/clone?repository-url=https://github.com/Agentico-AI/voice-sdk&root-directory=<template folder>&project-name=voice-sdk-starter`
- Don't list `AI_GATEWAY_API_KEY` as a must-have in the button, because Vercel deploys don't need it.
- Tell people the template ships with `auth` stubbed: production refuses voice calls until they pass `voiceRoutes({ auth })`. That's on purpose, so a fresh deploy can't spend their Gateway credit.
- Local mode works with no setup at all, so the deployed template works on first load even before auth is wired up.

## 3. Show HN post

**Title:** Show HN: Voice SDK, voice control for web apps that asks before risky actions

**Body:**

> Hi HN, I'm Rob. I built Voice SDK because I wanted to drive my own app (Launcha, a venture tracker) by voice: "open the brand page, set creativity to wild, click Generate".
>
> It reads the page the way a screen reader does (roles and accessible names, no annotations), plans the clicks and typing from one sentence, and asks first before risky actions. Controls named like delete, pay, send or publish ask for a yes, and you can add your own risky words. Pay and delete confirms can't be switched off. Fields it recognises as password, card or one-time-code fields aren't typed into, and it only uses controls that are visible on screen.
>
> Two ways to run it:
>
> - Local mode: speech to text runs in the browser with Moonshine. No server, no keys, no cost, and audio never leaves the machine. One script tag. The catch: it downloads about 60 MB once, it's English only, and it makes a lot more mistakes on app words than a hosted model.
> - Server mode (Next.js route, AI Gateway): better accuracy and multi-step requests in your own words. The default preset insists on zero data retention for every call. Page text isn't sent to the planner, only a trimmed list of controls.
>
> It's a beta (0.1.0-beta.19). The API may still change before 1.0. It's been tested hardest on one real app (Launcha) and a copy of it in the Playwright tests, so I'd love to hear where it breaks on yours. Known gaps: English only, no Firefox speech in browser mode, and custom widgets without proper ARIA roles aren't seen.
>
> MIT licensed. Demo: https://voicesdk.dev/demo. Code: https://github.com/Agentico-AI/voice-sdk

## 4. X thread

1. I built Voice SDK: voice navigation and form filling for any web app. Say "open the brand page, set creativity to wild and click Generate" and it does it. MIT, beta. [30s video]
2. It reads your page like a screen reader does: buttons, links, sliders, dropdowns, dialogs, from roles and accessible names. No annotations needed.
3. It asks before risky actions. "Add domain with Domain coffeeshop.com.au?" Yes. Pay and delete always ask, and you can't switch that off.
4. It doesn't type into fields it recognises as password, card or one-time-code fields, and only uses controls that are visible on screen. Page text isn't sent to the planner.
5. Local mode: one script tag, speech to text in the browser, no server, no keys, no cost, audio stays on the device. It's less accurate, and it's free.
6. Server mode is one Next.js route with AI Gateway. The default "private" preset insists on zero data retention for every call.
7. Works in React, plain HTML, Vue, Svelte and anything else with a DOM. `npm i @agentico-ai/voice-sdk@beta`
8. Try it: https://voicesdk.dev/demo. Code: https://github.com/Agentico-AI/voice-sdk. Built by Agentico. Tell me where it breaks.

## 5. README hero section (draft)

Paste at the top of README.md later, above the badges.

~~~markdown
# Voice SDK

**Voice navigation and form filling for any web app.** Say what you want. Voice SDK reads the page, does the clicks and typing, and asks first before risky actions like delete, pay or send.

[Live demo](https://voicesdk.dev/demo) · [Docs](https://voicesdk.dev) · [npm](https://www.npmjs.com/package/@agentico-ai/voice-sdk)

```html
<script src="https://unpkg.com/@agentico-ai/voice-sdk@beta/dist/voice.global.js"></script>
<voice-button speech="local"></voice-button>
```

- **No annotations.** Reads roles and accessible names, like a screen reader.
- **Asks first.** Controls named like delete, pay, send or publish ask for a yes, and you can add your own words. Fields it recognises as password, card or one-time-code fields aren't typed into.
- **Free on-device mode.** Local speech runs in the browser: no server, no keys, audio stays on the device.
- **Best accuracy when you want it.** One Next.js route with AI Gateway, zero data retention by default.

Created by Rob Lineker, Director. Built by [Agentico](https://agentico.com.au). MIT licensed.
~~~

## 6. Why developers can trust it

### Tests and CI

- Unit tests with Vitest (`npm test`) cover the page reader, planner, safety rules, presets and server routes.
- Acceptance tests with Playwright (`npm run test:e2e`) run the Launcha script against a copy of Launcha in `apps/demo`.
- `.github/workflows/ci.yml` runs on every pull request and every push to main: `npm ci`, the no-em-dash lint (`npm run lint:dashes`), build, typecheck, unit tests, then a Playwright run in Chromium. A failed run uploads the Playwright report.

### Provenance publishing

This is already set up. `.github/workflows/release.yml` runs on every push to main with `id-token: write` and uses Changesets:

- Merging to main opens or updates a "Version Packages" pull request from pending changesets, and starts CI on it.
- Merging that pull request builds, typechecks, tests, then publishes with `NPM_CONFIG_PROVENANCE: "true"` through npm trusted publishing. No npm token is stored in the repo.
- Every published version links back to the exact commit and workflow run on npm.

Optional: add `"provenance": true` to `publishConfig` in `packages/voice-sdk/package.json` too, so a publish from anywhere else fails rather than going out without provenance.

### Security model

- Asks before risky actions: delete, pay, send, publish and the button that finishes a dialog, with a read-back of what it'll send.
- Pay and delete can't be trusted away, even if the user says "don't ask again".
- Never types into password, card or one-time-code fields.
- Only visible on-screen controls are used. Hidden, `aria-hidden`, `inert` and off-page controls are skipped, and an open modal limits it to that modal.
- Page text isn't sent to the planner, only a trimmed list of controls (names, sections, values, with sensitive fields left out).
- Zero data retention by default: the `private` preset insists on ZDR and no training on every Gateway call.
- No transcripts are stored by the SDK. `record: true` is an opt-in for your own testing, off by default. Nothing enforces preview-only use, so leave it off in production.
- Production refuses server calls unless the app passes `auth`.
- Safety bugs are treated as security bugs: report them privately through GitHub (see SECURITY.md).

### Semver promise for 1.0 (proposed)

Until 1.0, beta releases can change the API, and each change is in the changelog. The proposed policy from 1.0 is semver: no breaking changes in minor or patch releases, deprecations get a warning for at least one minor release first, and safety rules only ever get stricter in a minor release.

## 7. Demo costs and limits

### Recommended caps

- Daily cap: A$5 a day (about US$3.20).
- AI Gateway budget: the same, US$3.20 a day (or about US$100 a month).

### Cost per paid call

| Call | Sums | About |
|---|---|---|
| Transcribe 15 s | 15/3600 h x US$0.10 an hour | US$0.0004 |
| Plan, Claude Haiku 5.5 | at most about 5,000 in (16 KB of controls plus the prompt) x US$0.10/M + 600 out x US$0.50/M | US$0.0008 |
| Spoken reply, 300 characters | 300 x US$15/M | US$0.0045 |

Set `VOICE_DEMO_DAILY_CALLS=600`. Every attempt is one counted call, because retries are off (`maxRetries: 0`). Worst case, if every call were the most expensive one (speech), that's 600 x US$0.0045 = US$2.70 a day, under the US$3.20 cap. A normal command (one transcribe, one plan, a short reply) costs well under a cent.

### Guards already in the code

- 10 commands a minute and 50 a day, per IP and per session. Every paid call either starts a new command or uses up a strictly bounded follow-up: within 20 s of a command, at most 1 transcribe, 3 plan rounds and 2 spoken replies. Anything past that counts as a new command.
- A backstop of 30 paid calls a minute, per IP and per session.
- Admission, counters and expiry run in one atomic Redis script, so it's one round trip per call.
- The session is a signed, server-issued cookie (HttpOnly, SameSite=Strict), so it can't be made up by the client.
- Audio: WAV only, max 15 s (checked from the WAV header and data size) and 512 KB. Planner input max 16 KB. `maxOutputTokens` 600. 10 s timeout. No retries. `useEnv: false`, so the SDK's own env vars can't change these.
- Global daily paid-call cap (`VOICE_DEMO_DAILY_CALLS`).
- When the server refuses with a cap error, the client falls back to Local mode, so the demo keeps working for free.
- BotID check before every paid call. It fails closed: in production, paid mode stays off unless BotID, shared Redis and `VOICE_DEMO_HASH_SALT` are all set.
- No audio or transcripts stored or logged.
- Abuse log of counts and refusals by hashed IP. Optional Slack alerts carry counts only, at most one an hour per refusal type.

### What Rob has to set up

On the Vercel project "voice-sdk-site" (team Agentico):

1. **VOICE_DEMO_DAILY_CALLS:** the default is 0, which means paid mode is off. Set it to `600` to turn paid mode on.
2. **Storage for counters:** in the project's Storage tab, add Upstash Redis from the Vercel Marketplace. That sets `KV_REST_API_URL` and `KV_REST_API_TOKEN` (or set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` by hand). Without it, counters live in memory per server instance, which isn't safe for paid mode, so the code refuses paid calls in production with no shared store.
3. **BotID (needed for paid mode):** set `VOICE_DEMO_BOTID=1` and `NEXT_PUBLIC_VOICE_DEMO_BOTID=1`. No keys needed, and BotID basic is free. If the team is on Pro, you can also turn on Deep Analysis in the project's Firewall > Bot Management.
4. **VOICE_DEMO_HASH_SALT (needed for paid mode):** a random string of at least 16 characters, for example from `openssl rand -hex 32`. It hashes IPs in the abuse log and signs the session cookie.
5. **SLACK_ABUSE_WEBHOOK_URL:** optional. A Slack incoming webhook for refusal alerts (counts only).
6. **AI Gateway:** no key needed on Vercel (it uses OIDC). In the Vercel dashboard, AI Gateway > Budgets, set a budget of US$3.20 a day (or about US$100 a month) with alerts on. Don't create any key.
7. **Redeploy** after setting the env vars, so the new values are picked up.

## 8. DNS for voicesdk.dev and demo.voicesdk.dev

Nothing has been changed. This is what's there now and what to do.

### What's already in place

- Nameservers: `ns1.vercel-dns.com` and `ns2.vercel-dns.com`.
- System-managed records Vercel has already put on the zone:
  - `ALIAS @ -> cname.vercel-dns-016.com.`
  - `ALIAS * -> cname.vercel-dns-016.com.`
  - HTTPS records for `@` and `*`
  - CAA records for `letsencrypt.org`, `sectigo.com` and `pki.goog`

### What to do

No new DNS records are needed.

1. In the "voice-sdk-site" project, go to Settings > Domains.
2. Add `voicesdk.dev`.
3. Optional: add `www.voicesdk.dev` and set it to redirect to `voicesdk.dev`.
4. Add `demo.voicesdk.dev`.
5. Vercel serves them from the existing ALIAS records and issues the certificates. Wait for each domain to show as valid.

The site maps `demo.voicesdk.dev` to `/demo` with a host-based rewrite in `apps/site/next.config.ts`, so no redirect or rewrite is needed in the dashboard.

### If you'd rather have explicit records

Instead of relying on the wildcard, add these (TTL 60):

| Type | Name | Value |
|---|---|---|
| A | @ | 76.76.21.21 |
| CNAME | demo | cname.vercel-dns.com |
