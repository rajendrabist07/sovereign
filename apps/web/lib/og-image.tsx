import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { OG_HEIGHT, OG_WIDTH, SAFE_X, SAFE_Y, fitTitleSize } from "@/lib/og";
import { SITE_NAME } from "@/lib/metadata";

export const OG_ALT = "Sovereign: multi-tenant workflow automation with isolated tenants";
export const OG_DEFAULT_TITLE = "Workflow automation where every tenant stays isolated.";
export const OG_DEFAULT_SUBTITLE =
  "Row-level security, roles, approvals and an append-only audit log.";

const C = {
  paper: "#0e1116",
  surface: "#151a21",
  ink: "#e7eaf0",
  muted: "#98a1b0",
  line: "#262c36",
  brand: "#7c93ff",
  done: "#4cc38a",
  running: "#e0a93b"
};

const FONT_DIR = path.join(process.cwd(), "assets", "fonts");
let fontsPromise: Promise<[Buffer, Buffer]> | undefined;
function loadFonts() {
  fontsPromise ??= Promise.all([
    readFile(path.join(FONT_DIR, "ibm-plex-sans-latin-500-normal.woff")),
    readFile(path.join(FONT_DIR, "ibm-plex-sans-latin-600-normal.woff"))
  ]);
  return fontsPromise;
}

function tenantCard(label: string, color: string) {
  return (
    <div
      key={label}
      style={{
        display: "flex",
        flexDirection: "column",
        flex: 1,
        padding: 20,
        borderRadius: 16,
        border: "1px solid rgba(124,147,255,0.30)",
        background: C.surface,
        boxShadow: "0 10px 30px rgba(0,0,0,0.35)"
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center" }}>
          <div
            style={{ display: "flex", width: 14, height: 14, borderRadius: 7, background: color, marginRight: 12 }}
          />
          <div style={{ display: "flex", fontSize: 22, fontWeight: 600, color: C.ink }}>{label}</div>
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 15,
            fontWeight: 500,
            color: C.brand,
            padding: "3px 10px",
            borderRadius: 999,
            border: "1px solid rgba(124,147,255,0.40)"
          }}
        >
          RLS
        </div>
      </div>
      <div style={{ display: "flex", width: "78%", height: 8, borderRadius: 4, background: C.line, marginTop: 18 }} />
      <div style={{ display: "flex", width: "52%", height: 8, borderRadius: 4, background: C.line, marginTop: 10 }} />
    </div>
  );
}

export async function renderOgImage(props: { title?: string; subtitle?: string } = {}) {
  const title = props.title ?? OG_DEFAULT_TITLE;
  const subtitle = props.subtitle ?? OG_DEFAULT_SUBTITLE;
  const fit = fitTitleSize(title);
  const [f500, f600] = await loadFonts();

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          position: "relative",
          width: "100%",
          height: "100%",
          background: C.paper,
          fontFamily: "IBM Plex Sans",
          color: C.ink
        }}
      >
        <div
          style={{
            display: "flex",
            position: "absolute",
            top: -240,
            right: -180,
            width: 800,
            height: 800,
            borderRadius: 400,
            backgroundImage: "radial-gradient(circle, rgba(124,147,255,0.30) 0%, rgba(124,147,255,0) 68%)"
          }}
        />
        <div
          style={{
            display: "flex",
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 4,
            backgroundImage: "linear-gradient(90deg, #7c93ff 0%, rgba(124,147,255,0) 100%)"
          }}
        />
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: "100%",
            height: "100%",
            padding: `${SAFE_Y}px ${SAFE_X}px`
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center" }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  backgroundImage: "linear-gradient(135deg, #7c93ff 0%, #4a63d9 100%)"
                }}
              >
                <div
                  style={{ display: "flex", width: 16, height: 16, borderRadius: 4, background: C.paper, transform: "rotate(45deg)" }}
                />
              </div>
              <div style={{ display: "flex", fontSize: 34, fontWeight: 600, marginLeft: 14 }}>{SITE_NAME}</div>
              <div style={{ display: "flex", fontSize: 22, fontWeight: 500, color: C.muted, marginLeft: 20 }}>
                by Rajendra Bist
              </div>
            </div>
            <div
              style={{
                display: "flex",
                fontSize: 20,
                fontWeight: 500,
                color: C.muted,
                padding: "8px 16px",
                borderRadius: 999,
                border: `1px solid ${C.line}`
              }}
            >
              Postgres RLS · RBAC · Audit log
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column" }}>
            <div
              style={{
                display: "flex",
                fontSize: fit.size,
                fontWeight: 600,
                lineHeight: 1.08,
                letterSpacing: "-0.02em"
              }}
            >
              {title}
            </div>
            <div style={{ display: "flex", fontSize: 28, fontWeight: 500, color: C.muted, marginTop: 24 }}>
              {subtitle}
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between" }}>
            {[
              ["Tenant A", C.brand],
              ["Tenant B", C.done],
              ["Tenant C", C.running]
            ].map(([label, color], i) => (
              <div key={label} style={{ display: "flex", flex: 1, marginLeft: i === 0 ? 0 : 24 }}>
                {tenantCard(label!, color!)}
              </div>
            ))}
          </div>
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
