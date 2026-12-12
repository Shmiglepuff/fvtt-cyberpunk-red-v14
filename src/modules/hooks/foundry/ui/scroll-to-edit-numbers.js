const onBlur = (event) => {
  event.target.dispatchEvent(new Event("change", { bubbles: true }));
};

const onChange = (event) => {
  event.target.removeEventListener("blur", onBlur);
};

let wheelBound = false;

const onWheel = (event) => {
  const active = document.activeElement;
  if (
    !active ||
    active !== event.target ||
    active.disabled ||
    active.readOnly ||
    !active.matches('input[type="number"], input[data-dtype="Number"]')
  ) {
    return;
  }

  event.preventDefault();
  if (event.deltaY === 0) return;

  if (active.type === "number") {
    if (event.deltaY < 0) active.stepUp();
    else active.stepDown();
  } else {
    const step = Number(active.step) || 1;
    const current = Number(active.value) || 0;
    let next = current + (event.deltaY < 0 ? step : -step);
    if (active.min !== "") next = Math.max(Number(active.min), next);
    if (active.max !== "") next = Math.min(Number(active.max), next);
    active.value = String(next);
  }

  active.addEventListener("blur", onBlur, { once: true });
  active.addEventListener("change", onChange, { once: true });
};

/**
 * Attach or detach the document-level non-passive wheel listener so compositor
 * scrolling/zooming is never degraded while the feature is disabled.
 *
 * @param {boolean} enabled
 */
export function syncScrollToEditNumbers(enabled) {
  if (typeof document === "undefined") return;
  if (enabled && !wheelBound) {
    document.addEventListener("wheel", onWheel, { passive: false });
    wheelBound = true;
  } else if (!enabled && wheelBound) {
    document.removeEventListener("wheel", onWheel);
    wheelBound = false;
  }
}

const ScrollToEditNumbers = () => {
  Hooks.once("ready", () => {
    syncScrollToEditNumbers(
      Boolean(game.settings.get(game.system.id, "scrollToEditNumbers")),
    );
  });
};

export default ScrollToEditNumbers;
