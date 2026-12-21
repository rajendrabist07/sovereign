import { readFileSync } from "node:fs";
import path from "node:path";
import { LIVE_CLAIMS, NEXT_ITEMS } from "../lib/landing";

let fails = 0;
function check(name: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
  if (!ok) fails++;
}

const root = path.resolve(process.cwd(), "../..");
function scriptsOf(pkg: string): Record<string, string> {
  const json = JSON.parse(readFileSync(path.join(root, pkg, "package.json"), "utf8"));
  return json.scripts ?? {};
}
const scripts = { "apps/web": scriptsOf("apps/web"), "packages/db": scriptsOf("packages/db") };
const allProofs = LIVE_CLAIMS.flatMap((c) => c.proofs);

check("both package.json files were read (guards the proof check below)",
  Object.keys(scripts["apps/web"]).length > 10 && "verify-permissions" in scripts["packages/db"]);
check("at least 6 claims", LIVE_CLAIMS.length >= 6);
check("every claim has a title and a body", LIVE_CLAIMS.every((c) => c.title.trim() !== "" && c.body.trim() !== ""));
check("titles are unique", new Set(LIVE_CLAIMS.map((c) => c.title)).size === LIVE_CLAIMS.length);
check("every claim names at least one proof script", LIVE_CLAIMS.every((c) => c.proofs.length >= 1));
check("at least 8 proof scripts are named in total", allProofs.length >= 8);
check("every proof script exists in its package.json", allProofs.every((p) => p.script in scripts[p.pkg]));
check("every proof script name starts with verify-", allProofs.every((p) => p.script.startsWith("verify-")));
check("no claim mentions Owner or Viewer (they are not assignable roles)",
  LIVE_CLAIMS.every((c) => !/\b(owner|viewer)\b/i.test(c.title + " " + c.body)));
check("every claim body is at most 200 characters", LIVE_CLAIMS.every((c) => c.body.length <= 200));
check("at least 2 next items", NEXT_ITEMS.length >= 2);
check("next items are non-empty and unique",
  NEXT_ITEMS.every((n) => n.trim() !== "") && new Set(NEXT_ITEMS).size === NEXT_ITEMS.length);

if (fails > 0) {
  console.log(`${fails} check(s) failed`);
  process.exit(1);
}
console.log("All checks passed.");
