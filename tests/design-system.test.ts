import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AccessDeniedCard } from "@/components/shared/access-denied-card";
import { BrandWordmark } from "@/components/shared/brand-wordmark";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageContainer, PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Skeleton, Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import {
  getNextThemePreference,
  isValidThemePreference,
  resolveTheme,
  THEME_INIT_SCRIPT,
  THEME_STORAGE_KEY,
} from "@/lib/theme/theme";

describe("UI/UX Stage 1 — Design System & Theme Foundation", () => {
  it("defines complete light and dark semantic design tokens in globals.css", () => {
    const css = readFileSync(
      join(process.cwd(), "src", "app", "globals.css"),
      "utf8",
    );

    for (const token of [
      "--lc-primary: #c62828",
      "--lc-primary-hover: #a91f1f",
      "--lc-bg: #f8fafc",
      "--lc-surface: #ffffff",
      "--lc-text: #111827",
      "--lc-text-secondary: #64748b",
      "--lc-border: #e2e8f0",
      "--lc-bg: #0f172a",
      "--lc-surface: #1e293b",
      "--lc-surface-elevated: #273449",
      "--lc-text: #f8fafc",
      "--lc-text-secondary: #94a3b8",
      "--lc-border: #334155",
      "@custom-variant dark",
      "@theme inline",
    ]) {
      assert.ok(
        css.toLowerCase().includes(token.toLowerCase()),
        `Missing token or directive: ${token}`,
      );
    }
  });

  it("resolves theme preferences, validates storage keys, and includes anti-flash init script in RootLayout", () => {
    assert.equal(THEME_STORAGE_KEY, "lc-theme-preference");
    assert.equal(isValidThemePreference("light"), true);
    assert.equal(isValidThemePreference("dark"), true);
    assert.equal(isValidThemePreference("system"), true);
    assert.equal(isValidThemePreference("sepia"), false);

    assert.equal(resolveTheme("light", true), "light");
    assert.equal(resolveTheme("dark", false), "dark");
    assert.equal(resolveTheme("system", true), "dark");
    assert.equal(resolveTheme("system", false), "light");

    assert.equal(getNextThemePreference("system"), "light");
    assert.equal(getNextThemePreference("light"), "dark");
    assert.equal(getNextThemePreference("dark"), "system");

    assert.ok(THEME_INIT_SCRIPT.includes(THEME_STORAGE_KEY));
    assert.ok(THEME_INIT_SCRIPT.includes("prefers-color-scheme: dark"));
    assert.ok(THEME_INIT_SCRIPT.includes('classList.add("dark")'));

    const layoutSrc = readFileSync(
      join(process.cwd(), "src", "app", "layout.tsx"),
      "utf8",
    );
    assert.ok(layoutSrc.includes("suppressHydrationWarning"));
    assert.ok(layoutSrc.includes("THEME_INIT_SCRIPT"));
    assert.ok(layoutSrc.includes("<ThemeProvider>"));
  });

  it("renders accessible ThemeToggle cycle and segmented controls", () => {
    const cycleHtml = renderToStaticMarkup(
      createElement(ThemeToggle, { variant: "cycle" }),
    );
    assert.ok(cycleHtml.includes("aria-label="));
    assert.ok(cycleHtml.includes("system"));

    const segmentedHtml = renderToStaticMarkup(
      createElement(ThemeToggle, { variant: "segmented" }),
    );
    assert.ok(segmentedHtml.includes('role="group"'));
    assert.ok(segmentedHtml.includes('aria-label="Theme selection"'));
    assert.ok(segmentedHtml.includes("Light"));
    assert.ok(segmentedHtml.includes("Dark"));
    assert.ok(segmentedHtml.includes("System"));
    assert.ok(segmentedHtml.includes('aria-pressed="true"'));
  });

  it("renders all reusable UI primitives and shared components cleanly", () => {
    const html = renderToStaticMarkup(
      createElement(
        PageContainer,
        null,
        createElement(PageHeader, {
          eyebrow: "Design System",
          title: "Stage 1",
          description: "Tokenized UI foundation",
          actions: createElement(Button, { variant: "primary", isLoading: true }, "Save"),
        }),
        createElement(
          Card,
          { elevated: true },
          createElement(
            CardHeader,
            null,
            createElement(CardTitle, null, "Card Title"),
            createElement(CardDescription, null, "Card Subtitle"),
          ),
          createElement(
            CardContent,
            null,
            createElement(Badge, { variant: "success" }, "Active"),
            createElement(
              FormField,
              {
                id: "field-1",
                label: "Name",
                required: true,
                error: "Required",
              },
              createElement(Input, { id: "field-1", hasError: true }),
            ),
            createElement(Label, { htmlFor: "sel-1" }, "Method"),
            createElement(
              Select,
              { id: "sel-1" },
              createElement("option", { value: "CASH" }, "Cash"),
            ),
            createElement(Textarea, { id: "txt-1", placeholder: "Notes" }),
            createElement(Spinner, { label: "Loading items" }),
            createElement(Skeleton, { className: "h-6 w-24" }),
            createElement(EmptyState, {
              title: "Nothing here",
              description: "Create your first record.",
            }),
            createElement(DropdownMenu, {
              triggerLabel: "Actions",
              items: [{ id: "1", label: "Edit", onSelect: () => {} }],
            }),
          ),
          createElement(
            CardFooter,
            null,
            createElement(Button, { variant: "secondary", size: "sm" }, "Cancel"),
            createElement(Button, { variant: "danger", size: "sm" }, "Delete"),
          ),
        ),
        createElement(
          Dialog,
          {
            open: true,
            onClose: () => {},
            titleId: "dlg-title",
          },
          createElement("h2", { id: "dlg-title" }, "Dialog Title"),
        ),
        createElement(ConfirmDeleteDialog, {
          open: true,
          title: "Delete Item",
          description: "Are you sure?",
          isDeleting: false,
          onCancel: () => {},
          onConfirm: () => {},
        }),
        createElement(BrandWordmark, null),
        createElement(AccessDeniedCard, {
          user: {
            id: "u1",
            name: "Staff",
            email: "staff@littlecanada.ca",
            role: "STAFF",
          },
        }),
      ),
    );

    assert.ok(html.includes("Stage 1"));
    assert.ok(html.includes('aria-busy="true"'));
    assert.ok(html.includes('role="alert"'));
    assert.ok(html.includes('aria-haspopup="menu"'));
    assert.ok(html.includes('role="dialog"'));
    assert.ok(html.includes("Access Denied (403)"));
    assert.ok(html.includes("Confirm delete"));
  });

  it("integrates ThemeToggle and semantic tokens in StaffShell", () => {
    const shellSource = readFileSync(
      join(process.cwd(), "src", "components", "shared", "staff-shell.tsx"),
      "utf8",
    );
    assert.ok(shellSource.includes('<ThemeToggle variant="segmented" />'));
    assert.ok(shellSource.includes('<ThemeToggle variant="cycle" />'));
    assert.ok(shellSource.includes("bg-lc-bg"));
    assert.ok(shellSource.includes("bg-lc-surface"));
    assert.ok(shellSource.includes("text-lc-text"));
    assert.ok(shellSource.includes("border-lc-border"));
  });
});
