import {
  MARK_CELL, MARK_FROM, MARK_GAP, MARK_INK, MARK_TO, MARK_VIEWBOX,
  markCellPx, markCells, markExtent, markGapPx, markSvg
} from "../lib/brand";

let fails = 0;
function check(name: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
  if (!ok) fails++;
}
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;

const c = markCells();
check("the mark has four cells", c.length === 4);
check("all cells have the same size", c.every((k) => k.size === MARK_CELL));

let separate = true;
for (let i = 0; i < c.length; i++) {
  for (let j = i + 1; j < c.length; j++) {
    const a = c[i]!;
    const b = c[j]!;
    const apartX = a.x + a.size <= b.x || b.x + b.size <= a.x;
    const apartY = a.y + a.size <= b.y || b.y + b.size <= a.y;
    if (!apartX && !apartY) separate = false;
  }
}
check("no two cells overlap", separate);

const gapH = (c[1]?.x ?? NaN) - ((c[0]?.x ?? NaN) + (c[0]?.size ?? NaN));
const gapV = (c[2]?.y ?? NaN) - ((c[0]?.y ?? NaN) + (c[0]?.size ?? NaN));
check("horizontal gap between cells equals MARK_GAP", near(gapH, MARK_GAP));
check("vertical gap between cells equals MARK_GAP", near(gapV, MARK_GAP));

const cx = c.reduce((s, k) => s + k.x + k.size / 2, 0) / c.length;
const cy = c.reduce((s, k) => s + k.y + k.size / 2, 0) / c.length;
check("the mark is centred on the viewBox", near(cx, MARK_VIEWBOX / 2) && near(cy, MARK_VIEWBOX / 2));

const ext = markExtent();
check("rotated mark keeps at least 3 units of padding", ext.min >= 3 && ext.max <= MARK_VIEWBOX - 3);
check("gap is at least 1px at 16px", markGapPx(16) >= 1);
check("cell is at least 3px at 16px", markCellPx(16) >= 3);
check("gap scales linearly with size", near(markGapPx(32), 2 * markGapPx(16)));

const hex = /^#[0-9a-f]{6}$/i;
check("brand colours are valid hex", [MARK_FROM, MARK_TO, MARK_INK].every((v) => hex.test(v)));

check("extent min is pinned (catches a wrong rotation or a broken min)", Math.abs(ext.min - 3.979184719828692) < 1e-6);
check("extent max is pinned (catches a wrong rotation or a broken max)", Math.abs(ext.max - 28.020815280171306) < 1e-6);
const svg = markSvg();
const countOf = (s: string, x: string) => s.split(x).length - 1;
check("svg is a complete element", svg.startsWith("<svg") && svg.endsWith("</svg>"));
check("svg has the 32 unit viewBox", svg.includes('viewBox="0 0 32 32"'));
check("svg has one tile and four cells (5 rects)", countOf(svg, "<rect") === 5);
check("svg tile covers the whole viewBox", svg.includes('<rect x="0" y="0" width="32" height="32"'));
check("svg rotates the cell group about the centre", svg.includes('rotate(45 16 16)'));
check("svg tile is drawn before the rotated group", svg.indexOf("<rect") < svg.indexOf("<g"));
check("svg uses both brand gradient colours", svg.includes(MARK_FROM) && svg.includes(MARK_TO));
check("svg cells use the ink colour", countOf(svg, `fill="${MARK_INK}"`) === 4);
check("svg cells match markCells", markCells().every((k) => svg.includes(`x="${k.x}" y="${k.y}" width="${k.size}"`)));
check("svg has no external reference (only the xmlns)", countOf(svg, "http") === 1);
check("svg has no script", !svg.includes("<script"));
check("svg default size is 32", svg.includes('width="32" height="32" viewBox'));
check("svg takes a size", markSvg(24).includes('width="24" height="24" viewBox'));

if (fails > 0) {
  console.log(`${fails} check(s) failed`);
  process.exit(1);
}
console.log("All checks passed.");
