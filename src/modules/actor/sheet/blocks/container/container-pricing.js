import SystemUtils from "../../../../utils/cpr-systemUtils.js";

/**
 * Pricing, stack-unit calculation, and eurobucks ledger helpers for
 * CPRContainerActorSheet.
 */

export function getUnitMarketCost(item) {
  const marketPrice = Number(item.system?.price?.market) || 0;
  if (
    item.type === "ammo" &&
    item.system?.variety !== "grenade" &&
    item.system?.variety !== "rocket"
  ) {
    // Non-grenade/rocket ammunition is priced per 10 rounds (CPR Core p. 344).
    return marketPrice / 10;
  }
  return marketPrice;
}

export function getItemQuantity(item) {
  if (typeof item.system?.amount === "undefined") return 1;
  const parsed = Number.parseInt(item.system.amount, 10);
  return Number.isFinite(parsed) ? parsed : 1;
}

export async function updateContainerEurobucks(sheet, event) {
  const value = Number.parseInt(
    sheet.element?.querySelector("#eurobucks")?.value,
    10,
  );
  const { action } = event.currentTarget.dataset;
  if (!Number.isFinite(value)) {
    SystemUtils.DisplayMessage(
      "warn",
      SystemUtils.Localize("CPR.messages.eurobucksModifyWarn"),
    );
    return;
  }
  const reason = `Sheet update ${action} ${value}`;
  await sheet.actor.recordTransaction(value, reason);
}
