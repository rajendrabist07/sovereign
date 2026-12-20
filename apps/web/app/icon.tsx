import { ImageResponse } from "next/og";
import { markSvg } from "@/lib/brand";

export const size = { width: 32, height: 32 };
export const contentType = "image/png";

export default function Icon() {
  const src = `data:image/svg+xml;base64,${Buffer.from(markSvg(32)).toString("base64")}`;
  const mark = <img src={src} width={32} height={32} alt="" />;
  return new ImageResponse(mark, { ...size });
}
