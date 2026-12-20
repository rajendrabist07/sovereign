import { renderOgImage } from "@/lib/og-image";

export const alt = "Sovereign: multi-tenant workflow automation with isolated tenants";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpengraphImage() {
  return renderOgImage();
}
