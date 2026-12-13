const PauseAnimation = () => {
  /**
   * Style Foundry's GamePause overlay with Cyberpunk RED static or glitch typography.
   */
  Hooks.on("renderGamePause", (_, html) => {
    const root = html instanceof HTMLElement ? html : html?.[0];
    if (!root) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const animationEnabled =
      prefersReducedMotion || game.settings.get("core", "photosensitiveMode")
        ? false
        : game.settings.get(game.system.id, "enablePauseAnimation");

    const caption = root.querySelector("figcaption");
    if (caption) {
      caption.classList.toggle("pause-glitch", Boolean(animationEnabled));
      caption.classList.toggle("pause-static", !animationEnabled);
      caption.setAttribute("data-text", game.i18n.localize("GAME.Paused"));
    }

    const icon = root.querySelector("img, i");
    if (icon) {
      icon.classList.add("pause-image");
    }
  });
};

export default PauseAnimation;
