import Link from "next/link";
import { markSvg } from "@/lib/brand";

export function BrandWordmark({ href = "/dashboard" }: { href?: string }) {
  const src = `data:image/svg+xml;base64,${Buffer.from(markSvg(24)).toString("base64")}`;
  return (
    <Link
      href={href}
      className="flex items-center gap-2.5 rounded-md px-1 py-0.5 text-sm font-semibold tracking-tight text-ink"
    >
      {/* Inline 24px data URI: nothing for next/image to optimise. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} width={24} height={24} alt="" aria-hidden="true" />
      Sovereign
    </Link>
  );
}
