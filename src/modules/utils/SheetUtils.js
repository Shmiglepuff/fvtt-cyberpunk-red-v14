import LOGGER from "./cpr-logger.js";

const WIDTH_STYLE_PROPS = [
  "fontSize",
  "fontFamily",
  "fontWeight",
  "fontStyle",
  "letterSpacing",
  "textTransform",
  "paddingLeft",
  "paddingRight",
  "borderLeftWidth",
  "borderRightWidth",
  "boxSizing",
];

/**
 * CPR-C utilities for sheet layout and typography measurements.
 */
export default class CPRSheetUtils {
  /**
   * Synchronize the width of all matching elements inside `element` to the
   * widest element's content width (in rem), batching all style reads before
   * a single offscreen container mount to avoid layout thrashing.
   *
   * @param {HTMLElement} element
   * @param {string} cssClass
   */
  static setCssClassWidth(element, cssClass) {
    if (!(element instanceof HTMLElement)) return;
    const typeTags = Array.from(element.querySelectorAll(cssClass));
    if (!typeTags.length) return;

    const maxWidth = CPRSheetUtils._measureMaxContentWidth(typeTags);
    if (maxWidth <= 0) return;

    const rootFontSize =
      parseFloat(window.getComputedStyle(document.documentElement).fontSize) ||
      16;
    const widthCss = `${maxWidth / rootFontSize}rem`;
    for (const tag of typeTags) {
      tag.style.boxSizing = "border-box";
      tag.style.width = widthCss;
    }
  }

  /**
   * Measure the widest content width across `typeTags` with a single batched
   * layout pass (deduplicating tags with identical text & font signature).
   *
   * @param {HTMLElement[]} typeTags
   * @returns {number}
   */
  static _measureMaxContentWidth(typeTags) {
    // Phase 1: Read computed styles without mutating the DOM.
    const uniqueSpecs = new Map();
    for (const tag of typeTags) {
      const text = tag.textContent ?? "";
      const computed = window.getComputedStyle(tag);
      const styleSnapshot = {};
      let sig = text;
      for (const prop of WIDTH_STYLE_PROPS) {
        const val = computed[prop];
        styleSnapshot[prop] = val;
        sig += `|${val}`;
      }
      if (!uniqueSpecs.has(sig)) {
        uniqueSpecs.set(sig, { tag, styleSnapshot });
      }
    }

    // Phase 2: Mount all unique clones inside a single offscreen container.
    const host = document.createElement("div");
    host.style.position = "fixed";
    host.style.left = "-99999px";
    host.style.top = "0";
    host.style.visibility = "hidden";
    host.style.pointerEvents = "none";

    const clones = [];
    for (const { tag, styleSnapshot } of uniqueSpecs.values()) {
      const clone = tag.cloneNode(true);
      for (const prop of WIDTH_STYLE_PROPS) {
        clone.style[prop] = styleSnapshot[prop];
      }
      clone.style.display = "inline-block";
      clone.style.width = "auto";
      clone.style.whiteSpace = "nowrap";
      host.appendChild(clone);
      clones.push(clone);
    }

    document.body.appendChild(host);
    let maxWidth = 0;
    try {
      for (const clone of clones) {
        const w = clone.getBoundingClientRect().width;
        if (w > maxWidth) maxWidth = w;
      }
    } finally {
      host.remove();
    }
    return maxWidth;
  }

  /**
   * Adjust an input element's font size so its contents fit within its width
   * using binary search (at most 4 layout reads instead of up to 16).
   *
   * @param {HTMLElement|jQuery|null|undefined} inputElement
   */
  static adjustFontSizeToFit(inputElement) {
    if (!inputElement) return;
    const input = inputElement.jquery ? inputElement.get(0) : inputElement;

    if (!input || !input.style) {
      LOGGER.warn(
        "adjustFontSizeToFit | CPRSheetUtils | No input element found or input element has no style property.",
      );
      return;
    }

    // Work in tenths of rem (5..20 => 0.5rem..2.0rem) to avoid float drift.
    const minSteps = 5;
    const maxSteps = 20;

    input.style.fontSize = `${maxSteps / 10}rem`;
    if (input.clientWidth <= 0 || input.scrollWidth <= input.clientWidth) {
      return;
    }

    let low = minSteps;
    let high = maxSteps;
    let best = minSteps;

    while (low <= high) {
      const mid = (low + high) >> 1;
      input.style.fontSize = `${mid / 10}rem`;
      if (input.scrollWidth <= input.clientWidth) {
        best = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    input.style.fontSize = `${best / 10}rem`;
  }
}
