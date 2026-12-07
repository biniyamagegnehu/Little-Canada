import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { getPublicMenu } from "@/features/menu/service";

interface FeaturedMenuItem {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly price: string;
  readonly imageUrl: string | null;
  readonly isAvailable: boolean;
  readonly categoryName: string;
}

const MAX_FEATURED_ITEMS = 6;

export async function FeaturedMenuSection() {
  const menu = await getPublicMenu();

  const allItems: FeaturedMenuItem[] = menu.categories.flatMap((category) =>
    category.products.map((product) => ({
      id: product.id,
      name: product.name,
      description: product.description,
      price: product.price,
      imageUrl: product.imageUrl,
      isAvailable: product.isAvailable,
      categoryName: category.name,
    })),
  );

  // Prefer currently available items first while preserving menu order
  const sortedItems = [
    ...allItems.filter((item) => item.isAvailable),
    ...allItems.filter((item) => !item.isAvailable),
  ].slice(0, MAX_FEATURED_ITEMS);

  return (
    <section
      aria-labelledby="featured-menu-heading"
      className="border-b border-lc-border bg-lc-bg py-16 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lc-primary">
              From Our Kitchen
            </p>
            <h2
              id="featured-menu-heading"
              className="text-3xl font-bold tracking-tight text-lc-text sm:text-4xl"
            >
              Featured Menu
            </h2>
          </div>

          <Link
            href="/menu"
            className="inline-flex min-h-10 items-center justify-center self-start rounded-lg border border-lc-border bg-lc-surface px-4 py-2 text-sm font-semibold text-lc-text transition-colors hover:bg-lc-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary sm:self-auto"
          >
            View Full Menu
          </Link>
        </div>

        {sortedItems.length === 0 ? (
          <div className="mt-10">
            <EmptyState
              title="Menu items coming soon"
              description="Our kitchen menu is currently being updated. Check back shortly or visit us in person."
              action={
                <Link
                  href="/menu"
                  className="inline-flex min-h-10 items-center justify-center rounded-lg bg-lc-primary px-4 py-2 text-sm font-semibold text-lc-primary-foreground transition-colors hover:bg-lc-primary-hover"
                >
                  Open Menu Page
                </Link>
              }
            />
          </div>
        ) : (
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {sortedItems.map((item) => (
              <article
                key={item.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-lc-border bg-lc-surface shadow-xs transition-shadow hover:shadow-md"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-lc-surface-muted">
                  {item.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center px-4 text-center text-xs font-medium uppercase tracking-wider text-lc-text-secondary">
                      {item.categoryName}
                    </div>
                  )}
                  {!item.isAvailable ? (
                    <div className="absolute top-3 right-3">
                      <Badge variant="warning">Unavailable</Badge>
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-lc-text-secondary">
                          {item.categoryName}
                        </p>
                        <h3 className="mt-1 text-lg font-semibold text-lc-text">
                          {item.name}
                        </h3>
                      </div>
                      <span className="shrink-0 text-base font-bold text-lc-primary">
                        ${item.price}
                      </span>
                    </div>
                    {item.description ? (
                      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-lc-text-secondary">
                        {item.description}
                      </p>
                    ) : null}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
