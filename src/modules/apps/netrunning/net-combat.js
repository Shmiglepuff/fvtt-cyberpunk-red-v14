import { strike } from "./net-strike.js";
import { t } from "./site-strings.js";

function resultText(e) {
  if (!e.hit) return t("evaded");
  if (e.idle) return t("noTarget");
  const status = [];
  if (e.remaining != null) {
    status.push(
      "−" + e.damage + " REZ",
      e.remaining === 0
        ? t("shattered")
        : e.before != null
          ? e.before + " → " + e.remaining
          : t("rez") + " " + e.remaining,
    );
  } else if (e.blocked) status.push(t("absorb"));
  else if (e.damage != null) status.push("−" + e.damage + " " + t("hp"));
  if (e.raw > e.damage) status.push(e.raw + " − " + (e.raw - e.damage));
  if (e.ejected) status.push(t("cut"));
  if (e.bound) status.push(t("bound") + " · " + e.bound);
  if (e.slow) status.push(t("slowed"));
  if (e.fire) status.push(t("fire"));
  if (e.lost) status.push(t("lost") + " / " + e.lost);
  if (e.destroyed) status.push(t("shattered") + " / " + e.destroyed);
  if (e.penalty)
    status.push(
      (e.kind === "liche" || e.kind === "runner" ? "INT REF DEX" : "MOVE") +
        " −" +
        e.penalty,
    );
  if (e.phase !== "attack") {
    if (e.kind === "kraken") status.push(t("bound"));
    if (e.kind === "giant") status.push(t("cut"));
    if (e.kind === "skunk") status.push(t("slide") + " −2");
    if (e.kind === "wisp") status.push(t("slowed"));
  }
  return status.join(" · ") || t("hit");
}

// Replay one committed action in order. A refresh only remounts the readout,
// and skipping it never invokes a game command.
export function combat(scene, level, fx, element, stop, audio) {
  const events = fx.bouts;
  let index = 0,
    clip,
    start,
    cancelSound,
    panel,
    heading,
    scores,
    verdict,
    progress;
  function begin() {
    clip = strike(scene, level, events[index]);
    start = null;
  }
  function label() {
    const e = events[index],
      out = e.phase === "attack";
    panel.classList.toggle("nv-incoming", !out);
    panel.dataset.art = clip.art;
    const source = out ? e.program || t("zap") : e.peer || t(e.kind);
    const target = out
      ? e.mark || e.peer || t(e.kind)
      : e.program || (e.peer ? t("zap") : "");
    heading.textContent =
      (events.length > 1
        ? "[" + (index + 1) + "/" + events.length + "] "
        : "") +
      t(e.phase) +
      "  /  " +
      source +
      (target ? "  →  " + target : "");
    scores.textContent =
      e.attack == null
        ? t("cut")
        : t("attack") +
          "  " +
          e.attack +
          "   " +
          (e.attack > e.defense ? ">" : e.attack === e.defense ? "=" : "<") +
          "   " +
          e.defense +
          "  " +
          t("defend");
    verdict.textContent = resultText(e);
    panel.classList.toggle("nv-evade", !e.hit || !!e.blocked);
    verdict.hidden = true;
  }
  begin();
  return {
    fx,
    attach(host) {
      host.classList.add("nv-fighting");
      panel = element(host, "div", "nv-combat");
      const readout = element(panel, "div", "nv-duel");
      readout.setAttribute("role", "status");
      heading = element(readout, "b", "nv-versus");
      scores = element(readout, "span", "nv-roll");
      verdict = element(readout, "strong", "nv-result");
      progress = element(element(readout, "div", "nv-distance"), "span", "");
      const skip = element(panel, "button", "nv-skip");
      skip.title = t("skipFight");
      skip.setAttribute("aria-label", skip.title);
      element(skip, "i", "fa-solid fa-forward-step");
      skip.onclick = stop;
      label();
    },
    update(now, camera) {
      if (start === null) {
        start = now;
        cancelSound = audio?.strike(events[index], clip.duration / 1000);
      }
      let u = (now - start) / clip.duration;
      if (u >= 1) {
        if (index + 1 === events.length) {
          stop();
          return 0;
        }
        clip.dispose();
        index++;
        begin();
        label();
        start = now;
        cancelSound = audio?.strike(events[index], clip.duration / 1000);
        u = 0;
      }
      verdict.hidden = u < 0.457;
      progress.style.transform = "scaleX(" + u + ")";
      return clip.update(u, now / 1000, camera);
    },
    dispose() {
      cancelSound?.();
      clip.dispose();
      panel?.remove();
      if (fx.onEnd) queueMicrotask(fx.onEnd);
    },
  };
}
