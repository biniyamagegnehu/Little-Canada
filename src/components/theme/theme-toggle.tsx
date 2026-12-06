"use client";

import { useTheme } from "@/components/theme/theme-provider";
import {
  getNextThemePreference,
  type ThemePreference,
} from "@/lib/theme/theme";
import { cn } from "@/lib/utils/cn";

interface ThemeToggleProps {
  variant?: "cycle" | "segmented";
  className?: string;
}

const OPTIONS: ReadonlyArray<{ value: ThemePreference; label: string }> = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

function SunIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      className="h-4 w-4"
    >
      <circle cx="10" cy="10" r="3.5" />
      <path
        strokeLinecap="round"
        d="M10 2.5v1.75M10 15.75V17.5M4.7 4.7l1.24 1.24M14.06 14.06l1.24 1.24M2.5 10h1.75M15.75 10h1.75M4.7 15.3l1.24-1.24M14.06 5.94l1.24-1.24"
      />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      className="h-4 w-4"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M16.5 12.2A6.75 6.75 0 0 1 7.8 3.5a6.75 6.75 0 1 0 8.7 8.7Z"
      />
    </svg>
  );
}

function MonitorIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      className="h-4 w-4"
    >
      <rect x="2.75" y="3.5" width="14.5" height="9.75" rx="1.75" />
      <path strokeLinecap="round" d="M7 16.5h6M10 13.25V16.5" />
    </svg>
  );
}

export function ThemeToggle({
  variant = "cycle",
  className,
}: ThemeToggleProps) {
  const { preference, setTheme } = useTheme();

  if (variant === "segmented") {
    return (
      <div
        role="group"
        aria-label="Theme selection"
        className={cn(
          "grid grid-cols-3 gap-1 rounded-lg border border-lc-border bg-lc-surface-muted p-1",
          className,
        )}
      >
        {OPTIONS.map((option) => {
          const active = preference === option.value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => setTheme(option.value)}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary",
                active
                  ? "bg-lc-surface text-lc-text shadow-xs"
                  : "text-lc-text-secondary hover:text-lc-text",
              )}
            >
              {option.value === "light" ? (
                <SunIcon />
              ) : option.value === "dark" ? (
                <MoonIcon />
              ) : (
                <MonitorIcon />
              )}
              <span>{option.label}</span>
            </button>
          );
        })}
      </div>
    );
  }

  const next = getNextThemePreference(preference);
  const label =
    preference === "light"
      ? "Theme: Light (switch to Dark)"
      : preference === "dark"
        ? "Theme: Dark (switch to System)"
        : "Theme: System (switch to Light)";

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => setTheme(next)}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border border-lc-border bg-lc-surface px-2.5 py-1.5 text-xs font-medium text-lc-text transition-colors hover:bg-lc-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lc-primary",
        className,
      )}
    >
      {preference === "light" ? (
        <SunIcon />
      ) : preference === "dark" ? (
        <MoonIcon />
      ) : (
        <MonitorIcon />
      )}
      <span className="capitalize">{preference}</span>
    </button>
  );
}
