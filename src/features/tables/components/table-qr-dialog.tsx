"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import {
  buildTableQrFilename,
  generateTableQrDataUrl,
} from "@/features/tables/table-client";
import type { AdminTableDto } from "@/features/tables/types";

interface TableQrDialogProps {
  table: AdminTableDto | null;
  onClose: () => void;
}

export function TableQrDialog({ table, onClose }: TableQrDialogProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!table) return;
    let cancelled = false;
    void (async () => {
      try {
        const dataUrl = await generateTableQrDataUrl(table.qrUrl);
        if (!cancelled) {
          setQrDataUrl(dataUrl);
          setQrError(null);
        }
      } catch {
        if (!cancelled) {
          setQrError("Unable to generate QR image.");
          setQrDataUrl(null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [table]);

  const filename = table ? buildTableQrFilename(table.tableNumber) : "";

  async function handleCopyUrl() {
    if (!table) return;
    try {
      await navigator.clipboard.writeText(table.qrUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Dialog
      open={Boolean(table)}
      onClose={onClose}
      titleId="table-qr-dialog-title"
      maxWidth="md"
    >
      {table ? (
        <div className="space-y-5 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold tracking-wide text-lc-primary uppercase">
                Permanent Table QR
              </p>
              <h2
                id="table-qr-dialog-title"
                className="mt-0.5 text-xl font-bold text-lc-text"
              >
                {table.tableNumber}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close QR dialog"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-sm font-medium text-lc-text-secondary transition-colors hover:bg-lc-surface-muted hover:text-lc-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
            >
              ✕
            </button>
          </div>

          <div className="flex flex-col items-center justify-center rounded-xl border border-lc-border bg-lc-surface-muted p-5">
            {qrError ? (
              <p role="alert" className="text-sm font-medium text-lc-danger">
                {qrError}
              </p>
            ) : qrDataUrl ? (
              <div className="rounded-xl bg-white p-3 shadow-xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrDataUrl}
                  alt={`QR code for ${table.tableNumber}`}
                  className="h-56 w-56"
                />
              </div>
            ) : (
              <p className="py-16 text-sm text-lc-text-secondary">
                Generating QR code...
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-lc-text-secondary">
              Permanent Destination URL
            </p>
            <div className="rounded-lg border border-lc-border bg-lc-surface-muted px-3 py-2 text-xs break-all text-lc-text">
              {table.qrUrl}
            </div>
            <p className="text-[11px] text-lc-text-secondary">
              This QR code remains permanent even if the table is renamed or
              deactivated.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              variant="secondary"
              onClick={handleCopyUrl}
              className="h-11 flex-1 sm:h-10"
            >
              {copied ? "Copied!" : "Copy URL"}
            </Button>
            {qrDataUrl ? (
              <a
                href={qrDataUrl}
                download={filename}
                className="inline-flex h-11 flex-1 items-center justify-center rounded-lg bg-lc-primary px-4 text-sm font-semibold text-lc-primary-foreground transition-colors hover:bg-lc-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary sm:h-10"
              >
                Download QR PNG
              </a>
            ) : (
              <Button type="button" disabled className="h-11 flex-1 sm:h-10">
                Download QR PNG
              </Button>
            )}
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}
