import { DEFAULT_SITE_URL, absoluteUrl, getSiteUrl } from "../lib/site";

const CUSTOM = "https://sovereign.example.test";
let fails = 0;
function check(name: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
  if (!ok) fails++;
}
const url = (v?: string) => getSiteUrl({ NEXT_PUBLIC_SITE_URL: v });

check("unset gives the default", url(undefined) === DEFAULT_SITE_URL);
check("blank gives the default", url("   ") === DEFAULT_SITE_URL);
check("valid https is used", url(CUSTOM) === CUSTOM);
check("trailing slash is removed", url(CUSTOM + "/") === CUSTOM);
check("path is dropped, origin kept", url(CUSTOM + "/app?x=1") === CUSTOM);
check("http on a public host is refused", url("http://sovereign.example.test") === DEFAULT_SITE_URL);
check("http on localhost is allowed", url("http://localhost:3000") === "http://localhost:3000");
check("garbage gives the default", url("not a url") === DEFAULT_SITE_URL);
check("javascript: gives the default", url("javascript:alert(1)") === DEFAULT_SITE_URL);
check("credentials in the URL are refused", url("https://user:pw@sovereign.example.test") === DEFAULT_SITE_URL);
check("absoluteUrl joins with a custom site", absoluteUrl("/robots.txt", { NEXT_PUBLIC_SITE_URL: CUSTOM }) === CUSTOM + "/robots.txt");
check("absoluteUrl adds a missing slash", absoluteUrl("sitemap.xml", {}) === DEFAULT_SITE_URL + "/sitemap.xml");

if (fails > 0) {
  console.log(`${fails} check(s) failed`);
  process.exit(1);
}
console.log("All checks passed.");
