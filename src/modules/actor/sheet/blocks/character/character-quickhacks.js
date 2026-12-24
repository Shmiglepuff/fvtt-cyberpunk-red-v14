import CPRMod from "../../../../rolls/cpr-modifiers.js";
import SystemUtils from "../../../../utils/cpr-systemUtils.js";
import { buildChatData } from "../../../../chat/chat-data-setup.js";
import {
  QUICKHACKS_2077_CATALOG,
  computeImmunoblockerRestore,
  computeNeuroportProfile,
} from "../../../../system/era-2077.js";

/**
 * Interactive Cyberpunk 2077 (CEMK) Quickhacking, Neuroport Jack-In / Eject,
 * and Immunoblocker actions for CPRCharacterActorSheet.
 */

function createRoll(formula, data = {}) {
  const RollClass = foundry?.dice?.Roll ?? globalThis.Roll;
  return new RollClass(formula, data);
}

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

function getFirstTargetedActor() {
  const targets = game.user?.targets ? Array.from(game.user.targets) : [];
  const first = targets.find((t) => t?.actor);
  return first ? { token: first, actor: first.actor } : null;
}

/**
 * Sum actor wound-state penalty and non-situational (or default-on) Active
 * Effect modifiers matching the requested modifier keys.
 *
 * @param {Actor} actor
 * @param {string[]} keys
 * @returns {{ totalMod: number, woundMod: number, aeMod: number }}
 */
export function computeCheckModifiers(actor, keys) {
  const woundMod =
    typeof actor?.getWoundStateMods === "function"
      ? Number(actor.getWoundStateMods()) || 0
      : 0;
  let aeMod = 0;
  if (typeof actor?.allApplicableEffects === "function") {
    const effects = Array.from(actor.allApplicableEffects());
    const allMods = CPRMod.getAllModifiers(effects).filter(
      (m) => !m.isSituational || (m.isSituational && m.onByDefault),
    );
    for (const key of keys) {
      const relevant = CPRMod.getRelevantMods(allMods, key);
      for (const mod of relevant) {
        aeMod += Number(mod.value) || 0;
      }
    }
  }
  return { totalMod: woundMod + aeMod, woundMod, aeMod };
}

function formatModSuffix(totalMod) {
  if (!totalMod) return "";
  return totalMod > 0 ? ` + ${totalMod} mod` : ` - ${Math.abs(totalMod)} mod`;
}

async function post2077ChatRoll({ actor, token, rolls, content }) {
  const chatData = buildChatData(content, undefined, undefined, true);
  chatData.speaker = ChatMessage.getSpeaker({ actor, token });
  chatData.rolls = rolls;
  await ChatMessage.create(chatData);
}

/**
 * Roll 2077 Netrunner Jack-In (`Interface + 1d10red + mods`) against a targeted
 * token's Neuroport (WILL + 1d10 / Self-ICE passwalls) and post a styled card.
 *
 * @param {object} sheet
 */
export async function rollNeuroportJackIn(sheet) {
  const { actor } = sheet;
  if (!actor) return;
  const profile = computeNeuroportProfile(actor);

  if (profile.interfaceRank <= 0) {
    SystemUtils.DisplayMessage(
      "warn",
      SystemUtils.Localize("CPR.cp2077.messages.noInterfaceRank"),
    );
    return;
  }

  const { totalMod } = computeCheckModifiers(actor, [
    "interface",
    "allActions",
  ]);
  const roll = await createRoll("1d10red + @rank + @mod", {
    rank: profile.interfaceRank,
    mod: totalMod,
  }).evaluate();
  const targetInfo = getFirstTargetedActor();
  let targetSummary = "";

  if (targetInfo?.actor) {
    const tProfile = computeNeuroportProfile(targetInfo.actor);
    const tName = escapeHtml(targetInfo.token?.name || targetInfo.actor.name);
    if (!tProfile.hasNeuroport) {
      targetSummary = `<div class="cpr-2077-chat-warn">${SystemUtils.Format("CPR.cp2077.chat.noTargetNeuroport", { target: tName })}</div>`;
    } else {
      targetSummary = `<div class="cpr-2077-chat-meta">${SystemUtils.Format("CPR.cp2077.chat.targetNeuroportInfo", { target: tName, will: tProfile.willValue, passwalls: tProfile.passwalls, dv: tProfile.firewallDv })}</div>`;
    }
  }

  const autoBypassBadge = profile.autoBypassBaseFirewall
    ? `<span class="cpr-2077-chat-pill is-cyan">${escapeHtml(SystemUtils.Localize("CPR.cp2077.chat.autoBypassDv6"))}</span>`
    : "";

  const content = `
    <div class="cpr-2077-chat-card is-net">
      <div class="cpr-2077-chat-head">
        <strong><i class="fa-solid fa-plug-circle-bolt" aria-hidden="true"></i> ${escapeHtml(SystemUtils.Localize("CPR.cp2077.actions.jackIn"))}</strong>
        <span class="cpr-2077-chat-pill">${profile.quickhackRange}m</span>
      </div>
      <div class="cpr-2077-chat-roll">
        <span class="cpr-2077-chat-total">${roll.total}</span>
        <span class="cpr-2077-chat-formula">1d10 (${roll.dice[0]?.total ?? 0}) + ${escapeHtml(SystemUtils.Localize("CPR.global.role.netrunner.ability.interface"))} ${profile.interfaceRank}${escapeHtml(formatModSuffix(totalMod))}</span>
      </div>
      <div class="cpr-2077-chat-meta">
        ${escapeHtml(SystemUtils.Localize("CPR.cp2077.chat.jackInHint"))} · ${profile.netActions} ${escapeHtml(SystemUtils.Localize("CPR.cp2077.hud.netActionsShort"))} ${autoBypassBadge}
      </div>
      ${targetSummary}
    </div>
  `;

  await post2077ChatRoll({
    actor,
    token: sheet.token,
    rolls: [roll],
    content,
  });
}

/**
 * Roll Neuroport Eject (`WILL + Concentration + 1d10red + mods`) to kick a
 * hostile Netrunner out of the character's Neuroport for 60 minutes.
 *
 * @param {object} sheet
 */
export async function rollNeuroportEject(sheet) {
  const { actor } = sheet;
  if (!actor) return;
  const profile = computeNeuroportProfile(actor);

  const { totalMod } = computeCheckModifiers(actor, [
    "concentration",
    "allActions",
  ]);
  const roll = await createRoll("1d10red + @will + @conc + @mod", {
    will: profile.willValue,
    conc: profile.concentrationLevel,
    mod: totalMod,
  }).evaluate();

  const iceBadge = profile.hasNeuroport
    ? `<span class="cpr-2077-chat-pill is-cyan">ICE ${profile.selfIceCount} · DV ${profile.firewallDv}</span>`
    : "";

  const content = `
    <div class="cpr-2077-chat-card is-ice">
      <div class="cpr-2077-chat-head">
        <strong><i class="fa-solid fa-shield-virus" aria-hidden="true"></i> ${escapeHtml(SystemUtils.Localize("CPR.cp2077.actions.ejectNetrunner"))}</strong>
        ${iceBadge}
      </div>
      <div class="cpr-2077-chat-roll">
        <span class="cpr-2077-chat-total">${roll.total}</span>
        <span class="cpr-2077-chat-formula">1d10 (${roll.dice[0]?.total ?? 0}) + WILL ${profile.willValue} + CONC ${profile.concentrationLevel}${escapeHtml(formatModSuffix(totalMod))}</span>
      </div>
      <div class="cpr-2077-chat-meta">${escapeHtml(SystemUtils.Localize("CPR.cp2077.chat.ejectHint"))}</div>
    </div>
  `;

  await post2077ChatRoll({
    actor,
    token: sheet.token,
    rolls: [roll],
    content,
  });
}

/**
 * Execute one of the 11 official CEMK 2077 Quickhacks (`Interface + 1d10red > DV`),
 * rolling direct armor-bypassing damage on success for Overheat (4) / Synapse
 * Burnout (3d6) with a native 1-click Apply Damage button scoped to the target.
 *
 * @param {object} sheet
 * @param {string} quickhackId
 */
export async function executeQuickhack2077(sheet, quickhackId) {
  const { actor } = sheet;
  if (!actor) return;
  const qh = QUICKHACKS_2077_CATALOG.find((entry) => entry.id === quickhackId);
  if (!qh) return;

  const profile = computeNeuroportProfile(actor);
  if (profile.interfaceRank < qh.minRank) {
    SystemUtils.DisplayMessage(
      "warn",
      SystemUtils.Format("CPR.cp2077.messages.quickhackRankRequired", {
        name: SystemUtils.Localize(qh.nameKey),
        rank: qh.minRank,
      }),
    );
    return;
  }

  const { totalMod } = computeCheckModifiers(actor, [
    "interface",
    "allActions",
  ]);
  const checkRoll = await createRoll("1d10red + @rank + @mod", {
    rank: profile.interfaceRank,
    mod: totalMod,
  }).evaluate();
  // Official CPR / CEMK rule: total must strictly BEAT DV (`>`).
  const isSuccess = checkRoll.total > qh.dv;
  const rolls = [checkRoll];

  const qhName = SystemUtils.Localize(qh.nameKey);
  const qhEffect = SystemUtils.Localize(qh.effectKey);
  const targetInfo = getFirstTargetedActor();
  const targetNameRaw = targetInfo?.actor
    ? targetInfo.token?.name || targetInfo.actor.name
    : "";
  const targetBadge = targetNameRaw
    ? `<span class="cpr-2077-chat-pill">${escapeHtml(targetNameRaw)}</span>`
    : "";

  let damageBlock = "";
  if (isSuccess && qh.directDamage) {
    let dmgTotal = Number.parseInt(qh.directDamage, 10);
    let dmgDetail = qh.directDamage;
    if (qh.directDamage.includes("d")) {
      const dmgRoll = await createRoll(qh.directDamage).evaluate();
      rolls.push(dmgRoll);
      dmgTotal = dmgRoll.total;
      dmgDetail = `${qh.directDamage} = ${dmgTotal}`;
    }
    const loc = qh.id === "synapseBurnout" ? "brain" : "body";
    const applyLabel = escapeHtml(
      SystemUtils.Localize("CPR.cp2077.chat.applyDirectDamage"),
    );
    const hasTarget = Boolean(targetInfo?.actor);
    const scopeAttrs = hasTarget
      ? `data-scope="local" data-actor-id="${escapeHtml(targetInfo.actor.id)}" data-token-id="${escapeHtml(targetInfo.token?.id ?? "")}"`
      : `data-scope="global"`;
    const btnTargetLabel = hasTarget
      ? `${applyLabel}: ${escapeHtml(targetNameRaw)} (${dmgTotal})`
      : `${applyLabel} (${dmgTotal})`;
    damageBlock = `
      <div class="cpr-2077-chat-dmg-row">
        <span><i class="fa-solid fa-fire" aria-hidden="true"></i> ${escapeHtml(dmgDetail)} (${escapeHtml(SystemUtils.Localize("CPR.cp2077.chat.ignoresArmor"))})</span>
        <a class="clickable cpr-2077-chat-btn"
           data-action="applyDamage"
           ${scopeAttrs}
           data-total-damage="${dmgTotal}"
           data-bonus-damage="0"
           data-damage-location="${loc}"
           data-damage-lethal="true"
           data-ablation="0"
           data-ignore-armor-percent="100"
           data-ignore-below-sp="0">
          <i class="fa-solid fa-bolt" aria-hidden="true"></i> ${btnTargetLabel}
        </a>
      </div>
    `;
  }

  const outcomeClass = isSuccess ? "is-success" : "is-fail";
  const outcomeText = SystemUtils.Localize(
    isSuccess
      ? "CPR.cp2077.chat.quickhackSuccess"
      : "CPR.cp2077.chat.quickhackFailed",
  );

  const content = `
    <div class="cpr-2077-chat-card is-qh ${outcomeClass}">
      <div class="cpr-2077-chat-head">
        <strong><i class="fa-solid ${qh.icon}" aria-hidden="true"></i> ${escapeHtml(qhName)}</strong>
        <span class="cpr-2077-chat-pill is-dv">DV ${qh.dv}</span>
      </div>
      <div class="cpr-2077-chat-roll">
        <span class="cpr-2077-chat-total">${checkRoll.total}</span>
        <span class="cpr-2077-chat-outcome ${outcomeClass}">${escapeHtml(outcomeText)}</span>
        ${targetBadge}
      </div>
      <div class="cpr-2077-chat-formula">1d10 (${checkRoll.dice[0]?.total ?? 0}) + ${escapeHtml(SystemUtils.Localize("CPR.global.role.netrunner.ability.interface"))} ${profile.interfaceRank}${escapeHtml(formatModSuffix(totalMod))} &gt; DV ${qh.dv}</div>
      <div class="cpr-2077-chat-effect">${escapeHtml(qhEffect)}</div>
      ${damageBlock}
    </div>
  `;

  await post2077ChatRoll({
    actor,
    token: sheet.token,
    rolls,
    content,
  });
}

/**
 * Inject a 2077 Immunoblocker dose (`+2d6 Humanity`, clamped to Max Humanity),
 * prompting confirmation with owned dose count, consuming 1 owned dose when
 * available, and posting a chat card with a 1-click DV 21 Comedown button.
 *
 * @param {object} sheet
 */
export async function injectImmunoblocker2077(sheet) {
  const { actor } = sheet;
  if (!actor || !actor.isOwner) return;

  const curHum = Number(actor.system?.derivedStats?.humanity?.value) || 0;
  const maxHum =
    typeof actor._calcMaxHumanity === "function"
      ? Number(actor._calcMaxHumanity()) || 0
      : Number(actor.system?.derivedStats?.humanity?.max) || 0;

  if (curHum >= maxHum) {
    SystemUtils.DisplayMessage(
      "info",
      `${SystemUtils.Localize("CPR.cp2077.actions.immunoblocker")}: ${curHum} / ${maxHum}`,
    );
    return;
  }

  const ownedDoses = (actor.items ?? []).filter(
    (it) =>
      (it.type === "drug" || it.type === "gear") &&
      /immunoblocker|иммуноблокатор/i.test(
        `${it.flags?.babele?.originalName || ""} ${it.name || ""}`,
      ) &&
      Number(it.system?.amount ?? 1) > 0,
  );
  const ownedDose = ownedDoses[0] ?? null;
  const totalDoses = ownedDoses.reduce(
    (sum, it) => sum + (Number(it.system?.amount ?? 1) || 0),
    0,
  );

  const DialogV2 = foundry?.applications?.api?.DialogV2;
  if (typeof DialogV2?.confirm === "function") {
    const title = SystemUtils.Localize("CPR.cp2077.actions.immunoblocker");
    const stockNote =
      totalDoses > 0
        ? `<p>${escapeHtml(SystemUtils.Localize("CPR.cp2077.chat.immunoblockerEffect"))} (${totalDoses} → ${totalDoses - 1})</p>`
        : `<p class="cpr-2077-chat-warn">0 ${escapeHtml(title)} — ${escapeHtml(SystemUtils.Localize("CPR.cp2077.chat.immunoblockerEffect"))}</p>`;
    const ok = await DialogV2.confirm({
      window: { title },
      content: `${stockNote}<p><strong>${curHum} / ${maxHum}</strong> (+2d6 HUM)</p>`,
      rejectClose: false,
      modal: true,
    });
    if (!ok) return;
  }

  const roll = await createRoll("2d6").evaluate();
  const result = computeImmunoblockerRestore({
    currentHumanity: curHum,
    maxHumanity: maxHum,
    rollTotal: roll.total,
  });

  await actor.update({
    "system.derivedStats.humanity.value": result.newHumanity,
    "system.derivedStats.humanity.max": maxHum,
    "system.stats.emp.value": result.newEmp,
  });

  if (ownedDose) {
    const qty = Number(ownedDose.system?.amount ?? 1);
    if (qty > 1) {
      await ownedDose.update({ "system.amount": qty - 1 });
    } else {
      await ownedDose.delete();
    }
  }

  const content = `
    <div class="cpr-2077-chat-card is-immuno">
      <div class="cpr-2077-chat-head">
        <strong><i class="fa-solid fa-syringe" aria-hidden="true"></i> ${escapeHtml(SystemUtils.Localize("CPR.cp2077.actions.immunoblocker"))}</strong>
        <span class="cpr-2077-chat-pill is-cyan">+${result.restored} HUM</span>
      </div>
      <div class="cpr-2077-chat-roll">
        <span class="cpr-2077-chat-total">${result.newHumanity} / ${maxHum}</span>
        <span class="cpr-2077-chat-formula">2d6 (${roll.total}) · EMP ${result.newEmp}</span>
      </div>
      <div class="cpr-2077-chat-effect">${escapeHtml(SystemUtils.Localize("CPR.cp2077.chat.immunoblockerEffect"))}</div>
      <div class="cpr-2077-chat-dmg-row">
        <span>${escapeHtml(SystemUtils.Localize("CPR.cp2077.chat.comedownPrompt"))}</span>
        <a class="clickable cpr-2077-chat-btn"
           data-action="immunoComedown"
           data-actor-id="${actor.id}"
           data-token-id="${sheet.token?.id ?? ""}">
          <i class="fa-solid fa-dice-d20" aria-hidden="true"></i> ${escapeHtml(SystemUtils.Localize("CPR.cp2077.actions.comedownCheck"))} (DV 21)
        </a>
      </div>
    </div>
  `;

  await post2077ChatRoll({
    actor,
    token: sheet.token,
    rolls: [roll],
    content,
  });
}

/**
 * Roll the official CEMK Immunoblocker Comedown Check:
 * `Resist Torture/Drugs + WILL + 1d10red + mods > DV 21`.
 *
 * @param {Actor} actor
 * @param {TokenDocument|null} [token=null]
 */
export async function rollImmunoblockerComedown(actor, token = null) {
  if (!actor) return;
  const will = Number(actor.system?.stats?.will?.value) || 0;
  const localizedResist = String(
    SystemUtils.Localize("CPR.global.itemType.skill.resistTortureOrDrugs") ||
      "",
  ).toLowerCase();
  const resistSkill = (actor.itemTypes?.skill ?? []).find((s) => {
    const label =
      `${s.flags?.babele?.originalName || ""} ${s.name || ""}`.toLowerCase();
    return (
      /resist\s*torture|сопротивление\s*пыткам/i.test(label) ||
      (localizedResist &&
        localizedResist !== "cpr.global.itemtype.skill.resisttortureordrugs" &&
        label.includes(localizedResist))
    );
  });
  const skillLvl = Number(resistSkill?.system?.level) || 0;
  const { totalMod } = computeCheckModifiers(actor, [
    "resistTortureOrDrugs",
    "allActions",
  ]);
  const roll = await createRoll("1d10red + @will + @skill + @mod", {
    will,
    skill: skillLvl,
    mod: totalMod,
  }).evaluate();

  const dv = 21;
  // Official CPR / CEMK rule: total must strictly BEAT DV (`>`).
  const passed = roll.total > dv;
  const outcomeClass = passed ? "is-success" : "is-fail";
  const outcomeText = SystemUtils.Localize(
    passed
      ? "CPR.cp2077.chat.comedownPassed"
      : "CPR.cp2077.chat.comedownFailed",
  );

  const content = `
    <div class="cpr-2077-chat-card is-immuno ${outcomeClass}">
      <div class="cpr-2077-chat-head">
        <strong><i class="fa-solid fa-biohazard" aria-hidden="true"></i> ${escapeHtml(SystemUtils.Localize("CPR.cp2077.actions.comedownCheck"))}</strong>
        <span class="cpr-2077-chat-pill is-dv">DV ${dv}</span>
      </div>
      <div class="cpr-2077-chat-roll">
        <span class="cpr-2077-chat-total">${roll.total}</span>
        <span class="cpr-2077-chat-outcome ${outcomeClass}">${escapeHtml(outcomeText)}</span>
      </div>
      <div class="cpr-2077-chat-formula">1d10 (${roll.dice[0]?.total ?? 0}) + WILL ${will} + Resist ${skillLvl}${escapeHtml(formatModSuffix(totalMod))} &gt; DV ${dv}</div>
      ${
        passed
          ? ""
          : `<div class="cpr-2077-chat-effect">${escapeHtml(SystemUtils.Localize("CPR.cp2077.chat.comedownFailEffect"))}</div>`
      }
    </div>
  `;

  await post2077ChatRoll({
    actor,
    token,
    rolls: [roll],
    content,
  });
}
