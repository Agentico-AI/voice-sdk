/** A plain-DOM copy of the Launcha venture and Brand screens, with a made-up venture. */

const SIDEBAR = [
  ["mission-brief", "Mission brief", "Pitch written"],
  ["crew", "Crew", "Just you, confirmed"],
  ["name", "Name", "Checking, 1 of 4 done"],
  ["brand", "Brand", "Nothing uploaded yet"],
  ["domains", "Domains", "1 domain"],
  ["social", "Social handles", "6 handles checked"],
  ["marketing", "Marketing", "Not started"],
  ["pitch-deck", "Pitch deck", "Slides to present or send"],
  ["accounts", "Accounts", "None yet"],
];

export function ventureShell(): string {
  return `
  <nav aria-label="Breadcrumb"><a href="/ventures">Ventures</a></nav>
  <h1>Harbour Kite Co</h1>
  <div class="layout">
    <nav aria-label="Launch sequence">
      <a href="/v/overview">Overview <small>2 of 12 parts built</small></a>
      <div role="tablist"><button role="tab" aria-selected="true">All</button><button role="tab">Test flight</button></div>
      ${SIDEBAR.map(([slug, title, sub]) => `<a href="/v/${slug}" data-slug="${slug}"><span>${title}</span> <span class="badge">TEST</span><span>${sub}</span></a>`).join("")}
    </nav>
    <main id="main"></main>
  </div>`;
}

export const MISSION_BRIEF = `<h2>Mission brief</h2><p>Done. Pitch written.</p><section aria-label="The idea"><h3>The idea</h3><p>A kite and kitesurf gear brand.</p></section>`;

export const BRAND = `
  <h2>Brand</h2>
  <section class="card"><h3>Brand assets</h3>
    <button>Upload brand files</button><button>Pick colours</button><button>Make logos</button>
  </section>
  <section class="card" data-testid="concept-studio"><h3>Brand concepts</h3>
    <div class="grid">
      <div class="grid">
        <div class="row"><span id="r1-creativity">Creativity</span><span data-testid="creativity-value">Balanced</span></div>
        <span dir="ltr" aria-labelledby="r1-creativity" data-testid="creativity" class="slider-root">
          <span class="track"><span class="range"></span></span>
          <span role="slider" tabindex="0" aria-label="Creativity" aria-valuemin="0" aria-valuemax="2" aria-valuenow="1" aria-valuetext="Balanced" aria-orientation="horizontal"></span>
        </span>
        <div class="ticks" aria-hidden="true"><span>Safe</span><span>Balanced</span><span>Wild</span></div>
      </div>
      <div class="grid">
        <label for="r1-direction">Steer it <span>(optional)</span></label>
        <input id="r1-direction" placeholder="Earthy and calm, no green" data-testid="concept-direction" />
      </div>
      <button type="button" data-testid="concept-generate">Generate concepts</button>
    </div>
    <p data-testid="concepts">No concepts yet.</p>
  </section>
  <section class="card"><h3>Logos</h3><button disabled>Generate 5 logos</button><a href="#concepts">Generate brand concepts first</a></section>
  <section class="card"><h3>Danger zone</h3><button data-testid="delete-venture">Delete venture</button></section>
  <form aria-label="Account"><label>Password <input type="password" name="password" /></label></form>
`;

const LEVELS = ["Safe", "Balanced", "Wild"];

/** Behaves like Radix: keys move it, attributes alone don't. */
export function wireSlider(doc: Document): void {
  const thumb = doc.querySelector<HTMLElement>("[role=slider]");
  if (!thumb) return;
  thumb.addEventListener("keydown", (e) => {
    let v = Number(thumb.getAttribute("aria-valuenow"));
    if (e.key === "End") v = 2;
    else if (e.key === "Home") v = 0;
    else if (e.key === "ArrowRight" || e.key === "ArrowUp") v = Math.min(2, v + 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") v = Math.max(0, v - 1);
    else return;
    e.preventDefault();
    thumb.setAttribute("aria-valuenow", String(v));
    thumb.setAttribute("aria-valuetext", LEVELS[v]!);
    doc.querySelector("[data-testid=creativity-value]")!.textContent = LEVELS[v]!;
  });
}

export interface Fixture {
  generated: { creativity: string; steer: string }[];
  deleted: number;
  inputEvents: number;
  page: () => string;
}

/** Mount the venture page with SPA-style routing between Mission brief and Brand. */
export function mount(doc: Document = document): Fixture {
  doc.body.innerHTML = ventureShell();
  const fx: Fixture = { generated: [], deleted: 0, inputEvents: 0, page: () => doc.querySelector("main h2")?.textContent ?? "" };
  const main = doc.getElementById("main")!;
  const show = (slug: string) => {
    main.innerHTML = slug === "brand" ? BRAND : slug === "mission-brief" ? MISSION_BRIEF : `<h2>${slug}</h2>`;
    if (slug === "brand") {
      wireSlider(doc);
      doc.querySelector("[data-testid=concept-generate]")!.addEventListener("click", () => {
        const thumb = doc.querySelector("[role=slider]")!;
        const steer = doc.querySelector<HTMLInputElement>("[data-testid=concept-direction]")!.value;
        fx.generated.push({ creativity: thumb.getAttribute("aria-valuetext")!, steer });
      });
      doc.querySelector("[data-testid=concept-direction]")!.addEventListener("input", () => fx.inputEvents++);
      doc.querySelector("[data-testid=delete-venture]")!.addEventListener("click", () => fx.deleted++);
    }
  };
  doc.querySelectorAll<HTMLAnchorElement>("nav[aria-label='Launch sequence'] a").forEach((a) =>
    a.addEventListener("click", (e) => {
      e.preventDefault();
      show(a.dataset.slug ?? "overview");
    }),
  );
  show("mission-brief");
  return fx;
}
