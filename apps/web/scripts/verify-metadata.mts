import { SITE_DESCRIPTION, SITE_NAME, buildMetadata } from "../lib/metadata";

const SITE = "https://sovereign.example.test";
let fails = 0;
function check(name: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
  if (!ok) fails++;
}

const m = buildMetadata(SITE);

check("metadataBase is the site origin", m.metadataBase.href === `${SITE}/`);
check("default title is the site name", m.title.default === SITE_NAME);
check("title template ends with the site name", m.title.template === `%s | ${SITE_NAME}`);
check("description is set", m.description === SITE_DESCRIPTION && m.description.length > 50);
check("description fits a search snippet (<= 200 chars)", m.description.length <= 200);
check("og type is website", m.openGraph.type === "website");
check("og siteName is the site name", m.openGraph.siteName === SITE_NAME);
check("og title is the site name", m.openGraph.title === SITE_NAME);
check("og description matches", m.openGraph.description === SITE_DESCRIPTION);
check("og url is the site", m.openGraph.url === SITE);
check("twitter card is summary_large_image", m.twitter.card === "summary_large_image");
check("twitter title is the site name", m.twitter.title === SITE_NAME);
check("twitter description matches", m.twitter.description === SITE_DESCRIPTION);
check("no og image is set here (the file convention adds it)", !("images" in m.openGraph));

if (fails > 0) {
  console.log(`${fails} check(s) failed`);
  process.exit(1);
}
console.log("All checks passed.");
