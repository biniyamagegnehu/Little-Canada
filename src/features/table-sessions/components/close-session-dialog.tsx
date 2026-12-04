"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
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

  if (!open || !session) return null;

  const eligibility = getSessionClosureEligibility(session);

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
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="close-session-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-lg">
        <div aria-hidden="true" className="h-1.5 w-full bg-[#D80621]" />
        <div className="space-y-4 p-6">
          <div>
            <h2
              id="close-session-title"
              className="text-lg font-semibold text-[#222222]"
            >
              Close Session — {session.tableNumber}
            </h2>
            <p className="mt-1 text-sm text-[#6B7280]">
              Closing a table session is final. Once closed, no additional
              customer orders can be associated with this visit.
            </p>
          </div>

          <div className="space-y-2 rounded-xl border border-[#E5E7EB] bg-[#F5F5F5] p-4 text-sm">
            <p className="font-semibold text-[#222222]">
              Backend Closure Requirements
            </p>
            <ul className="space-y-1.5 text-xs text-[#4B5563]">
              <li className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className={
                    eligibility.unfinishedOrders.length === 0
                      ? "font-bold text-[#166534]"
                      : "font-bold text-[#D80621]"
                  }
                >
                  {eligibility.unfinishedOrders.length === 0 ? "✓" : "!"}
                </span>
                <span>
                  Every associated order must be <strong>SERVED</strong> or{" "}
                  <strong>CANCELLED</strong>{" "}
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
                      ? "font-bold text-[#166534]"
                      : "font-bold text-[#D80621]"
                  }
                >
                  {eligibility.hasPaidPayment ? "✓" : "!"}
                </span>
                <span>
                  A real payment record with status <strong>PAID</strong> must
                  exist{" "}
                  {eligibility.hasPaidPayment
                    ? "(satisfied)"
                    : "(not recorded — payment creation is deferred to Phase 9.1)"}
                  .
                </span>
              </li>
            </ul>
          </div>

          {!eligibility.canClose ? (
            <div className="rounded-lg border border-[#92400E]/30 bg-[#FEF3C7] px-3.5 py-2.5 text-xs text-[#92400E]">
              <strong>Guidance:</strong>{" "}
              {eligibility.reasons.join(" ")} You may still attempt closure to
              verify the authoritative backend response.
            </div>
          ) : null}

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-lg border border-[#D80621]/30 bg-[#D80621]/5 px-3.5 py-2.5 text-sm font-medium text-[#D80621]"
            >
              {errorMessage}
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              disabled={isClosing}
              onClick={() => {
                setErrorMessage(null);
                onCancel();
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={isClosing || session.status !== "OPEN"}
              onClick={() => void handleConfirmClose()}
            >
              {isClosing ? "Closing Session..." : "Confirm Close Session"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
