// Shared by the server layout (boot script) and the client hook: no "use client".

/**
 * Display preferences for people who need them: bigger text, less motion,
 * more contrast, a more legible typeface, spaced-out text, underlined links
 * and a stronger focus ring.
 *
 * They live in this browser only (localStorage) and are applied as `data-*`
 * attributes on <html>, which globals.css turns into styles. The same values
 * are applied before first paint by `A11Y_BOOT_SCRIPT` in the root layout, so
 * there is no flash of the default look.
 */
export interface A11yPrefs {
  text: "normal" | "large" | "xlarge";
  motion: "system" | "reduce";
  contrast: "normal" | "high";
  font: "default" | "legible";
  spacing: "normal" | "wide";
  links: "normal" | "underline";
  focus: "normal" | "strong";
}

export const A11Y_DEFAULTS: A11yPrefs = {
  text: "normal",
  motion: "system",
  contrast: "normal",
  font: "default",
  spacing: "normal",
  links: "normal",
  focus: "normal",
};

/** Allowed values; anything else read from storage is ignored. */
export const ALLOWED: { [K in keyof A11yPrefs]: A11yPrefs[K][] } = {
  text: ["normal", "large", "xlarge"],
  motion: ["system", "reduce"],
  contrast: ["normal", "high"],
  font: ["default", "legible"],
  spacing: ["normal", "wide"],
  links: ["normal", "underline"],
  focus: ["normal", "strong"],
};

export const A11Y_KEY = "scoly-a11y";

/**
 * Inline, before React: applies stored preferences so the first paint already
 * has them. Validates against the same allow-list; never throws.
 */
export const A11Y_BOOT_SCRIPT = `(function(){try{var a=${JSON.stringify(ALLOWED)},d=${JSON.stringify(
  A11Y_DEFAULTS
)},p=JSON.parse(localStorage.getItem(${JSON.stringify(A11Y_KEY)})||"{}"),r=document.documentElement;for(var k in a){var v=p[k];if(a[k].indexOf(v)>-1&&v!==d[k])r.setAttribute("data-"+k,v)}}catch(e){}})();`;
