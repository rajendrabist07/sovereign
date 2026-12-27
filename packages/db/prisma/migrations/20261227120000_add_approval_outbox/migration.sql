CREATE TABLE "approval_outbox" (
  "id" TEXT NOT NULL,
  "approvalId" TEXT NOT NULL,
  "runId" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "approval_outbox_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "approval_outbox_approvalId_key" ON "approval_outbox"("approvalId");
ALTER TABLE "approval_outbox" ADD CONSTRAINT "approval_outbox_approvalId_fkey" FOREIGN KEY ("approvalId") REFERENCES "approvals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- No row level security on purpose: the sweeper reads across tenants. Ids only.
ALTER TABLE "approval_outbox" DISABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "approval_outbox" FROM PUBLIC;
DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'app_user'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON TABLE "approval_outbox" FROM %I', r);
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    GRANT SELECT, INSERT, DELETE ON TABLE "approval_outbox" TO app_user;
  END IF;
END $$;
