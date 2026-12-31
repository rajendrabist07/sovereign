-- Only the two decisions the app writes. NULL (still pending) passes a CHECK.
ALTER TABLE "approvals"
  ADD CONSTRAINT "approvals_decision_check"
  CHECK ("decision" IN ('APPROVED', 'REJECTED'));
