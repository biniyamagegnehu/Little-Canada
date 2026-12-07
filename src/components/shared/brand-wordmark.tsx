import { APP_NAME } from "@/lib/constants/app";

interface BrandWordmarkProps {
  subtitle?: string;
  tone?: "brand" | "light";
}

export function BrandWordmark({
  subtitle = "Burger • Pizza • Café",
  tone = "brand",
}: BrandWordmarkProps) {
  return (
    <div className="flex flex-col items-center text-center">
      <div className="inline-flex items-center gap-2">
        <span
          aria-hidden="true"
          className="inline-block h-2.5 w-2.5 shrink-0 rounded-xs bg-lc-primary sm:h-3 sm:w-3"
        />
        <span
          className={
            tone === "light"
              ? "text-lg font-bold tracking-tight whitespace-nowrap text-white sm:text-2xl"
              : "text-lg font-bold tracking-tight whitespace-nowrap text-lc-primary sm:text-2xl"
          }
        >
          {APP_NAME}
        </span>
      </div>
      {subtitle ? (
        <p className="mt-1 text-xs font-medium tracking-wide text-lc-text-secondary uppercase">
          {subtitle}
        </p>
      ) : null}
    </div>
  );
}
