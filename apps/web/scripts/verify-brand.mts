import { readFileSync } from "node:fs";
import { OG_PROOFS, OG_ROWS } from "../lib/og-proofs";
import { MARK_CELL, MARK_DIM, MARK_LIT, MARK_TILE, MARK_VIEWBOX, markCells, markSvg } from "../lib/brand";

let fails = 0;
function check(name: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
  if (!ok) fails++;
}
const countOf = (s: string, x: string) => s.split(x).length - 1;

const c = markCells();
const seven = c.length === 7;
const lit = c.filter((k) => k.lit);
const dim = c.filter((k) => !k.lit);
const svg = markSvg();

check("the mark has seven cells", seven);
check("all seven cells are 4 units tall", MARK_CELL === 4 && countOf(svg, 'height="4"') === 7);
check("the lit row is one cell", lit.length === 1);
check("the lit cell spans the table", lit[0]?.x === 6 && lit[0]?.y === 14 && lit[0]?.width === 20);
check("six dim cells are 4 units wide", dim.length === 6 && dim.every((k) => k.width === 4) && [...new Set(dim.map((k) => k.x))].join() === "6,14,22");
check("dim cells sit on rows 6 and 22", [...new Set(dim.map((k) => k.y))].join() === "6,22");
check("cells land on whole pixels at 16px", seven && c.every((k) => [k.x, k.y, k.width].every((v) => Number.isInteger(v / 2))));
check("colours are pinned", MARK_TILE === "#1d2331" && MARK_LIT === "#7c93ff" && MARK_DIM === "#5d687d");
check("svg is a complete element", svg.startsWith("<svg") && svg.endsWith("</svg>"));
check("svg has the 32 unit viewBox", MARK_VIEWBOX === 32 && svg.includes('viewBox="0 0 32 32"'));
check("svg has one tile and seven cells", countOf(svg, "<rect") === 8);
check("svg tile covers the viewBox", svg.includes('<rect x="0" y="0" width="32" height="32" rx="8" fill="#1d2331"/>'));
check("svg has one lit fill", countOf(svg, 'fill="#7c93ff"') === 1);
check("svg has six dim fills", countOf(svg, 'fill="#5d687d"') === 6);
check("each cell is drawn as described", seven && c.every((k) => svg.includes(`<rect x="${k.x}" y="${k.y}" width="${k.width}" height="4" rx="1" fill="${k.lit ? "#7c93ff" : "#5d687d"}"/>`)));
check("svg has no gradient and no transform", svg.length > 0 && !svg.includes("Gradient") && !svg.includes("transform"));
check("svg has no external reference", countOf(svg, "http") === 1);
check("svg has no script", svg.length > 0 && !svg.includes("<script"));
check("svg default size is 32", svg.includes('width="32" height="32" viewBox'));
check("svg takes a size", markSvg(24).includes('width="24" height="24" viewBox'));

const ogSrc = readFileSync(new URL("../lib/og-image.tsx", import.meta.url), "utf8");
const scriptNames = ["../package.json", "../../../packages/db/package.json"].flatMap((f) => Object.keys(JSON.parse(readFileSync(new URL(f, import.meta.url), "utf8")).scripts));
const found = (n: string) => scriptNames.includes(n);
check("social image names four proof scripts", OG_PROOFS.length === 4);
check("every named proof script exists", OG_PROOFS.length === 4 && OG_PROOFS.every(found));
check("social image draws the proofs", ogSrc.includes("OG_PROOFS.join("));
check("exactly one tenant row is returned", OG_ROWS.length === 3 && OG_ROWS.filter((r) => r.returned).length === 1);
check("social image draws the tenant rows", ogSrc.includes("OG_ROWS.map("));
check("social image has no placeholder cards", ogSrc.includes("OG_ROWS") && !ogSrc.includes("tenantCard"));

check("social image never passes a none value to the renderer", ogSrc.length > 0 && !ogSrc.includes(': "none"'));

if (fails > 0) {
  console.log(`${fails} check(s) failed`);
  process.exit(1);
}
console.log("All checks passed.");
