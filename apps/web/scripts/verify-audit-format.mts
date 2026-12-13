import { randomUUID } from "node:crypto";
import { AUDIT_ACTIONS } from "../trpc/audit";
import {
  actionLabel,
  actorLabel,
  metadataSummary,
  resourceHref,
  resourceLabel
} from "../lib/audit-format";

// No database, no network: how an audit entry is written out for a person.

let failures = 0;
function check(label: string, ok: boolean) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
}

check(
  "every known action has a readable label without a dot",
  AUDIT_ACTIONS.every((a) => actionLabel(a) !== a && !actionLabel(a).includes("."))
);
check(
  "no two known actions share a label",
  new Set(AUDIT_ACTIONS.map((a) => actionLabel(a))).size === AUDIT_ACTIONS.length
);
check("run.requested reads as Run requested", actionLabel("run.requested") === "Run requested");
check("an unknown action is shown as it is, not hidden", actionLabel("thing.invented") === "thing.invented");

check("the caller is shown as You", actorLabel("abcdef12-0000", true) === "You");
check("another person is shown by the first 8 characters of their id", actorLabel("abcdef12-3456-7890", false) === "User abcdef12");
check("a short id is shown whole", actorLabel("abc", false) === "User abc");

check(
  "resource types read as words",
  resourceLabel("workflow") === "Workflow" && resourceLabel("run") === "Run" && resourceLabel("approval") === "Approval"
);
check("an unknown resource type is shown as it is", resourceLabel("zzz") === "zzz");
check(
  "names of object properties are still shown as they are",
  actionLabel("constructor") === "constructor" && resourceLabel("toString") === "toString"
);

const id = randomUUID();
check("a run links to its page", resourceHref("run", id) === `/runs/${id}`);
check(
  "a resource with no page has no link",
  resourceHref("workflow", id) === null && resourceHref("approval", id) === null
);
check(
  "an id that is not a uuid never makes a link",
  resourceHref("run", "../x") === null && resourceHref("run", "a/b") === null && resourceHref("run", "") === null
);

check("flat metadata reads as key: value pairs", metadataSummary({ name: "a", steps: 2, ok: true }) === "name: a, steps: 2, ok: true");
check("no metadata gives an empty text", metadataSummary(null) === "" && metadataSummary(undefined) === "");
check("metadata that is not an object gives an empty text", metadataSummary(["a"]) === "" && metadataSummary("x") === "");
check("nested values are left out, not dumped", metadataSummary({ a: 1, b: { c: 2 } }) === "a: 1");
const long = metadataSummary({ note: "x".repeat(300) });
check("a long summary is cut to 120 characters ending in an ellipsis", long.length === 120 && long.endsWith("…"));

if (failures > 0) {
  console.log(`${failures} check(s) failed`);
  process.exit(1);
}
console.log("all audit format checks passed");
