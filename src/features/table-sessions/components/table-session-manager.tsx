"use client";

import { formatEtb } from "@/lib/utils/currency";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/spinner";
import { PaymentStatusBadge } from "@/features/payments/components/payment-status-badge";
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
    <PageContainer className="space-y-6">
      <PageHeader
        eyebrow="Floor Operations"
        title="Table Sessions"
        description="Track active dining visits, open sessions for seated tables, record café payments, and close sessions."
        actions={
          <Button
            type="button"
            variant="primary"
            className="h-10"
            onClick={() => {
              setFeedback(null);
              setOpenDialogVisible(true);
            }}
          >
            Open Table Session
          </Button>
        }
      />

      {feedback ? (
        <div
          role="status"
          className="rounded-xl border border-lc-success-border bg-lc-success-bg px-4 py-3 text-sm font-medium text-lc-success"
        >
          {feedback}
        </div>
      ) : null}

      {listError ? (
        <div
          role="alert"
          className="flex flex-col justify-between gap-3 rounded-xl border border-lc-danger-border bg-lc-danger-bg px-4 py-3 text-sm text-lc-danger sm:flex-row sm:items-center"
        >
          <span className="font-medium">{listError}</span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={triggerRefresh}
          >
            Retry
          </Button>
        </div>
      ) : null}

      {/* Filters */}
      <section className="rounded-2xl border border-lc-border bg-lc-surface p-4 shadow-sm sm:p-5">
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
            <Select
              id="session-status-filter"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as "OPEN" | "CLOSED" | "ALL");
                setPage(1);
              }}
            >
              <option value="OPEN">Open Sessions</option>
              <option value="CLOSED">Closed Sessions</option>
              <option value="ALL">All Sessions</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="session-sort-order">Opened Order</Label>
            <Select
              id="session-sort-order"
              value={sortOrder}
              onChange={(e) => {
                setSortOrder(e.target.value as "asc" | "desc");
                setPage(1);
              }}
            >
              <option value="desc">Newest First</option>
              <option value="asc">Oldest First</option>
            </Select>
          </div>
        </div>
      </section>

      {/* Session List */}
      <section className="overflow-hidden rounded-2xl border border-lc-border bg-lc-surface shadow-sm">
        {isLoading ? (
          <div className="space-y-3 p-4 sm:p-6">
            <p className="sr-only">Loading table sessions...</p>
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : sessions.length === 0 ? (
          <div className="p-4 sm:p-6">
            <EmptyState
              title="No table sessions found"
              description={
                statusFilter === "OPEN"
                  ? "There are currently no open table sessions matching your filters."
                  : "Try adjusting your search or status filter."
              }
            />
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-lc-border bg-lc-surface-muted text-xs font-semibold uppercase tracking-wide text-lc-text-secondary">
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
                <tbody className="divide-y divide-lc-border">
                  {sessions.map((session) => (
                    <tr
                      key={session.id}
                      className="transition-colors hover:bg-lc-surface-muted/60"
                    >
                      <td className="px-4 py-3 font-semibold text-lc-text">
                        {session.tableNumber}
                      </td>
                      <td className="px-4 py-3">
                        <SessionStatusBadge status={session.status} />
                      </td>
                      <td className="px-4 py-3 text-lc-text-secondary">
                        {formatSessionDateTime(session.openedAt)}
                      </td>
                      <td className="px-4 py-3 text-lc-text-secondary">
                        {session.closedAt
                          ? formatSessionDateTime(session.closedAt)
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-lc-text-secondary">
                        {session.openedBy?.name ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-lc-text">
                        {session.orderCount}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <PaymentStatusBadge
                            status={session.payment?.status ?? "UNPAID"}
                          />
                          {session.payment ? (
                            <span className="text-xs font-semibold text-lc-text">
                              {formatEtb(session.payment.amount)}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => setDetailSessionId(session.id)}
                          >
                            Details
                          </Button>
                          <Button
                            type="button"
                            variant={
                              session.status === "OPEN" && !session.payment
                                ? "primary"
                                : "secondary"
                            }
                            size="sm"
                            onClick={() => setBillSessionId(session.id)}
                          >
                            {session.status === "OPEN" && !session.payment
                              ? "Bill & Pay"
                              : "Bill"}
                          </Button>
                          {session.status === "OPEN" ? (
                            <Button
                              type="button"
                              variant={session.payment ? "primary" : "secondary"}
                              size="sm"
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

            {/* Mobile & Tablet cards (< 1024px) */}
            <div className="grid grid-cols-1 divide-y divide-lc-border md:grid-cols-2 md:divide-y-0 md:gap-4 md:p-4 lg:hidden">
              {sessions.map((session) => (
                <div
                  key={session.id}
                  className="space-y-3 p-4 md:rounded-xl md:border md:border-lc-border md:bg-lc-surface"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base font-semibold text-lc-text">
                      {session.tableNumber}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <SessionStatusBadge status={session.status} />
                      <PaymentStatusBadge
                        status={session.payment?.status ?? "UNPAID"}
                      />
                    </div>
                  </div>
                  <dl className="grid grid-cols-2 gap-2 text-xs text-lc-text-secondary">
                    <div>
                      <dt className="font-medium">Opened</dt>
                      <dd className="text-lc-text">
                        {formatSessionDateTime(session.openedAt)}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium">Closed</dt>
                      <dd className="text-lc-text">
                        {session.closedAt
                          ? formatSessionDateTime(session.closedAt)
                          : "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium">Opened By</dt>
                      <dd className="text-lc-text">
                        {session.openedBy?.name ?? "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium">Orders / Amount</dt>
                      <dd className="text-lc-text">
                        {session.orderCount} order(s)
                        {session.payment ? ` • ${formatEtb(session.payment.amount)}` : ""}
                      </dd>
                    </div>
                  </dl>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-10 flex-1"
                      onClick={() => setDetailSessionId(session.id)}
                    >
                      Details
                    </Button>
                    <Button
                      type="button"
                      variant={
                        session.status === "OPEN" && !session.payment
                          ? "primary"
                          : "secondary"
                      }
                      className="h-10 flex-1"
                      onClick={() => setBillSessionId(session.id)}
                    >
                      {session.status === "OPEN" && !session.payment
                        ? "Bill & Pay"
                        : "Bill"}
                    </Button>
                    {session.status === "OPEN" ? (
                      <Button
                        type="button"
                        variant={session.payment ? "primary" : "secondary"}
                        className="h-10 flex-1"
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
            <div className="flex flex-col items-center justify-between gap-3 border-t border-lc-border px-4 py-3 text-xs text-lc-text-secondary sm:flex-row">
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
            `Recorded ${formatEtb(payment.amount)} (${formatPaymentMethodLabel(payment.method)}) payment for ${bill.tableNumber}.`,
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
    </PageContainer>
  );
}
