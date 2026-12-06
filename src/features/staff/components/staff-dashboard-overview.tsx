"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/spinner";
import { fetchAdminTableSessions } from "@/features/table-sessions/session-client";
import type { AdminTableSessionSummaryDto } from "@/features/table-sessions/types";
import { fetchAdminTables } from "@/features/tables/table-client";

interface StaffDashboardOverviewProps {
  staffName: string;
}

export function StaffDashboardOverview({
  staffName,
}: StaffDashboardOverviewProps) {
  const [openSessions, setOpenSessions] = useState<
    AdminTableSessionSummaryDto[]
  >([]);
  const [activeTablesCount, setActiveTablesCount] = useState<number | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const reload = useCallback(() => {
    setIsLoading(true);
    setLoadError(null);
    setRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [sessionsRes, tablesRes] = await Promise.all([
        fetchAdminTableSessions({ status: "OPEN", page: 1, pageSize: 100 }),
        fetchAdminTables({ isActive: "true", page: 1, pageSize: 100 }),
      ]);

      if (cancelled) return;

      if (!sessionsRes.ok && !tablesRes.ok) {
        setLoadError(sessionsRes.message);
        setIsLoading(false);
        return;
      }

      if (sessionsRes.ok) {
        setOpenSessions(sessionsRes.data.items);
      }
      if (tablesRes.ok) {
        setActiveTablesCount(tablesRes.data.pagination.total);
      }

      setLoadError(
        !sessionsRes.ok
          ? sessionsRes.message
          : !tablesRes.ok
            ? tablesRes.message
            : null,
      );
      setIsLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const paymentNeededCount = openSessions.filter(
    (s) => s.orderCount > 0 && s.payment?.status !== "PAID",
  ).length;

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        eyebrow="Front of House"
        title="Staff Overview"
        description={`Welcome, ${staffName}. Open dining sessions, share table QR codes, and record café payments inside Table Sessions.`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/tables">
              <Button type="button" variant="secondary" className="h-10">
                Tables &amp; QR
              </Button>
            </Link>
            <Link href="/admin/table-sessions">
              <Button type="button" variant="primary" className="h-10">
                Table Sessions
              </Button>
            </Link>
          </div>
        }
      />

      {loadError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-lc-danger-border bg-lc-danger-bg px-4 py-3 text-sm text-lc-danger"
        >
          <span>{loadError}</span>
          <Button type="button" variant="secondary" size="sm" onClick={reload}>
            Retry
          </Button>
        </div>
      ) : null}

      {/* Summary Metrics (backed by existing endpoints) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardDescription>Open Table Sessions</CardDescription>
            <CardTitle className="text-2xl">
              {isLoading ? (
                <Skeleton className="h-8 w-16" />
              ) : (
                openSessions.length
              )}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>Payment Needed</CardDescription>
            <CardTitle className="text-2xl">
              {isLoading ? (
                <Skeleton className="h-8 w-16" />
              ) : (
                paymentNeededCount
              )}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>Active Dining Tables</CardDescription>
            <CardTitle className="text-2xl">
              {isLoading ? (
                <Skeleton className="h-8 w-16" />
              ) : (
                (activeTablesCount ?? "—")
              )}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Tables &amp; QR Codes</CardTitle>
            <CardDescription>
              View dining tables, preview permanent QR codes, and copy or
              download printable QR posters.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/admin/tables">
              <Button type="button" variant="secondary" className="h-10">
                Open Tables &amp; QR
              </Button>
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Table Sessions &amp; Payments</CardTitle>
            <CardDescription>
              Open new table sessions for arriving guests, review session bills,
              record café payments, and close sessions.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/admin/table-sessions">
              <Button type="button" variant="primary" className="h-10">
                Manage Table Sessions
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Active Open Sessions List */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Active Open Sessions</CardTitle>
              <CardDescription>
                Sessions currently open for QR ordering and café payment.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={reload}
              disabled={isLoading}
            >
              Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2.5">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : openSessions.length === 0 ? (
            <EmptyState
              title="No open table sessions"
              description="Open a session when guests are seated so they can scan the table QR code and place orders."
              action={
                <Link href="/admin/table-sessions">
                  <Button type="button" variant="primary" className="h-10">
                    Go to Table Sessions
                  </Button>
                </Link>
              }
            />
          ) : (
            <ul className="divide-y divide-lc-border rounded-xl border border-lc-border">
              {openSessions.slice(0, 8).map((session) => {
                const isPaid = session.payment?.status === "PAID";
                return (
                  <li
                    key={session.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-lc-text">
                        {session.tableNumber}
                      </p>
                      <p className="text-xs text-lc-text-secondary">
                        {session.orderCount} order(s)
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {isPaid ? (
                        <Badge variant="success">Paid</Badge>
                      ) : session.orderCount > 0 ? (
                        <Badge variant="warning">Payment Needed</Badge>
                      ) : (
                        <Badge variant="neutral">No Orders Yet</Badge>
                      )}
                      <Link href="/admin/table-sessions">
                        <Button type="button" variant="secondary" size="sm">
                          Manage
                        </Button>
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </PageContainer>
  );
}
