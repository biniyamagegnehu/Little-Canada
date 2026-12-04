"use client";

import { useCallback, useEffect, useState } from "react";
import { BrandWordmark } from "@/components/shared/brand-wordmark";
import { Button } from "@/components/ui/button";
import { CustomerOrderTracker } from "@/features/orders/components/customer-order-tracker";
import { OrderConfirmationView } from "@/features/orders/components/order-confirmation-view";
import { OrderReviewDialog } from "@/features/orders/components/order-review-dialog";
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
import type { PublicMenuDto } from "@/features/menu/types";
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

  function handleAddProduct(product: PublicMenuDto["categories"][number]["products"][number]) {
    const result = addToCart(cart, product);
    setCart(result.cart);
    setCartNotice(result.error);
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

  return (
    <div className="min-h-screen bg-[#F5F5F5] pb-24 text-[#222222]">
      {/* Top Canadian flag accent + header */}
      <header className="sticky top-0 z-30 border-b border-[#E5E7EB] bg-white">
        <div aria-hidden="true" className="h-1.5 w-full bg-[#D80621]" />
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <BrandWordmark subtitle="Table Ordering" />
          {verification ? (
            <div className="rounded-xl border border-[#D80621]/25 bg-[#D80621]/5 px-3 py-1.5 text-right">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#6B7280]">
                Table
              </p>
              <p className="text-sm font-bold text-[#D80621]">
                {verification.tableNumber}
              </p>
            </div>
          ) : null}
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-5 px-4 py-6">
        {isVerifying ? (
          <section className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center shadow-sm">
            <p className="text-sm font-medium text-[#6B7280]">
              Verifying your table QR code...
            </p>
          </section>
        ) : verifyError ? (
          <section
            role="alert"
            className="space-y-4 rounded-2xl border border-[#D80621]/30 bg-white p-6 text-center shadow-sm"
          >
            <h1 className="text-xl font-bold text-[#222222]">
              {verifyError.status === 404 || verifyError.status === 400
                ? "Invalid Table QR Code"
                : "Unable to Verify Table"}
            </h1>
            <p className="text-sm text-[#6B7280]">
              {verifyError.status === 404 || verifyError.status === 400
                ? "This QR code is not recognized. Please scan the QR code on your table again or ask a staff member for assistance."
                : verifyError.message}
            </p>
            <Button type="button" variant="primary" onClick={retryVerification}>
              Try Again
            </Button>
          </section>
        ) : verification && !verification.canOrder ? (
          <section className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-6 text-center shadow-sm">
            <h1 className="text-xl font-bold text-[#222222]">
              {verification.status === "INACTIVE"
                ? "Table Ordering Unavailable"
                : "Waiting for Staff to Open Table"}
            </h1>
            <p className="text-sm text-[#6B7280]">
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
                className="flex items-center justify-between gap-2 rounded-xl border border-[#92400E]/30 bg-[#FEF3C7] px-4 py-2.5 text-xs font-medium text-[#92400E]"
              >
                <span>{cartNotice}</span>
                <button
                  type="button"
                  onClick={() => setCartNotice(null)}
                  className="font-bold hover:underline"
                >
                  Dismiss
                </button>
              </div>
            ) : null}

            {isLoadingMenu ? (
              <section className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#6B7280] shadow-sm">
                Loading menu...
              </section>
            ) : menuError ? (
              <section
                role="alert"
                className="space-y-3 rounded-2xl border border-[#D80621]/30 bg-white p-6 text-center shadow-sm"
              >
                <p className="text-sm font-medium text-[#D80621]">
                  {menuError}
                </p>
                <Button type="button" variant="primary" onClick={retryMenu}>
                  Retry Menu
                </Button>
              </section>
            ) : activeCategories.length === 0 ? (
              <section className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white p-8 text-center shadow-sm">
                <h1 className="text-lg font-semibold text-[#222222]">
                  Menu Currently Empty
                </h1>
                <p className="mt-1 text-sm text-[#6B7280]">
                  No items are currently available for ordering. Please check
                  with our staff.
                </p>
              </section>
            ) : (
              <>
                {/* Category Navigation Pills */}
                <nav
                  aria-label="Menu categories"
                  className="flex gap-2 overflow-x-auto pb-1"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedCategoryId("ALL")}
                    className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D80621] ${
                      selectedCategoryId === "ALL"
                        ? "bg-[#D80621] text-white"
                        : "border border-[#E5E7EB] bg-white text-[#222222] hover:bg-[#F5F5F5]"
                    }`}
                  >
                    All Items
                  </button>
                  {activeCategories.map((category) => (
                    <button
                      key={category.id}
                      type="button"
                      onClick={() => setSelectedCategoryId(category.id)}
                      className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D80621] ${
                        selectedCategoryId === category.id
                          ? "bg-[#D80621] text-white"
                          : "border border-[#E5E7EB] bg-white text-[#222222] hover:bg-[#F5F5F5]"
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
                        <h2 className="text-lg font-bold text-[#222222]">
                          {category.name}
                        </h2>
                        {category.description ? (
                          <p className="text-xs text-[#6B7280]">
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
                              className={`flex flex-col justify-between gap-3 rounded-2xl border bg-white p-4 shadow-sm ${
                                product.isAvailable
                                  ? "border-[#E5E7EB]"
                                  : "border-[#E5E7EB] opacity-75"
                              }`}
                            >
                              <div className="flex gap-3">
                                {product.imageUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={product.imageUrl}
                                    alt={product.name}
                                    className="h-20 w-20 shrink-0 rounded-xl border border-[#E5E7EB] object-cover"
                                  />
                                ) : null}
                                <div className="min-w-0 flex-1 space-y-1">
                                  <div className="flex items-start justify-between gap-2">
                                    <h3 className="text-sm font-bold text-[#222222]">
                                      {product.name}
                                    </h3>
                                    <span className="shrink-0 text-sm font-bold text-[#D80621]">
                                      ${product.price}
                                    </span>
                                  </div>
                                  {product.description ? (
                                    <p className="line-clamp-2 text-xs text-[#6B7280]">
                                      {product.description}
                                    </p>
                                  ) : null}
                                  {!product.isAvailable ? (
                                    <span className="inline-flex items-center rounded-full border border-[#6B7280]/30 bg-[#F5F5F5] px-2.5 py-0.5 text-[11px] font-semibold text-[#4B5563]">
                                      Unavailable
                                    </span>
                                  ) : null}
                                </div>
                              </div>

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
                                  <div className="flex items-center justify-between rounded-xl border border-[#D80621]/30 bg-[#D80621]/5 px-2 py-1">
                                    <button
                                      type="button"
                                      aria-label={`Decrease ${product.name} quantity`}
                                      onClick={() =>
                                        handleUpdateQuantity(
                                          product.id,
                                          inCart.quantity - 1,
                                        )
                                      }
                                      className="flex h-9 w-10 items-center justify-center rounded-lg text-base font-bold text-[#D80621] hover:bg-white"
                                    >
                                      −
                                    </button>
                                    <span className="text-sm font-bold text-[#222222]">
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
                                      className="flex h-9 w-10 items-center justify-center rounded-lg text-base font-bold text-[#D80621] hover:bg-white"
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
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E5E7EB] bg-white px-4 py-3 shadow-lg">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#6B7280]">
                {totalItems} item(s) • Estimated
              </p>
              <p className="text-base font-bold text-[#222222]">
                ${estimatedTotal}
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
    </div>
  );
}
