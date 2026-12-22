export const OG_PROOFS: readonly string[] = ["verify-permissions", "verify-rbac", "verify-approval", "verify-audit"];

export const OG_ROWS: readonly { tenant: string; returned: boolean }[] = [
  { tenant: "tenant A", returned: false },
  { tenant: "tenant B", returned: true },
  { tenant: "tenant C", returned: false }
];
