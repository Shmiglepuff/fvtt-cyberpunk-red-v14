import SystemUtils from "../utils/cpr-systemUtils.js";

// Use the evaluated die total (including RED explosions) and the system's
// displayed total. Don't reinterpret individual modifiers or recalculate rolls.
export function rollTerms(die, total) {
  if (
    typeof die !== "number" ||
    !Number.isFinite(die) ||
    total == null ||
    String(total).trim() === "" ||
    !Number.isFinite(Number(total))
  )
    return null;
  const bonus = Number(total) - die;
  return { die, bonus, total: Number(total) };
}

export function showRollSummary(message, root) {
  if (
    !root ||
    message?.isContentVisible === false ||
    message?.rolls?.length > 1
  )
    return;
  const cards = root.querySelectorAll(".rollcard");
  if (cards.length !== 1) return;
  const card = cards[0];
  // Post-application receipts carry a breakdown but no dice.
  if (!message?.rolls?.length) {
    if (
      !card.querySelector('[data-action="reverseDamage"]') ||
      card.classList.contains("cpr-damage-receipt")
    )
      return;
    const receipt = card.querySelector(".d6-data-details");
    const amount = card.querySelector(
      ".d6-number-div [data-visible-element='d6-data-details'].clickable",
    );
    if (receipt && amount) {
      attachRollDetails(receipt, amount, null);
      card.classList.add("cpr-damage-receipt");
    }
    return;
  }
  if (card.querySelector(".d6-rollcard-data")) {
    showDamageFaces(card);
    return;
  }
  const details = card.querySelector(".d10-data-details");
  const number = card.querySelector(
    ".d10-number-div [data-visible-element='d10-data-details']",
  );
  const dice = card.querySelector(".d10-dice-div");
  if (
    !details ||
    !number ||
    !dice ||
    card.classList.contains("cpr-play-result")
  )
    return;
  const terms = rollTerms(message.rolls[0].total, number.textContent);
  if (!terms) return;
  const doc = card.ownerDocument;
  const line = doc.createElement("div");
  line.className = "cpr-play-equation";
  for (const [key, value] of [
    ["CPR.play.die", terms.die],
    ["CPR.play.bonus", Math.abs(terms.bonus)],
    ["CPR.mookSheet.skills.total", terms.total],
  ]) {
    const cell = doc.createElement("span");
    const title = doc.createElement("small");
    title.textContent = SystemUtils.Localize(key);
    const amount = doc.createElement("b");
    amount.textContent = String(value);
    if (line.children.length)
      line.append(
        line.children.length === 1 ? (terms.bonus < 0 ? "−" : "+") : "=",
      );
    cell.append(title, amount);
    line.append(cell);
  }
  details.before(line);
  attachRollDetails(details, number, dice);
  card.classList.add("cpr-play-result");
}

// Read faces from Foundry's already rendered, visible tooltip. Leave pools,
// discarded dice and nonstandard terms in the native layout.
function showDamageFaces(card) {
  const block = card.querySelector(".d6-rollcard-data");
  const dice = block?.querySelector(".d6-dice-div");
  const details = block?.querySelector(".d6-data-details");
  const number = block?.querySelector(
    ".d6-number-div [data-visible-element='d6-data-details'].clickable",
  );
  if (!dice || !details || card.classList.contains("cpr-d6-result")) return;
  const faces = Array.from(dice.querySelectorAll(".dice-rolls .roll"));
  if (
    !faces.length ||
    faces.length > 24 ||
    faces.some(
      (face) =>
        !face.matches(".d6:not(.discarded)") ||
        !/^[1-6]$/.test(face.textContent.trim()),
    )
  )
    return;

  const doc = card.ownerDocument;
  const row = doc.createElement("div");
  row.className = "cpr-damage-faces";
  for (const face of faces) {
    const tile = doc.createElement("span");
    tile.textContent = face.textContent.trim();
    if (face.classList.contains("max")) tile.classList.add("max");
    row.append(tile);
  }
  dice.before(row);
  details.classList.add("hide");
  attachRollDetails(details, number, dice);
  card.classList.add("cpr-d6-result");
}

function attachRollDetails(details, number, dice) {
  const doc = details.ownerDocument;
  const button = doc.createElement("button");
  button.type = "button";
  button.className = "cpr-play-show-roll";
  button.textContent = SystemUtils.Localize(
    dice ? "CPR.play.details" : "CPR.global.generic.description",
  );
  const update = () =>
    button.setAttribute(
      "aria-expanded",
      String(!details.classList.contains("hide")),
    );
  if (number) {
    button.onclick = () => number.click();
    // A trusted click can flush microtasks before the delegated handler on
    // the message runs. Track the actual disclosure state for either trigger.
    const state = new MutationObserver(update);
    state.observe(details, { attributes: true, attributeFilter: ["class"] });
  } else {
    button.onclick = () => {
      details.classList.toggle("hide");
      update();
    };
  }
  update();
  // Retain Foundry's dice tooltip and every original listener inside details.
  if (dice) details.prepend(dice);
  details.before(button);
}
