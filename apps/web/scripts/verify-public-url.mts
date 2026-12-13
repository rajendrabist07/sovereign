import { SafeFetchError } from "../lib/net/host";
import { assertPublicHttpsUrl } from "../lib/net/public-url";

// No database, no network: the first-line check on a URL a workflow step may call.

let failures = 0;
function check(label: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
}

type Outcome = { ok: true } | { ok: false; message: string; safe: boolean };

function outcome(raw: string): Outcome {
  try {
    assertPublicHttpsUrl(raw);
    return { ok: true };
  } catch (error) {
    return { ok: false, message: (error as Error).message, safe: error instanceof SafeFetchError };
  }
}

function checkAll(label: string, urls: readonly string[], expected: (result: Outcome) => boolean) {
  const wrong = urls.filter((url) => !expected(outcome(url)));
  check(label, wrong.length === 0);
  if (wrong.length > 0) console.log(`      wrong for: ${wrong.join(", ")}`);
}

const PRIVATE = "Private or local addresses are not allowed";

const ALLOWED = [
  "https://example.com/",
  "https://example.com/a/b?c=1",
  "https://example.com:8443/hook",
  "https://api.example.co.uk/",
  "https://localhost.example.com/",
  "https://mylocal.example.org/",
  "https://8.8.8.8/",
  "https://[2606:4700:4700::1111]/"
];

const PRIVATE_LOOKING = [
  "https://localhost/",
  "https://localhost./",
  "https://LOCALHOST/",
  "https://app.localhost/",
  "https://printer.local/",
  "https://db.internal/",
  "https://db.internal./",
  "https://127.0.0.1/",
  "https://127.1/",
  "https://2130706433/",
  "https://0x7f.1/",
  "https://0.0.0.0/",
  "https://10.0.0.1/",
  "https://172.16.0.1/",
  "https://192.168.1.1/",
  "https://169.254.169.254/",
  "https://100.64.0.1/",
  "https://[::1]/",
  "https://[::]/",
  "https://[::ffff:127.0.0.1]/",
  "https://[fd00::1]/",
  "https://[fe80::1]/"
];

checkAll("ordinary public URLs pass, including other ports and look-alike names", ALLOWED, (r) => r.ok);
checkAll(
  "local names and private, loopback and reserved addresses are refused with the same message",
  PRIVATE_LOOKING,
  (r) => !r.ok && r.message === PRIVATE
);
checkAll("a URL that is not https is refused", ["http://example.com/", "ftp://example.com/"], (r) => !r.ok && r.message === "Only https:// URLs are allowed");
checkAll("text that is not a URL is refused", ["not a url", ""], (r) => !r.ok && r.message === "That is not a valid URL");
checkAll(
  "a URL with credentials is refused",
  ["https://user:pw@example.com/", "https://user@example.com/"],
  (r) => !r.ok && r.message === "URLs with credentials are not allowed"
);
checkAll(
  "every refusal is a SafeFetchError, so its message is safe to show",
  [...PRIVATE_LOOKING, "http://example.com/", "not a url", "https://user:pw@example.com/"],
  (r) => !r.ok && r.safe
);

if (failures > 0) {
  console.log(`${failures} check(s) failed`);
  process.exit(1);
}
console.log("all public url checks passed");
