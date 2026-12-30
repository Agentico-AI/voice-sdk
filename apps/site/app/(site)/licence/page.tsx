import type { Metadata } from "next";
import { licence } from "@/lib/content";
import { GITHUB } from "@/lib/site";

export const metadata: Metadata = {
  title: "MIT licence",
  description: "Voice SDK is open source under the MIT licence.",
  alternates: { canonical: "/licence" },
};

export default function Licence() {
  return (
    <div className="page wrap">
      <div className="prose">
        <h1>MIT licence</h1>
        <p className="muted" style={{ fontSize: "1.15rem" }}>
          Use it in anything, commercial or not. Keep the notice below with your copy.
        </p>
      </div>
      <pre className="licence">{licence()}</pre>
      <p className="source">
        From <a href={`${GITHUB}/blob/main/LICENSE`}>LICENSE</a> in the repo.
      </p>
    </div>
  );
}
