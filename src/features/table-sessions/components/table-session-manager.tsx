"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SessionBillDialog } from "@/features/payments/components/session-bill-dialog";
import { formatPaymentMethodLabel } from "@/features/payments/payment-client";
import { CloseSessionDialog } from "@/features/table-sessions/components/close-session-dialog";
import { OpenSessionDialog } from "@/features/table-sessions/components/open-session-dialog";
import { SessionDetailDialog } from "@/features/table-sessions/components/session-detail-dialog";
import { SessionStatusBadge } from "@/features/table-sessions/components/session-status-badge";
import {
  fetchAdminTableSessionDetail,
  fetchAdminTableSessions,
  formatSessionDateTime,
} from "@/features/table-sessions/session-client";
import type {
  AdminTableSessionDetailDto,
  AdminTableSessionSummaryDto,
  TableSessionPaginationMeta,
} from "@/features/table-sessions/types";

export function TableSessionManager() {
  const [sessions, setSessions] = useState<AdminTableSessionSummaryDto[]>([]);
  const [pagination, setPagination] = useState<TableSessionPaginationMeta>({
    page: 1,
    pageSize: 20,
    total: 0,
    totalPages: 1,
  });
  const [statusFilter, setStatusFilter] = useState<"OPEN" | "CLOSED" | "ALL">(
    "OPEN",
  );
  const [search, setSearch] = useState("");
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");
  const [page, setPage] = useState(1);

  const [isLoading, setIsLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Dialog states
  const [openDialogVisible, setOpenDialogVisible] = useState(false);
  const [detailSessionId, setDetailSessionId] = useState<string | null>(null);
  const [detailReloadKey, setDetailReloadKey] = useState(0);
  const [billSessionId, setBillSessionId] = useState<string | null>(null);
  const [billReloadKey, setBillReloadKey] = useState(0);
  const [closeTarget, setCloseTarget] =
    useState<AdminTableSessionDetailDto | null>(null);
  const [loadingCloseTargetId, setLoadingCloseTargetId] = useState<
    string | null
  >(null);

  const triggerRefresh = useCallback(() => {
    setIsLoading(true);
    setListError(null);
    setRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const result = await fetchAdminTableSessions({
        status: statusFilter,
        search,
        sortOrder,
        page,
        pageSize: 20,
      });
      if (cancelled) return;

      if (!result.ok) {
        setListError(result.message);
        setIsLoading(false);
        return;
      }

      setSessions(result.data.items);
      setPagination(result.data.pagination);
      setListError(null);
      setIsLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [statusFilter, search, sortOrder, page, refreshKey]);

  async function handleStartCloseFromRow(session: AdminTableSessionSummaryDto) {
    if (loadingCloseTargetId) return;
    setLoadingCloseTargetId(session.id);
    setListError(null);
    try {
      const result = await fetchAdminTableSessionDetail(session.id);
      if (!result.ok) {
        setListError(result.message);
        return;
      }
      setCloseTarget(result.data);
    } finally {
      setLoadingCloseTargetId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#222222]">
            Table Sessions
          </h1>
          <p className="mt-1 text-sm text-[#6B7280]">
            Track active dining visits, open sessions for seated tables, and
            review order and payment readiness before closing.
          </p>
        </div>
        <Button
          type="button"
          variant="primary"
          onClick={() => {
            setFeedback(null);
            setOpenDialogVisible(true);
          }}
        >
          Open Table Session
        </Button>
      </div>

      {feedback ? (
        <div
          role="status"
          className="rounded-xl border border-[#166534]/25 bg-[#166534]/10 px-4 py-3 text-sm font-medium text-[#166534]"
        >
          {feedback}
        </div>
      ) : null}

      {listError ? (
        <div
          role="alert"
          className="flex flex-col justify-between gap-3 rounded-xl border border-[#D80621]/30 bg-[#D80621]/5 px-4 py-3 text-sm text-[#D80621] sm:flex-row sm:items-center"
        >
          <span className="font-medium">{listError}</span>
          <Button type="button" variant="secondary" onClick={triggerRefresh}>
            Retry
          </Button>
        </div>
      ) : null}

      {/* Filters */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-sm sm:p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="session-search">Search by Table Number</Label>
            <Input
              id="session-search"
              type="search"
              value={search}
              placeholder="e.g. Table 04"
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="session-status-filter">Session Status</Label>
            <select
              id="session-status-filter"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as "OPEN" | "CLOSED" | "ALL");
                setPage(1);
              }}
              className="flex h-10 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-sm text-[#222222] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D80621]"
            >
              <option value="OPEN">Open Sessions</option>
              <option value="CLOSED">Closed Sessions</option>
              <option value="ALL">All Sessions</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="session-sort-order">Opened Order</Label>
            <select
              id="session-sort-order"
              value={sortOrder}
              onChange={(e) => {
                setSortOrder(e.target.value as "asc" | "desc");
                setPage(1);
              }}
              className="flex h-10 w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-sm text-[#222222] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D80621]"
            >
              <option value="desc">Newest First</option>
              <option value="asc">Oldest First</option>
            </select>
          </div>
        </div>
      </section>

      {/* Session List */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white shadow-sm">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-[#6B7280]">
            Loading table sessions...
          </div>
        ) : sessions.length === 0 ? (
          <div className="space-y-2 p-8 text-center">
            <p className="text-sm font-semibold text-[#222222]">
              No table sessions found
            </p>
            <p className="text-xs text-[#6B7280]">
              {statusFilter === "OPEN"
                ? "There are currently no open table sessions matching your filters."
                : "Try adjusting your search or status filter."}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#F5F5F5] text-xs font-semibold uppercase tracking-wide text-[#6B7280]">
                    <th className="px-4 py-3">Table</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Opened</th>
                    <th className="px-4 py-3">Closed</th>
                    <th className="px-4 py-3">Opened By</th>
                    <th className="px-4 py-3">Orders</th>
                    <th className="px-4 py-3">Payment</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {sessions.map((session) => (
                    <tr key={session.id} className="hover:bg-[#F5F5F5]/60">
                      <td className="px-4 py-3 font-semibold text-[#222222]">
                        {session.tableNumber}
                      </td>
                      <td className="px-4 py-3">
                        <SessionStatusBadge status={session.status} />
                      </td>
                      <td className="px-4 py-3 text-[#4B5563]">
                        {formatSessionDateTime(session.openedAt)}
                      </td>
                      <td className="px-4 py-3 text-[#4B5563]">
                        {session.closedAt
                          ? formatSessionDateTime(session.closedAt)
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-[#4B5563]">
                        {session.openedBy?.name ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-[#222222]">
                        {session.orderCount}
                      </td>
                      <td className="px-4 py-3 text-[#4B5563]">
                        {session.payment
                          ? `${session.payment.status} ($${session.payment.amount})`
                          : "Not recorded"}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setDetailSessionId(session.id)}
                          >
                            Details
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setBillSessionId(session.id)}
                          >
                            {session.status === "OPEN" && !session.payment
                              ? "Bill & Pay"
                              : "Bill"}
                          </Button>
                          {session.status === "OPEN" ? (
                            <Button
                              type="button"
                              variant="primary"
                              disabled={loadingCloseTargetId === session.id}
                              onClick={() =>
                                void handleStartCloseFromRow(session)
                              }
                            >
                              {loadingCloseTargetId === session.id
                                ? "Loading..."
                                : "Close"}
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile / Tablet cards */}
            <div className="divide-y divide-[#E5E7EB] md:hidden">
              {sessions.map((session) => (
                <div key={session.id} className="space-y-3 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base font-semibold text-[#222222]">
                      {session.tableNumber}
                    </span>
                    <SessionStatusBadge status={session.status} />
                  </div>
                  <dl className="grid grid-cols-2 gap-2 text-xs text-[#4B5563]">
                    <div>
                      <dt className="text-[#6B7280]">Opened</dt>
                      <dd>{formatSessionDateTime(session.openedAt)}</dd>
                    </div>
                    <div>
                      <dt className="text-[#6B7280]">Closed</dt>
                      <dd>
                        {session.closedAt
                          ? formatSessionDateTime(session.closedAt)
                          : "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#6B7280]">Opened By</dt>
                      <dd>{session.openedBy?.name ?? "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-[#6B7280]">Orders / Payment</dt>
                      <dd>
                        {session.orderCount} order(s) •{" "}
                        {session.payment
                          ? `${session.payment.status} ($${session.payment.amount})`
                          : "Unpaid"}
                      </dd>
                    </div>
                  </dl>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      className="flex-1"
                      onClick={() => setDetailSessionId(session.id)}
                    >
                      Details
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      className="flex-1"
                      onClick={() => setBillSessionId(session.id)}
                    >
                      {session.status === "OPEN" && !session.payment
                        ? "Bill & Pay"
                        : "Bill"}
                    </Button>
                    {session.status === "OPEN" ? (
                      <Button
                        type="button"
                        variant="primary"
                        className="flex-1"
                        disabled={loadingCloseTargetId === session.id}
                        onClick={() => void handleStartCloseFromRow(session)}
                      >
                        {loadingCloseTargetId === session.id
                          ? "Loading..."
                          : "Close"}
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination */}
            <div className="flex flex-col items-center justify-between gap-3 border-t border-[#E5E7EB] px-4 py-3 text-xs text-[#6B7280] sm:flex-row">
              <span>
                Showing page {pagination.page} of {pagination.totalPages} (
                {pagination.total} total)
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() =>
                    setPage((p) => Math.min(pagination.totalPages, p + 1))
                  }
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </section>

      <OpenSessionDialog
        open={openDialogVisible}
        onClose={() => setOpenDialogVisible(false)}
        onSuccess={(created) => {
          setOpenDialogVisible(false);
          setFeedback(`Opened session for ${created.tableNumber}.`);
          setStatusFilter("OPEN");
          setPage(1);
          triggerRefresh();
          setDetailSessionId(created.id);
        }}
      />

      <SessionDetailDialog
        sessionId={detailSessionId}
        open={Boolean(detailSessionId)}
        reloadTrigger={detailReloadKey}
        onClose={() => setDetailSessionId(null)}
        onRequestCloseSession={(detail) => setCloseTarget(detail)}
        onOpenBill={(id) => {
          setDetailSessionId(null);
          setBillSessionId(id);
        }}
      />

      <SessionBillDialog
        sessionId={billSessionId}
        open={Boolean(billSessionId)}
        reloadTrigger={billReloadKey}
        onClose={() => setBillSessionId(null)}
        onPaymentRecorded={({ payment, bill }) => {
          setFeedback(
            `Recorded $${payment.amount} (${formatPaymentMethodLabel(payment.method)}) payment for ${bill.tableNumber}.`,
          );
          setDetailReloadKey((k) => k + 1);
          triggerRefresh();
        }}
        onRequestCloseSession={(bill) => {
          void (async () => {
            const result = await fetchAdminTableSessionDetail(
              bill.tableSessionId,
            );
            if (!result.ok) {
              setListError(result.message);
              return;
            }
            setCloseTarget(result.data);
          })();
        }}
      />

      <CloseSessionDialog
        session={closeTarget}
        open={Boolean(closeTarget)}
        onCancel={() => setCloseTarget(null)}
        onClosed={(updated) => {
          setCloseTarget(null);
          setFeedback(`Closed session for ${updated.tableNumber}.`);
          setDetailReloadKey((k) => k + 1);
          setBillReloadKey((k) => k + 1);
          triggerRefresh();
        }}
        onAlreadyClosed={() => {
          setCloseTarget(null);
          setFeedback(
            "This table session was already closed. Refreshed latest status.",
          );
          setDetailReloadKey((k) => k + 1);
          setBillReloadKey((k) => k + 1);
          triggerRefresh();
        }}
      />
    </div>
  );
}
