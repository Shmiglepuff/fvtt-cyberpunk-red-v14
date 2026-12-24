import { stamp } from "../../combat/npc-field.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";
import { buildChatData } from "../../chat/chat-data-setup.js";
import {
  filterMalfunctionCandidates,
  filterShortCircuitCandidates,
  findTargetShards,
} from "./netrunning-engine.js";

/**
 * Foundry VTT v14 Active Effects V2 & Direct Damage executor for all 11 CEMK
 * 2077 Quickhacks, plus terminal chat cards and interactive implant/shard pickers.
 */

function escapeHtml(value) {
  if (typeof foundry?.utils?.escapeHTML === "function") {
    return foundry.utils.escapeHTML(String(value ?? ""));
  }
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function getSysId() {
  return game?.system?.id || "cyberpunk-red-core";
}

function buildDurationData(rounds, seconds) {
  const inCombat = Boolean(game?.combat?.started);
  if (inCombat && rounds > 0) {
    return {
      rounds,
      seconds,
      units: "rounds",
      value: rounds,
    };
  }
  if (seconds > 0) {
    return {
      seconds,
      units: "seconds",
      value: seconds,
    };
  }
  return {};
}

/**
 * Resolve target Actor document from UUID or token ID.
 *
 * @param {{ actorUuid?: string|null, tokenId?: string|null, actorId?: string|null }} ref
 * @returns {Actor|null}
 */
export function resolveTargetActorDoc(ref = {}) {
  if (ref.tokenId) {
    const tok = canvas?.tokens?.get?.(ref.tokenId);
    if (tok?.actor) return tok.actor;
  }
  if (ref.actorUuid && typeof fromUuidSync === "function") {
    const doc = fromUuidSync(ref.actorUuid);
    if (doc?.documentName === "Actor") return doc;
    if (doc?.actor) return doc.actor;
  }
  if (ref.actorId) {
    return game?.actors?.get?.(ref.actorId) ?? null;
  }
  return null;
}

/**
 * Post a styled Netrunning 2070s terminal card to Foundry Chat (tagged with
 * `flags[sysId].netrunningLog` so open Cyberdeck HUD logs mirror it automatically).
 *
 * @param {object} params
 */
export async function postNetrunningChatCard({
  actor,
  token = null,
  rolls = [],
  title,
  status = "info",
  bodyHtml,
  runnerActorId = "",
  targetId = "",
  gmOnly = false,
}) {
  const sysId = getSysId();
  const safeStatus = ["success", "fail", "warn", "info"].includes(status)
    ? status
    : "info";
  const content = `
    <div class="cpr-2077-chat-card cpr-net-chat-card is-${safeStatus}">
      <div class="cpr-2077-chat-head">
        <strong><i class="fa-solid fa-terminal" aria-hidden="true"></i> ${escapeHtml(title)}</strong>
        <span class="cpr-2077-chat-pill is-cyan">NET 2070s</span>
      </div>
      <div class="cpr-net-chat-body">${bodyHtml}</div>
    </div>
  `;

  const chatData = buildChatData(
    content,
    undefined,
    undefined,
    rolls.length > 0,
  );
  chatData.speaker = ChatMessage.getSpeaker({ actor, token });
  if (rolls.length > 0) {
    chatData.rolls = rolls;
  }
  chatData.flags = {
    ...(chatData.flags ?? {}),
    [sysId]: {
      ...(chatData.flags?.[sysId] ?? {}),
      netrunningLog: {
        title,
        status: safeStatus,
        bodyHtml,
        runnerActorId: runnerActorId || actor?.id || "",
        targetId,
        timestamp: Date.now(),
      },
    },
  };

  if (gmOnly)
    chatData.whisper = ChatMessage.getWhisperRecipients("GM").map((u) => u.id);
  await ChatMessage.create(chatData);
}

/**
 * Apply direct armor-bypassing, non-ablating HP damage (no Critical Injury
 * triggers per CEMK page 12 rule: "Quickhacks do not count").
 *
 * @param {Actor} targetActor
 * @param {number} damageAmount
 * @returns {Promise<{ oldHp: number, newHp: number }|null>}
 */
export async function applyQuickhackDirectDamage(targetActor, damageAmount) {
  if (!targetActor || !targetActor.isOwner) return null;
  const dmg = Math.max(0, Math.floor(Number(damageAmount) || 0));
  if (dmg <= 0) return null;

  const hpObj = targetActor.system?.derivedStats?.hp;
  if (!hpObj) return null;
  const oldHp = Number(hpObj.value) || 0;
  const newHp = Math.max(0, oldHp - dmg);
  await targetActor.update({ "system.derivedStats.hp.value": newHp });
  return { oldHp, newHp };
}

/**
 * Create a native Foundry v14 Active Effect V2 on `targetActor` for a successful
 * CEMK Quickhack. Must run on a client that owns `targetActor` (typically active GM).
 *
 * @param {{
 *   targetActor: Actor,
 *   quickhackId: string,
 *   runnerActorId?: string,
 *   extraValue?: number|null,
 *   selectedCyberwareIds?: string[],
 *   selectedCyberwareNames?: string[],
 *   limbKind?: "arm"|"leg"|null,
 *   shardId?: string|null,
 * }} params
 * @returns {Promise<{ createdEffect?: ActiveEffect|null, damageResult?: object|null, note?: string }>}
 */
export async function applyQuickhackToTargetActor({
  targetActor,
  quickhackId,
  runnerActorId = "",
  extraValue = null,
  selectedCyberwareIds = [],
  selectedCyberwareNames = [],
  limbKind = null,
  shardId = null,
}) {
  if (!targetActor || !targetActor.isOwner) return {};
  const sysId = getSysId();

  // Direct damage scripts
  if (quickhackId === "synapseBurnout") {
    const damageResult = await applyQuickhackDirectDamage(
      targetActor,
      extraValue ?? 0,
    );
    return { damageResult };
  }

  // Shard Ejection: forcibly uninstall chipware / remove shard from slot
  if (quickhackId === "shardEject") {
    if (targetActor.flags?.[sysId]?.shardSlotCovered) {
      return { note: "BLOCKED: Shard slot is physically covered." };
    }
    if (shardId) {
      const shardItem = targetActor.items?.get?.(shardId);
      if (shardItem) {
        if (
          shardItem.type === "cyberware" &&
          typeof targetActor.uninstallCyberware === "function"
        ) {
          await targetActor.uninstallCyberware(shardItem.id);
        } else {
          await shardItem.update({ "system.equipped": "carried" });
        }
        return { note: `Ejected: ${shardItem.name}` };
      }
    }
    return { note: "Shard ejected to adjacent square." };
  }

  // Remove existing duplicate quickhack effect with the same quickhackId (except stackable Impair/Slow if distinct)
  const existing = (targetActor.effects ?? []).find(
    (e) =>
      e.flags?.[sysId]?.quickhack2077?.id === quickhackId &&
      quickhackId !== "impairMovement",
  );
  if (existing) {
    await existing.delete();
  }

  let name = quickhackId;
  let img = "icons/svg/lightning.svg";
  let duration = buildDurationData(20, 60);
  const changes = [];
  const cats = {};
  const situational = {};
  const statuses = [];
  const qhMeta = {
    id: quickhackId,
    runnerActorId,
  };

  switch (quickhackId) {
    case "impairMovement": {
      name = SystemUtils.Localize("CPR.cp2077.quickhacks.impairMovement.name");
      img = "icons/svg/downgrade.svg";
      changes.push({
        key: "system.stats.move.value",
        type: "add",
        value: "-1",
      });
      cats["0"] = "stat";
      situational["0"] = { isSituational: false, onByDefault: false };
      break;
    }

    case "sonicShock": {
      name = SystemUtils.Localize("CPR.cp2077.quickhacks.sonicShock.name");
      img = "icons/svg/deaf.svg";
      qhMeta.isSonicShock = true;
      qhMeta.movedThisTurn = 0;
      changes.push({
        key: "bonuses.perception",
        type: "add",
        value: "-2",
      });
      cats["0"] = "skill";
      situational["0"] = { isSituational: true, onByDefault: false };
      break;
    }

    case "overheat": {
      name = SystemUtils.Localize("CPR.cp2077.quickhacks.overheat.name");
      img = "icons/svg/fire.svg";
      duration = {}; // Burns until extinguished as an Action (ROF1)
      statuses.push("burning");
      qhMeta.isFire = true;
      qhMeta.tickDamage = 4;
      break;
    }

    case "shortCircuit": {
      name = `${SystemUtils.Localize("CPR.cp2077.quickhacks.shortCircuit.name")}${selectedCyberwareNames.length ? `: ${selectedCyberwareNames.join(", ")}` : ""}`;
      img = "icons/svg/lightning.svg";
      qhMeta.disabledCyberwareIds = selectedCyberwareIds;
      qhMeta.disabledCyberwareNames = selectedCyberwareNames;
      break;
    }

    case "cyberwareMalfunction": {
      name = `${SystemUtils.Localize("CPR.cp2077.quickhacks.cyberwareMalfunction.name")}${selectedCyberwareNames.length ? `: ${selectedCyberwareNames[0]}` : ""}`;
      img = "icons/svg/hazard.svg";
      qhMeta.disabledCyberwareIds = selectedCyberwareIds;
      qhMeta.disabledCyberwareNames = selectedCyberwareNames;
      qhMeta.limbKind = limbKind;
      if (limbKind === "leg") {
        changes.push({
          key: "system.stats.move.value",
          type: "add",
          value: "-4",
        });
        cats["0"] = "stat";
        situational["0"] = { isSituational: false, onByDefault: false };
      }
      break;
    }

    case "lure": {
      name = SystemUtils.Localize("CPR.cp2077.quickhacks.lure.name");
      img = "icons/svg/sound.svg";
      duration = buildDurationData(1, 3);
      qhMeta.isLure = true;
      break;
    }

    case "slow": {
      const slowAmt = Math.max(1, Number(extraValue) || 1);
      name = `${SystemUtils.Localize("CPR.cp2077.quickhacks.slow.name")} (-${slowAmt})`;
      img = "icons/svg/frozen.svg";
      changes.push({
        key: "system.stats.move.value",
        type: "add",
        value: String(-slowAmt),
      });
      cats["0"] = "stat";
      situational["0"] = { isSituational: false, onByDefault: false };
      qhMeta.slowAmount = slowAmt;
      break;
    }

    case "puppet": {
      name = SystemUtils.Localize("CPR.cp2077.quickhacks.puppet.name");
      img = "icons/svg/daze.svg";
      duration = buildDurationData(1, 3);
      qhMeta.isPuppet = true;
      break;
    }

    case "systemReset": {
      name = SystemUtils.Localize("CPR.cp2077.quickhacks.systemReset.name");
      img = "icons/svg/unconscious.svg";
      // Keep only `unconscious` on the System Reset effect; Prone is applied
      // separately below so waking from damage removes Unconscious while keeping Prone.
      statuses.push("unconscious");
      qhMeta.isKO = true;
      break;
    }

    default:
      break;
  }

  if (
    qhMeta.disabledCyberwareIds?.length ||
    ["impairMovement", "slow", "sonicShock"].includes(quickhackId)
  ) {
    qhMeta.timer = game.combat?.started
      ? stamp(game.combat)
      : { until: game.time.worldTime + 60 };
  }
  const effectData = {
    name,
    img,
    disabled: false,
    duration,
    statuses,
    system: { changes },
    flags: {
      [sysId]: {
        quickhack2077: qhMeta,
        changes: { cats, situational },
      },
    },
  };

  const [createdEffect] = await targetActor.createEmbeddedDocuments(
    "ActiveEffect",
    [effectData],
  );

  // Also ensure token status icons for Prone stay even after Unconscious breaks
  if (
    quickhackId === "systemReset" &&
    typeof targetActor.toggleStatusEffect === "function"
  ) {
    try {
      await targetActor.toggleStatusEffect("prone", { active: true });
    } catch {
      // Ignore if status id differs in custom world config.
    }
  }

  return { createdEffect: createdEffect ?? null };
}

/**
 * Extinguish active Overheat fire effect on an actor (ROF1 Action on target's turn).
 *
 * @param {Actor} actor
 * @returns {Promise<boolean>}
 */
export async function extinguishOverheatOnActor(actor) {
  if (!actor || !actor.isOwner) return false;
  const sysId = getSysId();
  const fireEffects = (actor.effects ?? []).filter(
    (e) => e.flags?.[sysId]?.quickhack2077?.isFire,
  );
  if (fireEffects.length === 0) return false;
  await actor.deleteEmbeddedDocuments(
    "ActiveEffect",
    fireEffects.map((e) => e.id),
  );
  await postNetrunningChatCard({
    actor,
    title: `${actor.name} — ${SystemUtils.Localize("CPR.cp2077.netDeck.extinguishTitle")}`,
    status: "success",
    bodyHtml: `<div>${escapeHtml(SystemUtils.Localize("CPR.cp2077.netDeck.extinguishedMsg"))}</div>`,
  });
  return true;
}

/**
 * Interactive DialogV2 picker for Cyberware Malfunction (Netrunner picks 1),
 * Short Circuit (GM picks up to 3, or auto-rolls 3 randomly), or Shard Ejection.
 *
 * @param {{ mode: "malfunction"|"shortCircuit"|"shardEject", targetActor: Actor }} params
 * @returns {Promise<{ ids: string[], names: string[], limbKind?: "arm"|"leg"|null }|null>}
 */
export async function promptTargetItemSelection({ mode, targetActor }) {
  if (!targetActor) return null;
  const DialogV2 = foundry?.applications?.api?.DialogV2;

  if (mode === "shortCircuit") {
    const candidates = filterShortCircuitCandidates(targetActor);
    if (candidates.length === 0) return { ids: [], names: [] };
    if (candidates.length <= 3 || typeof DialogV2?.wait !== "function") {
      return {
        ids: candidates.slice(0, 3).map((c) => c.id),
        names: candidates.slice(0, 3).map((c) => c.name),
      };
    }

    const rows = candidates
      .map(
        (c, idx) => `
          <label class="cpr-net-pick-row">
            <input type="checkbox" name="cw" value="${escapeHtml(c.id)}" ${idx < 3 ? "checked" : ""} />
            <span>${escapeHtml(c.name)}</span>
          </label>
        `,
      )
      .join("");

    const result = await DialogV2.wait({
      window: {
        title: `${SystemUtils.Localize("CPR.cp2077.quickhacks.shortCircuit.name")} — ${targetActor.name}`,
      },
      content: `<form class="cpr-net-pick-form"><p>${escapeHtml(SystemUtils.Localize("CPR.cp2077.netDeck.pickShortCircuit"))}</p>${rows}</form>`,
      buttons: [
        {
          action: "random",
          label: SystemUtils.Localize("CPR.cp2077.netDeck.pick3Random"),
          callback: () => {
            const shuffled = [...candidates].sort(() => Math.random() - 0.5);
            const picked = shuffled.slice(0, 3);
            return {
              ids: picked.map((p) => p.id),
              names: picked.map((p) => p.name),
            };
          },
        },
        {
          action: "confirm",
          label: SystemUtils.Localize("CPR.global.generic.confirm"),
          default: true,
          callback: (_ev, button) => {
            const checked = Array.from(
              button.form?.querySelectorAll('input[name="cw"]:checked') ?? [],
            )
              .slice(0, 3)
              .map((el) => el.value);
            const picked = candidates.filter((c) => checked.includes(c.id));
            return {
              ids: picked.map((p) => p.id),
              names: picked.map((p) => p.name),
            };
          },
        },
      ],
      rejectClose: false,
    });
    return result || { ids: [], names: [] };
  }

  if (mode === "malfunction") {
    const candidates = filterMalfunctionCandidates(targetActor);
    if (candidates.length === 0) return { ids: [], names: [], limbKind: null };
    if (candidates.length === 1 || typeof DialogV2?.wait !== "function") {
      const c = candidates[0];
      return {
        ids: [c.id, ...c.childIds],
        names: [c.name, ...c.childNames],
        limbKind: c.limbKind,
      };
    }

    const rows = candidates
      .map(
        (c, idx) => `
          <label class="cpr-net-pick-row">
            <input type="radio" name="cw" value="${escapeHtml(c.id)}" ${idx === 0 ? "checked" : ""} />
            <span>${escapeHtml(c.name)}${c.childNames.length ? ` (+${c.childNames.length})` : ""}</span>
          </label>
        `,
      )
      .join("");

    const result = await DialogV2.wait({
      window: {
        title: `${SystemUtils.Localize("CPR.cp2077.quickhacks.cyberwareMalfunction.name")} — ${targetActor.name}`,
      },
      content: `<form class="cpr-net-pick-form"><p>${escapeHtml(SystemUtils.Localize("CPR.cp2077.netDeck.pickMalfunction"))}</p>${rows}</form>`,
      buttons: [
        {
          action: "confirm",
          label: SystemUtils.Localize("CPR.global.generic.confirm"),
          default: true,
          callback: (_ev, button) => {
            const selId = button.form?.querySelector(
              'input[name="cw"]:checked',
            )?.value;
            const c = candidates.find((x) => x.id === selId) ?? candidates[0];
            return {
              ids: [c.id, ...c.childIds],
              names: [c.name, ...c.childNames],
              limbKind: c.limbKind,
            };
          },
        },
      ],
      rejectClose: false,
    });
    return result || { ids: [], names: [], limbKind: null };
  }

  if (mode === "shardEject") {
    const shards = findTargetShards(targetActor);
    if (shards.length === 0) return { ids: [], names: [] };
    if (shards.length === 1 || typeof DialogV2?.wait !== "function") {
      return { ids: [shards[0].id], names: [shards[0].name] };
    }
    const rows = shards
      .map(
        (s, idx) => `
          <label class="cpr-net-pick-row">
            <input type="radio" name="shard" value="${escapeHtml(s.id)}" ${idx === 0 ? "checked" : ""} />
            <span>${escapeHtml(s.name)}</span>
          </label>
        `,
      )
      .join("");
    const result = await DialogV2.wait({
      window: {
        title: `${SystemUtils.Localize("CPR.cp2077.quickhacks.shardEject.name")} — ${targetActor.name}`,
      },
      content: `<form class="cpr-net-pick-form"><p>${escapeHtml(SystemUtils.Localize("CPR.cp2077.netDeck.pickShard"))}</p>${rows}</form>`,
      buttons: [
        {
          action: "confirm",
          label: SystemUtils.Localize("CPR.global.generic.confirm"),
          default: true,
          callback: (_ev, button) => {
            const selId = button.form?.querySelector(
              'input[name="shard"]:checked',
            )?.value;
            const s = shards.find((x) => x.id === selId) ?? shards[0];
            return { ids: [s.id], names: [s.name] };
          },
        },
      ],
      rejectClose: false,
    });
    return result || { ids: [], names: [] };
  }

  return null;
}
