/**
 * Runs in <head> before first paint (no flash). Reads the saved preference
 * ("light" | "dark" | "system", default system) and sets:
 *   <html data-theme="light|dark" data-mode="light|dark|system">
 * Kept as a plain string so its CSP hash is stable (see src/lib/security/csp.ts).
 */
export const THEME_STORAGE_KEY = "theme";

export const THEME_SCRIPT = `(function(){try{var m=localStorage.getItem("${THEME_STORAGE_KEY}");if(m!=="light"&&m!=="dark")m="system";var d=m==="dark"||(m==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;r.setAttribute("data-theme",d?"dark":"light");r.setAttribute("data-mode",m)}catch(e){}})()`;

export type ThemeMode = "system" | "light" | "dark";
