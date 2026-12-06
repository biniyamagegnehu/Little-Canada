import { APP_NAME } from "@/lib/constants/app";

interface BrandWordmarkProps {
  subtitle?: string;
}

export function BrandWordmark({
  subtitle = "Burger • Pizza • Café",
}: BrandWordmarkProps) {
  return (
    <div className="flex flex-col items-center text-center">
      <div className="inline-flex items-center gap-2">
        <span
          aria-hidden="true"
          className="inline-block h-3 w-3 rounded-xs bg-lc-primary"
        />
        <span className="text-2xl font-bold tracking-tight text-lc-primary">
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
