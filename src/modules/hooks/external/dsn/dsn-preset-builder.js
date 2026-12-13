import SystemUtils from "../../../utils/cpr-systemUtils.js";
import {
  DSN_COLORSETS,
  DSN_DIE_SPECS,
  DSN_SHARED_STYLE,
  DSN_SYSTEMS,
} from "./dsn-config.js";

/**
 * Expands compact DSN configuration into Dice So Nice system, colorset, and
 * dice preset registrations.
 */

function resolveUserColor() {
  if (typeof game.user?.color === "string") return game.user.color;
  return game.user?.color?.css ?? "#E64539";
}

function buildDiePreset(spec, systemId, useLogoOnMax, assetBase) {
  const faceDir = `${assetBase}/faces`;
  const bumpDir = `${assetBase}/bump`;

  if (spec.explicitFaces) {
    return {
      type: spec.type,
      labels: spec.explicitFaces.map((name) => `${faceDir}/${name}.webp`),
      bumpMaps: spec.explicitBumps.map((name) => `${bumpDir}/${name}.webp`),
      system: systemId,
    };
  }

  const lastIndex = spec.faces.length - 1;
  const labels = [];
  const bumpMaps = [];
  for (let i = 0; i < spec.faces.length; i += 1) {
    const useLogo = useLogoOnMax && spec.hasLogoFace && i === lastIndex;
    const faceName = useLogo ? `${spec.type}-logo` : `${spec.type}-${spec.faces[i]}`;
    const bumpName = useLogo
      ? `${spec.type}-logo-b`
      : `${spec.type}-${spec.faces[i]}b`;
    labels.push(`${faceDir}/${faceName}.webp`);
    bumpMaps.push(`${bumpDir}/${bumpName}.webp`);
  }

  return {
    type: spec.type,
    labels,
    bumpMaps,
    system: systemId,
  };
}

export function registerDsnPresets(dice3d) {
  const groupName = SystemUtils.Localize("CPR.module.dsn.groupName");
  const assetBase = `systems/${game.system.id}/icons/dice/dice-so-nice`;

  for (const sys of DSN_SYSTEMS) {
    dice3d.addSystem(
      {
        id: sys.id,
        name: SystemUtils.Localize(sys.nameKey),
        group: groupName,
      },
      sys.mode,
    );
  }

  for (const cs of DSN_COLORSETS) {
    dice3d.addColorset(
      {
        name: cs.name,
        description: SystemUtils.Localize(cs.descriptionKey),
        category: groupName,
        background: cs.useUserColor ? resolveUserColor() : cs.background,
        ...DSN_SHARED_STYLE,
      },
      cs.mode,
    );
  }

  for (const sys of DSN_SYSTEMS) {
    for (const spec of DSN_DIE_SPECS) {
      dice3d.addDicePreset(
        buildDiePreset(spec, sys.id, sys.useLogoOnMax, assetBase),
      );
    }
  }
}
