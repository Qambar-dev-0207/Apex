/**
 * Server-rendered inline Film Slate shell (< 5KB) so the overlay paints at First Paint
 * with zero CLS before client JS/3D bundles hydrate. Removed seamlessly on FilmSlateLoader mount.
 */
export default function FilmSlateBootSSR() {
  return (
    <div id="apex-ssr-boot" aria-hidden="true">
      <style
        dangerouslySetInnerHTML={{
          __html: `
#apex-ssr-boot{position:fixed;inset:0;z-index:88;background:#F4F1EA;background-image:linear-gradient(to right,rgba(17,17,17,0.045) 1px,transparent 1px),linear-gradient(to bottom,rgba(17,17,17,0.045) 1px,transparent 1px);background-size:24px 24px;color:#111111;display:flex;align-items:center;justify-content:center;pointer-events:auto;}
#apex-ssr-boot .ssr-frame{position:fixed;inset:0;margin:max(24px,env(safe-area-inset-top)) max(24px,env(safe-area-inset-right)) max(24px,env(safe-area-inset-bottom)) max(24px,env(safe-area-inset-left));border:1px solid rgba(17,17,17,0.22);pointer-events:none;}
#apex-ssr-boot .ssr-c{position:absolute;width:14px;height:14px;}
#apex-ssr-boot .tl{top:0;left:0;border-top:2px solid #111111;border-left:2px solid #111111;}
#apex-ssr-boot .tr{top:0;right:0;border-top:2px solid #111111;border-right:2px solid #111111;}
#apex-ssr-boot .bl{bottom:0;left:0;border-bottom:2px solid #111111;border-left:2px solid #111111;}
#apex-ssr-boot .br{bottom:0;right:0;border-bottom:2px solid #111111;border-right:2px solid #111111;}
#apex-ssr-boot .ssr-wrap{width:min(90vw,440px);display:flex;flex-direction:column;align-items:center;gap:12px;}
#apex-ssr-boot .ssr-arm{transform-box:view-box;transform-origin:54px 94px;transform:rotate(-20deg);}
@media (prefers-reduced-motion:reduce){#apex-ssr-boot .ssr-arm{transform:rotate(0deg);}}
          `.trim(),
        }}
      />
      <div className="ssr-frame">
        <span className="ssr-c tl" />
        <span className="ssr-c tr" />
        <span className="ssr-c bl" />
        <span className="ssr-c br" />
      </div>
      <div className="ssr-wrap">
        <svg viewBox="0 0 420 285" width="420" height="285" style={{ width: "100%", height: "auto", overflow: "visible" }} fill="none">
          <g className="ssr-arm">
            <rect x="50" y="56" width="316" height="32" fill="#F4F1EA" stroke="#111111" strokeWidth="2" />
            <path d="M78 56 L94 88 L120 88 L104 56 Z M142 56 L158 88 L184 88 L168 56 Z M206 56 L222 88 L248 88 L232 56 Z M270 56 L286 88 L312 88 L296 56 Z M334 56 L350 88 L366 88 L366 56 Z" fill="#111111" />
            <circle cx="58" cy="84" r="3" fill="#B91C2E" />
          </g>
          <rect x="54" y="96" width="316" height="172" fill="#111111" />
          <rect x="50" y="92" width="316" height="172" fill="#F4F1EA" stroke="#111111" strokeWidth="2" />
          <rect x="50" y="92" width="316" height="26" fill="#EAE5DA" stroke="#111111" strokeWidth="1.5" />
          <path d="M88 92 L72 118 L98 118 L114 92 Z M152 92 L136 118 L162 118 L178 92 Z M216 92 L200 118 L226 118 L242 92 Z M280 92 L264 118 L290 118 L306 92 Z" fill="#111111" />
          <line x1="62" y1="184" x2="354" y2="184" stroke="#111111" strokeWidth="1.2" />
          <line x1="146" y1="184" x2="146" y2="254" stroke="#111111" strokeWidth="1.2" />
          <line x1="274" y1="184" x2="274" y2="254" stroke="#111111" strokeWidth="1.2" />
          <text x="66" y="136" fill="#525760" fontSize="10" fontFamily="monospace">PROD</text>
          <text x="66" y="199" fill="#525760" fontSize="10" fontFamily="monospace">REEL</text>
          <text x="158" y="199" fill="#525760" fontSize="10" fontFamily="monospace">SCENE</text>
          <text x="286" y="199" fill="#525760" fontSize="10" fontFamily="monospace">TAKE</text>
        </svg>
        <div style={{ width: "316px", maxWidth: "78%", display: "flex", alignItems: "center", gap: "12px", fontFamily: "monospace", fontSize: "13px" }}>
          <div style={{ flex: 1, height: "2px", background: "rgba(17,17,17,0.18)" }} />
          <span>000</span>
        </div>
      </div>
    </div>
  );
}
