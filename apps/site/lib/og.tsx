import { ImageResponse } from "next/og";

export const OG_SIZE = { width: 1200, height: 630 };

/** The shared Open Graph card: warm ink, the signal orange and the waveform mark. */
export function ogCard(title: string, kicker = "voicesdk.dev") {
  const bars = [18, 34, 62, 40, 88, 54, 30, 70, 46, 22, 58, 80, 36, 20];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#0d0e0b", color: "#efede5", padding: "72px 80px", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 34, fontWeight: 800, letterSpacing: -1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {[8, 20, 34, 22, 12].map((h, i) => (
              <div key={i} style={{ width: 7, height: h, borderRadius: 4, background: "#ff7a4d" }} />
            ))}
          </div>
          Voice SDK
        </div>
        <div style={{ display: "flex", fontSize: title.length > 40 ? 64 : 84, fontWeight: 800, lineHeight: 1.02, letterSpacing: -3, maxWidth: 1000 }}>{title}</div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
          <div style={{ display: "flex", fontSize: 28, color: "#a9a698" }}>{kicker}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, height: 90 }}>
            {bars.map((h, i) => (
              <div key={i} style={{ width: 9, height: h, borderRadius: 5, background: i % 3 === 0 ? "#ff7a4d" : "#3b3c33" }} />
            ))}
          </div>
        </div>
      </div>
    ),
    OG_SIZE,
  );
}
