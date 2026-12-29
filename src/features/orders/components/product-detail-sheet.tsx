"use client";

import { useEffect, useState } from "react";
import { formatEtb } from "@/lib/utils/currency";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { PublicMenuProductDto } from "@/features/menu/types";
import { MAX_ITEM_QUANTITY } from "@/features/orders/schemas";

interface ProductDetailSheetProps {
  product: PublicMenuProductDto | null;
  currentCartQuantity: number;
  onClose: () => void;
  onConfirmAdd: (product: PublicMenuProductDto, quantity: number) => void;
}

export function ProductDetailSheet({
  product,
  currentCartQuantity,
  onClose,
  onConfirmAdd,
}: ProductDetailSheetProps) {
  const [quantity, setQuantity] = useState(() =>
    currentCartQuantity > 0 ? currentCartQuantity : 1,
  );

  useEffect(() => {
    if (!product) return;
    void Promise.resolve().then(() => {
      setQuantity(currentCartQuantity > 0 ? currentCartQuantity : 1);
    });
  }, [product, currentCartQuantity]);

  if (!product) {
    return (
      <Dialog
        open={false}
        onClose={onClose}
        titleId="product-detail-title"
        variant="sheet"
        maxWidth="md"
      />
    );
  }

  const unitPrice = Number.parseFloat(product.price);
  const lineTotal = Number.isFinite(unitPrice)
    ? (unitPrice * quantity).toFixed(2)
    : product.price;

  return (
    <Dialog
      open={Boolean(product)}
      onClose={onClose}
      titleId="product-detail-title"
      variant="sheet"
      maxWidth="md"
    >
      <div className="space-y-5 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="product-detail-title"
              className="text-xl font-bold tracking-tight text-lc-text"
            >
              {product.name}
            </h2>
            <p className="mt-1 text-base font-bold text-lc-primary">
              {formatEtb(product.price)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-semibold text-lc-text-secondary transition-colors hover:bg-lc-surface-elevated hover:text-lc-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
          >
            ✕
          </button>
        </div>

        {product.imageUrl ? (
          <div className="overflow-hidden rounded-xl border border-lc-border bg-lc-surface-elevated">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={product.imageUrl}
              alt={product.name}
              decoding="async"
              className="h-52 w-full object-cover sm:h-60"
            />
          </div>
        ) : (
          <div className="flex h-36 w-full items-center justify-center rounded-xl border border-lc-border bg-lc-surface-elevated text-xs font-medium text-lc-text-secondary">
            No product image available
          </div>
        )}

        <div className="space-y-2">
          {!product.isAvailable ? (
            <Badge variant="neutral">Currently Unavailable</Badge>
          ) : null}
          {product.description ? (
            <p className="text-sm leading-relaxed text-lc-text-secondary">
              {product.description}
            </p>
          ) : (
            <p className="text-sm italic text-lc-text-secondary">
              Freshly prepared to order at Little Canada.
            </p>
          )}
        </div>

        {product.isAvailable ? (
          <div className="space-y-4 border-t border-lc-border pt-4">
            <div className="flex items-center justify-between gap-4">
              <span className="text-sm font-semibold text-lc-text">
                Quantity
              </span>
              <div className="inline-flex items-center rounded-xl border border-lc-border bg-lc-surface-elevated">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  disabled={quantity <= 1}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="flex h-11 w-11 items-center justify-center rounded-l-xl text-base font-bold text-lc-text transition-colors hover:bg-lc-surface disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
                >
                  −
                </button>
                <span
                  aria-label="Selected quantity"
                  className="min-w-10 text-center text-sm font-bold text-lc-text"
                >
                  {quantity}
                </span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  disabled={quantity >= MAX_ITEM_QUANTITY}
                  onClick={() =>
                    setQuantity((q) => Math.min(MAX_ITEM_QUANTITY, q + 1))
                  }
                  className="flex h-11 w-11 items-center justify-center rounded-r-xl text-base font-bold text-lc-text transition-colors hover:bg-lc-surface disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
                >
                  +
                </button>
              </div>
            </div>

            <Button
              type="button"
              variant="primary"
              className="h-12 w-full text-base"
              onClick={() => {
                onConfirmAdd(product, quantity);
                onClose();
              }}
            >
              {currentCartQuantity > 0
                ? `Update Cart • ${formatEtb(lineTotal)}`
                : `Add to Order • ${formatEtb(lineTotal)}`}
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            variant="secondary"
            disabled
            className="h-11 w-full"
          >
            Unavailable
          </Button>
        )}
      </div>
    </Dialog>
  );
}
