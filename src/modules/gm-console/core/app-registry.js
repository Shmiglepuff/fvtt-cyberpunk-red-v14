/**
 * Zero-dependency action/opener registry for GM Console 2.0.
 * Breaks circular imports between `system-adapter.js`, `world-settings.js`,
 * `enrichers.js`, and apps while preserving lazy dynamic `import()` loading.
 */

const REGISTRY = new Map();

/** Register a named cross-app action or opener. */
export function registerAppAction(name, fn) {
  REGISTRY.set(name, fn);
}

/** Invoke a registered cross-app action or opener asynchronously. */
export async function callAppAction(name, ...args) {
  const fn = REGISTRY.get(name);
  if (typeof fn !== "function") return null;
  return fn(...args);
}
