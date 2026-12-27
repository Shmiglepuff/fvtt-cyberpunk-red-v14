// The same deterministic generators run synchronously in modeling tests and
// cooperatively in the browser. A task boundary lets input and painting run.
export function finishSteps(iterator) {
  let result;
  do result = iterator.next();
  while (!result.done);
  return result.value;
}
export function giveControl() {
  return globalThis.scheduler?.yield?.() ?? new Promise((resolve) => setTimeout(resolve, 0));
}
// scheduler.yield() alone allows many consecutive tasks before the next
// paint. Pace bursts of asset work with real frames during camera flights.
// Unblock cleanup even if a tab is hidden between scheduling and painting.
export function nextFrame() {
  if (!globalThis.requestAnimationFrame || globalThis.document?.hidden) return giveControl();
  return new Promise((resolve) => {
    const frame = requestAnimationFrame(() => {
      clearTimeout(timer);
      resolve();
    });
    const timer = setTimeout(() => {
      cancelAnimationFrame(frame);
      resolve();
    }, 120);
  });
}
export async function inSlices(iterator, active, ms = 3, pause = giveControl) {
  let limit = performance.now() + ms;
  while (active()) {
    const step = iterator.next();
    if (step.done) return step.value;
    if (performance.now() >= limit) {
      await pause();
      limit = performance.now() + ms;
    }
  }
  iterator.return?.();
  return null;
}
