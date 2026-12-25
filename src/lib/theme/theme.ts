export const THEME_STORAGE_KEY = "lc-theme-preference";

export type ThemePreference = "light";
export type ResolvedTheme = "light";

export function isValidThemePreference(
  value: unknown,
): value is ThemePreference {
  return value === "light";
}

export function resolveTheme(): ResolvedTheme {
  return "light";
}

/**
 * Inline head script executed before React hydration to enforce light mode and
 * clear any legacy stored dark/system preference.
 */
export const THEME_INIT_SCRIPT = `(function(){try{localStorage.removeItem("${THEME_STORAGE_KEY}");var r=document.documentElement;r.classList.remove("dark");r.style.colorScheme="light";}catch(e){}})();`;
