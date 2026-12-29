import { notFound } from "next/navigation";
import { PARTS, VENTURE } from "@/lib/venture";
import { BrandPage } from "./brand";

export default async function PartPage({ params }: { params: Promise<{ part: string }> }) {
  const { part } = await params;
  const p = PARTS.find((x) => x.slug === part);
  if (!p) notFound();
  if (part === "brand") return <BrandPage />;
  if (part === "mission-brief")
    return (
      <>
        <h2>Mission brief</h2>
        <p className="status">Done · Pitch written · Builds the nose cone</p>
        <section className="card idea" aria-labelledby="idea-h">
          <h3 id="idea-h">The idea</h3>
          <dl>
            <dt>IN MY WORDS</dt>
            <dd>Kites and kitesurf gear for weekend riders on the Gold Coast, sold online first, with pop-up stalls at the beach.</dd>
            <dt>ONE-LINER</dt>
            <dd>{VENTURE.oneLine}</dd>
            <dt>WHO PAYS</dt>
            <dd>Weekend riders and their mates, plus surf clubs buying for members.</dd>
          </dl>
        </section>
      </>
    );
  return (
    <>
      <h2>{p.title}</h2>
      <p className="status">{p.sub}</p>
      <section className="card">
        <h3>{p.title} details</h3>
        <p className="muted">This part of the demo is a placeholder.</p>
      </section>
    </>
  );
}
