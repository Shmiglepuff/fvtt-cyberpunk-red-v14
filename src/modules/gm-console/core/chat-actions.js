/**
 * Registry of chat card button actions (`data-gmc-act="..."`).
 * Zero imports so any module can register actions without circular deps.
 */

const ACTIONS = new Map();

/** Register an eager chat card action handler. */
export function registerChatAction(name, fn) {
  ACTIONS.set(name, fn);
}

/**
 * Register a lazy chat card action handler: on first click, dynamically loads
 * the owning module via `loader()` which registers the real handler, then invokes it.
 */
export function registerLazyChatAction(name, loader) {
  if (ACTIONS.has(name)) return;
  const wrapper = async (message, button, event) => {
    await loader();
    const next = ACTIONS.get(name);
    if (!next || next === wrapper) return null;
    return next(message, button, event);
  };
  ACTIONS.set(name, wrapper);
}

/** Look up a registered chat action by attribute value. */
export const registeredChatAction = (name) => ACTIONS.get(name);
