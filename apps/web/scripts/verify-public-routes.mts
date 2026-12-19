import { NextRequest } from "next/server";
import { createRouteMatcher } from "@clerk/nextjs/server";
import { PUBLIC_ROUTE_PATTERNS } from "../lib/public-routes";

const isPublic = createRouteMatcher(PUBLIC_ROUTE_PATTERNS);
const req = (path: string) => new NextRequest(`https://app.test${path}`);

const PUBLIC = [
  "/", "/sign-in", "/sign-in/factor-one", "/sign-up", "/api/inngest",
  "/robots.txt", "/sitemap.xml", "/opengraph-image", "/twitter-image",
  "/icon", "/apple-icon"
];
const PRIVATE = [
  "/dashboard", "/workflows", "/runs/abc", "/approvals", "/audit",
  "/api/trpc/run.start"
];

let fails = 0;
function check(name: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
  if (!ok) fails++;
}

for (const p of PUBLIC) check(`${p} is public`, isPublic(req(p)) === true);
for (const p of PRIVATE) check(`${p} is NOT public`, isPublic(req(p)) === false);

if (fails > 0) {
  console.log(`${fails} check(s) failed`);
  process.exit(1);
}
console.log("All checks passed.");
