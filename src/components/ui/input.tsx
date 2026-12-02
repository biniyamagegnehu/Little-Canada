import type { InputHTMLAttributes } from "react";
import { cn } from "@/lib/utils/cn";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export function Input({ className, hasError = false, ...props }: InputProps) {
  return (
    <input
      aria-invalid={hasError || undefined}
      className={cn(
        "w-full rounded-lg border bg-[#F5F5F5] px-3.5 py-2.5 text-sm text-[#222222] placeholder:text-[#6B7280] transition-colors focus:bg-white focus:outline-none focus:ring-2",
        hasError
          ? "border-[#D80621] focus:border-[#D80621] focus:ring-[#D80621]/20"
          : "border-[#E5E7EB] focus:border-[#D80621] focus:ring-[#D80621]/20",
        "disabled:cursor-not-allowed disabled:opacity-60",
        className,
      )}
      {...props}
    />
  );
}
