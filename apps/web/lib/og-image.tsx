import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { OG_HEIGHT, OG_WIDTH, SAFE_X, SAFE_Y, fitTitleSize } from "@/lib/og";
import { SITE_NAME } from "@/lib/metadata";
import { markSvg } from "@/lib/brand";
import { OG_PROOFS, OG_ROWS } from "@/lib/og-proofs";

export const OG_ALT = "Sovereign: multi-tenant workflow automation with isolated tenants";
export const OG_DEFAULT_TITLE = "Workflow automation where every tenant stays isolated.";
export const OG_DEFAULT_SUBTITLE =
  "Row-level security, roles, approvals and an append-only audit log.";

const FONT_DIR = path.join(process.cwd(), "assets", "fonts");
let fontsPromise: Promise<[Buffer, Buffer]> | undefined;
function loadFonts() {
  fontsPromise ??= Promise.all([
    readFile(path.join(FONT_DIR, "ibm-plex-sans-latin-500-normal.woff")),
    readFile(path.join(FONT_DIR, "ibm-plex-sans-latin-600-normal.woff"))
  ]);
  return fontsPromise;
}

export async function renderOgImage(props: { title?: string; subtitle?: string } = {}) {
  const title = props.title ?? OG_DEFAULT_TITLE;
  const subtitle = props.subtitle ?? OG_DEFAULT_SUBTITLE;
  const fit = fitTitleSize(title);
  const markSrc = "data:image/svg+xml;base64," + Buffer.from(markSvg(48)).toString("base64");
  const [f500, f600] = await loadFonts();
  const columns = Array.from({ length: 14 }, (_, i) => (i + 1) * 80);

  return new ImageResponse(
    (
      <div style={{ display: "flex", position: "relative", width: "100%", height: "100%", background: "#0b0e13", color: "#e7eaf0", fontFamily: "IBM Plex Sans" }}>
        {columns.map((x) => (
          <div key={x} style={{ display: "flex", position: "absolute", left: x, top: 0, width: 1, height: 630, background: "rgba(124,147,255,0.07)" }} />
        ))}
        <div style={{ display: "flex", position: "absolute", left: 0, top: 0, width: 1200, height: 630, backgroundImage: "radial-gradient(circle at 50% 72%, rgba(124,147,255,0.16) 0%, rgba(124,147,255,0) 50%)" }} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", height: "100%", padding: SAFE_Y + "px " + SAFE_X + "px" }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={markSrc} width={48} height={48} alt="" />
            <div style={{ display: "flex", fontSize: 34, fontWeight: 600, marginLeft: 16 }}>{SITE_NAME}</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: fit.size, fontWeight: 600, lineHeight: 1.08, letterSpacing: "-0.02em" }}>{title}</div>
            <div style={{ display: "flex", fontSize: 26, fontWeight: 500, color: "#98a1b0", marginTop: 16 }}>{subtitle}</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {OG_ROWS.map((r) => (
              <div key={r.tenant} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", height: 40, padding: "0 16px", fontSize: 20, fontWeight: 500, color: r.returned ? "#e7eaf0" : "#7a8496", background: r.returned ? "rgba(124,147,255,0.16)" : "rgba(11,14,19,0)", border: r.returned ? "1px solid #7c93ff" : "1px solid #262c36", ...(r.returned ? { boxShadow: "0 0 28px rgba(124,147,255,0.35)" } : {}) }}>
                <div style={{ display: "flex" }}>{r.tenant}</div>
                <div style={{ display: "flex" }}>{r.returned ? "returned" : "filtered by RLS"}</div>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", fontSize: 20, fontWeight: 500, color: "#98a1b0" }}>{OG_PROOFS.join("  ·  ")}</div>
        </div>
      </div>
    ),
    {
      width: OG_WIDTH,
      height: OG_HEIGHT,
      fonts: [
        { name: "IBM Plex Sans", data: f500, weight: 500 as const, style: "normal" as const },
        { name: "IBM Plex Sans", data: f600, weight: 600 as const, style: "normal" as const }
      ]
    }
  );
}
