import { PRIVATE_PATHS, buildRobots, buildSitemap } from "../lib/seo";

const SITE = "https://sovereign.example.test";
let fails = 0;
function check(name: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
  if (!ok) fails++;
}

const robots = buildRobots(SITE);
const rule = robots.rules[0];
const sitemap = buildSitemap(SITE);

check("robots has exactly one rule", robots.rules.length === 1);
check("rule applies to all crawlers", rule?.userAgent === "*");
check("rule allows /", rule?.allow.includes("/") === true);
for (const p of ["/dashboard", "/workflows", "/runs", "/approvals", "/audit", "/api/"]) {
  check(`${p} is disallowed`, rule?.disallow.includes(p) === true);
}
check("PRIVATE_PATHS matches the disallow list", JSON.stringify(PRIVATE_PATHS) === JSON.stringify(rule?.disallow));
check("sitemap URL points at the site", robots.sitemap === `${SITE}/sitemap.xml`);
check("host is the site", robots.host === SITE);
check("sitemap has exactly one entry", sitemap.length === 1);
check("sitemap entry is the home page", sitemap[0]?.url === `${SITE}/`);
check("sitemap has no private path", sitemap.every((e) => !PRIVATE_PATHS.some((p) => e.url.includes(p))));

if (fails > 0) {
  console.log(`${fails} check(s) failed`);
  process.exit(1);
}
console.log("All checks passed.");
