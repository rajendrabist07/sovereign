import { AuditLog } from "@/components/audit-log";

export const metadata = { title: "Audit log | Sovereign" };

export default function AuditPage() {
  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-xl font-semibold tracking-tight">Audit log</h1>
        <p className="text-muted">Who changed what in this organization, newest first. Admins only.</p>
      </header>
      <AuditLog />
    </div>
  );
}
