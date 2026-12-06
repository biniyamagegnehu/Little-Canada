"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import {
  closeAdminTableSession,
  getSessionClosureEligibility,
} from "@/features/table-sessions/session-client";
import type { AdminTableSessionDetailDto } from "@/features/table-sessions/types";

interface CloseSessionDialogProps {
  session: AdminTableSessionDetailDto | null;
  open: boolean;
  onCancel: () => void;
  onClosed: (updated: AdminTableSessionDetailDto) => void;
  onAlreadyClosed?: (sessionId: string) => void;
}

export function CloseSessionDialog({
  session,
  open,
  onCancel,
  onClosed,
  onAlreadyClosed,
}: CloseSessionDialogProps) {
  const [isClosing, setIsClosing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const eligibility = session ? getSessionClosureEligibility(session) : null;

  function handleClose() {
    setErrorMessage(null);
    onCancel();
  }

  async function handleConfirmClose() {
    if (!session || isClosing) return;

    setErrorMessage(null);
    setIsClosing(true);
    try {
      const result = await closeAdminTableSession(session.id);
      if (!result.ok) {
        if (
          result.status === 409 &&
          result.message.toLowerCase().includes("already closed") &&
          onAlreadyClosed
        ) {
          onAlreadyClosed(session.id);
          return;
        }
        setErrorMessage(result.message);
        return;
      }
      onClosed(result.data);
    } finally {
      setIsClosing(false);
    }
  }

  return (
    <Dialog
      open={open && Boolean(session)}
      onClose={handleClose}
      titleId="close-session-title"
      maxWidth="lg"
      disableClose={isClosing}
    >
      {session && eligibility ? (
        <div className="space-y-4 p-5 sm:p-6">
          <div>
            <h2
              id="close-session-title"
              className="text-lg font-semibold text-lc-text"
            >
              Close Session — {session.tableNumber}
            </h2>
            <p className="mt-1 text-sm text-lc-text-secondary">
              Closing a table session is final. Once closed, no additional
              customer orders can be associated with this visit.
            </p>
          </div>

          <div className="space-y-2 rounded-xl border border-lc-border bg-lc-surface-muted p-4 text-sm">
            <p className="font-semibold text-lc-text">
              Closure Requirements
            </p>
            <ul className="space-y-1.5 text-xs text-lc-text-secondary">
              <li className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className={
                    eligibility.unfinishedOrders.length === 0
                      ? "font-bold text-lc-success"
                      : "font-bold text-lc-danger"
                  }
                >
                  {eligibility.unfinishedOrders.length === 0 ? "✓" : "!"}
                </span>
                <span>
                  Every associated order must be <strong className="text-lc-text">SERVED</strong> or{" "}
                  <strong className="text-lc-text">CANCELLED</strong>{" "}
                  {eligibility.unfinishedOrders.length > 0
                    ? `(${eligibility.unfinishedOrders.length} unfinished)`
                    : "(satisfied)"}
                  .
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className={
                    eligibility.hasPaidPayment
                      ? "font-bold text-lc-success"
                      : "font-bold text-lc-danger"
                  }
                >
                  {eligibility.hasPaidPayment ? "✓" : "!"}
                </span>
                <span>
                  A full payment record with status <strong className="text-lc-text">PAID</strong>{" "}
                  must exist{" "}
                  {eligibility.hasPaidPayment
                    ? "(satisfied)"
                    : "(record payment via Bill & Pay first)"}
                  .
                </span>
              </li>
            </ul>
          </div>

          {!eligibility.canClose ? (
            <div className="rounded-lg border border-lc-warning-border bg-lc-warning-bg px-3.5 py-2.5 text-xs text-lc-warning">
              <strong>Guidance:</strong> {eligibility.reasons.join(" ")} You may
              still attempt closure to verify the authoritative backend response.
            </div>
          ) : null}

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-lg border border-lc-danger-border bg-lc-danger-bg px-3.5 py-2.5 text-sm font-medium text-lc-danger"
            >
              {errorMessage}
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              disabled={isClosing}
              onClick={handleClose}
              className="h-11 sm:h-10"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={isClosing || session.status !== "OPEN"}
              onClick={() => void handleConfirmClose()}
              className="h-11 sm:h-10"
            >
              {isClosing ? "Closing Session..." : "Confirm Close Session"}
            </Button>
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}
