"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { formatEtb } from "@/lib/utils/currency";
import type { PublicMenuCategoryDto } from "@/features/menu/types";
import { cn } from "@/lib/utils/cn";

interface PublicMenuBrowserProps {
  categories: readonly PublicMenuCategoryDto[];
}

export function PublicMenuBrowser({ categories }: PublicMenuBrowserProps) {
  const nonEmptyCategories = useMemo(
    () => categories.filter((category) => category.products.length > 0),
    [categories],
  );

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredCategories = useMemo(() => {
    return nonEmptyCategories
      .filter(
        (category) =>
          selectedCategoryId === "ALL" || category.id === selectedCategoryId,
      )
      .map((category) => {
        if (!normalizedQuery) return category;
        const matchingProducts = category.products.filter((product) => {
          const nameMatch = product.name.toLowerCase().includes(normalizedQuery);
          const descMatch = product.description
            ? product.description.toLowerCase().includes(normalizedQuery)
            : false;
          return nameMatch || descMatch;
        });
        return {
          ...category,
          products: matchingProducts,
        };
      })
      .filter((category) => category.products.length > 0);
  }, [nonEmptyCategories, selectedCategoryId, normalizedQuery]);

  if (nonEmptyCategories.length === 0) {
    return (
      <EmptyState
        title="Menu coming soon"
        description="Our kitchen menu is currently being updated. Please check back shortly."
      />
    );
  }

  return (
    <div className="space-y-8">
      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-4 rounded-2xl border border-lc-border bg-lc-surface p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search menu items..."
              aria-label="Search menu items"
              className="pr-16"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded px-2 py-1 text-xs font-semibold text-lc-text-secondary hover:text-lc-text focus-visible:outline-2 focus-visible:outline-lc-primary"
              >
                Clear
              </button>
            ) : null}
          </div>

          <p className="text-xs font-medium text-lc-text-secondary">
            {filteredCategories.reduce(
              (sum, category) => sum + category.products.length,
              0,
            )}{" "}
            item(s) shown
          </p>
        </div>

        {/* Wrapping Category Pills (no horizontal overflow on 360px) */}
        <div
          role="group"
          aria-label="Filter menu by category"
          className="flex flex-wrap gap-2"
        >
          <button
            type="button"
            aria-pressed={selectedCategoryId === "ALL"}
            onClick={() => setSelectedCategoryId("ALL")}
            className={cn(
              "min-h-9 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary",
              selectedCategoryId === "ALL"
                ? "bg-lc-primary text-lc-primary-foreground shadow-xs"
                : "border border-lc-border bg-lc-bg text-lc-text-secondary hover:bg-lc-surface-muted hover:text-lc-text",
            )}
          >
            All Categories
          </button>

          {nonEmptyCategories.map((category) => {
            const active = selectedCategoryId === category.id;
            return (
              <button
                key={category.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedCategoryId(category.id)}
                className={cn(
                  "min-h-9 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary",
                  active
                    ? "bg-lc-primary text-lc-primary-foreground shadow-xs"
                    : "border border-lc-border bg-lc-bg text-lc-text-secondary hover:bg-lc-surface-muted hover:text-lc-text",
                )}
              >
                {category.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Category Sections */}
      {filteredCategories.length === 0 ? (
        <EmptyState
          title="No matching menu items"
          description="Try clearing your search or selecting a different category."
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setSelectedCategoryId("ALL");
                setSearchQuery("");
              }}
            >
              Reset Filters
            </Button>
          }
        />
      ) : (
        <div className="space-y-12">
          {filteredCategories.map((category) => (
            <section
              key={category.id}
              aria-labelledby={`category-${category.id}`}
              className="space-y-5"
            >
              <div className="border-b border-lc-border pb-3">
                <h2
                  id={`category-${category.id}`}
                  className="text-2xl font-bold tracking-tight text-lc-text"
                >
                  {category.name}
                </h2>
                {category.description ? (
                  <p className="mt-1 text-sm text-lc-text-secondary">
                    {category.description}
                  </p>
                ) : null}
              </div>

              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {category.products.map((product) => (
                  <article
                    key={product.id}
                    className={cn(
                      "flex flex-col overflow-hidden rounded-2xl border border-lc-border bg-lc-surface shadow-xs",
                      !product.isAvailable && "opacity-80",
                    )}
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-lc-surface-muted">
                      {product.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={product.imageUrl}
                          alt={product.name}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center px-4 text-center text-xs font-medium uppercase tracking-wider text-lc-text-secondary">
                          {category.name}
                        </div>
                      )}
                      {!product.isAvailable ? (
                        <div className="absolute top-3 right-3">
                          <Badge variant="warning">Unavailable</Badge>
                        </div>
                      ) : null}
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="text-lg font-semibold text-lc-text">
                            {product.name}
                          </h3>
                          <span className="shrink-0 text-base font-bold text-lc-primary">
                            {formatEtb(product.price)}
                          </span>
                        </div>
                        {product.description ? (
                          <p className="mt-2 text-sm leading-relaxed text-lc-text-secondary">
                            {product.description}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
