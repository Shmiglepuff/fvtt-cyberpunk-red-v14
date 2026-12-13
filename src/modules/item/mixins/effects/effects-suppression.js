import SystemUtils from "../../../utils/cpr-systemUtils.js";

/**
 * ActiveEffect usage permissions and suppression rules for the Effects mixin.
 */

export function getAllowedUsage() {
  const usageAllowed = ["always", "toggled"];
  if (this.type === "drug") {
    usageAllowed.push("snorted");
  }
  if (SystemUtils.hasMixin(this.type, "physical")) {
    if (this.type !== "cyberware") {
      usageAllowed.push("carried");
      usageAllowed.push("equipped");
    }
  }
  if (this.type === "cyberware" || this.type === "itemUpgrade") {
    usageAllowed.push("installed");
  }
  if (this.type === "program") {
    usageAllowed.push("rezzed");
  }
  return usageAllowed;
}

function resolveUpgradeHosts(upgrade) {
  const actor = upgrade.actor;
  if (!actor?.items) return [];
  const hostIds = upgrade.system?.installedIn;
  if (Array.isArray(hostIds) && hostIds.length > 0) {
    const resolved = hostIds
      .map((id) => actor.getOwnedItem?.(id) ?? actor.items.get?.(id))
      .filter(Boolean);
    if (resolved.length > 0) return resolved;
  }
  const items = Array.isArray(actor.items)
    ? actor.items
    : Array.from(actor.items);
  return items.filter((host) =>
    host.system?.installedItems?.list?.includes(upgrade.id),
  );
}

/**
 * Determine whether active effects provided by this item are suppressed.
 * Clothing upgrades always require an equipped clothing host. Other
 * `itemUpgrade` items (which lack `EquippableSchema`) resolve `equipped`,
 * `carried`, and `installed` suppression against their host item(s).
 *
 * @returns {boolean}
 */
export function areEffectsSuppressed() {
  if (this.type === "itemUpgrade") {
    const hosts = resolveUpgradeHosts(this);
    if (this.system.type === "clothing") {
      return !hosts.some(
        (host) =>
          host.type === "clothing" && host.system?.equipped === "equipped",
      );
    }

    const usage = this.system.usage;
    if (usage === "equipped" || usage === "carried" || usage === "installed") {
      if (hosts.length === 0) return true;
      if (usage === "installed") return false;
      if (usage === "equipped") {
        return !hosts.some((host) =>
          host.type === "cyberware"
            ? Boolean(host.system?.isInstalledInActor)
            : host.system?.equipped === "equipped" ||
              host.system?.equipped === undefined,
        );
      }
      if (usage === "carried") {
        return !hosts.some((host) =>
          host.type === "cyberware"
            ? Boolean(host.system?.isInstalledInActor)
            : host.system?.equipped !== "owned",
        );
      }
    }
  }

  switch (this.system.usage) {
    case "carried":
      return this.system.equipped === "owned";
    case "equipped":
      return this.system.equipped !== "equipped";
    case "installed":
      return !this.system.isInstalled;
    case "rezzed":
      return !this.system.isRezzed;
    default:
      return false;
  }
}

export function setEffectUsage(usage) {
  if (usage === "snorted" || usage === "equipped") {
    const disabled = usage === "snorted";
    const aeUpdates = [];
    this.effects.forEach((ae) => aeUpdates.push({ _id: ae.id, disabled }));
    if (aeUpdates.length > 0) {
      return this.updateEmbeddedDocuments("ActiveEffect", aeUpdates);
    }
  }
  return Promise.resolve();
}
