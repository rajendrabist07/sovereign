import { MAX_TITLE_SIZE, MIN_TITLE_SIZE, fitTitleSize } from "../lib/og";

let fails = 0;
function check(name: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
  if (!ok) fails++;
}

const HEADLINE = "Workflow automation where every tenant stays isolated.";
const TITLES = [
  "Sovereign",
  HEADLINE,
  "Audit log",
  "Tenant isolation in the database",
  "Run an AI agent step with human approval"
];

const short = fitTitleSize("Sovereign");
check("short title gets the maximum size on one line", short.size === MAX_TITLE_SIZE && short.lines === 1);

const head = fitTitleSize(HEADLINE);
check("headline fits", head.fits === true);
check("headline is smaller than the maximum", head.size < MAX_TITLE_SIZE);
check("headline uses at most 2 lines", head.lines <= 2);

for (const t of TITLES) {
  const r = fitTitleSize(t);
  check(`fits and stays above the minimum: ${t.slice(0, 30)}`, r.fits === true && r.size >= MIN_TITLE_SIZE);
}

const huge = fitTitleSize("word ".repeat(60).trim());
check("a 300-character title is reported as not fitting", huge.fits === false);
check("a 300-character title bottoms out at the minimum size", huge.size === MIN_TITLE_SIZE);

let monotonic = true;
let prev = Infinity;
for (let n = 10; n <= 200; n += 10) {
  const s = fitTitleSize("abcd ".repeat(Math.ceil(n / 5)).slice(0, n).trim()).size;
  if (s > prev) monotonic = false;
  prev = s;
}
check("a longer title never gets a bigger size", monotonic);

const longWord = fitTitleSize("x".repeat(60));
check("an unbroken 60-character word is shrunk", longWord.size < MAX_TITLE_SIZE);

check("headline is pinned to 64px on 2 lines (catches a wrong line width or space count)", head.size === 64 && head.lines === 2);
const tenant = fitTitleSize("Tenant isolation in the database");
check("a 32-character title is pinned to 80px on 2 lines", tenant.size === 80 && tenant.lines === 2);
if (fails > 0) {
  console.log(`${fails} check(s) failed`);
  process.exit(1);
}
console.log("All checks passed.");
