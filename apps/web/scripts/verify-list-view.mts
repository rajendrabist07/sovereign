import { listView, type ListView, type ListViewInput } from "../lib/list-view";

// No database, no network: what a paged list shows when a request fails.

let failures = 0;
function check(label: string, input: Partial<ListViewInput>, expected: ListView) {
  const actual = listView({ hasData: false, isError: false, isFetchNextPageError: false, ...input });
  const ok = actual === expected;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : ` (got ${actual})`}`);
  if (!ok) failures++;
}

const failed = { hasData: true, isError: true };

check("first load is pending", {}, "pending");
check("a failed first load is an error", { isError: true }, "error");
check("loaded data is ready", { hasData: true }, "ready");
check("a failed next page keeps the list", { ...failed, isFetchNextPageError: true }, "next-page-error");
check("a failed refresh keeps the list", failed, "refresh-error");
check("FORBIDDEN hides old data", { ...failed, errorCode: "FORBIDDEN" }, "error");
check("UNAUTHORIZED hides old data", { ...failed, errorCode: "UNAUTHORIZED", isFetchNextPageError: true }, "error");

if (failures > 0) {
  console.log(`${failures} check(s) failed`);
  process.exit(1);
}
console.log("all list view checks passed");
