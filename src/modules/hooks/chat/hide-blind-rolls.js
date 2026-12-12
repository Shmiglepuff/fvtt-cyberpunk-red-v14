const HideBlindRolls = () => {
  /**
   * Hide blind chat cards from non-GM users using native DOM without jQuery overhead.
   */
  Hooks.on("renderChatMessageHTML", (_, html) => {
    if (game.user.isGM) return;
    const root = html instanceof HTMLElement ? html : html?.[0];
    if (!root || !root.classList.contains("blind")) return;

    root.querySelector(".message-header")?.remove();
    root.textContent = "";
    root.style.display = "none";
  });
};

export default HideBlindRolls;
