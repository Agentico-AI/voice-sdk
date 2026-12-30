import Link from "next/link";
import { CopyText } from "@/components/client";
import { Arrow, GitHubIcon, Package, Play } from "@/components/icons";
import { LiveDemo } from "@/components/live-demo";
import { Markdown } from "@/components/markdown";
import { readmeSections } from "@/lib/content";
import { AGENTICO, GITHUB, NPM } from "@/lib/site";

const INSTALL = "npm i @agentico-ai/voice-sdk@beta";

export default function Home() {
  // The one-step quickstart, straight from the README.
  const quick = readmeSections((t) => t.startsWith("Quickstart: no server"))[0];
  const snippet = quick?.markdown.match(/```html[\s\S]*?```/)?.[0] ?? "";
  return (
    <>
      <section className="hero wrap" aria-labelledby="promise">
        <h1 id="promise">
          Say it, and your web app <span className="hl">does it.</span>
        </h1>
        <p className="lede">
          Voice SDK reads your page like a screen reader does, works out the clicks and typing from one sentence, and asks first before actions like delete, pay or send. Add it with one script tag. MIT licensed, and free to run in the browser.
        </p>
        <div className="actions">
          <span className="install-cmd">
            <span className="prompt" aria-hidden="true">
              $
            </span>
            <code style={{ background: "none", border: 0, padding: 0 }}>{INSTALL}</code>
            <CopyText text={INSTALL} />
          </span>
          <Link className="btn" href="/install">
            Quickstart <Arrow />
          </Link>
          <Link className="btn" href="/demo">
            Try the demo app <Arrow />
          </Link>
        </div>
      </section>

      <section className="live wrap" aria-label="Live demo">
        <LiveDemo />
      </section>

      <section className="band" aria-labelledby="video-h">
        <div className="wrap split">
          <div>
            <h2 id="video-h">Thirty seconds of it driving a real app</h2>
            <p className="lead">Open the brand, set creativity to wild, steer it, generate, then add a domain with a confirm. All by voice, in Launcha.</p>
          </div>
          <div className="video" role="img" aria-label="Demo video placeholder. The video is coming soon.">
            <div>
              <span className="play">
                <Play width={28} height={28} />
              </span>
              <strong>Video coming soon</strong>
              <p className="note">Until then, the demo above is the real thing.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="band" aria-labelledby="how-h">
        <div className="wrap split">
          <div>
            <h2 id="how-h">What happens when someone talks</h2>
            <p className="lead">No annotations needed. It uses the roles and names your page already has for screen readers.</p>
            <div className="links-row">
              <Link className="btn" href="/docs/what-it-does">
                Everything it does <Arrow />
              </Link>
            </div>
          </div>
          <ol className="flow">
            <li>
              <span>
                <strong>It listens</strong>
                <p>In the browser with Moonshine for free, or through your server with zero data retention for the best accuracy.</p>
              </span>
            </li>
            <li>
              <span>
                <strong>It reads the page</strong>
                <p>Links, buttons, fields, dropdowns, sliders and dialogs, from their accessible names. Only what's on screen.</p>
              </span>
            </li>
            <li>
              <span>
                <strong>It plans the steps</strong>
                <p>&quot;Set urgency to today and click Generate quote&quot; becomes two steps. Your own commands run first.</p>
              </span>
            </li>
            <li>
              <span>
                <strong>It asks before risky actions</strong>
                <p>Controls named like delete, pay, send or publish wait for a yes, and you can add your own risky words. Fields it recognises as passwords, card numbers or one-time codes aren't typed into or read.</p>
              </span>
            </li>
            <li>
              <span>
                <strong>It tells you what it did</strong>
                <p>A short read-back, or just a ding in quiet mode.</p>
              </span>
            </li>
          </ol>
        </div>
      </section>

      <section className="band" aria-labelledby="install-h">
        <div className="wrap split">
          <div>
            <h2 id="install-h">One script tag, no server</h2>
            <p className="lead">Works in plain HTML, React, Vue, Svelte, Angular and anything else that renders DOM. Add a Next.js route when you want the best accuracy.</p>
            <div className="links-row">
              <Link className="btn primary" href="/install">
                Install and quickstart <Arrow />
              </Link>
              <Link className="btn" href="/presets">
                Presets and models
              </Link>
            </div>
          </div>
          <Markdown source={snippet} />
        </div>
      </section>

      <section className="band" aria-labelledby="privacy-h">
        <div className="wrap split">
          <div>
            <h2 id="privacy-h">Audio stays where you say</h2>
            <p className="lead">The local preset never sends audio anywhere. The private preset needs zero data retention on every call. Nothing is stored either way.</p>
            <div className="links-row">
              <Link className="btn" href="/security">
                Security and privacy <Arrow />
              </Link>
            </div>
          </div>
          <div className="prose">
            <div className="table-wrap" tabIndex={0} role="region" aria-label="Where audio goes">
              <table>
                <thead>
                  <tr>
                    <th>Preset</th>
                    <th>Listening</th>
                    <th>Audio goes to</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><code>local</code></td>
                    <td>In the browser</td>
                    <td>Nowhere</td>
                  </tr>
                  <tr>
                    <td><code>hybrid</code></td>
                    <td>In the browser</td>
                    <td>Nowhere (text to your server)</td>
                  </tr>
                  <tr>
                    <td><code>private</code></td>
                    <td>MAI-Transcribe-2.5</td>
                    <td>Your server, then AI Gateway with zero retention</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      <section className="band" id="about" aria-labelledby="about-h">
        <div className="wrap">
          <h2 id="about-h">About</h2>
          <div className="about">
            <p className="credit">
              Created by Rob Lineker, Director.
              <br />
              Built by{" "}
              <a href={AGENTICO} rel="noopener">
                Agentico
              </a>
              .
            </p>
            <p className="muted" style={{ margin: 0, maxWidth: "60ch" }}>
              Every change is tested against a copy of Launcha&apos;s screens before it ships. It&apos;s open source under the MIT licence, and it&apos;s in beta, so tell us on GitHub what breaks.
            </p>
          </div>
          <div className="links-row">
            <a className="btn" href={GITHUB} rel="noopener">
              <GitHubIcon /> GitHub
            </a>
            <a className="btn" href={NPM} rel="noopener">
              <Package /> npm
            </a>
            <Link className="btn" href="/changelog">
              Changelog
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
