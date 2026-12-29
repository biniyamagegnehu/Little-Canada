import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { PublicMenuDto, PublicMenuProductDto } from "@/features/menu/types";
import { CustomerOrderExperience } from "@/features/orders/components/customer-order-experience";
import { OrderConfirmationView } from "@/features/orders/components/order-confirmation-view";
import { OrderReviewDialog } from "@/features/orders/components/order-review-dialog";
import { ProductDetailSheet } from "@/features/orders/components/product-detail-sheet";
import {
  addToCart,
  calculateCartEstimate,
  calculateCartItemSubtotal,
  createEmptyCart,
  fetchPublicMenu,
  generateClientIdempotencyKey,
  reconcileCartWithMenu,
  removeFromCart,
  submitPublicOrder,
  updateCartQuantity,
  validateOrderBeforeSubmit,
  verifyTableQr,
} from "@/features/orders/customer-client";
import { MAX_ITEM_QUANTITY, MAX_ORDER_ITEMS } from "@/features/orders/schemas";
import type { CustomerOrderDto } from "@/features/orders/types";

const SAMPLE_LATTE: PublicMenuProductDto = {
  id: "prod_latte",
  name: "Maple Latte",
  description: "Rich espresso with pure Canadian maple.",
  price: "5.50",
  imageUrl: null,
  isAvailable: true,
  sortOrder: 1,
};

const SAMPLE_SOLD_OUT: PublicMenuProductDto = {
  id: "prod_tart",
  name: "Butter Tart",
  description: "Sold out for today.",
  price: "4.00",
  imageUrl: null,
  isAvailable: false,
  sortOrder: 2,
};

const SAMPLE_MENU: PublicMenuDto = {
  categories: [
    {
      id: "cat_drinks",
      name: "Drinks",
      description: "Hot and cold café drinks",
      sortOrder: 1,
      products: [SAMPLE_LATTE, SAMPLE_SOLD_OUT],
    },
  ],
};

const SAMPLE_CONFIRMED_ORDER: CustomerOrderDto = {
  orderNumber: "ORD-20261204-A1B2C3",
  tableNumber: "Table 04",
  status: "RECEIVED",
  notes: "Extra hot",
  items: [
    {
      productName: "Maple Latte",
      quantity: 2,
      unitPrice: "5.50",
      lineTotal: "11.00",
    },
  ],
  totalAmount: "11.00",
  createdAt: "2026-12-04T12:00:00.000Z",
  trackingToken: "secret_tracking_token_never_exposed_in_dom_or_storage",
};

describe("Phase 6.2 — Customer Ordering Frontend", () => {
  it("routes /t/[qrToken] publicly without requiring customer or staff authentication", () => {
    const pageSrc = readFileSync(
      join(process.cwd(), "src", "app", "t", "[qrToken]", "page.tsx"),
      "utf8",
    );
    assert.ok(pageSrc.includes("CustomerOrderExperience"));
    assert.equal(pageSrc.includes("requirePageRole"), false);

    const expSrc = readFileSync(
      join(
        process.cwd(),
        "src",
        "features",
        "orders",
        "components",
        "customer-order-experience.tsx",
      ),
      "utf8",
    );
    assert.equal(expSrc.includes("localStorage"), false);
    assert.equal(expSrc.includes("sessionStorage"), false);
    assert.equal(expSrc.includes("console.log"), false);
  });

  it("verifies table QR outcomes: AVAILABLE, INACTIVE, NO_OPEN_SESSION, 404, and network errors", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("qrToken=qr_avail")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              tableNumber: "Table 04",
              isActive: true,
              hasOpenSession: true,
              canOrder: true,
              canProceed: true,
              status: "AVAILABLE",
              message: "Table is ready for ordering.",
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes("qrToken=qr_inactive")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              tableNumber: "Table 09",
              isActive: false,
              hasOpenSession: false,
              canOrder: false,
              canProceed: false,
              status: "INACTIVE",
              message: "Inactive table.",
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes("qrToken=qr_nosess")) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              tableNumber: "Table 05",
              isActive: true,
              hasOpenSession: false,
              canOrder: false,
              canProceed: false,
              status: "NO_OPEN_SESSION",
              message: "No active session.",
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes("qrToken=qr_unknown")) {
        return new Response(
          JSON.stringify({
            success: false,
            error: { code: "NOT_FOUND", message: "Table QR code not found." },
          }),
          { status: 404 },
        );
      }
      throw new Error("Network down");
    };

    const avail = await verifyTableQr("qr_avail", mockFetch);
    assert.equal(avail.ok, true);
    if (avail.ok) {
      assert.equal(avail.data.canOrder, true);
      assert.equal(avail.data.tableNumber, "Table 04");
    }

    const inactive = await verifyTableQr("qr_inactive", mockFetch);
    assert.equal(inactive.ok, true);
    if (inactive.ok) {
      assert.equal(inactive.data.status, "INACTIVE");
      assert.equal(inactive.data.canOrder, false);
    }

    const noSess = await verifyTableQr("qr_nosess", mockFetch);
    assert.equal(noSess.ok, true);
    if (noSess.ok) {
      assert.equal(noSess.data.status, "NO_OPEN_SESSION");
      assert.equal(noSess.data.canOrder, false);
    }

    const unknown = await verifyTableQr("qr_unknown", mockFetch);
    assert.equal(unknown.ok, false);
    if (!unknown.ok) {
      assert.equal(unknown.status, 404);
    }

    const netFail = await verifyTableQr("qr_neterr", mockFetch);
    assert.equal(netFail.ok, false);
    if (!netFail.ok) {
      assert.equal(netFail.status, 0);
    }
  });

  it("handles public menu fetch, unavailable product blocking, cart mutations, limits, and price reconciliation", async () => {
    let cart = createEmptyCart("qr_table_a");

    // Unavailable product cannot be added
    const blocked = addToCart(cart, SAMPLE_SOLD_OUT);
    assert.ok(blocked.error);
    assert.equal(blocked.cart.items.length, 0);

    // Add, increase, decrease, subtotal & estimate
    const added1 = addToCart(cart, SAMPLE_LATTE);
    assert.equal(added1.error, null);
    cart = added1.cart;

    const added2 = addToCart(cart, SAMPLE_LATTE);
    cart = added2.cart;
    assert.equal(cart.items[0]?.quantity, 2);
    assert.equal(calculateCartItemSubtotal(cart.items[0]!), "11.00");
    assert.deepEqual(calculateCartEstimate(cart.items), {
      totalItems: 2,
      estimatedTotal: "11.00",
    });

    // Enforce MAX_ITEM_QUANTITY
    const overMax = updateCartQuantity(cart, SAMPLE_LATTE.id, MAX_ITEM_QUANTITY + 5);
    assert.ok(overMax.error);
    assert.equal(overMax.cart.items[0]?.quantity, MAX_ITEM_QUANTITY);

    // Enforce MAX_ORDER_ITEMS
    let fullCart = createEmptyCart("qr_table_a");
    for (let i = 0; i < MAX_ORDER_ITEMS; i++) {
      fullCart = addToCart(fullCart, {
        ...SAMPLE_LATTE,
        id: `prod_${i}`,
        name: `Item ${i}`,
      }).cart;
    }
    const overItems = addToCart(fullCart, {
      ...SAMPLE_LATTE,
      id: "prod_overflow",
      name: "Overflow",
    });
    assert.ok(overItems.error);
    assert.equal(overItems.cart.items.length, MAX_ORDER_ITEMS);

    // Decrease to 0 removes item; removeFromCart removes item
    const zeroRemoved = updateCartQuantity(cart, SAMPLE_LATTE.id, 0);
    assert.equal(zeroRemoved.cart.items.length, 0);
    assert.equal(removeFromCart(cart, SAMPLE_LATTE.id).items.length, 0);

    // Reconcile price changes & newly unavailable items before submission
    const cartBeforeMenuUpdate = {
      qrToken: "qr_table_a",
      items: [
        {
          productId: SAMPLE_LATTE.id,
          productName: SAMPLE_LATTE.name,
          unitPrice: "5.50",
          quantity: 2,
        },
        {
          productId: SAMPLE_SOLD_OUT.id,
          productName: SAMPLE_SOLD_OUT.name,
          unitPrice: "4.00",
          quantity: 1,
        },
      ],
      notes: "",
    };

    const updatedMenu: PublicMenuDto = {
      categories: [
        {
          ...SAMPLE_MENU.categories[0]!,
          products: [
            { ...SAMPLE_LATTE, price: "6.25" },
            SAMPLE_SOLD_OUT,
          ],
        },
      ],
    };

    const reconciled = reconcileCartWithMenu(cartBeforeMenuUpdate, updatedMenu);
    assert.equal(reconciled.hasChanges, true);
    assert.equal(reconciled.priceChanges.length, 1);
    assert.equal(reconciled.priceChanges[0]?.oldPrice, "5.50");
    assert.equal(reconciled.priceChanges[0]?.newPrice, "6.25");
    assert.deepEqual(reconciled.removedUnavailable, ["Butter Tart"]);
    assert.equal(reconciled.reconciledCart.items.length, 1);
    assert.equal(reconciled.reconciledCart.items[0]?.unitPrice, "6.25");

    // Public menu fetch
    const menuRes = await fetchPublicMenu(async () => {
      return new Response(
        JSON.stringify({ success: true, data: SAMPLE_MENU }),
        { status: 200 },
      );
    });
    assert.equal(menuRes.ok, true);
  });

  it("submits orders with Idempotency-Key, handles 201/200 replay/400/409/network failures, and generates fresh keys", async () => {
    const key1 = generateClientIdempotencyKey();
    const key2 = generateClientIdempotencyKey();
    assert.ok(key1.length >= 8 && key1.length <= 128);
    assert.notEqual(key1, key2);

    const invalidNotes = validateOrderBeforeSubmit({
      qrToken: "qr_valid_123456",
      items: [
        {
          productId: "prod_latte",
          productName: "Maple Latte",
          unitPrice: "5.50",
          quantity: 1,
        },
      ],
      notes: "x".repeat(501),
    });
    assert.equal(invalidNotes.valid, false);

    const capturedHeaders: Array<Record<string, string>> = [];
    let attempt = 0;

    const mockFetch: typeof fetch = async (_input, init) => {
      attempt++;
      const headers = (init?.headers ?? {}) as Record<string, string>;
      capturedHeaders.push(headers);

      if (attempt === 1) {
        return new Response(
          JSON.stringify({
            success: true,
            data: { order: SAMPLE_CONFIRMED_ORDER },
          }),
          { status: 201 },
        );
      }
      if (attempt === 2) {
        return new Response(
          JSON.stringify({
            success: true,
            data: { order: SAMPLE_CONFIRMED_ORDER },
          }),
          { status: 200 },
        );
      }
      if (attempt === 3) {
        return new Response(
          JSON.stringify({
            success: false,
            error: {
              code: "CONFLICT",
              message: "This table does not have an open dining session.",
            },
          }),
          { status: 409 },
        );
      }
      throw new Error("Network timeout");
    };

    const created = await submitPublicOrder(
      {
        qrToken: "qr_valid_123456",
        items: [{ productId: "prod_latte", quantity: 2 }],
        notes: "Extra hot",
      },
      key1,
      mockFetch,
    );
    assert.equal(created.ok, true);
    assert.equal(capturedHeaders[0]?.["Idempotency-Key"], key1);

    // Retry with same key -> 200 idempotent replay treated as success
    const replayed = await submitPublicOrder(
      {
        qrToken: "qr_valid_123456",
        items: [{ productId: "prod_latte", quantity: 2 }],
        notes: "Extra hot",
      },
      key1,
      mockFetch,
    );
    assert.equal(replayed.ok, true);
    if (replayed.ok) {
      assert.equal(replayed.status, 200);
      assert.equal(replayed.data.orderNumber, SAMPLE_CONFIRMED_ORDER.orderNumber);
    }

    // 409 Conflict
    const conflict = await submitPublicOrder(
      {
        qrToken: "qr_valid_123456",
        items: [{ productId: "prod_latte", quantity: 2 }],
      },
      key2,
      mockFetch,
    );
    assert.equal(conflict.ok, false);
    if (!conflict.ok) {
      assert.equal(conflict.status, 409);
      assert.ok(conflict.message.includes("open dining session"));
    }

    // Network error
    const netErr = await submitPublicOrder(
      {
        qrToken: "qr_valid_123456",
        items: [{ productId: "prod_latte", quantity: 2 }],
      },
      key2,
      mockFetch,
    );
    assert.equal(netErr.ok, false);
    if (!netErr.ok) {
      assert.equal(netErr.status, 0);
    }
  });

  it("renders CustomerOrderExperience, OrderReviewDialog, and OrderConfirmationView without exposing trackingToken or DB IDs", () => {
    const expHtml = renderToStaticMarkup(
      createElement(CustomerOrderExperience, { qrToken: "qr_valid_123456" }),
    );
    assert.ok(expHtml.includes("Little Canada"));
    assert.ok(expHtml.includes("Verifying your table QR code..."));

    const reviewHtml = renderToStaticMarkup(
      createElement(OrderReviewDialog, {
        open: true,
        tableNumber: "Table 04",
        cart: {
          qrToken: "qr_valid_123456",
          items: [
            {
              productId: "prod_latte",
              productName: "Maple Latte",
              unitPrice: "5.50",
              quantity: 2,
            },
          ],
          notes: "Extra hot",
        },
        isSubmitting: true,
        errorMessage: null,
        priceChanges: [],
        removedUnavailable: [],
        onClose: () => {},
        onUpdateQuantity: () => {},
        onRemoveItem: () => {},
        onUpdateNotes: () => {},
        onSubmitOrder: () => {},
      }),
    );
    assert.ok(reviewHtml.includes("Review Your Order"));
    assert.ok(reviewHtml.includes("Maple Latte"));
    assert.ok(reviewHtml.includes("ETB 11.00"));
    assert.ok(reviewHtml.includes("sent directly to the kitchen"));
    assert.ok(reviewHtml.includes("Submitting Order..."));
    assert.ok(reviewHtml.includes("disabled"));

    const confirmHtml = renderToStaticMarkup(
      createElement(OrderConfirmationView, {
        order: SAMPLE_CONFIRMED_ORDER,
        onStartNewOrder: () => {},
      }),
    );
    assert.ok(confirmHtml.includes("ORD-20261204-A1B2C3"));
    assert.ok(confirmHtml.includes("Table 04"));
    assert.ok(confirmHtml.includes("RECEIVED"));
    assert.ok(confirmHtml.includes("ETB 11.00"));
    assert.ok(confirmHtml.includes("Start Another Order"));
    // Tracking token must never be exposed in rendered customer HTML
    assert.equal(
      confirmHtml.includes(SAMPLE_CONFIRMED_ORDER.trackingToken),
      false,
    );
  });

  it("renders ProductDetailSheet using existing product fields only and migrates customer UI off legacy colors", () => {
    const detailHtml = renderToStaticMarkup(
      createElement(ProductDetailSheet, {
        product: SAMPLE_LATTE,
        currentCartQuantity: 2,
        onClose: () => {},
        onConfirmAdd: () => {},
      }),
    );
    assert.ok(detailHtml.includes("Maple Latte"));
    assert.ok(detailHtml.includes("Rich espresso with pure Canadian maple."));
    assert.ok(detailHtml.includes("ETB 5.50"));
    assert.ok(detailHtml.includes("Update Cart"));
    assert.ok(detailHtml.includes("ETB 11.00"));
    assert.ok(detailHtml.includes('role="dialog"'));

    const unavailableHtml = renderToStaticMarkup(
      createElement(ProductDetailSheet, {
        product: SAMPLE_SOLD_OUT,
        currentCartQuantity: 0,
        onClose: () => {},
        onConfirmAdd: () => {},
      }),
    );
    assert.ok(unavailableHtml.includes("Currently Unavailable"));

    const migratedFiles = [
      join(process.cwd(), "src", "app", "t", "[qrToken]", "page.tsx"),
      join(process.cwd(), "src", "app", "track", "[token]", "page.tsx"),
      join(
        process.cwd(),
        "src",
        "features",
        "orders",
        "components",
        "customer-order-experience.tsx",
      ),
      join(
        process.cwd(),
        "src",
        "features",
        "orders",
        "components",
        "product-detail-sheet.tsx",
      ),
      join(
        process.cwd(),
        "src",
        "features",
        "orders",
        "components",
        "order-review-dialog.tsx",
      ),
      join(
        process.cwd(),
        "src",
        "features",
        "orders",
        "components",
        "order-confirmation-view.tsx",
      ),
      join(
        process.cwd(),
        "src",
        "features",
        "orders",
        "components",
        "customer-order-tracker.tsx",
      ),
    ];

    for (const filePath of migratedFiles) {
      const content = readFileSync(filePath, "utf8");
      for (const legacyHex of [
        "#D80621",
        "#F5F5F5",
        "#E5E7EB",
        "#222222",
        "#6B7280",
      ]) {
        assert.equal(
          content.includes(legacyHex),
          false,
          `Unexpected legacy color ${legacyHex} in ${filePath}`,
        );
      }
    }
  });
});
