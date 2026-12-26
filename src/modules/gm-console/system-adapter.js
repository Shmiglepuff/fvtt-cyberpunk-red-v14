/**
 * Unified 14-contract SystemAdapter connecting GM Console 2.0 to
 * Cyberpunk RED / 2077 CEMK (`cyberpunk-red-core` v14) and optional companion
 * modules (`cpr-night-city-map`, `cpr-agent-net`, `cpr-npc-forge`).
 */

import CPR from "../system/config.js";
import { recover } from "./core/downtime.js";
import { dt } from "./apps/downtime-text.js";
import * as CPRRolls from "../rolls/cpr-rolls.js";
import CPRChat from "../chat/cpr-chat.js";
import SystemUtils from "../utils/cpr-systemUtils.js";
import HudInterface from "../hud/interface.js";
import {
  QUICKHACKS_2077_CATALOG,
  computeNeuroportProfile,
  getWorldEraMode,
  isEra2077,
} from "../system/era-2077.js";
import {
  executeQuickhack2077,
  injectImmunoblocker2077,
  rollImmunoblockerComedown,
} from "../actor/sheet/blocks/character/character-quickhacks.js";
import { rollCriticalInjury } from "../actor/sheet/blocks/sheet-critical-injuries.js";
import CPRDocumentBrowser from "../apps/browser/cpr-document-browser.js";
import CPRCharacterWizard from "../apps/wizard/cpr-character-wizard.js";
import CPRNetrunningDeckApp from "../apps/netrunning/cpr-netrunning-deck.js";
import CPRHomebrewSettings from "../apps/cpr-homebrew-settings.js";
import CPRCompendiaSettings from "../apps/settings/cpr-compendia-settings.js";

import {
  CHAT_ACTION_ATTR,
  CSS_ROOT,
  SOCKET_NAME,
  SYSTEM_ID,
  TEMPLATE_BASE,
  compareRu,
  esc,
  formatEb,
  normName,
  partyActors,
  refuse,
  setting,
} from "./core/util.js";
import {
  findRecentMessage,
  resolveActor,
  setWorldSetting,
} from "./core/sockets.js";
import { callAppAction } from "./core/app-registry.js";
import { postSimpleCard } from "./core/cards.js";
import {
  BUILTIN_SFX_GROUPS,
  playAudioFileLocal,
  playProceduralSfx,
} from "./core/sound-synth.js";
import {
  CPR_DIFFICULTIES,
  CPR_MOD_GROUPS,
  CPR_NIGHT_CITY_WEATHER,
  CPR_RANGE_DV_BANDS,
  CPR_RANGE_DV_ROWS,
  CPR_SKILL_META,
  CPR_SPECIAL_CHECKS,
  CPR_STATS_META,
  QUICK_NPC_ROLES,
  buildImprovNpcBlueprint,
  evaluateCprCheckSuccess,
  resolveCprCheckKey,
  verifyCprRollTotal,
} from "./cpr-adapter-data.js";

const LOOTABLE_ITEM_TYPES = new Set([
  "weapon",
  "armor",
  "ammo",
  "clothing",
  "drug",
  "gear",
  "cyberdeck",
  "program",
  "itemUpgrade",
]);

/* -------------------------------------------------------------------------- */
/*  Internal CPR actor & roll helpers                                         */
/* -------------------------------------------------------------------------- */

function getActorTrackedSp(actor, loc) {
  const key =
    loc === "head"
      ? "currentArmorHead"
      : loc === "shield"
        ? "currentArmorShield"
        : "currentArmorBody";
  const ext = actor?.system?.externalData?.[key];
  if (ext && Number.isFinite(Number(ext.value))) {
    return { value: Number(ext.value) || 0, max: Number(ext.max) || 0 };
  }
  return { value: 0, max: 0 };
}

function getActorActiveRoleSummary(actor) {
  const roles = actor?.itemTypes?.role ?? [];
  if (!roles.length) return null;
  const activeName = actor?.system?.roleInfo?.activeRole;
  const role =
    roles.find(
      (r) =>
        r.name === activeName ||
        r.system?.mainRoleAbility === activeName ||
        r.id === activeName,
    ) ?? roles[0];
  return role
    ? { name: role.name, rank: Number(role.system?.rank) || 0, item: role }
    : null;
}

function findActorSkillByKey(actor, skillKey) {
  const rawKey = String(skillKey || "").replace(/^skill:/, "");
  const meta = CPR_SKILL_META[rawKey];
  const locKey = CPR.skillList?.[rawKey];
  const localized = locKey ? SystemUtils.Localize(locKey) : "";
  const targets = new Set(
    [
      rawKey,
      meta?.en,
      meta?.ru,
      localized && localized !== locKey ? localized : "",
      ...(meta?.aliases ?? []),
    ]
      .filter(Boolean)
      .map(normName),
  );
  for (const s of actor?.itemTypes?.skill ?? []) {
    const names = [
      s.name,
      s.flags?.babele?.originalName,
      SystemUtils.slugify(s.name),
    ]
      .filter(Boolean)
      .map(normName);
    if (names.some((n) => targets.has(n))) return s;
  }
  return null;
}

function computeServerCheckBase(actor, checkKey) {
  if (!actor) return 0;
  if (checkKey.startsWith("stat:")) {
    const stat = checkKey.slice(5);
    const cprRoll = actor.createRoll?.(CPRRolls.rollTypes.STAT, stat);
    if (cprRoll) return (cprRoll.statValue || 0) + cprRoll.totalMods();
    return Number(actor.system?.stats?.[stat]?.value) || 0;
  }
  if (checkKey === "special:facedown") {
    const cprRoll = actor.createRoll?.(CPRRolls.rollTypes.FACEDOWN);
    if (cprRoll) {
      return (
        (cprRoll.statValue || 0) +
        (Number(cprRoll.repValue) || 0) +
        cprRoll.totalMods()
      );
    }
    return (
      (Number(actor.system?.stats?.cool?.value) || 0) +
      (Number(actor.system?.reputation?.value) || 0)
    );
  }
  if (checkKey === "special:deathsave") {
    const ds = actor.system?.derivedStats?.deathSave;
    return (Number(ds?.penalty) || 0) + (Number(ds?.basePenalty) || 0);
  }
  if (checkKey === "special:luck") {
    return 0;
  }
  if (checkKey === "special:interface") {
    const profile = computeNeuroportProfile(actor);
    const woundMod =
      typeof actor.getWoundStateMods === "function"
        ? actor.getWoundStateMods()
        : 0;
    return profile.interfaceRank + woundMod;
  }
  if (checkKey === "special:comedown") {
    const resist = findActorSkillByKey(actor, "resistTortureOrDrugs");
    const will = Number(actor.system?.stats?.will?.value) || 0;
    const lvl = Number(resist?.system?.level) || 0;
    const woundMod =
      typeof actor.getWoundStateMods === "function"
        ? actor.getWoundStateMods()
        : 0;
    return will + lvl + woundMod;
  }

  // Skill check
  const slug = checkKey.replace(/^skill:/, "");
  const skillItem = findActorSkillByKey(actor, slug);
  if (skillItem && typeof skillItem.createRoll === "function") {
    const cprRoll = skillItem.createRoll(CPRRolls.rollTypes.SKILL, actor);
    if (cprRoll) {
      return (
        (cprRoll.statValue || 0) +
        (cprRoll.skillValue || 0) +
        cprRoll.totalMods()
      );
    }
  }
  const fallbackStat = CPR_SKILL_META[slug]?.stat ?? "int";
  const statVal =
    typeof actor.getStat === "function"
      ? actor.getStat(fallbackStat)
      : Number(actor.system?.stats?.[fallbackStat]?.value) || 0;
  const woundMod =
    typeof actor.getWoundStateMods === "function"
      ? actor.getWoundStateMods()
      : 0;
  return statVal + woundMod;
}

function getActorActiveQuickhackBadges(actor) {
  const badges = [];
  for (const eff of actor?.effects ?? []) {
    if (eff.disabled) continue;
    const qh = eff.flags?.[SYSTEM_ID]?.quickhack2077;
    if (!qh) continue;
    if (qh.isFire)
      badges.push({ icon: "🔥", label: "Перегрев (4/ход)", tone: "danger" });
    else if (qh.isKO)
      badges.push({ icon: "💤", label: "Сброс системы (KO)", tone: "danger" });
    else if (qh.isSonicShock)
      badges.push({ icon: "🔊", label: "Звуковой шок", tone: "warn" });
    else badges.push({ icon: "⚡", label: eff.name || "Скрипт", tone: "warn" });
  }
  return badges;
}

async function openCompanionBrowser(mode = "item") {
  const existing = foundry.applications.instances?.get(
    CPRDocumentBrowser.DEFAULT_OPTIONS.id,
  );
  if (existing) {
    if (existing.mode === mode) {
      existing.bringToFront();
      return existing;
    }
    await existing.close();
  }
  const app = new CPRDocumentBrowser({ mode });
  app.render({ force: true });
  return app;
}

/* -------------------------------------------------------------------------- */
/*  14-Contract SystemAdapter                                                 */
/* -------------------------------------------------------------------------- */

export const SystemAdapter = {
  // 1. Identifiers & Socket
  id: SYSTEM_ID,
  socketName: SOCKET_NAME,
  cssClass: CSS_ROOT,
  chatActionAttr: CHAT_ACTION_ATTR,
  templateBase: TEMPLATE_BASE,
  progressionLabel: "Очки улучшения (IP)",

  // 2. Party & Actor classification
  getPartyActors() {
    return partyActors();
  },
  isPartyActor(actor) {
    return Boolean(
      actor &&
      actor.type === "character" &&
      (actor.hasPlayerOwner ||
        (setting("nexusParty", []) ?? []).includes(actor.id)),
    );
  },
  isNpcOrMonster(actor) {
    if (!actor) return false;
    if (
      actor.type === "mook" ||
      actor.type === "blackIce" ||
      actor.type === "demon"
    ) {
      return true;
    }
    return actor.type === "character" && !this.isPartyActor(actor);
  },

  // 3. Hero summary for GM Screen & Combat Tracker
  getHeroSummary(actor) {
    if (!actor) {
      return { bars: [], facts: [], pills: [], dying: false };
    }
    const isNetEntity = actor.type === "blackIce" || actor.type === "demon";
    if (isNetEntity) {
      const rezVal = Number(actor.system?.stats?.rez?.value) || 0;
      const rezMax = Math.max(1, Number(actor.system?.stats?.rez?.max) || 10);
      const pct = Math.clamp(Math.round((rezVal / rezMax) * 100), 0, 100);
      return {
        bars: [
          {
            key: "hp",
            label: "REZ",
            value: rezVal,
            max: rezMax,
            temp: 0,
            pct,
            tone: rezVal <= 0 ? "dying" : pct <= 40 ? "low" : "secondary",
          },
        ],
        facts:
          actor.type === "blackIce"
            ? [
                { label: "ATK", value: String(actor.system?.stats?.atk ?? 0) },
                { label: "DEF", value: String(actor.system?.stats?.def ?? 0) },
                { label: "SPD", value: String(actor.system?.stats?.spd ?? 0) },
                { label: "PER", value: String(actor.system?.stats?.per ?? 0) },
              ]
            : [
                {
                  label: "IF",
                  value: String(actor.system?.stats?.interface ?? 0),
                },
                {
                  label: "CN",
                  value: String(actor.system?.stats?.combatNumber ?? 14),
                },
                {
                  label: "NET",
                  value: String(actor.system?.stats?.actions ?? 2),
                },
              ],
        pills: [],
        dying: rezVal <= 0,
      };
    }

    const hp = actor.system?.derivedStats?.hp ?? { value: 0, max: 1 };
    const hpVal = Number(hp.value) || 0;
    const hpMax = Math.max(1, Number(hp.max) || 1);
    const hpPct = Math.clamp(Math.round((hpVal / hpMax) * 100), 0, 100);
    const woundState =
      actor.system?.derivedStats?.currentWoundState ?? "notWounded";
    const dying =
      woundState === "mortallyWounded" || woundState === "dead" || hpVal < 1;
    const serious = woundState === "seriouslyWounded";
    const hpTone = dying ? "dying" : serious ? "low" : "hp";

    const hum = actor.system?.derivedStats?.humanity ?? { value: 0, max: 60 };
    const humVal = Number(hum.value) || 0;
    const humMax = Math.max(1, Number(hum.max) || 60);
    const humPct = Math.clamp(
      Math.round((Math.max(0, humVal) / humMax) * 100),
      0,
      100,
    );
    const humTone = humVal <= 0 ? "dying" : humVal <= 20 ? "low" : "secondary";

    const spHead = getActorTrackedSp(actor, "head");
    const spBody = getActorTrackedSp(actor, "body");
    const spShield = getActorTrackedSp(actor, "shield");
    const spText = `${spHead.value}/${spBody.value}${spShield.value > 0 ? ` · Щ${spShield.value}` : ""}`;

    const luck = actor.system?.stats?.luck ?? { value: 0, max: 0 };
    const emp = actor.system?.stats?.emp ?? { value: 0, max: 0 };
    const ipVal = Number(actor.system?.improvementPoints?.value) || 0;
    const ebVal = Number(actor.system?.wealth?.value) || 0;
    const role = getActorActiveRoleSummary(actor);
    const era2077 = isEra2077();
    const np = era2077 ? computeNeuroportProfile(actor) : null;

    const facts = [
      { label: "SP Г/Т", value: spText },
      { label: "Удача", value: `${luck.value}/${luck.max}` },
      { label: "ЭМП", value: `${emp.value}/${emp.max}` },
      { label: "IP", value: String(ipVal) },
      { label: "eb", value: String(ebVal) },
    ];
    if (role) {
      facts.push({ label: role.name.slice(0, 8), value: `R${role.rank}` });
    }

    const pills = [];
    if (dying) {
      const dsPen = Number(actor.system?.derivedStats?.deathSave?.value) || 0;
      pills.push({
        id: "deathsave",
        icon: "fa-solid fa-skull",
        text: `Смерт. (−4 · Спас +${dsPen})`,
        tooltip: "Клик: бросить спасбросок от смерти (Death Save)",
        tone: "danger",
        action: "heroPill",
        payload: "deathsave",
      });
    } else if (serious) {
      pills.push({
        id: "wounded",
        icon: "fa-solid fa-heart-crack",
        text: "Серьёз. ранен −2",
        tooltip: "ПЗ ниже половины: штраф −2 ко всем проверкам",
        tone: "warn",
        action: "heroPill",
        payload: "openSheet",
      });
    }

    const crits = actor.itemTypes?.criticalInjury ?? [];
    if (crits.length > 0) {
      pills.push({
        id: "crits",
        icon: "fa-solid fa-bone",
        text: `Травмы: ${crits.length}`,
        tooltip: `${crits.map((c) => c.name).join(", ")} — клик: бросить крит. травму`,
        tone: "danger",
        action: "heroPill",
        payload: "critInjury",
      });
    }

    if (era2077 && humVal < humMax && (humVal <= 30 || emp.value <= 3)) {
      pills.push({
        id: "immuno",
        icon: "fa-solid fa-syringe",
        text: humVal <= 0 ? "КИБЕРПСИХОЗ!" : "Иммуно +2d6",
        tooltip: "Укол Иммуноблокатора 2077 (+2d6 Человечности)",
        tone: humVal <= 0 ? "danger" : "warn",
        action: "heroPill",
        payload: "immunoblocker",
      });
    }

    if (era2077 && np?.canQuickhack) {
      pills.push({
        id: "netdeck",
        icon: "fa-solid fa-microchip",
        text: `Дека · IF${np.interfaceRank}`,
        tooltip: `Открыть Кибердеку 2077 (${np.netActions} NET-действ., радиус ${np.quickhackRange}м)`,
        tone: "cyan",
        action: "heroPill",
        payload: "netdeck",
      });
    } else if (era2077 && np?.hasNeuroport) {
      pills.push({
        id: "selfice",
        icon: "fa-solid fa-shield-virus",
        text: `ICE ${np.selfIceCount} (DV ${np.firewallDv})`,
        tooltip: `Нейропорт (2077): ${np.passwalls} брандмауэров, DV взлома ${np.firewallDv}`,
        tone: "info",
        action: "heroPill",
        payload: "openSheet",
      });
    }

    const rep = Number(actor.system?.reputation?.value) || 0;
    if (rep > 0) {
      pills.push({
        id: "facedown",
        icon: "fa-solid fa-glasses",
        text: `Реп ${rep}`,
        tooltip: "Клик: бросить Столкновение взглядов (Facedown: COOL + REP)",
        tone: "info",
        action: "heroPill",
        payload: "facedown",
      });
    }

    for (const qhBadge of getActorActiveQuickhackBadges(actor)) {
      pills.push({
        id: `qh-${qhBadge.label}`,
        icon: "fa-solid fa-bolt",
        text: `${qhBadge.icon} ${qhBadge.label}`,
        tooltip: "Активный эффект 2077 Quickhack",
        tone: qhBadge.tone,
        action: "heroPill",
        payload: "openSheet",
      });
    }

    return {
      bars: [
        {
          key: "hp",
          label: "ПЗ",
          value: hpVal,
          max: hpMax,
          temp: 0,
          pct: hpPct,
          tone: hpTone,
        },
        {
          key: "humanity",
          label: "Чел.",
          value: humVal,
          max: humMax,
          temp: 0,
          pct: humPct,
          tone: humTone,
        },
      ],
      facts,
      pills,
      dying,
    };
  },

  /** Handle clicking a hero pill in GM Screen. */
  async triggerHeroPill(actor, payload) {
    if (!actor) return;
    switch (payload) {
      case "deathsave":
        await this.rollCheck(actor, "special:deathsave", {
          toChat: true,
          skipDialog: false,
        });
        break;
      case "facedown":
        await this.rollCheck(actor, "special:facedown", {
          toChat: true,
          skipDialog: false,
        });
        break;
      case "critInjury":
        await rollCriticalInjury({ actor, token: actor.token ?? null });
        break;
      case "immunoblocker":
        await injectImmunoblocker2077({ actor, token: actor.token ?? null });
        break;
      case "netdeck":
        CPRNetrunningDeckApp.open(actor);
        break;
      default:
        actor.sheet?.render(true);
        break;
    }
  },

  // 4. Editable Resources (for bulk edits, /пз, inline combat tracker bars)
  getEditableResources() {
    return [
      {
        key: "hp",
        label: "ПЗ / REZ",
        min: 0,
        maxPath: "system.derivedStats.hp.max",
      },
      {
        key: "humanity",
        label: "Человечность",
        min: -100,
        maxPath: "system.derivedStats.humanity.max",
      },
      {
        key: "luck",
        label: "Удача (LUCK)",
        min: 0,
        maxPath: "system.stats.luck.max",
      },
      { key: "armorBody", label: "Броня тела (SP)", min: 0 },
      { key: "armorHead", label: "Броня головы (SP)", min: 0 },
      { key: "wealth", label: "Евробаксы (eb)", min: 0 },
      { key: "ip", label: "Очки улучшения (IP)", min: 0 },
    ];
  },

  async adjustResource(actor, resourceKey, delta) {
    const d = Math.trunc(Number(delta) || 0);
    if (!actor || !d) return null;

    if (actor.type === "blackIce" || actor.type === "demon") {
      if (resourceKey !== "hp") return null;
      const cur = Number(actor.system?.stats?.rez?.value) || 0;
      const max = Math.max(1, Number(actor.system?.stats?.rez?.max) || 10);
      const next = Math.clamp(cur + d, 0, max);
      return actor.update({ "system.stats.rez.value": next });
    }

    switch (resourceKey) {
      case "hp": {
        const cur = Number(actor.system?.derivedStats?.hp?.value) || 0;
        const max = Math.max(
          1,
          Number(actor.system?.derivedStats?.hp?.max) || 1,
        );
        const next = Math.clamp(cur + d, 0, max);
        return actor.update({ "system.derivedStats.hp.value": next });
      }
      case "humanity": {
        const cur = Number(actor.system?.derivedStats?.humanity?.value) || 0;
        const max = Math.max(
          0,
          Number(actor.system?.derivedStats?.humanity?.max ?? 60),
        );
        const next = Math.clamp(cur + d, -100, max);
        const nextEmp = Math.floor(next / 10);
        return actor.update({
          "system.derivedStats.humanity.value": next,
          "system.stats.emp.value": nextEmp,
        });
      }
      case "luck": {
        const cur = Number(actor.system?.stats?.luck?.value) || 0;
        const max = Math.max(0, Number(actor.system?.stats?.luck?.max) || 0);
        const next = Math.clamp(cur + d, 0, max);
        return actor.update({ "system.stats.luck.value": next });
      }
      case "armorBody":
        if (typeof actor.ablateArmor === "function") {
          return actor.ablateArmor("body", -d);
        }
        return null;
      case "armorHead":
        if (typeof actor.ablateArmor === "function") {
          return actor.ablateArmor("head", -d);
        }
        return null;
      case "wealth":
        return this.grantCurrency(actor, d, "eb", "Пульт ведущего");
      case "ip":
        return this.grantProgression(actor, d, "Пульт ведущего");
      default:
        return null;
    }
  },

  /** Reset Luck to max for all selected party characters. */
  async resetPartyLuck(actors = null) {
    const list = actors ?? this.getPartyActors();
    let count = 0;
    for (const actor of list) {
      const max = Number(actor.system?.stats?.luck?.max) || 0;
      const cur = Number(actor.system?.stats?.luck?.value) || 0;
      if (max > 0 && cur !== max) {
        await actor.update({ "system.stats.luck.value": max });
        count += 1;
      }
    }
    return count;
  },

  // 5. Check Catalog, Skills, Stats, Difficulties & Range DV Matrix
  getCheckCatalog() {
    const skills = Object.entries(CPR_SKILL_META)
      .map(([slug, meta]) => {
        const locKey = CPR.skillList?.[slug];
        const loc = locKey ? SystemUtils.Localize(locKey) : "";
        const label = loc && loc !== locKey ? loc : meta.ru;
        const st = CPR_STATS_META.find((s) => s.key === meta.stat);
        return {
          key: `skill:${slug}`,
          label,
          groupAbbr: st?.abbr ?? meta.stat.toUpperCase(),
        };
      })
      .sort((a, b) => compareRu(a.label, b.label));

    const stats = CPR_STATS_META.map((s) => ({
      key: `stat:${s.key}`,
      label: s.ru,
      abbr: s.abbr,
    }));

    return {
      skills,
      stats,
      specials: [...CPR_SPECIAL_CHECKS],
      difficulties: [...CPR_DIFFICULTIES],
      modGroups: [...CPR_MOD_GROUPS],
      rangeDvBands: [...CPR_RANGE_DV_BANDS],
      rangeDvRows: [...CPR_RANGE_DV_ROWS],
    };
  },

  getCheckLabel(checkKey) {
    if (!checkKey) return "";
    if (checkKey.startsWith("special:")) {
      return (
        CPR_SPECIAL_CHECKS.find((s) => s.key === checkKey)?.label ?? checkKey
      );
    }
    if (checkKey.startsWith("stat:")) {
      const st = CPR_STATS_META.find((s) => s.key === checkKey.slice(5));
      return st ? `${st.ru} (${st.abbr})` : checkKey;
    }
    const slug = checkKey.replace(/^skill:/, "");
    const locKey = CPR.skillList?.[slug];
    const loc = locKey ? SystemUtils.Localize(locKey) : "";
    if (loc && loc !== locKey) return loc;
    return CPR_SKILL_META[slug]?.ru ?? slug;
  },

  resolveCheckKey(raw) {
    return resolveCprCheckKey(raw);
  },

  // 6. Execute Check Roll (silent group checks, live prompts, handout decode, enrichers)
  async rollCheck(
    actor,
    checkKey,
    {
      dc = null,
      mod = 0,
      modLabel = "",
      skipDialog = true,
      toChat = true,
      subtitle = "",
      flags = null,
    } = {},
  ) {
    if (!actor || !checkKey) return null;

    let cprRoll;
    let item = null;
    const modNum = Number(mod) || 0;

    if (checkKey === "special:comedown") {
      if (toChat) {
        await rollImmunoblockerComedown(actor, actor.token ?? null);
      }
      const base = computeServerCheckBase(actor, checkKey);
      const r = await new foundry.dice.Roll("1d10red").evaluate();
      const total = r.total + base + modNum;
      const targetDc = dc ?? 21;
      return {
        total,
        success: total > targetDc,
        margin: total - targetDc,
        crit: r.dice[0]?.results?.some((x) => x.cprSuccess) ?? false,
        fumble: r.dice[0]?.results?.some((x) => x.cprFailure) ?? false,
        rolls: [r],
      };
    }

    if (checkKey === "special:interface") {
      const profile = computeNeuroportProfile(actor);
      cprRoll = CPRRolls.CPRStatRoll.create("Интерфейс", profile.interfaceRank);
      const woundMod =
        typeof actor.getWoundStateMods === "function"
          ? actor.getWoundStateMods()
          : 0;
      if (woundMod) cprRoll.addMod([{ value: woundMod, source: "Ранение" }]);
    } else if (checkKey === "special:facedown") {
      cprRoll = actor.createRoll(CPRRolls.rollTypes.FACEDOWN);
    } else if (checkKey === "special:deathsave") {
      cprRoll = actor.createRoll(CPRRolls.rollTypes.DEATHSAVE);
    } else if (checkKey === "special:luck") {
      cprRoll = actor.createRoll(CPRRolls.rollTypes.LUCKROLL);
    } else if (checkKey.startsWith("stat:")) {
      cprRoll = actor.createRoll(CPRRolls.rollTypes.STAT, checkKey.slice(5));
    } else {
      const slug = checkKey.replace(/^skill:/, "");
      const skillItem = findActorSkillByKey(actor, slug);
      if (skillItem) {
        item = skillItem;
        cprRoll = skillItem.createRoll(CPRRolls.rollTypes.SKILL, actor);
      } else {
        const meta = CPR_SKILL_META[slug];
        const statKey = meta?.stat ?? "int";
        const statVal =
          typeof actor.getStat === "function"
            ? actor.getStat(statKey)
            : Number(actor.system?.stats?.[statKey]?.value) || 0;
        const statNice = SystemUtils.Localize(
          CPR.statList?.[statKey] ?? `CPR.global.stats.${statKey}`,
        );
        cprRoll = CPRRolls.CPRSkillRoll.create(
          statNice,
          statVal,
          this.getCheckLabel(checkKey),
          0,
        );
        const woundMod =
          typeof actor.getWoundStateMods === "function"
            ? actor.getWoundStateMods()
            : 0;
        if (woundMod) cprRoll.addMod([{ value: woundMod, source: "Ранение" }]);
      }
    }

    if (!cprRoll) return null;
    if (modNum) {
      cprRoll.addMod([
        { value: modNum, source: modLabel || subtitle || "Поправка ГМ" },
      ]);
    }

    if (!skipDialog) {
      const ok = await cprRoll.handleRollDialog({}, actor, item);
      if (!ok) return null;
    }

    await cprRoll.roll();

    if (cprRoll instanceof CPRRolls.CPRDeathSaveRoll) {
      cprRoll.saveResult = actor.isOwner
        ? await actor.processDeathSave(cprRoll)
        : evaluateCprCheckSuccess(
              "special:deathsave",
              cprRoll.resultTotal,
              null,
              {
                body: actor.system?.stats?.body?.value,
                initialRoll: cprRoll.initialRoll,
              },
            )
          ? SystemUtils.Localize("CPR.rolls.success")
          : SystemUtils.Localize("CPR.rolls.failed");
    } else if (cprRoll instanceof CPRRolls.CPRLuckRoll) {
      cprRoll.saveResult = cprRoll.computeSaveResult();
    }

    const luckSpent =
      Number.isInteger(cprRoll.luck) && cprRoll.luck > 0 ? cprRoll.luck : 0;
    if (actor.isOwner && luckSpent > 0) {
      const curLuck = Number(actor.system?.stats?.luck?.value) || 0;
      await actor.update({
        "system.stats.luck.value": Math.max(0, curLuck - luckSpent),
      });
    }

    const total = Number(cprRoll.resultTotal) || 0;
    const body = Number(actor.system?.stats?.body?.value) || 0;
    const luckTarget =
      Number(cprRoll.luckTarget ?? actor.system?.stats?.luck?.max) || 0;
    const success = evaluateCprCheckSuccess(checkKey, total, dc, {
      body,
      luckTarget,
      initialRoll: cprRoll.initialRoll,
    });
    const dcNum =
      dc !== null && dc !== undefined && dc !== "" ? Number(dc) : null;
    const margin = Number.isFinite(dcNum) ? total - dcNum : null;

    if (toChat) {
      cprRoll.entityData = {
        actor: actor.id,
        token: actor.token?.id ?? null,
        ...(item ? { item: item.id } : {}),
      };
      const mergedFlags = {
        [SYSTEM_ID]: {
          ...(flags ?? {}),
          gmcCheckMeta: {
            actorId: actor.id,
            actorUuid: actor.uuid,
            checkKey,
            dc: dcNum,
            mod: modNum,
            luckSpent,
            total,
          },
        },
      };
      await CPRChat.RenderRollCard(cprRoll, { flags: mergedFlags });
    }

    return {
      total,
      success,
      margin,
      crit: cprRoll.wasCritSuccess(),
      fumble: cprRoll.wasCritFail(),
      luckSpent,
      rolls: [cprRoll],
    };
  },

  // 7. Server-side Anti-Cheat Check Verification (runs on activeGM)
  async verifyCheckMessage(
    userId,
    {
      actor,
      checkKey,
      dc,
      mod = 0,
      nonce = null,
      handoutId = null,
      minTimestamp = 0,
    } = {},
  ) {
    if (!actor || !userId) return null;

    const msg = await findRecentMessage((m) => {
      if (m.author?.id !== userId) return false;
      if (minTimestamp && (m.timestamp || 0) < minTimestamp) return false;
      if (!m.rolls?.length) return false;
      const sysFlags = m.flags?.[SYSTEM_ID];
      if (nonce) {
        const hd = sysFlags?.handoutDecode;
        if (!hd || hd.nonce !== nonce) return false;
        if (handoutId && hd.handoutId !== handoutId) return false;
        if (sysFlags?.handoutDecodeUsed) return false;
      } else if (sysFlags?.gmcCheckMeta) {
        if (sysFlags.gmcCheckMeta.actorId !== actor.id) return false;
        if (checkKey && sysFlags.gmcCheckMeta.checkKey !== checkKey)
          return false;
      } else if (m.speaker?.actor !== actor.id) {
        return false;
      }
      return true;
    });

    if (!msg) return null;

    const rollObj = msg.rolls[0];
    const meta = msg.flags?.[SYSTEM_ID]?.gmcCheckMeta ?? {};
    const serverBase = computeServerCheckBase(actor, checkKey);
    const maxLuck = Number(actor.system?.stats?.luck?.max) || 0;
    const verified = verifyCprRollTotal(rollObj, {
      serverBase,
      expectedMod: Number(mod) || 0,
      luckSpent: Number(meta.luckSpent) || 0,
      maxLuckAllowed: maxLuck,
      checkKey,
      dc,
      body: Number(actor.system?.stats?.body?.value) || 0,
      luckTarget: maxLuck,
    });
    if (!verified) return null;
    return { total: verified.total, success: verified.success, message: msg };
  },

  // 8. Currencies & Wallet (Eurobucks Ledger)
  getCurrencies() {
    return [{ key: "eb", label: "Евробаксы (eb)", abbr: "eb", rate: 1 }];
  },
  getDefaultCurrency() {
    return "eb";
  },
  async grantCurrency(
    actor,
    amount,
    _currencyKey = "eb",
    reason = "Награда ГМ",
  ) {
    const n = Math.trunc(Number(amount) || 0);
    if (!actor || !n) return null;
    if (typeof actor.deltaLedgerProperty === "function") {
      return actor.deltaLedgerProperty("wealth", n, reason);
    }
    if (foundry.utils.hasProperty(actor.system, "wealth.value")) {
      const cur = Number(actor.system.wealth.value) || 0;
      return actor.update({ "system.wealth.value": Math.max(0, cur + n) });
    }
    return null;
  },

  // 9. Progression (Improvement Points Ledger)
  async grantProgression(actor, amount, reason = "Награда за сессию") {
    const n = Math.trunc(Number(amount) || 0);
    if (!actor || !n) return null;
    if (typeof actor.deltaLedgerProperty === "function") {
      return actor.deltaLedgerProperty("improvementPoints", n, reason);
    }
    if (foundry.utils.hasProperty(actor.system, "improvementPoints.value")) {
      const cur = Number(actor.system.improvementPoints.value) || 0;
      return actor.update({
        "system.improvementPoints.value": Math.max(0, cur + n),
      });
    }
    return null;
  },

  // 10. Loot Extraction (from dead mook/character or container actor)
  async extractLootFromActor(actor, { includeCyberware = false } = {}) {
    if (!actor) return null;
    const coins = Math.max(0, Number(actor.system?.wealth?.value) || 0);
    const items = [];
    for (const it of actor.items ?? []) {
      const isLootable =
        LOOTABLE_ITEM_TYPES.has(it.type) ||
        (includeCyberware && it.type === "cyberware" && !it.system?.core);
      if (!isLootable) continue;
      // Skip core foundational free cyberware / unarmed fists
      if (it.type === "weapon" && it.system?.weaponType === "unarmed") continue;
      const obj = it.toObject();
      delete obj._id;
      if (obj.system?.equipped) obj.system.equipped = "owned";
      if (obj.system?.isInstalled !== undefined) obj.system.isInstalled = false;
      if (obj.system?.isInstalledInActor !== undefined) {
        obj.system.isInstalledInActor = false;
      }
      items.push({
        name: it.name,
        img: it.img || "icons/svg/item-bag.svg",
        qty: Math.max(1, Number(it.system?.amount) || 1),
        price: Number(it.system?.price?.market) || 0,
        itemData: obj,
      });
    }
    return {
      title: `Добыча: ${actor.name}`,
      coins,
      currency: "eb",
      items,
    };
  },

  // 11. Improvised NPC («⚡ Прохожий на коленке»)
  getQuickNpcRoles() {
    return [...QUICK_NPC_ROLES];
  },

  generateImprovNpcBlueprint(roleKey, opts = {}) {
    return buildImprovNpcBlueprint(roleKey, {
      location: opts.location || canvas?.scene?.name || "Найт-Сити",
    });
  },

  async createNpcActor(
    blueprint,
    { spawnOnScene = false, openSheet = false } = {},
  ) {
    if (!game.user?.isGM) return refuse("Только для ведущего.");
    const bp = blueprint ?? this.generateImprovNpcBlueprint("citizen");
    const stats = bp.stats ?? {};
    const maxHp = Number(bp.hpEst) || 30;
    const sp = Math.max(0, Number(bp.spEst) || 7);
    const empVal = Number(stats.emp) || 5;
    const notesHtml = [
      `<p><strong>Роль:</strong> ${esc(bp.roleLabel)} (${esc(bp.faction || "Найт-Сити")})</p>`,
      `<p><strong>Внешность:</strong> ${esc(bp.appearance)}</p>`,
      `<p><strong>Голос:</strong> ${esc(bp.voice)}</p>`,
      `<p><strong>Привычка:</strong> ${esc(bp.trait)}</p>`,
      `<p><strong>Мотив:</strong> ${esc(bp.motivation)}</p>`,
      `<p><strong>Секрет:</strong> ${esc(bp.secret)}</p>`,
      `<p><strong>Вооружение:</strong> ${esc(bp.weaponLabel)} · Броня SP ${sp} · Карманные: ${formatEb(bp.coins)}</p>`,
    ].join("");

    // Bootstrap WITHOUT `system` so CPR attaches all 66 core skills + core cyberware + 2077 Neuroport
    const actor = await Actor.create(
      {
        name: bp.name,
        type: "mook",
      },
      { cprSkipWizard: true },
    );
    if (!actor) return null;

    await actor.update({
      "prototypeToken.name": bp.name,
      "prototypeToken.sight.enabled": true,
      "prototypeToken.bar1.attribute": "derivedStats.hp",
      "system.stats.int.value": stats.int ?? 5,
      "system.stats.ref.value": stats.ref ?? 5,
      "system.stats.dex.value": stats.dex ?? 5,
      "system.stats.tech.value": stats.tech ?? 5,
      "system.stats.cool.value": stats.cool ?? 5,
      "system.stats.will.value": stats.will ?? 5,
      "system.stats.luck.value": 0,
      "system.stats.luck.max": 0,
      "system.stats.move.value": stats.move ?? 5,
      "system.stats.body.value": stats.body ?? 5,
      "system.stats.emp.max": empVal,
      "system.stats.emp.value": empVal,
      "system.derivedStats.hp.max": maxHp,
      "system.derivedStats.hp.value": maxHp,
      "system.derivedStats.seriouslyWounded": Math.ceil(maxHp / 2),
      "system.derivedStats.humanity.max": empVal * 10,
      "system.derivedStats.humanity.value": empVal * 10,
      "system.information.alias": bp.roleLabel || "",
      "system.information.notes": notesHtml,
      "system.information.description": notesHtml,
      [`flags.${SYSTEM_ID}.npcMeta`]: {
        location: bp.location || canvas?.scene?.name || "Найт-Сити",
        faction: bp.faction || "",
        voice: bp.voice || "",
        role: bp.roleLabel || "",
        attitude: 0,
        status: "alive",
        debts: "",
        notes: `${bp.motivation}. Секрет: ${bp.secret}`,
      },
    });

    // Set core combat/awareness skills so the Mook sheet displays real rollable skills immediately
    const coreSkillTargets = [
      "Handgun",
      "Brawling",
      "Evasion",
      "Perception",
      "Athletics",
      "Streetwise",
      "Persuasion",
      "Stealth",
    ];
    const skillUpdates = [];
    for (const sk of actor.itemTypes?.skill ?? []) {
      const orig = sk.flags?.babele?.originalName || sk.name;
      if (coreSkillTargets.some((t) => normName(t) === normName(orig))) {
        skillUpdates.push({ _id: sk.id, "system.level": 4 });
      }
    }
    if (skillUpdates.length) {
      await actor.updateEmbeddedDocuments("Item", skillUpdates);
    }

    // Equip quick armor (Body + Head) and primary weapon
    const dmgMatch = /(\d+d6)/i.exec(bp.weaponLabel || "");
    const wDmg = dmgMatch ? dmgMatch[1] : "3d6";
    const isMelee = /нож|бит|скальпель|электрошок|меч|катан/i.test(
      bp.weaponLabel || "",
    );
    const itemsToCreate = [
      {
        name: bp.weaponLabel || "Тяжёлый пистолет (3d6)",
        type: "weapon",
        system: {
          weaponSkill: isMelee ? "Melee Weapon" : "Handgun",
          damage: wDmg,
          rof: 2,
          isRanged: !isMelee,
          magazine: { value: isMelee ? 0 : 8, max: isMelee ? 0 : 8 },
          equipped: "equipped",
        },
      },
    ];
    if (sp > 0) {
      itemsToCreate.push(
        {
          name: `Броня тела (SP ${sp})`,
          type: "armor",
          system: {
            isBodyLocation: true,
            isHeadLocation: false,
            isShield: false,
            bodyLocation: { sp, ablation: 0 },
            headLocation: { sp: 0, ablation: 0 },
            equipped: "equipped",
          },
        },
        {
          name: `Броня головы (SP ${sp})`,
          type: "armor",
          system: {
            isBodyLocation: false,
            isHeadLocation: true,
            isShield: false,
            bodyLocation: { sp: 0, ablation: 0 },
            headLocation: { sp, ablation: 0 },
            equipped: "equipped",
          },
        },
      );
    }

    const created =
      (await actor.createEmbeddedDocuments("Item", itemsToCreate, {
        cprSkipMookAutoInstall: true,
      })) ?? [];
    if (typeof actor.updateTrackedArmor === "function") {
      const bodyA = created.find(
        (i) => i.type === "armor" && i.system?.isBodyLocation,
      );
      const headA = created.find(
        (i) => i.type === "armor" && i.system?.isHeadLocation,
      );
      if (bodyA)
        await actor.updateTrackedArmor("body", bodyA.id).catch(() => {});
      if (headA)
        await actor.updateTrackedArmor("head", headA.id).catch(() => {});
    }

    if (spawnOnScene && canvas?.scene) {
      await this.spawnActorTokenAtView(actor);
    }
    if (openSheet) {
      actor.sheet?.render(true);
    }
    return actor;
  },

  async spawnActorTokenAtView(
    actor,
    { hidden = false, offsetX = 0, offsetY = 0 } = {},
  ) {
    if (!actor || !canvas?.scene) return null;
    const grid = Number(canvas.scene.grid?.size) || 100;
    const center = canvas.stage?.pivot ?? { x: grid * 5, y: grid * 5 };
    const x = Math.round((center.x + offsetX) / grid) * grid;
    const y = Math.round((center.y + offsetY) / grid) * grid;
    const td = await actor.getTokenDocument({ x, y, hidden });
    const created = await canvas.scene.createEmbeddedDocuments("Token", [
      td.toObject(),
    ]);
    return created?.[0] ?? null;
  },

  // 12. Combat Tracker Quick Data, Fast Attack («Молния») & Swarm/Volley
  getCombatQuickData(actor) {
    if (!actor) return { facts: [], attacks: [], statuses: [] };
    if (actor.type === "blackIce") {
      return {
        facts: [
          `ATK ${actor.system?.stats?.atk ?? 0}`,
          `DEF ${actor.system?.stats?.def ?? 0}`,
          `SPD ${actor.system?.stats?.spd ?? 0}`,
          `Class: ${actor.system?.class ?? "ICE"}`,
        ],
        attacks: [
          {
            id: "__blackice_atk",
            name: `Атака ЛЬДА (ATK ${actor.system?.stats?.atk ?? 0})`,
            damage: "2d6",
            tooltip: "Быстрый бросок атаки Black ICE",
          },
        ],
        statuses: this.getQuickStatuses(),
      };
    }

    if (actor.type === "demon") {
      return {
        facts: [
          `Interface ${actor.system?.stats?.interface ?? 0}`,
          `Combat № ${actor.system?.stats?.combatNumber ?? 14}`,
          `NET-действ. ${actor.system?.stats?.actions ?? 2}`,
        ],
        attacks: [
          {
            id: "__demon_zap",
            name: `Zap / Атака (CN ${actor.system?.stats?.combatNumber ?? 14})`,
            damage: "1d6",
            tooltip: "Атака Демона по боевому номеру",
          },
        ],
        statuses: this.getQuickStatuses(),
      };
    }

    const spHead = getActorTrackedSp(actor, "head").value;
    const spBody = getActorTrackedSp(actor, "body").value;
    const spShield = getActorTrackedSp(actor, "shield").value;
    const move = Number(actor.system?.stats?.move?.value) || 0;
    const ref = Number(actor.system?.stats?.ref?.value) || 0;
    const dex = Number(actor.system?.stats?.dex?.value) || 0;
    const body = Number(actor.system?.stats?.body?.value) || 0;
    const hardened = actor.system?.derivedStats?.isHardened?.value;
    const facts = [
      `SP ${spHead}/${spBody}${spShield ? ` (+Щ${spShield})` : ""}`,
      `REF ${ref} · DEX ${dex} · BODY ${body}`,
      `MOVE ${move} (${move * 2}м)`,
    ];
    if (hardened) facts.push("★ Закалённый (Hardened)");
    if (isEra2077()) {
      const np = computeNeuroportProfile(actor);
      if (np.hasNeuroport)
        facts.push(`ICE ${np.selfIceCount} (DV ${np.firewallDv})`);
    }

    const weapons = (actor.itemTypes?.weapon ?? []).filter(
      (w) => w.system?.equipped === "equipped" || actor.type === "mook",
    );
    const list = weapons.length ? weapons : (actor.itemTypes?.weapon ?? []);
    const attacks = list.slice(0, 6).map((w) => {
      const dmg =
        typeof w.getWeaponDamage === "function"
          ? w.getWeaponDamage()
          : w.system?.damage || "2d6";
      const mag = w.system?.isRanged
        ? ` [${w.system?.magazine?.value ?? 0}/${w.system?.magazine?.max ?? 0}]`
        : "";
      const techTag =
        w.system?.weaponTechType && w.system.weaponTechType !== "standard"
          ? ` (${w.system.weaponTechType.toUpperCase()})`
          : "";
      return {
        id: w.id,
        name: `${w.name}${techTag}`,
        damage: `${dmg}${mag}`,
        tooltip: `Атака: ${w.name} (${dmg})${mag}. Правый клик или кнопка урона — урон.`,
      };
    });

    return {
      facts,
      attacks,
      statuses: this.getQuickStatuses(),
    };
  },

  async triggerQuickAttack(
    actor,
    itemId,
    { skipDialog = false, rollDamageOnly = false } = {},
  ) {
    if (!actor) return null;

    if (itemId === "__blackice_atk") {
      const atk = Number(actor.system?.stats?.atk) || 0;
      const r = CPRRolls.CPRProgramStatRoll.create("Атака Black ICE", atk);
      await r.roll();
      r.entityData = { actor: actor.id, token: actor.token?.id ?? null };
      await CPRChat.RenderRollCard(r);
      return r;
    }

    if (itemId === "__demon_zap") {
      const cn = Number(actor.system?.stats?.combatNumber) || 14;
      const r = CPRRolls.CPRStatRoll.create("Атака Демона (CN)", cn);
      await r.roll();
      r.entityData = { actor: actor.id, token: actor.token?.id ?? null };
      await CPRChat.RenderRollCard(r);
      return r;
    }

    const weapon = actor.items?.get(itemId);
    if (!weapon) return null;

    const rollType = rollDamageOnly
      ? CPRRolls.rollTypes.DAMAGE
      : CPRRolls.rollTypes.ATTACK;
    let cprRoll = weapon.createRoll(rollType, actor);
    if (!cprRoll) return null;

    if (!skipDialog) {
      const ok = await cprRoll.handleRollDialog({}, actor, weapon);
      if (!ok) return null;
    }

    if (
      !rollDamageOnly &&
      actor.isOwner &&
      typeof weapon.confirmRoll === "function"
    ) {
      cprRoll = await weapon.confirmRoll(cprRoll);
    }

    await cprRoll.roll();
    cprRoll.entityData = {
      actor: actor.id,
      token: actor.token?.id ?? null,
      item: weapon.id,
      tokens: SystemUtils.getUserTargetedOrSelected("targeted"),
    };
    await CPRChat.RenderRollCard(cprRoll);
    return cprRoll;
  },

  async rollSwarmAttack(
    attackers,
    targetRef,
    { mode = "volley", mod = 0 } = {},
  ) {
    if (!attackers?.length) return null;
    const modNum = Number(mod) || 0;
    const targetName = targetRef?.name || "Цель";

    if (mode === "gang") {
      const leader = attackers[0];
      const gangBonus = Math.min(4, Math.max(0, attackers.length - 1));
      const weapon =
        (leader.itemTypes?.weapon ?? []).find(
          (w) => w.system?.equipped === "equipped",
        ) ??
        leader.itemTypes?.weapon?.[0] ??
        null;

      let cprRoll;
      if (weapon) {
        cprRoll = weapon.createRoll(CPRRolls.rollTypes.ATTACK, leader);
      } else {
        cprRoll = leader.createRoll(CPRRolls.rollTypes.STAT, "ref");
      }
      if (!cprRoll) return null;
      cprRoll.addMod([
        {
          value: gangBonus,
          source: `Натиск группы (${attackers.length} врагов)`,
        },
        ...(modNum ? [{ value: modNum, source: "Поправка ГМ" }] : []),
      ]);
      await cprRoll.roll();

      const body = `
        <p><strong>${esc(leader.name)}</strong> ведёт натиск группы из <strong>${attackers.length}</strong> бойцов по цели <strong>${esc(targetName)}</strong>.</p>
        <p class="gmc-swarm-big">Итог атаки: <strong>${cprRoll.resultTotal}</strong> ${cprRoll.wasCritSuccess() ? '<span class="gmc-tag ok">КРИТ!</span>' : cprRoll.wasCritFail() ? '<span class="gmc-tag bad">ПРОВАЛ!</span>' : ""}</p>
        <div class="gmc-card-actions">
          ${targetRef?.actorUuid ? `<button type="button" class="gmc-btn" data-gmc-act="swarmDefend" data-row="0"><i class="fa-solid fa-shield"></i> Уклонение</button>` : ""}
          ${weapon ? `<button type="button" class="gmc-btn primary gmc-gm-only" data-gmc-act="swarmDamage" data-row="0"><i class="fa-solid fa-burst"></i> Урон (${esc(weapon.getWeaponDamage?.() ?? weapon.system?.damage ?? "2d6")})</button>` : ""}
        </div>
      `;
      return postSimpleCard(
        leader,
        `Натиск группы (${attackers.length})`,
        body,
        {
          subtitle: `Цель: ${targetName} · +${gangBonus} за численность`,
          icon: "fa-solid fa-users-rays",
          rolls: [cprRoll],
          flags: {
            [SYSTEM_ID]: {
              swarmVolley: {
                targetActorUuid: targetRef?.actorUuid ?? "",
                targetName,
                rows: [
                  {
                    attackerUuid: leader.uuid,
                    attackerName: leader.name,
                    weaponId: weapon?.id ?? "",
                    weaponName: weapon?.name ?? "Атака",
                    total: cprRoll.resultTotal,
                  },
                ],
              },
            },
          },
        },
      );
    }

    // Volley mode: roll each attacker and display one sorted summary card
    const rows = [];
    const allRolls = [];
    for (const atk of attackers) {
      const weapon =
        (atk.itemTypes?.weapon ?? []).find(
          (w) => w.system?.equipped === "equipped",
        ) ??
        atk.itemTypes?.weapon?.[0] ??
        null;
      const roll = weapon
        ? weapon.createRoll(CPRRolls.rollTypes.ATTACK, atk)
        : atk.createRoll(CPRRolls.rollTypes.STAT, "ref");
      if (!roll) continue;
      if (modNum) roll.addMod([{ value: modNum, source: "Поправка ГМ" }]);
      await roll.roll();
      allRolls.push(roll);
      rows.push({
        attackerUuid: atk.uuid,
        attackerName: atk.name,
        weaponId: weapon?.id ?? "",
        weaponName: weapon?.name ?? "Атака",
        damageLabel:
          weapon?.getWeaponDamage?.() ?? weapon?.system?.damage ?? "2d6",
        total: roll.resultTotal,
        crit: roll.wasCritSuccess(),
        fumble: roll.wasCritFail(),
      });
    }
    rows.sort((a, b) => b.total - a.total);

    const rowsHtml = rows
      .map(
        (r, idx) => `
        <div class="gmc-volley-row">
          <div class="gmc-volley-who">
            <strong>${esc(r.attackerName)}</strong>
            <span class="gmc-muted">${esc(r.weaponName)}</span>
          </div>
          <div class="gmc-volley-score ${r.crit ? "ok" : r.fumble ? "bad" : ""}">
            ${r.total}${r.crit ? " ★" : r.fumble ? " ✕" : ""}
          </div>
          <div class="gmc-volley-btns">
            ${targetRef?.actorUuid ? `<button type="button" class="gmc-mini-btn" data-gmc-act="swarmDefend" data-row="${idx}" data-tooltip="Бросить Уклонение (Evasion)"><i class="fa-solid fa-shield"></i></button>` : ""}
            ${r.weaponId ? `<button type="button" class="gmc-mini-btn gmc-gm-only" data-gmc-act="swarmDamage" data-row="${idx}" data-tooltip="Бросить урон (${esc(r.damageLabel)})"><i class="fa-solid fa-burst"></i></button>` : ""}
          </div>
        </div>`,
      )
      .join("");

    return postSimpleCard(
      attackers[0],
      `Пакетный залп (${rows.length})`,
      `<div class="gmc-volley-list">${rowsHtml}</div>`,
      {
        subtitle: `Цель: ${targetName}${modNum ? ` · Поправка ${modNum > 0 ? `+${modNum}` : modNum}` : ""}`,
        icon: "fa-solid fa-crosshairs",
        rolls: allRolls,
        flags: {
          [SYSTEM_ID]: {
            swarmVolley: {
              targetActorUuid: targetRef?.actorUuid ?? "",
              targetName,
              rows,
            },
          },
        },
      },
    );
  },

  getQuickStatuses() {
    const raw = CONFIG.statusEffects ?? [];
    return raw.slice(0, 18).map((s) => ({
      id: s.id,
      name: game.i18n?.localize?.(s.name ?? s.label ?? s.id) ?? s.id,
      img: s.img ?? s.icon ?? "icons/svg/aura.svg",
    }));
  },

  // 13. Player Palette (Ctrl+K for non-GM), GM Dock Tools (5 modes) & Custom Slash Commands
  getPlayerQuickActions(hero) {
    if (!hero) return [];
    const actions = [];

    // Equipped weapons
    const weapons = (hero.itemTypes?.weapon ?? []).filter(
      (w) => w.system?.equipped === "equipped",
    );
    for (const w of weapons) {
      const dmg =
        typeof w.getWeaponDamage === "function"
          ? w.getWeaponDamage()
          : w.system?.damage || "2d6";
      const ammo = w.system?.isRanged
        ? ` · ${w.system?.magazine?.value ?? 0}/${w.system?.magazine?.max ?? 0}`
        : "";
      actions.push({
        id: `wpn:${w.id}`,
        cat: "Оружие",
        icon: "fa-solid fa-crosshairs",
        img: w.img,
        label: w.name,
        sub: `${dmg}${ammo} · Shift+Enter: без диалога`,
        searchText: normName(
          `${w.name} оружие атака выстрел weapon attack ${w.system?.weaponTechType || ""}`,
        ),
        score: 95,
        run: ({ shift }) =>
          this.triggerQuickAttack(hero, w.id, { skipDialog: Boolean(shift) }),
      });
    }

    // 2077 Netrunning Deck & Quickhacks
    if (isEra2077()) {
      const np = computeNeuroportProfile(hero);
      if (np.canQuickhack) {
        actions.push({
          id: `netdeck:${hero.id}`,
          cat: "Нетраннинг 2077",
          icon: "fa-solid fa-microchip",
          label: `Открыть Кибердеку 2077 (IF ${np.interfaceRank})`,
          sub: `${np.netActions} NET-действ. · Радиус ${np.quickhackRange}м`,
          searchText: normName(
            "кибердека нетраннинг сеть quickhack cyberdeck netrunning",
          ),
          score: 94,
          run: () => CPRNetrunningDeckApp.open(hero),
        });
        for (const qh of QUICKHACKS_2077_CATALOG) {
          if (np.interfaceRank < qh.minRank) continue;
          const qhName = SystemUtils.Localize(qh.nameKey);
          actions.push({
            id: `qh:${qh.id}`,
            cat: "Скрипты (Quickhacks)",
            icon: `fa-solid ${qh.icon}`,
            label: qhName,
            sub: `DV ${qh.dv}${qh.directDamage ? ` · Урон ${qh.directDamage}` : ""}`,
            searchText: normName(`${qhName} ${qh.id} скрипт квикхак quickhack`),
            score: 88,
            run: () =>
              executeQuickhack2077(
                { actor: hero, token: hero.token ?? null },
                qh.id,
              ),
          });
        }
      }
      // Immunoblocker quick shot
      const hum = hero.system?.derivedStats?.humanity;
      if (hum && hum.value < hum.max) {
        actions.push({
          id: `immuno:${hero.id}`,
          cat: "Расходники",
          icon: "fa-solid fa-syringe",
          label: "Укол Иммуноблокатора (+2d6 Человечности)",
          sub: `Текущая Человечность: ${hum.value}/${hum.max}`,
          searchText: normName(
            "иммуноблокатор человечность киберпсихоз immunoblocker",
          ),
          score: 84,
          run: () =>
            injectImmunoblocker2077({ actor: hero, token: hero.token ?? null }),
        });
      }
    }

    // Drugs / consumables
    for (const d of (hero.itemTypes?.drug ?? []).slice(0, 8)) {
      const qty = Number(d.system?.amount) || 0;
      if (qty <= 0) continue;
      actions.push({
        id: `drug:${d.id}`,
        cat: "Расходники",
        icon: "fa-solid fa-pills",
        img: d.img,
        label: `${d.name} (×${qty})`,
        sub: "Применить препарат / открыть карточку",
        searchText: normName(`${d.name} препарат стим хил drug med`),
        score: 82,
        run: () =>
          typeof d.snort === "function" ? d.snort() : CPRChat.RenderItemCard(d),
      });
    }

    // Roles
    for (const r of hero.itemTypes?.role ?? []) {
      actions.push({
        id: `role:${r.id}`,
        cat: "Роль",
        icon: "fa-solid fa-id-badge",
        img: r.img,
        label: `${r.name} (Ранг ${r.system?.rank ?? 0})`,
        sub: "Открыть роль / ролевую способность",
        searchText: normName(
          `${r.name} роль role ${r.system?.mainRoleAbility || ""}`,
        ),
        score: 80,
        run: () => r.sheet?.render(true),
      });
    }

    // Special CPR checks
    actions.push({
      id: "special:facedown",
      cat: "Особые проверки",
      icon: "fa-solid fa-glasses",
      label: "Столкновение взглядов (Facedown)",
      sub: `COOL ${hero.system?.stats?.cool?.value ?? 0} + REP ${hero.system?.reputation?.value ?? 0} + 1d10`,
      searchText: normName("столкновение взглядов facedown репутация cool"),
      score: 76,
      run: ({ shift }) =>
        this.rollCheck(hero, "special:facedown", {
          skipDialog: Boolean(shift),
          toChat: true,
        }),
    });
    actions.push({
      id: "special:deathsave",
      cat: "Особые проверки",
      icon: "fa-solid fa-skull",
      label: "Спасбросок от смерти (Death Save)",
      sub: `Нужно < BODY (${hero.system?.stats?.body?.value ?? 0})`,
      searchText: normName("спасбросок смерти death save body"),
      score: 75,
      run: ({ shift }) =>
        this.rollCheck(hero, "special:deathsave", {
          skipDialog: Boolean(shift),
          toChat: true,
        }),
    });

    // All character skills
    for (const sk of hero.itemTypes?.skill ?? []) {
      const statKey = sk.system?.stat ?? "int";
      const statVal =
        typeof hero.getStat === "function"
          ? hero.getStat(statKey)
          : Number(hero.system?.stats?.[statKey]?.value) || 0;
      const lvl = Number(sk.system?.level) || 0;
      const base = statVal + lvl;
      const slug = SystemUtils.slugify(sk.name);
      actions.push({
        id: `skill:${sk.id}`,
        cat: "Навыки",
        icon: "fa-solid fa-dice-d20",
        label: `${sk.name} (База ${base})`,
        sub: `${statKey.toUpperCase()} ${statVal} + Навык ${lvl} · Shift+Enter: быстро`,
        searchText: normName(
          `${sk.name} ${sk.flags?.babele?.originalName || ""} ${slug} навык skill`,
        ),
        score: lvl > 0 ? 70 : 50,
        run: async ({ shift }) => {
          const roll = sk.createRoll(CPRRolls.rollTypes.SKILL, hero);
          if (!roll) return;
          if (!shift) {
            const ok = await roll.handleRollDialog({}, hero, sk);
            if (!ok) return;
          }
          await roll.roll();
          roll.entityData = {
            actor: hero.id,
            token: hero.token?.id ?? null,
            item: sk.id,
          };
          await CPRChat.RenderRollCard(roll);
        },
      });
    }

    return actions;
  },

  getPlayerWindows(hero) {
    const wins = [];
    if (hero) {
      wins.push({
        id: "win:heroSheet",
        cat: "Окна",
        icon: "fa-solid fa-id-card",
        label: `Лист персонажа: ${hero.name}`,
        sub: "Открыть лист Бегущего (включая Рипердок)",
        run: () => hero.sheet?.render(true),
      });
    }
    wins.push({
      id: "win:itemBrowser",
      cat: "Окна",
      icon: "fa-solid fa-cart-shopping",
      label: "Ночной рынок / Каталог снаряжения",
      sub: "CPR Document Browser (предметы и корзина покупок)",
      run: () => openCompanionBrowser("item"),
    });
    wins.push({
      id: "win:charWizard",
      cat: "Окна",
      icon: "fa-solid fa-user-astronaut",
      label: "Мастер создания персонажа",
      sub: "Пошаговый мастер CPR RED / 2077",
      run: () => CPRCharacterWizard.open(hero ?? null),
    });

    const agentMod = game.modules?.get("cpr-agent-net");
    if (agentMod?.active && typeof agentMod.api?.toggle === "function") {
      wins.push({
        id: "win:agentPhone",
        cat: "Модули",
        icon: "fa-solid fa-mobile-screen-button",
        label: "Агент / CitiNet / N54",
        sub: "Смартфон Найт-Сити: чаты, лента, новости, переводы eb",
        run: () => agentMod.api.toggle(),
      });
    }

    const mapMod = game.modules?.get("cpr-night-city-map");
    if (mapMod?.active && typeof mapMod.api?.toggle === "function") {
      wins.push({
        id: "win:ncMap",
        cat: "Модули",
        icon: "fa-solid fa-map-location-dot",
        label: "3D-карта Найт-Сити",
        sub: "Интерактивная карта районов и меток",
        run: () => mapMod.api.toggle(),
      });
    }

    return wins;
  },

  getDockTools() {
    const mapMod = game.modules?.get("cpr-night-city-map");
    const agentMod = game.modules?.get("cpr-agent-net");
    const forgeMod = game.modules?.get("cpr-npc-forge");
    const fastOn = Boolean(setting("combatFastMooks", false));
    const era = getWorldEraMode();

    return [
      // --- COMBAT MODE ---
      {
        id: "fastMooks",
        mode: "combat",
        gmOnly: true,
        icon: "fa-solid fa-bolt",
        label: fastOn ? "Молния: ВКЛ" : "Молния",
        tooltip: "Мгновенные атаки мобов из трекера боя без диалога настроек",
        active: fastOn,
        visible: () => true,
        run: async () => {
          const cur = Boolean(setting("combatFastMooks", false));
          await game.settings.set(SYSTEM_ID, "combatFastMooks", !cur);
          ui.notifications?.info(
            !cur
              ? "Режим «Молния» ВКЛ: атаки мобов в трекере без диалога."
              : "Режим «Молния» ВЫКЛ.",
          );
        },
      },
      {
        id: "swarmAttack",
        mode: "combat",
        gmOnly: true,
        icon: "fa-solid fa-users-rays",
        label: "Залп / Свора",
        tooltip: "Массовый залп или натиск группы врагов по цели",
        visible: () => true,
        run: () => callAppAction("openSwarmAttackDialog"),
      },
      {
        id: "batchTokens",
        mode: "combat",
        gmOnly: true,
        icon: "fa-solid fa-sliders",
        label: "Токены ±",
        tooltip:
          "Массовая правка ПЗ, Человечности, брони и статусов выделенных токенов",
        visible: () => true,
        run: () => callAppAction("openBatchTokenDialog"),
      },
      {
        id: "critInjury",
        mode: "combat",
        gmOnly: true,
        icon: "fa-solid fa-bone",
        label: "Крит. травма",
        tooltip:
          "Бросить и наложить критическую травму (Голова/Тело) на выделенный токен",
        visible: () => true,
        run: () => this.rollCriticalInjuryForSelected(),
      },
      {
        id: "netDeck",
        mode: "combat",
        gmOnly: false,
        icon: "fa-solid fa-microchip",
        label: "Кибердека",
        tooltip:
          "Открыть Кибердеку 2077 (для выделенного токена или первого нетраннера)",
        visible: () => isEra2077(),
        run: () => this.openNetDeckForSelected(),
      },
      {
        id: "npcGeneratorCombat",
        mode: "combat",
        gmOnly: true,
        icon: "fa-solid fa-user-gear",
        label: "Генератор НПС",
        tooltip:
          "Создать боеготового НПС или отряд с экипировкой и навыками по корбуку",
        visible: () => true,
        run: () => callAppAction("openNpcForge"),
      },
      {
        id: "encounterBuilder",
        mode: "combat",
        gmOnly: true,
        icon: "fa-solid fa-crosshairs",
        label: "Столкновения",
        tooltip: "Конструктор столкновений, пресеты и спавн отряда врагов",
        visible: () => true,
        run: () => callAppAction("openEncounterBuilder"),
      },
      {
        id: "chaseStealth",
        mode: "combat",
        gmOnly: true,
        icon: "fa-solid fa-car-burst",
        label: "Погоня / NCPD",
        tooltip: "Трекер погони (пешая/авто/ави) и шкала розыска NCPD / MaxTac",
        visible: () => true,
        run: () => callAppAction("openChaseStealth"),
      },
      {
        id: "dvHud",
        mode: "combat",
        gmOnly: true,
        icon: "fa-solid fa-ruler-combined",
        label: "DV токена",
        tooltip: "Выбрать таблицу дистанций DV для выделенного токена",
        visible: () => true,
        run: () => {
          const tok = canvas?.tokens?.controlled?.[0];
          if (!tok) return refuse("Выделите токен на сцене.");
          return HudInterface.SetDvTable(tok.document, tok);
        },
      },

      // --- TRAVEL / DISTRICTS MODE ---
      {
        id: "ncMap",
        mode: "travel",
        gmOnly: false,
        icon: "fa-solid fa-map-location-dot",
        label: "3D-карта НС",
        tooltip: mapMod?.active
          ? "Открыть 3D-карту Найт-Сити (cpr-night-city-map)"
          : "Модуль cpr-night-city-map не активен",
        visible: () => Boolean(mapMod?.active),
        run: () => mapMod?.api?.toggle?.(),
      },
      {
        id: "weather",
        mode: "travel",
        gmOnly: true,
        icon: "fa-solid fa-cloud-bolt",
        label: "Погода НС",
        tooltip: "Выбрать или бросить погоду Найт-Сити (dlc_weather-effects)",
        visible: () => true,
        run: () => this.openWeatherPickerDialog(),
      },
      {
        id: "districtEncounter",
        mode: "travel",
        gmOnly: true,
        icon: "fa-solid fa-street-view",
        label: "Встреча района",
        tooltip: "Случайная встреча по району Найт-Сити (dlc_rolltables)",
        visible: () => true,
        run: () => this.openDistrictEncounterDialog(),
      },
      {
        id: "travelChase",
        mode: "travel",
        gmOnly: true,
        icon: "fa-solid fa-motorcycle",
        label: "Погоня / Тревога",
        tooltip: "Трекер погони и розыска NCPD",
        visible: () => true,
        run: () => callAppAction("openChaseStealth"),
      },
      {
        id: "partyRest",
        mode: "travel",
        gmOnly: true,
        icon: "fa-solid fa-bed-pulse",
        label: "Сутки / Удача",
        tooltip: "Сутки отдыха (BODY ПЗ/день) и/или сброс Удачи отряду",
        visible: () => true,
        run: () => this.openPartyRestDialog(),
      },

      // --- CITY / SOCIAL MODE ---
      {
        id: "agentNet",
        mode: "city",
        gmOnly: false,
        icon: "fa-solid fa-mobile-screen-button",
        label: "Агент / CitiNet",
        tooltip:
          "Открыть Агент OS, чаты, CitiNet и новости N54 (cpr-agent-net)",
        visible: () => Boolean(agentMod?.active),
        run: () => agentMod?.api?.toggle?.(),
      },
      {
        id: "nightMarket",
        mode: "city",
        gmOnly: false,
        icon: "fa-solid fa-cart-shopping",
        label: "Ночной рынок",
        tooltip:
          "Каталог снаряжения CPR с корзиной покупок (CPRDocumentBrowser)",
        visible: () => true,
        run: () => openCompanionBrowser("item"),
      },
      {
        id: "worldContainers",
        mode: "city",
        gmOnly: true,
        icon: "fa-solid fa-store",
        label: "Магазины / Лут",
        tooltip: "Быстрый доступ ко всем контейнерам, магазинам и схронам мира",
        visible: () => true,
        run: () => this.openWorldContainersDialog(),
      },
      {
        id: "npcForge",
        mode: "city",
        gmOnly: true,
        icon: "fa-solid fa-user-gear",
        label: "Генератор НПС",
        tooltip:
          "Процедурный генератор НПС Найт-Сити: 13 архетипов, 17 фракций, 5 уровней, отряды",
        visible: () => true,
        run: () => callAppAction("openNpcForge"),
      },
      {
        id: "npcForgeExternal",
        mode: "city",
        gmOnly: true,
        icon: "fa-solid fa-cubes",
        label: "NPC Forge 2077",
        tooltip: "Открыть внешний модуль cpr-npc-forge (30 прегенов)",
        visible: () => Boolean(forgeMod?.active),
        run: () => forgeMod?.api?.toggle?.(),
      },
      {
        id: "narrative",
        mode: "city",
        gmOnly: true,
        icon: "fa-solid fa-satellite-dish",
        label: dt("narrative"),
        tooltip: dt("narrativeHint"),
        visible: () => isEra2077(),
        run: async () =>
          (await import("./apps/narrative.js")).openNarrative(
            this.getPartyActors(),
          ),
      },
      {
        id: "downtime",
        mode: "city",
        gmOnly: true,
        icon: "fa-solid fa-calendar-week",
        label: "Межсезонье",
        tooltip:
          "Подработка (Hustle), терапия Человечности, ремонт, аренда и лечение",
        visible: () => true,
        run: () => callAppAction("openDowntime"),
      },

      // --- PREP MODE ---
      {
        id: "charWizard",
        mode: "prep",
        gmOnly: false,
        icon: "fa-solid fa-user-astronaut",
        label: "Мастер героя",
        tooltip: "Пошаговый мастер создания персонажа RED / 2077",
        visible: () => true,
        run: () => CPRCharacterWizard.open(null),
      },
      {
        id: "actorBrowser",
        mode: "prep",
        gmOnly: true,
        icon: "fa-solid fa-magnifying-glass",
        label: "Каталог актёров",
        tooltip: "Браузер актёров и компендиумов CPR",
        visible: () => true,
        run: () => openCompanionBrowser("actor"),
      },
      {
        id: "gmGenerators",
        mode: "prep",
        gmOnly: true,
        icon: "fa-solid fa-dice",
        label: "Генераторы ГМ",
        tooltip:
          "Кузница лута, скейлер врагов, генератор гигов и NET-архитектуры",
        visible: () => true,
        run: () => callAppAction("openGmGenerators"),
      },
      {
        id: "enricherHelp",
        mode: "prep",
        gmOnly: true,
        icon: "fa-solid fa-tags",
        label: "Теги",
        tooltip:
          "Шпаргалка инлайн-тегов [[/check]], [[/damage]], [[/crit]], [[/show]] и др.",
        visible: () => true,
        run: () => callAppAction("openEnricherCheatsheet"),
      },
      {
        id: "eraToggle",
        mode: "prep",
        gmOnly: true,
        icon: "fa-solid fa-clock-rotate-left",
        label: `Эпоха: ${era}`,
        tooltip: "Переключить режим мира между 2077 (CEMK) и 2045 (RED Core)",
        visible: () => true,
        run: async () => {
          const next = era === "2077" ? "2045" : "2077";
          await game.settings.set(SYSTEM_ID, "eraMode", next);
          ui.notifications?.info(`Режим эпохи переключён на ${next}.`);
          foundry.applications.instances
            ?.get(`${SYSTEM_ID}-gm-screen`)
            ?.render();
        },
      },
      {
        id: "homebrew",
        mode: "prep",
        gmOnly: true,
        icon: "fa-solid fa-flask",
        label: "Хоумрулы",
        tooltip: "Настройки хоумрулов CPR",
        visible: () => true,
        run: () => new CPRHomebrewSettings().render({ force: true }),
      },
      {
        id: "compendia",
        mode: "prep",
        gmOnly: true,
        icon: "fa-solid fa-book",
        label: "Компендиумы",
        tooltip: "Настройки источников компендиумов CPR",
        visible: () => true,
        run: () => new CPRCompendiaSettings().render({ force: true }),
      },
      {
        id: "endSession",
        mode: "prep",
        gmOnly: true,
        icon: "fa-solid fa-flag-checkered",
        label: "Конец сессии",
        tooltip:
          "Мастер завершения сессии за 30 секунд (IP, eb, Удача, Часы, Discord)",
        visible: () => true,
        run: () => callAppAction("openEndSessionWizard"),
      },
    ];
  },

  getCustomSlashCommands(head, rest) {
    const out = [];
    const h = normName(head);
    const arg = String(rest || "").trim();

    if ("/крит".startsWith(h) || "/crit".startsWith(h)) {
      const loc = /гол|head/i.test(arg)
        ? "head"
        : /тел|body/i.test(arg)
          ? "body"
          : null;
      out.push({
        id: "slash:crit",
        cat: "Команда CPR",
        icon: "fa-solid fa-bone",
        label: `/крит ${loc ? (loc === "head" ? "голова" : "тело") : "[голова|тело]"}`,
        sub: "Бросить и наложить критическую травму на выделенный токен",
        fill: "/крит ",
        score: 120,
        run: () => this.rollCriticalInjuryForSelected(loc),
      });
    }

    if ("/удача".startsWith(h) || "/luck".startsWith(h)) {
      out.push({
        id: "slash:luck",
        cat: "Команда CPR",
        icon: "fa-solid fa-clover",
        label: "/удача — восстановить Удачу всей партии до макс.",
        sub: "Сбрасывает LUCK всех персонажей игроков на старте сессии",
        fill: "/удача",
        score: 118,
        run: async () => {
          const n = await this.resetPartyLuck();
          ui.notifications?.info(
            `Удача восстановлена до максимума (${n} перс.).`,
          );
        },
      });
    }

    if ("/опыт".startsWith(h) || "/ip".startsWith(h)) {
      const val = Number.parseInt(arg, 10) || 40;
      out.push({
        id: "slash:ip",
        cat: "Команда CPR",
        icon: "fa-solid fa-award",
        label: `/опыт ${val} — выдать ${val} IP всей партии`,
        sub: "Зачисляется в журнал Очков улучшения (IP) каждому герою",
        fill: "/опыт 50",
        score: 117,
        run: async () => {
          const party = this.getPartyActors();
          for (const a of party)
            await this.grantProgression(a, val, "Команда /опыт");
          await postSimpleCard(
            null,
            `Награда отряду: +${val} IP`,
            `<p>Получили: ${party.map((a) => esc(a.name)).join(", ") || "—"}</p>`,
            {
              icon: "fa-solid fa-award",
              flags: {
                [SYSTEM_ID]: {
                  reward: { totalIp: val * party.length, coins: 0 },
                },
              },
            },
          );
        },
      });
    }

    if ("/человечность".startsWith(h) || "/hum".startsWith(h)) {
      const delta = Number.parseInt(arg, 10) || -4;
      out.push({
        id: "slash:hum",
        cat: "Команда CPR",
        icon: "fa-solid fa-brain",
        label: `/человечность ${delta > 0 ? `+${delta}` : delta} — выделенным токенам`,
        sub: "Изменяет Человечность и автоматически пересчитывает EMP",
        fill: "/человечность -4",
        score: 116,
        run: async () => {
          const toks = canvas?.tokens?.controlled ?? [];
          if (!toks.length) return refuse("Выделите токены на сцене.");
          for (const tk of toks) {
            if (tk.actor)
              await this.adjustResource(tk.actor, "humanity", delta);
          }
          ui.notifications?.info(
            `Человечность изменена (${delta > 0 ? `+${delta}` : delta}) для ${toks.length} токен.`,
          );
          return true;
        },
      });
    }

    if ("/таймер".startsWith(h) || "/timer".startsWith(h)) {
      const parts = arg.split(/\s+/).filter(Boolean);
      const sec = Math.clamp(Number.parseInt(parts[0], 10) || 60, 5, 3600);
      const label = parts.slice(1).join(" ") || "Таймер";
      out.push({
        id: "slash:timer",
        cat: "Команда CPR",
        icon: "fa-solid fa-stopwatch",
        label: `/таймер ${sec} ${label}`,
        sub: "Запустить синхронный таймер обратного отсчёта всем игрокам",
        fill: "/таймер 60 ",
        score: 115,
        run: () => callAppAction("startCountdownTimer", sec, label),
      });
    }

    if ("/спас".startsWith(h) || "/deathsave".startsWith(h)) {
      out.push({
        id: "slash:deathsave",
        cat: "Команда CPR",
        icon: "fa-solid fa-skull",
        label: "/спас — бросить Спасбросок от смерти выделенным",
        sub: "1d10 + штрафы < BODY",
        fill: "/спас",
        score: 114,
        run: async () => {
          const toks = canvas?.tokens?.controlled ?? [];
          if (!toks.length) return refuse("Выделите токен на сцене.");
          for (const tk of toks) {
            if (tk.actor) {
              await this.rollCheck(tk.actor, "special:deathsave", {
                skipDialog: false,
                toChat: true,
              });
            }
          }
          return true;
        },
      });
    }

    if ("/сеть".startsWith(h) || "/net".startsWith(h)) {
      out.push({
        id: "slash:net",
        cat: "Команда CPR",
        icon: "fa-solid fa-microchip",
        label: "/сеть — открыть Кибердеку 2077",
        sub: "Для выделенного токена или первого нетраннера партии",
        fill: "/сеть",
        score: 112,
        run: () => this.openNetDeckForSelected(),
      });
    }

    return out;
  },

  // 14. Audio, Time, Weather, Compendia & Scene Transfer
  playSfx(key) {
    if (!key) return false;
    // 1. Custom soundboard pad (`pad:<id>`)
    if (String(key).startsWith("pad:")) {
      const id = String(key).slice(4);
      const pads = setting("gmSoundboardPads", { pads: [] })?.pads ?? [];
      const pad = pads.find((p) => p.id === id);
      if (pad?.src) return playAudioFileLocal(pad.src, pad.volume ?? 0.75);
      return false;
    }
    // 2. Direct audio path
    if (/\.(ogg|mp3|wav|flac|webm)$/i.test(String(key))) {
      return playAudioFileLocal(String(key), 0.75);
    }
    // 3. Built-in procedural Cyberpunk WebAudio SFX
    return playProceduralSfx(key);
  },

  getSfxGroups() {
    const customPads = setting("gmSoundboardPads", { pads: [] })?.pads ?? [];
    const groups = BUILTIN_SFX_GROUPS.map((g) => ({
      ...g,
      items: g.items.map((it) => ({ ...it })),
    }));
    if (customPads.length) {
      groups.push({
        id: "custom",
        title: "Пользовательские пэды",
        items: customPads.map((p) => ({
          key: `pad:${p.id}`,
          label: p.label,
          icon: "fa-solid fa-volume-high",
          customId: p.id,
        })),
      });
    }
    return groups;
  },

  getDateLabel() {
    const wt = Number(game.time?.worldTime) || 0;
    const eraYear = isEra2077() ? 2077 : 2045;
    const day = Math.floor(wt / 86400) + 1;
    const rem = ((wt % 86400) + 86400) % 86400;
    const hh = String(Math.floor(rem / 3600)).padStart(2, "0");
    const mm = String(Math.floor((rem % 3600) / 60)).padStart(2, "0");
    return `День ${day}, ${eraYear} · ${hh}:${mm}`;
  },

  async advanceTime(seconds) {
    return game.time.advance(Number(seconds) || 0);
  },

  getWeatherOptions() {
    return [...CPR_NIGHT_CITY_WEATHER];
  },

  async setWeather(key, { announce = true } = {}) {
    const entry =
      CPR_NIGHT_CITY_WEATHER.find((w) => w.key === key) ??
      CPR_NIGHT_CITY_WEATHER[0];
    await setWorldSetting("nightCityWeather", entry.key);
    if (announce && game.user?.isGM) {
      let extraDesc = "";
      if (entry.effectName) {
        const pack = game.packs?.get(`${SYSTEM_ID}.dlc_weather-effects`);
        if (pack) {
          const idx = await pack.getIndex();
          const hit = idx.find(
            (e) => normName(e.name) === normName(entry.effectName),
          );
          if (hit) {
            const doc = await pack.getDocument(hit._id);
            extraDesc = doc?.system?.description?.value || "";
          }
        }
      }
      await postSimpleCard(
        null,
        `Погода в Найт-Сити: ${entry.label}`,
        extraDesc ||
          `<p>Текущие условия над городом: <strong>${esc(entry.label)}</strong>.</p>`,
        { icon: entry.icon },
      );
    }
    return entry;
  },

  getGeneratorPacks() {
    return [
      {
        packId: `${SYSTEM_ID}.dlc_rolltables`,
        subtableFolderName: "Gunpath Sub Tables",
      },
      { packId: `${SYSTEM_ID}.internal_critical-injury-tables` },
      { packId: `${SYSTEM_ID}.internal_net-rolltables` },
      { packId: `${SYSTEM_ID}.internal_dv-tables` },
      { packId: `${SYSTEM_ID}.elflines_rolltables` },
    ];
  },

  getRulePacks() {
    return [`${SYSTEM_ID}.other_changelog`, `${SYSTEM_ID}.other_credits`];
  },

  async transferPartyToScene(scene) {
    if (!scene) return null;
    await scene.activate();
    const party = this.getPartyActors();
    if (!party.length) return scene;
    const existingActorIds = new Set(scene.tokens.map((td) => td.actorId));
    const grid = Number(scene.grid?.size) || 100;
    const baseX =
      Math.round((Number(scene.width) || grid * 20) / 2 / grid) * grid;
    const baseY =
      Math.round((Number(scene.height) || grid * 20) / 2 / grid) * grid;
    const toCreate = [];
    let idx = 0;
    for (const actor of party) {
      if (existingActorIds.has(actor.id)) continue;
      const td = await actor.getTokenDocument({
        x: baseX + (idx % 4) * grid,
        y: baseY + Math.floor(idx / 4) * grid,
      });
      toCreate.push(td.toObject());
      idx += 1;
    }
    if (toCreate.length) {
      await scene.createEmbeddedDocuments("Token", toCreate);
    }
    return scene;
  },

  /* ------------------------------------------------------------------------ */
  /*  CPR-specific helper dialogs invoked from Dock / Slash / Pills           */
  /* ------------------------------------------------------------------------ */

  async rollCriticalInjuryForSelected(forcedLoc = null) {
    const tok = canvas?.tokens?.controlled?.[0];
    const actor = tok?.actor ?? this.getPartyActors()[0] ?? null;
    if (!actor) return refuse("Выделите токен или создайте персонажа.");
    if (forcedLoc === "head" || forcedLoc === "body") {
      const tableName =
        forcedLoc === "head"
          ? "Critical Injuries (Head)"
          : "Critical Injuries (Body)";
      const tableSetting = game.settings.get(
        SYSTEM_ID,
        "criticalInjuryRollTableCompendium",
      );
      const rollTable = await SystemUtils.GetCompendiumDoc(
        tableSetting,
        tableName,
      );
      const injuryComp = SystemUtils.GetCompendiumIdByLabel(tableName);
      if (rollTable && injuryComp) {
        const { drawCriticalInjuryTable } =
          await import("../actor/sheet/blocks/sheet-critical-injuries.js");
        return drawCriticalInjuryTable(
          { actor, token: tok?.document ?? null },
          rollTable,
          injuryComp,
          0,
        );
      }
    }
    return rollCriticalInjury({ actor, token: tok?.document ?? null });
  },

  openNetDeckForSelected() {
    const tok = canvas?.tokens?.controlled?.[0];
    if (tok?.actor) {
      const np = computeNeuroportProfile(tok.actor);
      if (np.interfaceRank > 0 || game.user?.isGM) {
        return CPRNetrunningDeckApp.open(tok.actor);
      }
    }
    const runner = this.getPartyActors().find(
      (a) => computeNeuroportProfile(a).interfaceRank > 0,
    );
    if (runner) return CPRNetrunningDeckApp.open(runner);
    return refuse("Не найден нетраннер с рангом Интерфейса (выделите токен).");
  },

  async openWeatherPickerDialog() {
    const current = setting("nightCityWeather", "clear");
    const opts = CPR_NIGHT_CITY_WEATHER.map(
      (w) =>
        `<option value="${esc(w.key)}"${w.key === current ? " selected" : ""}>${esc(w.label)}</option>`,
    ).join("");
    const DialogV2 = foundry.applications.api.DialogV2;
    const res = await DialogV2.wait({
      window: { title: "Погода Найт-Сити", icon: "fa-solid fa-cloud-bolt" },
      content: `<div class="gmc-form">
        <label>Погодные условия <select name="weather">${opts}</select></label>
        <p class="gmc-muted">Публикует официальный эффект из <code>dlc_weather-effects</code> в чат.</p>
      </div>`,
      buttons: [
        {
          action: "apply",
          label: "Установить",
          default: true,
          callback: (_ev, _btn, dlg) =>
            dlg.element.querySelector('[name="weather"]')?.value ?? "clear",
        },
        {
          action: "random",
          label: "🎲 Случайная",
          callback: () => {
            const list = CPR_NIGHT_CITY_WEATHER;
            return list[Math.floor(Math.random() * list.length)].key;
          },
        },
        { action: "cancel", label: "Отмена", callback: () => false },
      ],
      rejectClose: false,
    });
    if (res) await this.setWeather(res, { announce: true });
    return res;
  },

  async openDistrictEncounterDialog() {
    const pack = game.packs?.get(`${SYSTEM_ID}.dlc_rolltables`);
    if (!pack) return refuse("Компендиум dlc_rolltables не найден.");
    const idx = await pack.getIndex({ fields: ["folder"] });
    const locFolder = pack.folders?.find((f) => /location/i.test(f.name));
    const tables = idx
      .filter((e) => !locFolder || e.folder === locFolder.id)
      .sort((a, b) => compareRu(a.name, b.name));
    if (!tables.length) return refuse("Таблицы районов не найдены.");
    const opts = tables
      .map((tb) => `<option value="${esc(tb.uuid)}">${esc(tb.name)}</option>`)
      .join("");
    const uuid = await foundry.applications.api.DialogV2.wait({
      window: {
        title: "Случайная встреча по району",
        icon: "fa-solid fa-street-view",
      },
      content: `<div class="gmc-form"><label>Район Найт-Сити <select name="tbl">${opts}</select></label></div>`,
      buttons: [
        {
          action: "roll",
          label: "🎲 Бросить (шёпот ГМ)",
          default: true,
          callback: (_ev, _btn, dlg) =>
            dlg.element.querySelector('[name="tbl"]')?.value ?? null,
        },
        { action: "cancel", label: "Отмена", callback: () => false },
      ],
      rejectClose: false,
    });
    if (!uuid) return null;
    return callAppAction("rollTableToGm", uuid);
  },

  async openPartyRestDialog() {
    const party = this.getPartyActors();
    if (!party.length) return refuse("В мире нет активных персонажей игроков.");
    const res = await foundry.applications.api.DialogV2.wait({
      window: {
        title: "Отдых отряда / Новая сессия",
        icon: "fa-solid fa-bed-pulse",
      },
      content: `<div class="gmc-form">
        <label>Дней отдыха (восстанавливает BODY ПЗ/день)
          <input type="number" name="days" value="1" min="0" max="30">
        </label>
        <label class="gmc-check-row"><input type="checkbox" name="stable"> ${esc(dt("rest"))}</label>
        <label class="gmc-check-row"><input type="checkbox" name="resetLuck" checked> Восстановить Удачу (LUCK) всем героям до максимума</label>
        <label class="gmc-check-row"><input type="checkbox" name="advanceTime" checked> Сдвинуть мировое время на указанное число дней</label>
      </div>`,
      buttons: [
        {
          action: "go",
          label: "Применить",
          default: true,
          callback: (_ev, _btn, dlg) => ({
            days: Math.clamp(
              Math.trunc(
                Number(dlg.element.querySelector('[name="days"]')?.value) || 0,
              ),
              0,
              30,
            ),
            stable: Boolean(
              dlg.element.querySelector('[name="stable"]')?.checked,
            ),
            resetLuck: Boolean(
              dlg.element.querySelector('[name="resetLuck"]')?.checked,
            ),
            advanceTime: Boolean(
              dlg.element.querySelector('[name="advanceTime"]')?.checked,
            ),
          }),
        },
        { action: "cancel", label: "Отмена", callback: () => false },
      ],
      rejectClose: false,
    });
    if (!res) return null;
    const lines = [];
    for (const actor of party) {
      const updates = {};
      if (res.days > 0) {
        const body = Number(actor.system?.stats?.body?.value) || 0;
        const hpCur = Number(actor.system?.derivedStats?.hp?.value) || 0;
        const hpMax = Number(actor.system?.derivedStats?.hp?.max) || 0;
        const stable =
          !actor.statuses?.has("dead") &&
          (res.stable || actor.flags?.[SYSTEM_ID]?.npcCare?.stable);
        const healed = stable
          ? recover({ value: hpCur, max: hpMax }, body, res.days)
          : 0;
        if (hpCur < hpMax && (!stable || hpCur <= 0))
          lines.push(esc(actor.name) + " · " + esc(dt("unsafe")));
        if (healed > 0) {
          updates["system.derivedStats.hp.value"] = hpCur + healed;
          updates[`flags.${SYSTEM_ID}.npcCare.stable`] = true;
          lines.push(
            `<strong>${esc(actor.name)}</strong>: +${healed} ПЗ (${hpCur + healed}/${hpMax})`,
          );
        }
      }
      if (res.resetLuck) {
        const lMax = Number(actor.system?.stats?.luck?.max) || 0;
        if (lMax > 0) updates["system.stats.luck.value"] = lMax;
      }
      if (Object.keys(updates).length) await actor.update(updates);
    }
    if (res.advanceTime && res.days > 0) {
      await this.advanceTime(res.days * 86400);
    }
    await postSimpleCard(
      null,
      res.days > 0
        ? `Отдых отряда (${res.days} сут.)`
        : "Обновление Удачи отряда",
      `${lines.length ? `<ul>${lines.map((l) => `<li>${l}</li>`).join("")}</ul>` : "<p>Все герои полностью здоровы.</p>"}${res.resetLuck ? "<p><strong>Удача (LUCK) восстановлена до максимума!</strong></p>" : ""}`,
      { icon: "fa-solid fa-bed-pulse" },
    );
    return true;
  },

  async openWorldContainersDialog() {
    const containers = (game.actors?.contents ?? [])
      .filter((a) => a.type === "container")
      .sort((a, b) => compareRu(a.name, b.name));
    if (!containers.length) {
      return refuse(
        "В мире пока нет актёров типа «Контейнер» (магазин/схрон/лут).",
      );
    }
    const rows = containers
      .map((c) => {
        const ctype = c.getFlag(SYSTEM_ID, "container-type") || "shop";
        const eb = Number(c.system?.wealth?.value) || 0;
        return `<div class="gmc-list-row">
          <span><strong>${esc(c.name)}</strong> <small class="gmc-muted">(${esc(ctype)} · ${c.items.size} предм. · ${formatEb(eb)})</small></span>
          <button type="button" class="gmc-mini-btn" data-open-uuid="${esc(c.uuid)}">Открыть</button>
        </div>`;
      })
      .join("");
    const dlg = new foundry.applications.api.DialogV2({
      window: {
        title: "Магазины, Лут и Схроны мира",
        icon: "fa-solid fa-store",
      },
      content: `<div class="gmc-form">${rows}</div>`,
      buttons: [{ action: "close", label: "Закрыть" }],
      render: (_ev, app) => {
        for (const btn of app.element.querySelectorAll("[data-open-uuid]")) {
          btn.addEventListener("click", () => {
            const doc = resolveActor(btn.dataset.openUuid);
            doc?.sheet?.render(true);
          });
        }
      },
    });
    return dlg.render({ force: true });
  },
};

export default SystemAdapter;
