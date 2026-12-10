import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { getPublicMenu } from "@/features/menu/service";
import { cn } from "@/lib/utils/cn";

interface FeaturedMenuItem {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly price: string;
  readonly imageUrl: string | null;
  readonly categoryName: string;
}

const MAX_FEATURED_ITEMS = 6;

export async function FeaturedMenuSection() {
  const menu = await getPublicMenu();

  // Select up to 6 available products from the real menu without inventing items
  const availableItems: FeaturedMenuItem[] = menu.categories
    .flatMap((category) =>
      category.products
        .filter((product) => product.isAvailable)
        .map((product) => ({
          id: product.id,
          name: product.name,
          description: product.description,
          price: product.price,
          imageUrl: product.imageUrl,
          categoryName: category.name,
        })),
    )
    .slice(0, MAX_FEATURED_ITEMS);

  return (
    <section
      aria-labelledby="featured-menu-heading"
      className="border-b border-lc-border bg-lc-bg py-20 sm:py-28"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Editorial Section Header */}
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-lc-primary">
              From Our Kitchen
            </p>
            <h2
              id="featured-menu-heading"
              className="text-3xl font-bold tracking-tight text-lc-text sm:text-4xl lg:text-5xl"
            >
              The Little Canada Favorites
            </h2>
            <p className="text-base leading-relaxed text-lc-text-secondary sm:text-lg">
              <span className="font-medium text-lc-text">
                Made to be enjoyed.
              </span>{" "}
              A taste of what Little Canada has to offer.
            </p>
          </div>

          <Link
            href="/menu"
            className="inline-flex min-h-11 shrink-0 items-center justify-center self-start rounded-lg bg-lc-primary px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-lc-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary motion-reduce:transition-none sm:self-auto"
          >
            Explore Full Menu
          </Link>
        </div>

        {availableItems.length === 0 ? (
          <div className="mt-12">
            <EmptyState
              title="Menu items coming soon"
              description="Our kitchen menu is currently being updated. Check back shortly or visit the full menu page."
              action={
                <Link
                  href="/menu"
                  className="inline-flex min-h-10 items-center justify-center rounded-lg bg-lc-primary px-4 py-2 text-sm font-semibold text-lc-primary-foreground transition-colors hover:bg-lc-primary-hover"
                >
                  Explore Full Menu
                </Link>
              }
            />
          </div>
        ) : (
          <div className="mt-12 grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-12">
            {availableItems.map((item, index) => {
              // Asymmetrical editorial grid on desktop: first 2 items form a 7+5 showcase row
              const isLeadWide = index === 0 && availableItems.length >= 2;
              const isLeadSide = index === 1 && availableItems.length >= 2;
              const colSpanClass = isLeadWide
                ? "lg:col-span-7"
                : isLeadSide
                  ? "lg:col-span-5"
                  : "lg:col-span-4";
              const aspectClass = isLeadWide
                ? "aspect-[4/3] lg:aspect-[16/10]"
                : isLeadSide
                  ? "aspect-[4/3] lg:aspect-[5/4]"
                  : "aspect-[4/3]";

              return (
                <article
                  key={item.id}
                  className={cn("group flex flex-col", colSpanClass)}
                >
                  <div
                    className={cn(
                      "relative w-full overflow-hidden rounded-2xl bg-lc-surface-muted",
                      aspectClass,
                    )}
                  >
                    {item.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-500 ease-out md:group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:md:group-hover:scale-100"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center px-4 text-center text-xs font-medium uppercase tracking-wider text-lc-text-secondary">
                        {item.categoryName}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 space-y-1.5">
                    <div className="flex items-baseline justify-between gap-4">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-lc-text-secondary">
                          {item.categoryName}
                        </p>
                        <h3 className="mt-0.5 text-lg font-semibold tracking-tight text-lc-text sm:text-xl">
                          {item.name}
                        </h3>
                      </div>
                      <span className="shrink-0 text-base font-bold text-lc-primary sm:text-lg">
                        ${item.price}
                      </span>
                    </div>

                    {item.description ? (
                      <p className="line-clamp-2 text-sm leading-relaxed text-lc-text-secondary">
                        {item.description}
                      </p>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
