import SystemUtils from "../utils/cpr-systemUtils.js";

/**
 * Form data normalization, program damage select options, and Luck validation
 * helpers for CPRRollDialog.
 */

export function buildProgramDamageSelectOptions(rollData) {
  const program = rollData.rollCardExtraArgs?.program;
  const damage = program?.system?.damage ?? program?.damage;
  if (!damage || typeof damage !== "object") {
    return [];
  }
  const standardDamage = damage.standard;
  const blackIceDamage = damage.blackIce;
  return [
    {
      value: standardDamage,
      label: `${SystemUtils.Format("CPR.itemSheet.program.damageTo", {
        programType: SystemUtils.Localize(
          "CPR.itemSheet.program.nonBlackIce",
        ),
      })}: (${standardDamage})`,
    },
    {
      value: blackIceDamage,
      label: `${SystemUtils.Format("CPR.itemSheet.program.damageTo", {
        programType: SystemUtils.Localize("CPR.itemSheet.program.blackIce"),
      })}: (${blackIceDamage})`,
    },
  ];
}

export function normalizeRollDialogFormData(rollData, expandedFormData) {
  const fd = expandedFormData;

  // Handle aimed-shot toggle cleanly inside the form submit handler so the
  // still-rendered <select name="location"> never overwrites "body" back to "head".
  if ("isAimed" in fd) {
    const nextAimed = Boolean(fd.isAimed);
    if (nextAimed !== Boolean(rollData.isAimed)) {
      fd.location = nextAimed ? "head" : "body";
    }
  }

  // Handle damage-roll Autofire checkbox toggling cleanly so unchecking restores
  // the weapon's original single-shot formula rather than leaving "2d6".
  if ("isAutofire" in fd) {
    const nextAutofire = Boolean(fd.isAutofire);
    if (nextAutofire !== Boolean(rollData.isAutofire)) {
      if (nextAutofire && typeof rollData.setAutofire === "function") {
        rollData.setAutofire();
        if (!rollData.autofireMultiplier && !fd.autofireMultiplier) {
          fd.autofireMultiplier = 1;
        }
      } else if (
        !nextAutofire &&
        typeof rollData.unsetAutofire === "function"
      ) {
        rollData.unsetAutofire();
      }
    }
  }

  // Clamp autofire multiplier safely within [1, max].
  if ("autofireMultiplier" in fd) {
    const maxMult = Math.max(1, Number(rollData.autofireMultiplierMax) || 1);
    const parsedMult = Number(fd.autofireMultiplier);
    fd.autofireMultiplier = Number.isFinite(parsedMult)
      ? Math.max(1, Math.min(Math.floor(parsedMult), maxMult))
      : 1;
  }

  // Clamp empty / negative / decimal luck inputs safely.
  if ("luck" in fd) {
    const parsedLuck = Number(fd.luck);
    fd.luck =
      Number.isFinite(parsedLuck) && parsedLuck > 0
        ? Math.floor(parsedLuck)
        : 0;
  }

  if (typeof fd.additionalMods === "string") {
    const mods = fd.additionalMods
      .replace(/ +/g, ",")
      .replace(/,+/g, ",")
      .split(",");
    if (mods.some((m) => m !== "" && Number.isNaN(Number(m)))) {
      SystemUtils.DisplayMessage(
        "warn",
        "CPR.rolls.modifiers.additionalModWarning",
      );
    }
    fd.additionalMods = mods
      .filter((m) => m !== "" && !Number.isNaN(Number(m)))
      .map(Number);
  }

  return fd;
}

export function resolveConfirmedLuck(dialog) {
  const luckInput = dialog.element?.querySelector('[name="luck"]');
  const rawLuck = luckInput
    ? Number(luckInput.value)
    : Number(dialog.rollData.luck);
  // Floor to non-negative integer so fractional Luck never bypasses deduction.
  return Number.isFinite(rawLuck) ? Math.floor(Math.max(0, rawLuck)) : 0;
}
