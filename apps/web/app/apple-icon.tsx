import { ImageResponse } from "next/og";
import { MARK_TILE, markSvg } from "@/lib/brand";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  const src = `data:image/svg+xml;base64,${Buffer.from(markSvg(140)).toString("base64")}`;
  const mark = <img src={src} width={140} height={140} alt="" />;
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: "100%",
          height: "100%",
          background: MARK_TILE
        }}
      >
        {mark}
      </div>
    ),
    { ...size }
  );
}
