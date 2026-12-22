/** Imported by the launcher on every public page: keep this module free of dependencies. */

/** CSS variables for a custom accent, with readable text on it (WCAG relative luminance). */
export function accentVars(accent: string): Record<string, string> | undefined {
  if (!/^#[0-9a-fA-F]{6}$/.test(accent)) return undefined;
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(accent.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Contrast against white vs near-black: pick whichever is higher.
  const ink = (1.05 / (lum + 0.05) >= (lum + 0.05) / 0.05 ? "#ffffff" : "#14111f");
  return { "--accent": accent, "--accent-ink": ink };
}
