import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils/cn";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost";
}

export function Button({
  className,
  variant = "primary",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex items-center justify-center rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D80621] disabled:cursor-not-allowed disabled:opacity-60",
        variant === "primary" &&
          "bg-[#D80621] text-white hover:bg-[#B8051C] active:bg-[#9E0418]",
        variant === "secondary" &&
          "border border-[#E5E7EB] bg-[#F5F5F5] text-[#222222] hover:bg-[#EAEAEA]",
        variant === "ghost" &&
          "bg-transparent text-[#6B7280] hover:bg-[#F5F5F5] hover:text-[#222222]",
        className,
      )}
      {...props}
    />
  );
}
