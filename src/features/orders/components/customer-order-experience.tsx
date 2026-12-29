"use client";

import { useCallback, useEffect, useState } from "react";
import { BrandWordmark } from "@/components/shared/brand-wordmark";
import {
  MobileBottomNav,
  type MobileBottomNavItem,
} from "@/components/shared/mobile-bottom-nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatEtb } from "@/lib/utils/currency";
import { CustomerOrderTracker } from "@/features/orders/components/customer-order-tracker";
import { OrderConfirmationView } from "@/features/orders/components/order-confirmation-view";
import { OrderReviewDialog } from "@/features/orders/components/order-review-dialog";
import { ProductDetailSheet } from "@/features/orders/components/product-detail-sheet";
import {
  addToCart,
  calculateCartEstimate,
  createEmptyCart,
  fetchPublicMenu,
  generateClientIdempotencyKey,
  reconcileCartWithMenu,
  removeFromCart,
  submitPublicOrder,
  updateCartQuantity,
  validateOrderBeforeSubmit,
  verifyTableQr,
  type CartPriceChange,
  type CartState,
} from "@/features/orders/customer-client";
import type { CustomerOrderDto } from "@/features/orders/types";
import type { PublicMenuDto, PublicMenuProductDto } from "@/features/menu/types";
import type { PublicTableVerificationDto } from "@/features/tables/types";

interface CustomerOrderExperienceProps {
  qrToken: string;
}

export function CustomerOrderExperience({
  qrToken,
}: CustomerOrderExperienceProps) {
  // Verification state
  const [isVerifying, setIsVerifying] = useState(true);
  const [verification, setVerification] =
    useState<PublicTableVerificationDto | null>(null);
  const [verifyError, setVerifyError] = useState<{
    status: number;
    message: string;
  } | null>(null);
  const [verifyRefreshKey, setVerifyRefreshKey] = useState(0);

  // Menu state
  const [isLoadingMenu, setIsLoadingMenu] = useState(false);
  const [menu, setMenu] = useState<PublicMenuDto | null>(null);
  const [menuError, setMenuError] = useState<string | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("ALL");
  const [menuRefreshKey, setMenuRefreshKey] = useState(0);

  // Table-isolated cart & idempotency key state
  const [cart, setCart] = useState<CartState>(() => createEmptyCart(qrToken));
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    generateClientIdempotencyKey(),
  );
  const [cartNotice, setCartNotice] = useState<string | null>(null);

  // Review & submission state
  const [reviewOpen, setReviewOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [priceChanges, setPriceChanges] = useState<CartPriceChange[]>([]);
  const [removedUnavailable, setRemovedUnavailable] = useState<string[]>([]);

  // Short-lived in-memory confirmation (trackingToken stays only in React state)
  const [confirmedOrder, setConfirmedOrder] =
    useState<CustomerOrderDto | null>(null);
  const [isTrackingConfirmed, setIsTrackingConfirmed] = useState(false);
  const [selectedProduct, setSelectedProduct] =
    useState<PublicMenuProductDto | null>(null);

  // Isolate cart and idempotency key if qrToken route changes
  useEffect(() => {
    void (async () => {
      await Promise.resolve();
      setCart((prev) =>
        prev.qrToken === qrToken ? prev : createEmptyCart(qrToken),
      );
      setIdempotencyKey(generateClientIdempotencyKey());
      setConfirmedOrder(null);
      setIsTrackingConfirmed(false);
      setReviewOpen(false);
      setSubmitError(null);
      setPriceChanges([]);
      setRemovedUnavailable([]);
    })();
  }, [qrToken]);

  // Verify QR + active session
  useEffect(() => {
    let cancelled = false;

    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setIsVerifying(true);
      setVerifyError(null);

      const res = await verifyTableQr(qrToken);
      if (cancelled) return;

      if (!res.ok) {
        setVerification(null);
        setVerifyError({ status: res.status, message: res.message });
        setIsVerifying(false);
        return;
      }

      setVerification(res.data);
      setVerifyError(null);
      setIsVerifying(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [qrToken, verifyRefreshKey]);

  // Load public menu when ordering is allowed
  useEffect(() => {
    if (!verification?.canOrder) return;

    let cancelled = false;
    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setIsLoadingMenu(true);
      setMenuError(null);

      const res = await fetchPublicMenu();
      if (cancelled) return;

      if (!res.ok) {
        setMenu(null);
        setMenuError(res.message);
        setIsLoadingMenu(false);
        return;
      }

      setMenu(res.data);
      setMenuError(null);
      setIsLoadingMenu(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [verification?.canOrder, menuRefreshKey]);

  const retryVerification = useCallback(() => {
    setVerifyRefreshKey((k) => k + 1);
  }, []);

  const retryMenu = useCallback(() => {
    setMenuRefreshKey((k) => k + 1);
  }, []);

  function handleAddProduct(product: PublicMenuProductDto) {
    const result = addToCart(cart, product);
    setCart(result.cart);
    setCartNotice(result.error);
  }

  function handleConfirmProductDetail(
    product: PublicMenuProductDto,
    quantity: number,
  ) {
    const existing = cart.items.find((i) => i.productId === product.id);
    if (existing) {
      handleUpdateQuantity(product.id, quantity);
      return;
    }
    const added = addToCart(cart, product);
    if (added.error) {
      setCart(added.cart);
      setCartNotice(added.error);
      return;
    }
    if (quantity > 1) {
      const updated = updateCartQuantity(added.cart, product.id, quantity);
      setCart(updated.cart);
      setCartNotice(updated.error);
      return;
    }
    setCart(added.cart);
    setCartNotice(added.error);
  }

  function handleUpdateQuantity(productId: string, nextQuantity: number) {
    const result = updateCartQuantity(cart, productId, nextQuantity);
    setCart(result.cart);
    setCartNotice(result.error);
    setSubmitError(null);
  }

  function handleRemoveItem(productId: string) {
    setCart((prev) => removeFromCart(prev, productId));
    setSubmitError(null);
  }

  async function handleSubmitOrder() {
    if (isSubmitting) return;

    setSubmitError(null);
    setPriceChanges([]);
    setRemovedUnavailable([]);

    if (cart.qrToken !== qrToken) {
      setSubmitError(
        "Your cart does not match this table QR code. Please rebuild your order.",
      );
      return;
    }

    const validation = validateOrderBeforeSubmit(cart);
    if (!validation.valid) {
      setSubmitError(validation.message);
      return;
    }

    setIsSubmitting(true);
    try {
      // Reconcile displayed prices & availability against latest public menu
      const latestMenuRes = await fetchPublicMenu();
      let activeCart = cart;
      if (latestMenuRes.ok) {
        setMenu(latestMenuRes.data);
        const reconciled = reconcileCartWithMenu(cart, latestMenuRes.data);
        if (reconciled.hasChanges) {
          setCart(reconciled.reconciledCart);
          setPriceChanges(reconciled.priceChanges);
          setRemovedUnavailable(reconciled.removedUnavailable);
          // Cart contents changed -> generate a fresh idempotency key for the updated payload
          setIdempotencyKey(generateClientIdempotencyKey());
          return;
        }
        activeCart = reconciled.reconciledCart;
      }

      const submitRes = await submitPublicOrder(
        {
          qrToken: activeCart.qrToken,
          items: activeCart.items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
          })),
          notes: activeCart.notes,
        },
        idempotencyKey,
      );

      if (!submitRes.ok) {
        setSubmitError(submitRes.message);
        if (submitRes.status === 409 && submitRes.message.includes("Idempotency-Key")) {
          setIdempotencyKey(generateClientIdempotencyKey());
        }
        return;
      }

      setConfirmedOrder(submitRes.data);
      setReviewOpen(false);
      setCart(createEmptyCart(qrToken));
      setSubmitError(null);
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleStartNewOrder() {
    setConfirmedOrder(null);
    setIsTrackingConfirmed(false);
    setCart(createEmptyCart(qrToken));
    setIdempotencyKey(generateClientIdempotencyKey());
    setSubmitError(null);
    setPriceChanges([]);
    setRemovedUnavailable([]);
    setMenuRefreshKey((k) => k + 1);
  }

  const { totalItems, estimatedTotal } = calculateCartEstimate(cart.items);
  const activeCategories = (menu?.categories ?? []).filter(
    (c) => c.products.length > 0,
  );
  const visibleCategories =
    selectedCategoryId === "ALL"
      ? activeCategories
      : activeCategories.filter((c) => c.id === selectedCategoryId);

  const mobileNavItems: MobileBottomNavItem[] = confirmedOrder
    ? [
        {
          key: "menu",
          label: "Menu",
          onClick: handleStartNewOrder,
          icon: (
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-4 w-4 shrink-0">
              <path strokeLinecap="round" d="M4 5.5h12M4 10h12M4 14.5h8" />
            </svg>
          ),
        },
        {
          key: "track",
          label: "Track",
          active: isTrackingConfirmed,
          onClick: () => setIsTrackingConfirmed(true),
          icon: (
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-4 w-4 shrink-0">
              <circle cx="10" cy="10" r="6.5" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M10 6.5V10l2.5 1.5" />
            </svg>
          ),
        },
        {
          key: "summary",
          label: "Order",
          active: !isTrackingConfirmed,
          onClick: () => setIsTrackingConfirmed(false),
          icon: (
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-4 w-4 shrink-0">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 3.5h10v13l-2.5-1.5L10 16.5 7.5 15 5 16.5v-13Z" />
              <path strokeLinecap="round" d="M8 7.5h4M8 10.5h4" />
            </svg>
          ),
        },
      ]
    : [
        {
          key: "menu",
          label: "Menu",
          active: !reviewOpen,
          onClick: () => {
            setReviewOpen(false);
            window.scrollTo({ top: 0, behavior: "smooth" });
          },
          icon: (
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-4 w-4 shrink-0">
              <path strokeLinecap="round" d="M4 5.5h12M4 10h12M4 14.5h8" />
            </svg>
          ),
        },
        {
          key: "cart",
          label: "Cart",
          active: reviewOpen,
          badge: totalItems,
          onClick: () => {
            setSubmitError(null);
            setReviewOpen(true);
          },
          icon: (
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-4 w-4 shrink-0">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 4h2l1.6 7.5a1 1 0 0 0 1 .8h6.9a1 1 0 0 0 1-.8L17 6.5H6" />
              <circle cx="8.5" cy="15.5" r="1.25" />
              <circle cx="14.5" cy="15.5" r="1.25" />
            </svg>
          ),
        },
        {
          key: "home",
          label: "Home",
          href: "/",
          icon: (
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-4 w-4 shrink-0">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.5 9.5 10 4l6.5 5.5" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M5.5 8.5v7.25a.75.75 0 0 0 .75.75h7.5a.75.75 0 0 0 .75-.75V8.5" />
            </svg>
          ),
        },
      ];

  return (
    <div className="min-h-screen bg-lc-bg pb-40 text-lc-text md:pb-28">
      {/* Top Canadian accent + compact mobile-first header */}
      <header className="sticky top-0 z-30 border-b border-lc-border bg-lc-surface/95 backdrop-blur">
        <div aria-hidden="true" className="h-1.5 w-full bg-lc-primary" />
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-4 py-2.5 sm:py-3">
          <BrandWordmark subtitle="Table Ordering" />
          <div className="flex items-center gap-2">
            {confirmedOrder && !isTrackingConfirmed ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setIsTrackingConfirmed(true)}
                className="h-9"
              >
                Track Order
              </Button>
            ) : null}
            {verification ? (
              <div className="rounded-xl border border-lc-primary/25 bg-lc-primary/10 px-2.5 py-1 text-right">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-lc-text-secondary">
                  Table
                </p>
                <p className="text-xs font-bold text-lc-primary sm:text-sm">
                  {verification.tableNumber}
                </p>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-5 px-4 py-5 sm:py-6">
        {isVerifying ? (
          <section className="rounded-2xl border border-lc-border bg-lc-surface p-8 text-center shadow-sm">
            <p className="text-sm font-medium text-lc-text-secondary">
              Verifying your table QR code...
            </p>
          </section>
        ) : verifyError ? (
          <section
            role="alert"
            className="space-y-4 rounded-2xl border border-lc-danger-border bg-lc-surface p-6 text-center shadow-sm"
          >
            <h1 className="text-xl font-bold text-lc-text">
              {verifyError.status === 404 || verifyError.status === 400
                ? "Invalid Table QR Code"
                : "Unable to Verify Table"}
            </h1>
            <p className="text-sm text-lc-text-secondary">
              {verifyError.status === 404 || verifyError.status === 400
                ? "This QR code is not recognized. Please scan the QR code on your table again or ask a staff member for assistance."
                : verifyError.message}
            </p>
            <Button type="button" variant="primary" onClick={retryVerification}>
              Try Again
            </Button>
          </section>
        ) : verification && !verification.canOrder ? (
          <section className="space-y-4 rounded-2xl border border-lc-border bg-lc-surface p-6 text-center shadow-sm">
            <h1 className="text-xl font-bold text-lc-text">
              {verification.status === "INACTIVE"
                ? "Table Ordering Unavailable"
                : "Waiting for Staff to Open Table"}
            </h1>
            <p className="text-sm text-lc-text-secondary">
              {verification.status === "INACTIVE"
                ? `${verification.tableNumber} is currently inactive. Please contact a staff member for assistance.`
                : `${verification.tableNumber} does not have an open dining session yet. Please ask a staff member to open your table session, then tap Check Again.`}
            </p>
            <Button type="button" variant="primary" onClick={retryVerification}>
              Check Again
            </Button>
          </section>
        ) : confirmedOrder ? (
          isTrackingConfirmed ? (
            <CustomerOrderTracker
              token={confirmedOrder.trackingToken}
              embedded
              onStartNewOrder={handleStartNewOrder}
            />
          ) : (
            <OrderConfirmationView
              order={confirmedOrder}
              onTrackOrder={() => setIsTrackingConfirmed(true)}
              onStartNewOrder={handleStartNewOrder}
            />
          )
        ) : (
          <>
            {cartNotice ? (
              <div
                role="status"
                className="flex items-center justify-between gap-2 rounded-xl border border-lc-warning/30 bg-lc-warning-bg px-4 py-2.5 text-xs font-medium text-lc-warning"
              >
                <span>{cartNotice}</span>
                <button
                  type="button"
                  onClick={() => setCartNotice(null)}
                  className="font-bold hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
                >
                  Dismiss
                </button>
              </div>
            ) : null}

            {isLoadingMenu ? (
              <section className="rounded-2xl border border-lc-border bg-lc-surface p-8 text-center text-sm text-lc-text-secondary shadow-sm">
                Loading menu...
              </section>
            ) : menuError ? (
              <section
                role="alert"
                className="space-y-3 rounded-2xl border border-lc-danger-border bg-lc-surface p-6 text-center shadow-sm"
              >
                <p className="text-sm font-medium text-lc-danger">
                  {menuError}
                </p>
                <Button type="button" variant="primary" onClick={retryMenu}>
                  Retry Menu
                </Button>
              </section>
            ) : activeCategories.length === 0 ? (
              <section className="rounded-2xl border border-dashed border-lc-border bg-lc-surface p-8 text-center shadow-sm">
                <h1 className="text-lg font-semibold text-lc-text">
                  Menu Currently Empty
                </h1>
                <p className="mt-1 text-sm text-lc-text-secondary">
                  No items are currently available for ordering. Please check
                  with our staff.
                </p>
              </section>
            ) : (
              <>
                {/* Horizontally Scrollable Category Pills */}
                <nav
                  aria-label="Menu categories"
                  className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1"
                >
                  <button
                    type="button"
                    aria-pressed={selectedCategoryId === "ALL"}
                    onClick={() => setSelectedCategoryId("ALL")}
                    className={`min-h-9 shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary ${
                      selectedCategoryId === "ALL"
                        ? "bg-lc-primary text-white shadow-xs"
                        : "border border-lc-border bg-lc-surface text-lc-text hover:bg-lc-surface-elevated"
                    }`}
                  >
                    All Items
                  </button>
                  {activeCategories.map((category) => (
                    <button
                      key={category.id}
                      type="button"
                      aria-pressed={selectedCategoryId === category.id}
                      onClick={() => setSelectedCategoryId(category.id)}
                      className={`min-h-9 shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary ${
                        selectedCategoryId === category.id
                          ? "bg-lc-primary text-white shadow-xs"
                          : "border border-lc-border bg-lc-surface text-lc-text hover:bg-lc-surface-elevated"
                      }`}
                    >
                      {category.name}
                    </button>
                  ))}
                </nav>

                {/* Menu Sections */}
                <div className="space-y-6">
                  {visibleCategories.map((category) => (
                    <section key={category.id} className="space-y-3">
                      <div>
                        <h2 className="text-lg font-bold text-lc-text">
                          {category.name}
                        </h2>
                        {category.description ? (
                          <p className="text-xs text-lc-text-secondary">
                            {category.description}
                          </p>
                        ) : null}
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {category.products.map((product) => {
                          const inCart = cart.items.find(
                            (i) => i.productId === product.id,
                          );

                          return (
                            <article
                              key={product.id}
                              className={`flex flex-col justify-between gap-3 rounded-2xl border border-lc-border bg-lc-surface p-4 shadow-xs transition-shadow hover:shadow-sm ${
                                product.isAvailable ? "" : "opacity-75"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => setSelectedProduct(product)}
                                aria-label={`View details for ${product.name}`}
                                className="flex w-full gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary rounded-xl"
                              >
                                {product.imageUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={product.imageUrl}
                                    alt={product.name}
                                    loading="lazy"
                                    decoding="async"
                                    className="h-20 w-20 shrink-0 rounded-xl border border-lc-border bg-lc-surface-elevated object-cover sm:h-24 sm:w-24"
                                  />
                                ) : null}
                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex items-start justify-between gap-2">
                                    <h3 className="text-sm font-bold text-lc-text">
                                      {product.name}
                                    </h3>
                                    <span className="shrink-0 text-sm font-bold text-lc-primary">
                                      {formatEtb(product.price)}
                                    </span>
                                  </div>
                                  {product.description ? (
                                    <p className="line-clamp-2 text-xs text-lc-text-secondary">
                                      {product.description}
                                    </p>
                                  ) : null}
                                  <div className="flex items-center gap-2 pt-0.5">
                                    {!product.isAvailable ? (
                                      <Badge variant="neutral">
                                        Unavailable
                                      </Badge>
                                    ) : (
                                      <span className="text-[11px] font-medium text-lc-text-secondary underline-offset-2 hover:underline">
                                        View details
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </button>

                              <div className="pt-1">
                                {!product.isAvailable ? (
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    disabled
                                    className="h-10 w-full"
                                  >
                                    Unavailable
                                  </Button>
                                ) : inCart ? (
                                  <div className="flex items-center justify-between rounded-xl border border-lc-primary/30 bg-lc-primary/10 px-2 py-1">
                                    <button
                                      type="button"
                                      aria-label={`Decrease ${product.name} quantity`}
                                      onClick={() =>
                                        handleUpdateQuantity(
                                          product.id,
                                          inCart.quantity - 1,
                                        )
                                      }
                                      className="flex h-9 w-10 items-center justify-center rounded-lg text-base font-bold text-lc-primary transition-colors hover:bg-lc-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
                                    >
                                      −
                                    </button>
                                    <span className="text-sm font-bold text-lc-text">
                                      {inCart.quantity} in cart
                                    </span>
                                    <button
                                      type="button"
                                      aria-label={`Increase ${product.name} quantity`}
                                      onClick={() =>
                                        handleUpdateQuantity(
                                          product.id,
                                          inCart.quantity + 1,
                                        )
                                      }
                                      className="flex h-9 w-10 items-center justify-center rounded-lg text-base font-bold text-lc-primary transition-colors hover:bg-lc-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary"
                                    >
                                      +
                                    </button>
                                  </div>
                                ) : (
                                  <Button
                                    type="button"
                                    variant="primary"
                                    className="h-10 w-full"
                                    onClick={() => handleAddProduct(product)}
                                  >
                                    Add to Order
                                  </Button>
                                )}
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </main>

      {/* Sticky Bottom Cart Bar */}
      {verification?.canOrder && !confirmedOrder && totalItems > 0 ? (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-lc-border bg-lc-surface/95 px-4 py-3 shadow-lg backdrop-blur md:bottom-0">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-lc-text-secondary">
                {totalItems} item(s) • Estimated
              </p>
              <p className="text-base font-bold text-lc-text">
                {formatEtb(estimatedTotal)}
              </p>
            </div>
            <Button
              type="button"
              variant="primary"
              className="h-11 px-6 text-sm"
              onClick={() => {
                setSubmitError(null);
                setReviewOpen(true);
              }}
            >
              Review Order ({totalItems})
            </Button>
          </div>
        </div>
      ) : null}

      <ProductDetailSheet
        product={selectedProduct}
        currentCartQuantity={
          selectedProduct
            ? (cart.items.find((i) => i.productId === selectedProduct.id)
                ?.quantity ?? 0)
            : 0
        }
        onClose={() => setSelectedProduct(null)}
        onConfirmAdd={handleConfirmProductDetail}
      />

      <OrderReviewDialog
        open={reviewOpen}
        tableNumber={verification?.tableNumber ?? ""}
        cart={cart}
        isSubmitting={isSubmitting}
        errorMessage={submitError}
        priceChanges={priceChanges}
        removedUnavailable={removedUnavailable}
        onClose={() => setReviewOpen(false)}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onUpdateNotes={(notes) =>
          setCart((prev) => ({ ...prev, notes }))
        }
        onSubmitOrder={() => void handleSubmitOrder()}
      />

      <MobileBottomNav
        ariaLabel="Customer ordering navigation"
        items={mobileNavItems}
      />
    </div>
  );
}
