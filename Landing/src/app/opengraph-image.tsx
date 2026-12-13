import { ImageResponse } from "next/og";

export const alt = "APEX — Local-first multi-agent Python framework with checkpoint rollback";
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
          backgroundColor: "#F4F1EA",
          color: "#111111",
          padding: "64px",
          fontFamily: "Georgia, serif",
          border: "8px solid #111111",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderBottom: "2px solid #111111",
            paddingBottom: "20px",
            fontFamily: "sans-serif",
          }}
        >
          <span style={{ fontSize: "26px", fontWeight: 700, letterSpacing: "-0.02em" }}>
            APEX
          </span>
          <span style={{ fontSize: "18px", color: "#525760" }}>
            Python 3.10+ · MIT License
          </span>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "20px",
            maxWidth: "980px",
          }}
        >
          <div
            style={{
              fontSize: "62px",
              fontWeight: 500,
              lineHeight: 1.03,
              letterSpacing: "-0.03em",
            }}
          >
            An agent framework that checks its work and undoes its mistakes.
          </div>
          <div style={{ fontSize: "24px", color: "#33373E", lineHeight: 1.45, fontFamily: "sans-serif" }}>
            Dependency task graphs, local and cloud model routing, and pre-write file checkpoint rollback.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "2px solid #111111",
            paddingTop: "20px",
            fontSize: "20px",
            fontFamily: "sans-serif",
          }}
        >
          <span style={{ color: "#B91C2E", fontWeight: 600 }}>Checkpoint rollback via backups/harness_&lt;ts&gt;/</span>
          <span style={{ color: "#111111" }}>github.com/Qambar-dev-0207/Apex</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
