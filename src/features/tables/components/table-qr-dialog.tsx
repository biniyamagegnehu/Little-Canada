"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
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

  if (!table) return null;

  const filename = buildTableQrFilename(table.tableNumber);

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
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="table-qr-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-lg">
        <div aria-hidden="true" className="h-1.5 w-full bg-[#D80621]" />
        <div className="space-y-5 p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold tracking-wide text-[#D80621] uppercase">
                Permanent Table QR
              </p>
              <h2
                id="table-qr-dialog-title"
                className="mt-0.5 text-xl font-bold text-[#222222]"
              >
                {table.tableNumber}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close QR dialog"
              className="rounded-lg px-2.5 py-1 text-sm font-medium text-[#6B7280] hover:bg-[#F5F5F5] hover:text-[#222222]"
            >
              Close
            </button>
          </div>

          <div className="flex flex-col items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F5F5F5] p-5">
            {qrError ? (
              <p role="alert" className="text-sm font-medium text-[#D80621]">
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
              <p className="py-16 text-sm text-[#6B7280]">
                Generating QR code...
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#6B7280]">
              Permanent Destination URL
            </p>
            <div className="rounded-lg border border-[#E5E7EB] bg-[#F5F5F5] px-3 py-2 text-xs break-all text-[#222222]">
              {table.qrUrl}
            </div>
            <p className="text-[11px] text-[#6B7280]">
              This QR code remains permanent even if the table is renamed or
              deactivated.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              variant="secondary"
              onClick={handleCopyUrl}
              className="flex-1"
            >
              {copied ? "Copied!" : "Copy URL"}
            </Button>
            {qrDataUrl ? (
              <a
                href={qrDataUrl}
                download={filename}
                className="inline-flex flex-1 items-center justify-center rounded-lg bg-[#D80621] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#B8051C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D80621]"
              >
                Download QR PNG
              </a>
            ) : (
              <Button type="button" disabled className="flex-1">
                Download QR PNG
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
