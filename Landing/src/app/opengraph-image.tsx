import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "APEX — Local-first Python agent framework with snapshot rollback";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#0A0B0D",
          color: "#EEF0F5",
          padding: "64px",
          border: "1px solid rgba(238,240,245,0.12)",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <div
              style={{
                width: "36px",
                height: "36px",
                borderRadius: "8px",
                backgroundColor: "#171A20",
                border: "1px solid rgba(238,240,245,0.16)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#FF5A26",
                fontSize: "20px",
                fontWeight: 600,
              }}
            >
              A
            </div>
            <span style={{ fontSize: "24px", fontWeight: 600, letterSpacing: "-0.02em" }}>
              APEX Agent Framework
            </span>
          </div>
          <span
            style={{
              fontSize: "18px",
              color: "#848D9C",
              fontFamily: "monospace",
            }}
          >
            Python 3.10+ · MIT
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "960px" }}>
          <div style={{ fontSize: "56px", fontWeight: 500, lineHeight: 1.08, letterSpacing: "-0.03em" }}>
            A local-first agent framework that rolls back its own mistakes
          </div>
          <div style={{ fontSize: "24px", color: "#A8B0BE", lineHeight: 1.4 }}>
            Task DAG orchestration, guarded file edits, AST compression, and SHA-256 snapshot recovery.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            paddingTop: "24px",
            borderTop: "1px solid rgba(238,240,245,0.1)",
            fontFamily: "monospace",
            fontSize: "18px",
            color: "#A8B0BE",
          }}
        >
          <span>$ git clone https://github.com/Qambar-dev-0207/Apex.git &amp;&amp; python main.py --tui</span>
          <span style={{ color: "#FF5A26" }}>apex-livid-six.vercel.app</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
