"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PaymentMethod } from "@/generated/prisma/enums";
import { PaymentStatusBadge } from "@/features/payments/components/payment-status-badge";
import {
  fetchSessionBill,
  formatPaymentDateTime,
  formatPaymentMethodLabel,
  generatePaymentIdempotencyKey,
  PAYMENT_METHOD_OPTIONS,
  recordSessionPaymentClient,
  validatePaymentForm,
} from "@/features/payments/payment-client";
import type {
  RecordedPaymentDto,
  SessionBillSummaryDto,
} from "@/features/payments/types";
import {
  OrderStatusBadge,
  SessionStatusBadge,
} from "@/features/table-sessions/components/session-status-badge";

interface SessionBillDialogProps {
  sessionId: string | null;
  open: boolean;
  reloadTrigger?: number;
  initialBill?: SessionBillSummaryDto | null;
  onClose: () => void;
  onPaymentRecorded?: (result: {
    payment: RecordedPaymentDto;
    bill: SessionBillSummaryDto;
  }) => void;
  onRequestCloseSession?: (bill: SessionBillSummaryDto) => void;
}

export function SessionBillDialog({
  sessionId,
  open,
  reloadTrigger = 0,
  initialBill = null,
  onClose,
  onPaymentRecorded,
  onRequestCloseSession,
}: SessionBillDialogProps) {
  const [bill, setBill] = useState<SessionBillSummaryDto | null>(initialBill);
  const [isLoading, setIsLoading] = useState(!initialBill);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Payment form state
  const [method, setMethod] = useState<PaymentMethod>("CARD");
  const [reference, setReference] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [confirmingPayment, setConfirmingPayment] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const idempotencyKeyRef = useRef<string | null>(null);
  const submittingRef = useRef(false);

  const loadBill = useCallback(async (targetSessionId: string) => {
    setIsLoading(true);
    setLoadError(null);
    const result = await fetchSessionBill(targetSessionId);
    if (!result.ok) {
      setLoadError(result.message);
      setBill(null);
      setIsLoading(false);
      return;
    }

    setBill(result.data);
    setLoadError(null);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    if (!open || !sessionId) return;
    if (initialBill && reloadTrigger === 0) return;

    let cancelled = false;
    idempotencyKeyRef.current = null;

    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setConfirmingPayment(false);
      setFieldErrors({});
      setSubmitError(null);
      setSuccessMessage(null);
      setIsLoading(true);
      setLoadError(null);

      const result = await fetchSessionBill(sessionId);
      if (cancelled) return;

      if (!result.ok) {
        setLoadError(result.message);
        setBill(null);
        setIsLoading(false);
        return;
      }

      setBill(result.data);
      setLoadError(null);
      setIsLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [open, sessionId, reloadTrigger, initialBill]);

  if (!open || !sessionId) return null;

  function handleMethodChange(nextMethod: PaymentMethod) {
    setMethod(nextMethod);
    setFieldErrors({});
    setSubmitError(null);
    setConfirmingPayment(false);
    idempotencyKeyRef.current = null;
  }

  function handleReferenceChange(nextReference: string) {
    setReference(nextReference);
    setFieldErrors((prev) => {
      if (!prev.reference) return prev;
      const next = { ...prev };
      delete next.reference;
      return next;
    });
    setSubmitError(null);
    setConfirmingPayment(false);
    idempotencyKeyRef.current = null;
  }

  function handleRequestConfirmation(e: React.FormEvent) {
    e.preventDefault();
    if (!bill || !bill.canRecordPayment || isSubmitting) return;

    setSubmitError(null);
    setSuccessMessage(null);

    const validation = validatePaymentForm({ method, reference });
    if (!validation.valid) {
      setFieldErrors(validation.fieldErrors);
      setConfirmingPayment(false);
      return;
    }

    setFieldErrors({});
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = generatePaymentIdempotencyKey();
    }
    setConfirmingPayment(true);
  }

  async function handleConfirmRecordPayment() {
    if (!bill || !sessionId || submittingRef.current || isSubmitting) return;

    const validation = validatePaymentForm({ method, reference });
    if (!validation.valid) {
      setFieldErrors(validation.fieldErrors);
      setConfirmingPayment(false);
      return;
    }

    const idempotencyKey =
      idempotencyKeyRef.current ?? generatePaymentIdempotencyKey();
    idempotencyKeyRef.current = idempotencyKey;

    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const result = await recordSessionPaymentClient(
        sessionId,
        validation.data,
        idempotencyKey,
      );

      if (!result.ok) {
        if (result.fieldErrors) {
          setFieldErrors(result.fieldErrors);
        }
        setSubmitError(result.message);
        setConfirmingPayment(false);

        if (result.status === 409) {
          idempotencyKeyRef.current = null;
          await loadBill(sessionId);
        }
        return;
      }

      idempotencyKeyRef.current = null;
      setConfirmingPayment(false);
      setReference("");
      setFieldErrors({});
      setBill(result.data.bill);
      setSuccessMessage(
        `Payment of $${result.data.payment.amount} (${formatPaymentMethodLabel(result.data.payment.method)}) recorded as PAID.`,
      );
      onPaymentRecorded?.(result.data);
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-bill-title"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4"
    >
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#E5E7EB] bg-white shadow-lg">
        <div aria-hidden="true" className="h-1.5 w-full bg-[#D80621]" />
        <div className="space-y-5 p-5 sm:p-6">
          {/* Header */}
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="session-bill-title"
                  className="text-xl font-bold text-[#222222]"
                >
                  {bill ? `Bill & Payment — ${bill.tableNumber}` : "Session Bill"}
                </h2>
                {bill ? (
                  <>
                    <SessionStatusBadge status={bill.sessionStatus} />
                    <PaymentStatusBadge status={bill.paymentStatus} />
                  </>
                ) : null}
              </div>
              <p className="mt-1 text-xs text-[#6B7280]">
                Session ID: <span className="font-mono">{sessionId}</span>
                {bill ? ` • Opened ${formatPaymentDateTime(bill.openedAt)}` : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close bill dialog"
              className="rounded-lg px-2 py-1 text-sm font-medium text-[#6B7280] hover:bg-[#F5F5F5] hover:text-[#222222] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D80621]"
            >
              ✕
            </button>
          </div>

          {isLoading ? (
            <div className="rounded-xl border border-[#E5E7EB] bg-[#F5F5F5] p-8 text-center text-sm text-[#6B7280]">
              Loading session bill...
            </div>
          ) : loadError ? (
            <div
              role="alert"
              className="flex flex-col justify-between gap-3 rounded-xl border border-[#D80621]/30 bg-[#D80621]/5 px-4 py-3 text-sm text-[#D80621] sm:flex-row sm:items-center"
            >
              <span className="font-medium">{loadError}</span>
              <Button
                type="button"
                variant="secondary"
                onClick={() => void loadBill(sessionId)}
              >
                Retry
              </Button>
            </div>
          ) : bill ? (
            <>
              {successMessage ? (
                <div
                  role="status"
                  className="rounded-xl border border-[#166534]/25 bg-[#166534]/10 px-4 py-3 text-sm font-medium text-[#166534]"
                >
                  {successMessage}
                </div>
              ) : null}

              {/* Authoritative Total & Readiness Summary */}
              <section className="grid grid-cols-1 gap-3 rounded-xl border border-[#E5E7EB] bg-[#F5F5F5] p-4 sm:grid-cols-3">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-[#6B7280]">
                    Total Amount Due
                  </p>
                  <p className="mt-1 text-2xl font-bold text-[#222222]">
                    ${bill.totalAmountDue}
                  </p>
                  <p className="mt-0.5 text-xs text-[#6B7280]">
                    {bill.payableOrderCount} payable order(s)
                    {bill.cancelledOrderCount > 0
                      ? ` • ${bill.cancelledOrderCount} cancelled excluded`
                      : ""}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-[#6B7280]">
                    Payment Readiness
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[#222222]">
                    {bill.payment
                      ? `Paid ($${bill.payment.amount})`
                      : bill.canRecordPayment
                        ? "Ready to record full payment"
                        : bill.sessionStatus === "CLOSED"
                          ? "Session is closed"
                          : "No payable orders ($0.00 due)"}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-[#6B7280]">
                    Closure Readiness
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[#222222]">
                    {bill.sessionStatus === "CLOSED"
                      ? `Closed ${formatPaymentDateTime(bill.closedAt)}`
                      : bill.canCloseSession
                        ? "Ready to close session"
                        : bill.unfinishedOrderCount > 0
                          ? `${bill.unfinishedOrderCount} order(s) still in progress`
                          : "Awaiting full PAID payment"}
                  </p>
                </div>
              </section>

              {/* Itemized Orders */}
              <section className="space-y-3">
                <h3 className="text-sm font-semibold text-[#222222]">
                  Session Orders ({bill.orders.length})
                </h3>

                {bill.orders.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#D1D5DB] bg-[#F5F5F5] p-6 text-center text-sm text-[#6B7280]">
                    No orders have been placed in this session yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {bill.orders.map((order) => (
                      <article
                        key={order.id}
                        className={`rounded-xl border p-4 ${
                          order.includedInBill
                            ? "border-[#E5E7EB] bg-white"
                            : "border-[#D80621]/20 bg-[#F5F5F5]/70"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-[#222222]">
                              {order.orderNumber}
                            </span>
                            <OrderStatusBadge status={order.status} />
                            {!order.includedInBill ? (
                              <span className="rounded-full bg-[#D80621]/10 px-2 py-0.5 text-[11px] font-semibold text-[#D80621]">
                                Excluded from amount due
                              </span>
                            ) : null}
                          </div>
                          <span
                            className={`text-sm font-bold ${
                              order.includedInBill
                                ? "text-[#222222]"
                                : "text-[#6B7280] line-through"
                            }`}
                          >
                            ${order.totalAmount}
                          </span>
                        </div>

                        <div className="mt-2.5 overflow-x-auto">
                          <table className="w-full border-collapse text-left text-xs">
                            <thead>
                              <tr className="text-[#6B7280]">
                                <th className="py-1 pr-3 font-medium">Item</th>
                                <th className="py-1 px-2 text-right font-medium">
                                  Qty
                                </th>
                                <th className="py-1 px-2 text-right font-medium">
                                  Unit Price
                                </th>
                                <th className="py-1 pl-2 text-right font-medium">
                                  Line Total
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F5F5F5]">
                              {order.items.map((item) => (
                                <tr key={item.id} className="text-[#222222]">
                                  <td className="py-1.5 pr-3 font-medium">
                                    {item.productName}
                                  </td>
                                  <td className="py-1.5 px-2 text-right">
                                    {item.quantity}
                                  </td>
                                  <td className="py-1.5 px-2 text-right text-[#4B5563]">
                                    ${item.unitPrice}
                                  </td>
                                  <td className="py-1.5 pl-2 text-right font-semibold">
                                    ${item.lineTotal}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        {order.notes ? (
                          <p className="mt-2 text-xs text-[#6B7280]">
                            Note: {order.notes}
                          </p>
                        ) : null}
                      </article>
                    ))}
                  </div>
                )}
              </section>

              {/* Recorded Payment Card OR In-Person Payment Form */}
              {bill.payment ? (
                <section className="space-y-3 rounded-xl border border-[#166534]/25 bg-[#166534]/5 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#222222]">
                      Recorded Payment
                    </h3>
                    <PaymentStatusBadge status={bill.payment.status} />
                  </div>
                  <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                    <div>
                      <dt className="text-xs text-[#6B7280]">Amount</dt>
                      <dd className="font-bold text-[#222222]">
                        ${bill.payment.amount}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#6B7280]">Method</dt>
                      <dd className="font-medium text-[#222222]">
                        {formatPaymentMethodLabel(bill.payment.method)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#6B7280]">Recorded By</dt>
                      <dd className="font-medium text-[#222222]">
                        {bill.payment.recordedBy.name}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#6B7280]">Paid At</dt>
                      <dd className="font-medium text-[#222222]">
                        {formatPaymentDateTime(bill.payment.paidAt)}
                      </dd>
                    </div>
                  </dl>
                  {bill.payment.reference ? (
                    <p className="text-xs text-[#4B5563]">
                      Reference:{" "}
                      <span className="font-mono font-medium text-[#222222]">
                        {bill.payment.reference}
                      </span>
                    </p>
                  ) : null}
                </section>
              ) : bill.canRecordPayment ? (
                <section className="space-y-4 rounded-xl border border-[#E5E7EB] bg-white p-4">
                  <div>
                    <h3 className="text-sm font-semibold text-[#222222]">
                      Record In-Person Payment
                    </h3>
                    <p className="mt-1 text-xs text-[#6B7280]">
                      Confirm that the customer has already paid{" "}
                      <strong className="text-[#222222]">
                        ${bill.totalAmountDue}
                      </strong>{" "}
                      at the café. Recording payment logs staff confirmation only
                      and does not charge a card or online gateway.
                    </p>
                  </div>

                  <form
                    onSubmit={handleRequestConfirmation}
                    className="space-y-4"
                    noValidate
                  >
                    <fieldset className="space-y-2">
                      <legend className="text-xs font-semibold uppercase tracking-wide text-[#4B5563]">
                        Payment Method
                      </legend>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {PAYMENT_METHOD_OPTIONS.map((option) => {
                          const selected = method === option.value;
                          return (
                            <label
                              key={option.value}
                              className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-sm transition ${
                                selected
                                  ? "border-[#D80621] bg-[#D80621]/5"
                                  : "border-[#E5E7EB] bg-white hover:bg-[#F5F5F5]"
                              }`}
                            >
                              <input
                                type="radio"
                                name="paymentMethod"
                                value={option.value}
                                checked={selected}
                                disabled={isSubmitting}
                                onChange={() => handleMethodChange(option.value)}
                                className="mt-0.5 accent-[#D80621]"
                              />
                              <span>
                                <span className="block font-semibold text-[#222222]">
                                  {option.label}
                                </span>
                                <span className="block text-xs text-[#6B7280]">
                                  {option.description}
                                </span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                      {fieldErrors.method ? (
                        <p className="text-xs font-medium text-[#D80621]">
                          {fieldErrors.method}
                        </p>
                      ) : null}
                    </fieldset>

                    <div className="space-y-1.5">
                      <Label htmlFor="payment-reference">
                        Payment Reference (Optional)
                      </Label>
                      <Input
                        id="payment-reference"
                        type="text"
                        maxLength={120}
                        value={reference}
                        disabled={isSubmitting}
                        placeholder="e.g. POS-TERM-0419 or receipt note"
                        onChange={(e) => handleReferenceChange(e.target.value)}
                      />
                      <p className="text-xs text-[#6B7280]">
                        Up to 120 characters. The payable amount ($
                        {bill.totalAmountDue}) is calculated strictly on the
                        server.
                      </p>
                      {fieldErrors.reference ? (
                        <p className="text-xs font-medium text-[#D80621]">
                          {fieldErrors.reference}
                        </p>
                      ) : null}
                    </div>

                    {submitError ? (
                      <div
                        role="alert"
                        className="rounded-lg border border-[#D80621]/30 bg-[#D80621]/5 px-3.5 py-2.5 text-sm font-medium text-[#D80621]"
                      >
                        {submitError}
                      </div>
                    ) : null}

                    {confirmingPayment ? (
                      <div className="space-y-3 rounded-xl border border-[#92400E]/30 bg-[#FEF3C7] p-4">
                        <p className="text-sm font-semibold text-[#92400E]">
                          Confirm In-Person Payment Received
                        </p>
                        <p className="text-xs text-[#92400E]">
                          You are recording a single full payment of{" "}
                          <strong>${bill.totalAmountDue}</strong> via{" "}
                          <strong>{formatPaymentMethodLabel(method)}</strong>
                          {reference.trim()
                            ? ` (Ref: ${reference.trim()})`
                            : ""}
                          . This cannot be overwritten once recorded.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            variant="primary"
                            disabled={isSubmitting}
                            onClick={() => void handleConfirmRecordPayment()}
                          >
                            {isSubmitting
                              ? "Recording Payment..."
                              : "Confirm & Record Payment"}
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            disabled={isSubmitting}
                            onClick={() => setConfirmingPayment(false)}
                          >
                            Back
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex justify-end">
                        <Button
                          type="submit"
                          variant="primary"
                          disabled={isSubmitting}
                        >
                          Record Full Payment (${bill.totalAmountDue})
                        </Button>
                      </div>
                    )}
                  </form>
                </section>
              ) : null}
            </>
          ) : null}

          {/* Footer Actions */}
          <div className="flex flex-col-reverse gap-2 border-t border-[#E5E7EB] pt-4 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={onClose}>
              Close Window
            </Button>
            {bill && bill.sessionStatus === "OPEN" && onRequestCloseSession ? (
              <Button
                type="button"
                variant="primary"
                disabled={!bill.canCloseSession || isSubmitting}
                onClick={() => onRequestCloseSession(bill)}
              >
                Close Table Session
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
