import Link from "next/link";

export default function NotFound() {
  return (
    <main id="main" className="page wrap">
      <div className="prose">
        <h1>Nothing here</h1>
        <p className="muted">That page doesn&apos;t exist, or it moved when the docs were rebuilt.</p>
        <p>
          <Link href="/">Go to the home page</Link> or <Link href="/docs">browse the docs</Link>.
        </p>
      </div>
    </main>
  );
}
