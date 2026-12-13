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
    !active.closest?.(".cpr, .cyberpunk-red-core") ||
    !active.matches('input[type="number"], input[data-dtype="Number"]')
  ) {
    return;
  }

  event.preventDefault();
  if (event.deltaY === 0) return;

  if (active.type === "number" && active.step !== "any") {
    try {
      if (event.deltaY < 0) active.stepUp();
      else active.stepDown();
    } catch {
      const current = Number(active.value) || 0;
      active.value = String(current + (event.deltaY < 0 ? 1 : -1));
    }
  } else {
    const parsedStep = Number(active.step);
    const step = Number.isFinite(parsedStep) && parsedStep > 0 ? parsedStep : 1;
    const current = Number(active.value);
    let next = (Number.isFinite(current) ? current : 0) + (event.deltaY < 0 ? step : -step);
    const minVal = active.min !== "" ? Number(active.min) : NaN;
    const maxVal = active.max !== "" ? Number(active.max) : NaN;
    if (Number.isFinite(minVal)) next = Math.max(minVal, next);
    if (Number.isFinite(maxVal)) next = Math.min(maxVal, next);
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
