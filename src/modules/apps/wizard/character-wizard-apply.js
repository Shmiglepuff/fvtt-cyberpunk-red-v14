import { resolveChromeDocument } from "./wizard-cyberware.js";
import { enabled } from "../../system/corgo/rules.js";
import { iconic } from "../../system/corgo/gear.js";
import {
  FVTT_COMPENDIUM_LOOKUP,
  FVTT_ROLE_NAMES,
  FVTT_SKILL_NAMES,
  HOUSING_LIST,
  LIFEPATH,
  LIFESTYLE_LIST,
  QUICKHACKS_2077,
  ROLE_LIFEPATHS,
  SKILLS,
} from "./character-wizard-data.js";
import {
  computeDerived,
  esc,
  findCatalogItem,
  getRoleObj,
} from "./character-wizard-engine.js";
import {
  WIZARD_FASHION_WARDROBE_MAP,
  buildActorWardrobeUpdateFromWizard,
} from "./character-wizard-presets.js";
import LOGGER from "../../utils/cpr-logger.js";

/**
 * Applies a completed CPRCharacterWizard state directly to a live Foundry VTT
 * v14 `CPRActor` (type: "character"), cloning official compendium documents
 * whenever available and constructing schema-valid 2077 CEMK items otherwise.
 */

const SKILL_ID_TO_WEAPON_SKILL = Object.freeze({
  handgun: "Handgun",
  shoulder_arms: "Shoulder Arms",
  archery: "Archery",
  heavy_weapons: "Heavy Weapons",
  melee_weapon: "Melee Weapon",
  athletics: "Athletics",
  brawling: "Brawling",
});

function norm(s) {
  return String(s || "")
    .trim()
    .toLowerCase();
}

function getOriginalItemName(item) {
  return item?.flags?.babele?.originalName || item?.name || "";
}

async function resolveCompendiumItem(packKey, targetName, cache) {
  const sysId = game?.system?.id || "cyberpunk-red-core";
  const fullPackId = `${sysId}.${packKey}`;
  const pack = game?.packs?.get(fullPackId);
  if (!pack) return null;

  if (!cache.has(fullPackId)) {
    const idx = await pack.getIndex({
      fields: ["name", "flags.babele.originalName"],
    });
    cache.set(fullPackId, idx);
  }
  const index = cache.get(fullPackId);
  const needle = norm(targetName);
  const hit = index.find(
    (e) =>
      norm(e.flags?.babele?.originalName) === needle || norm(e.name) === needle,
  );
  if (!hit) return null;

  const doc = await pack.getDocument(hit._id);
  if (!doc) return null;
  if (enabled("iconic") && iconic(doc)) return null;
  const obj = doc.toObject();
  delete obj._id;
  return obj;
}

const WIZARD_SKILL_CAT_TO_CPR = {
  Восприятие: "awarenessSkills",
  Физические: "bodySkills",
  Управление: "controlSkills",
  Образование: "educationSkills",
  "Ближний бой": "fightingSkills",
  Сценические: "performanceSkills",
  "Дальний бой": "rangedweaponSkills",
  Социальные: "socialSkills",
  Технические: "techniqueSkills",
};

function inferWeaponTypeAndDv(item) {
  const cls = norm(item.cls);
  const name = norm(item.name);
  if (item.skill === "melee_weapon") {
    return {
      isRanged: false,
      weaponType: "heavyMelee",
      dvTable: "",
      handsReq: 1,
      ammoVariety: [],
      img: "icons/compendium/weapons/CombatKnife.svg",
    };
  }
  if (item.skill === "archery") {
    return {
      isRanged: true,
      weaponType: "bow",
      dvTable: "DV Bows & Crossbows",
      handsReq: 2,
      ammoVariety: ["arrow"],
      img: "icons/compendium/weapons/Bow.svg",
    };
  }
  if (item.skill === "heavy_weapons") {
    return {
      isRanged: true,
      weaponType: name.includes("ракет") ? "rocketLauncher" : "grenadeLauncher",
      dvTable: name.includes("ракет")
        ? "DV Rocket Launcher"
        : "DV Grenade Launcher",
      handsReq: 2,
      ammoVariety: [name.includes("ракет") ? "rocket" : "grenade"],
      img: "icons/compendium/weapons/GrenadeLauncher.svg",
    };
  }
  if (item.skill === "shoulder_arms") {
    if (name.includes("снайп") || name.includes("nekomata")) {
      return {
        isRanged: true,
        weaponType: "sniperRifle",
        dvTable: "DV Sniper Rifle",
        handsReq: 2,
        ammoVariety: ["rifle"],
        img: "icons/compendium/weapons/SniperRifle.svg",
      };
    }
    if (
      name.includes("дробов") ||
      name.includes("igla") ||
      name.includes("crusher")
    ) {
      return {
        isRanged: true,
        weaponType: "shotgun",
        dvTable: "DV Shotgun (Slug)",
        handsReq: 2,
        ammoVariety: ["shotgunSlug", "shotgunShell"],
        img: "icons/compendium/weapons/Shotgun.svg",
      };
    }
    return {
      isRanged: true,
      weaponType: "assaultRifle",
      dvTable: "DV Assault Rifle",
      handsReq: 2,
      ammoVariety: ["rifle"],
      img: "icons/compendium/weapons/AssaultRifle.svg",
    };
  }
  if (
    name.includes("пп") ||
    name.includes("saratoga") ||
    name.includes("shingen")
  ) {
    return {
      isRanged: true,
      weaponType: "smg",
      dvTable: "DV SMG",
      handsReq: 1,
      ammoVariety: ["medPistol"],
      img: "icons/compendium/weapons/SMG.svg",
    };
  }
  return {
    isRanged: true,
    weaponType:
      cls.includes("умное") || name.includes("unity")
        ? "heavyPistol"
        : "vHeavyPistol",
    dvTable: "DV Pistol",
    handsReq: 1,
    ammoVariety: ["heavyPistol"],
    img: "icons/compendium/weapons/HeavyPistol.svg",
  };
}

function buildFallbackWeapon(item) {
  const sysId = game?.system?.id || "cyberpunk-red-core";
  const dmgMatch = String(item.dmg || "3d6").match(/\d+d\d+/);
  const damage = dmgMatch ? dmgMatch[0] : "3d6";
  const meta = inferWeaponTypeAndDv(item);
  const clsNorm = norm(item.cls);
  const weaponTechType = clsNorm.includes("силовое")
    ? "power"
    : clsNorm.includes("электромагн")
      ? "tech"
      : clsNorm.includes("умное")
        ? "smart"
        : "standard";
  const isMelee = !meta.isRanged;

  return {
    name: item.name,
    type: "weapon",
    img: `systems/${sysId}/${meta.img}`,
    system: {
      description: {
        value: `<p><strong>${esc(item.cls || "Оружие")}</strong>${item.era === "2077" ? " (2077 CEMK)" : ""}</p><p>${esc(item.note || "")}</p>`,
      },
      damage,
      rof: Number(item.rof) || 1,
      isRanged: meta.isRanged,
      weaponType: meta.weaponType,
      weaponTechType,
      weaponSkill: SKILL_ID_TO_WEAPON_SKILL[item.skill] || "Handgun",
      dvTable: meta.dvTable,
      handsReq: meta.handsReq,
      attackmod: 0,
      canIgnoreArmor: isMelee,
      ignoreArmorPercent: isMelee ? 50 : 0,
      magazine: {
        max: Number(item.mag) || 0,
        value: Number(item.mag) || 0,
      },
      ammoVariety: meta.ammoVariety,
      price: { market: Number(item.cost) || 100 },
      equipped: "equipped",
      quality: "standard",
    },
  };
}

function buildFallbackArmor(item) {
  const sysId = game?.system?.id || "cyberpunk-red-core";
  const isShield = item.loc === "shield";
  const isBody = item.loc === "body" || item.loc === "both";
  const isHead = item.loc === "head" || item.loc === "both";
  const armorIcon = isShield
    ? "icons/compendium/armor/bullet_proof_shield.svg"
    : isHead && !isBody
      ? "icons/compendium/armor/light-armorjack_head.svg"
      : "icons/compendium/armor/light-armorjack_body.svg";
  return {
    name: item.name,
    type: "armor",
    img: `systems/${sysId}/${armorIcon}`,
    system: {
      description: { value: `<p>${esc(item.note || "")}</p>` },
      isBodyLocation: isBody,
      isHeadLocation: isHead,
      isShield,
      bodyLocation: { sp: isBody ? Number(item.sp) || 0 : 0, ablation: 0 },
      headLocation: { sp: isHead ? Number(item.sp) || 0 : 0, ablation: 0 },
      shieldHitPoints: { value: isShield ? 10 : 0, max: isShield ? 10 : 0 },
      penalty: Number(item.pen) || 0,
      price: { market: Number(item.cost) || 100 },
      equipped: "equipped",
    },
  };
}

function buildFallbackGearOrAmmo(item, qty) {
  const sysId = game?.system?.id || "cyberpunk-red-core";
  if (item.id === "g_deck") {
    return {
      name: item.name,
      type: "cyberdeck",
      img: `systems/${sysId}/icons/compendium/cyberware/cyberdeck.svg`,
      system: {
        description: { value: `<p>${esc(item.note || "")}</p>` },
        price: { market: Number(item.cost) || 500 },
        equipped: "equipped",
        installedItems: {
          allowed: true,
          allowedTypes: ["program", "itemUpgrade"],
          slots: 7,
          list: [],
        },
      },
    };
  }
  return {
    name: item.name,
    type: "gear",
    img: `systems/${sysId}/icons/compendium/gear/carryall.svg`,
    system: {
      description: { value: `<p>${esc(item.note || "")}</p>` },
      amount: qty,
      price: { market: Number(item.cost) || 50 },
      equipped: "carried",
    },
  };
}

function buildFallbackClothing(item, qty) {
  const sysId = game?.system?.id || "cyberpunk-red-core";
  let cType = "jacket";
  const n = norm(item.name);
  if (n.includes("очки")) cType = "mirrorshades";
  else if (n.includes("украшен")) cType = "jewelry";
  else if (n.includes("линз")) cType = "contactLenses";
  else if (n.includes("убор") || n.includes("шлем")) cType = "hats";
  else if (n.includes("рубашк")) cType = "top";

  const fashionStyle =
    WIZARD_FASHION_WARDROBE_MAP[item.id]?.style || "genericChic";

  return {
    name: item.name,
    type: "clothing",
    img: `systems/${sysId}/icons/compendium/clothing/generic_jacket.svg`,
    system: {
      description: { value: `<p>${esc(item.note || "")}</p>` },
      amount: qty,
      type: cType,
      style: fashionStyle,
      price: { market: Number(item.cost) || 50 },
      equipped: "equipped",
    },
  };
}

function mapWizardCyberwareMeta(item) {
  if (item.id === "c77_neuroport" || item.id === "cn_link") {
    return {
      cwType: "neuralWare",
      isFoundational: true,
      slots: 5,
      size: 0,
      isWeapon: false,
    };
  }
  if (item.id === "co_eye") {
    return { cwType: "cyberEye", isFoundational: true, slots: 3, size: 0 };
  }
  if (item.id === "ca_suite") {
    return {
      cwType: "cyberAudioSuite",
      isFoundational: true,
      slots: 3,
      size: 0,
    };
  }
  if (item.id === "cl_arm") {
    return { cwType: "cyberArm", isFoundational: true, slots: 4, size: 0 };
  }
  if (item.id === "cl_leg") {
    return { cwType: "cyberLeg", isFoundational: true, slots: 3, size: 0 };
  }
  if (item.borg) {
    return {
      cwType: item.req === "cyberarm" ? "cyberArm" : "borgware",
      isFoundational: !item.req,
      slots: 0,
      size: item.slots || 1,
      isWeapon: item.id === "c77_pls",
    };
  }
  if (item.fashion) {
    return { cwType: "fashionware", isFoundational: false, slots: 0, size: 1 };
  }
  if (item.req === "neural") {
    return {
      cwType: "neuralWare",
      isFoundational: false,
      slots: 0,
      size: item.slots || 1,
    };
  }
  if (item.req === "eye") {
    return {
      cwType: "cyberEye",
      isFoundational: false,
      slots: 0,
      size: item.slots || 1,
    };
  }
  if (item.req === "audio") {
    return {
      cwType: "cyberAudioSuite",
      isFoundational: false,
      slots: 0,
      size: item.slots || 1,
    };
  }
  if (item.req === "cyberarm") {
    const isWeapon = [
      "c77_gorilla",
      "c77_mantis",
      "c77_monowire",
      "cl_wolvers",
      "c77_pls",
    ].includes(item.id);
    return {
      cwType: "cyberArm",
      isFoundational: false,
      slots: 0,
      size: item.slots || 1,
      isWeapon,
    };
  }
  if (item.req === "cyberleg") {
    return {
      cwType: "cyberLeg",
      isFoundational: false,
      slots: 0,
      size: item.slots || 1,
    };
  }
  if (item.cat === "Внешние") {
    return {
      cwType: "cyberwareExternal",
      isFoundational: false,
      slots: 0,
      size: item.slots || 1,
    };
  }
  return {
    cwType: "cyberwareInternal",
    isFoundational: false,
    slots: 0,
    size: item.slots || 1,
  };
}

function buildFallbackCyberware(item) {
  const sysId = game?.system?.id || "cyberpunk-red-core";
  const meta = mapWizardCyberwareMeta(item);
  const hlStatic = Number(item.hl) || 0;
  const hlRoll =
    hlStatic >= 14
      ? "4d6"
      : hlStatic >= 7
        ? "2d6"
        : hlStatic >= 3
          ? "1d6"
          : "0";
  const cyberWeaponMap = {
    c77_gorilla: {
      damage: "3d6",
      rof: 2,
      weaponSkill: "Melee Weapon",
      weaponType: "heavyMelee",
      attackmod: 1,
      canIgnoreArmor: true,
      ignoreArmorPercent: 50,
    },
    c77_mantis: {
      damage: "3d6",
      rof: 2,
      weaponSkill: "Melee Weapon",
      weaponType: "heavyMelee",
      attackmod: 1,
      canIgnoreArmor: true,
      ignoreArmorPercent: 50,
    },
    c77_monowire: {
      damage: "3d6",
      rof: 2,
      weaponSkill: "Melee Weapon",
      weaponType: "heavyMelee",
      attackmod: 0,
      canIgnoreArmor: true,
      ignoreArmorPercent: 50,
    },
    c77_pls: {
      damage: "6d6",
      rof: 1,
      weaponSkill: "Heavy Weapons",
      weaponType: "grenadeLauncher",
      attackmod: 0,
      isRanged: true,
    },
  };
  const cwExtra = cyberWeaponMap[item.id] || {};
  const flags2077 = {};
  if (item.id === "c77_neuroport") flags2077.isNeuroport2077 = true;
  if (item.id === "c77_deckport") flags2077.isNeuroportDeckPort = true;
  if (item.id === "c77_selfice") flags2077.isSelfIce2077 = true;

  return {
    name: item.name,
    type: "cyberware",
    img: `systems/${sysId}/icons/compendium/cyberware/neural_link.svg`,
    ...(Object.keys(flags2077).length > 0
      ? { flags: { [sysId]: flags2077 } }
      : {}),
    system: {
      description: {
        value: `<p><strong>${esc(item.cat || "Киберимплант")}</strong>${item.era === "2077" ? " (2077 CEMK)" : ""}</p><p>${esc(item.note || "")}</p>`,
      },
      type: meta.cwType,
      isFoundational: meta.isFoundational,
      core: false,
      isWeapon: Boolean(meta.isWeapon),
      size: meta.size,
      humanityLoss: { static: hlStatic, roll: hlRoll },
      price: { market: Number(item.cost) || 0 },
      installedItems: {
        allowed: meta.isFoundational && meta.slots > 0,
        allowedTypes: ["cyberware", "itemUpgrade"],
        slots: meta.slots,
        list: [],
      },
      ...cwExtra,
    },
  };
}

function buildLifepathPayload(state) {
  const lp = state.lifepath;
  const cul = LIFEPATH.cultures[lp.cultureIdx] || LIFEPATH.cultures[0];
  const rlp = ROLE_LIFEPATHS[state.role] || [];
  const roleLpLines = rlp
    .map(
      (q) =>
        `<p><strong>${esc(q.label)}:</strong> ${esc(lp.roleAnswers[q.key] || q.opts[0])}</p>`,
    )
    .join("");

  const wrap = (txt) => (txt ? `<p>${esc(txt)}</p>` : "");

  return {
    culturalOrigin: wrap(cul.region),
    languages: wrap(`${lp.nativeLang} (родной, ур. 4)`),
    personality: wrap(lp.personality),
    clothingStyle: wrap(lp.clothing),
    hairStyle: wrap(lp.hairstyle),
    affectations: wrap(lp.affectation),
    valueMost: wrap(lp.valueMost),
    aboutPeople: wrap(lp.feelPeople),
    valuedPerson: wrap(lp.valuedPerson),
    valuedPossession: wrap(lp.valuedPossession),
    familyBackground: wrap(lp.familyBg),
    childhoodEnvironment: wrap(lp.environment),
    familyCrisis: wrap(lp.crisis),
    lifeGoals: wrap(lp.lifeGoal),
    friends: lp.friends.length
      ? `<ul>${lp.friends.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>`
      : "",
    enemies: lp.enemies.length
      ? `<ul>${lp.enemies.map((e) => `<li><strong>${esc(e.who)}</strong> — ${esc(e.cause)} (${esc(e.force)} → ${esc(e.revenge)})</li>`).join("")}</ul>`
      : "",
    tragicLoveAffairs: lp.loves.length
      ? `<ul>${lp.loves.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`
      : "",
    roleLifepath: roleLpLines,
  };
}

function buildCharacterNotesHtml(state, drv) {
  const roleObj = getRoleObj(state.role);
  const parts = [];
  if (state.notes.trim()) {
    parts.push(`<p><strong>Концепт:</strong> ${esc(state.notes.trim())}</p>`);
  }
  parts.push(
    `<p><strong>Эпоха:</strong> Cyberpunk RED ${state.era2077 ? "2077 (CEMK)" : "2045"} • <strong>Роль:</strong> ${esc(roleObj.name)} (${esc(roleObj.ability)} Ранг 4)</p>`,
  );
  if (state.sellSoul) {
    parts.push(
      `<p><strong>Контракт «Продал душу» (+${state.soulBudget} €$ на хром):</strong> ${esc(state.soulPatron)}</p>`,
    );
  }
  if (state.role === "tech") {
    const tm = state.roleOptions.techMaker;
    parts.push(
      `<p><strong>Техник (Мастер, 8 очк.):</strong> Полевая ${tm.field}, Улучшение ${tm.upgrade}, Производство ${tm.fabrication}, Изобретательство ${tm.invention}.</p>`,
    );
  } else if (state.role === "medtech") {
    const mp = state.roleOptions.medtechPts;
    parts.push(
      `<p><strong>Медтехник (4 очк.):</strong> Хирургия ${mp.surgery * 2}, Фармацевтика ${mp.pharma} (${esc(state.roleOptions.medtechRecipes.join(", ") || "—")}), Криосистемы ${mp.cryo}.</p>`,
    );
  } else if (state.role === "exec") {
    parts.push(
      `<p><strong>Команда Корпората:</strong> ${esc(state.roleOptions.execMemberName)} (${esc(state.roleOptions.execMemberRole)}).</p>`,
    );
  } else if (state.role === "nomad") {
    parts.push(
      `<p><strong>Автопарк Кочевника:</strong> ${esc(state.roleOptions.nomadPicks.join(" · "))}.</p>`,
    );
  } else if (state.role === "netrunner" && state.era2077) {
    const qhList = QUICKHACKS_2077.map(
      (q) =>
        `<li><strong>СЛ ${q.dv} ${esc(q.name)}:</strong> ${esc(q.eff)}</li>`,
    ).join("");
    parts.push(
      `<p><strong>Скрипты 2077 (Интерфейс 4, 3 СЕТ. действия, дальность ${drv.allChrome.c77_deckport ? "50 м" : "6 м"}):</strong></p><ul>${qhList}</ul>`,
    );
  }
  return parts.join("");
}

// A snapshot is only a starting point. The actor is authoritative after play.
export function resumeWizard(actor, state) {
  const saved = actor.getFlag?.(game.system.id, "creationChoices");
  const source = actor._source?.system ?? actor.system;
  const roles = actor.itemTypes?.role ?? [];
  const skills = actor.itemTypes?.skill ?? [];
  if (
    !saved &&
    !roles.length &&
    !skills.some((s) => s.system.level > 0) &&
    !source.wealth?.value &&
    !source.improvementPoints?.value &&
    !source.reputation?.value &&
    !source.information?.notes &&
    !source.information?.history &&
    !Array.from(actor.items ?? []).some(
      (item) => !["skill", "cyberware"].includes(item.type),
    ) &&
    !actor.getFlag?.(game.system.id, "charWizardEra") &&
    Object.values(source.stats ?? {}).every((stat) => stat.value === 6)
  )
    return null;
  if (typeof saved === "string") {
    const choices = JSON.parse(saved);
    for (const key of Object.keys(state)) {
      if (key !== "step" && key !== "ui" && Object.hasOwn(choices, key))
        state[key] = choices[key];
    }
  }
  state.resuming = true;
  state.name = actor.name;
  state.startIP = source.improvementPoints?.value ?? 0;
  state.startRep = source.reputation?.value ?? 0;
  const role =
    roles.find((r) => r.name === source.roleInfo?.activeRole) ?? roles[0];
  const match = Object.entries(FVTT_ROLE_NAMES).find(
    ([, name]) => norm(name) === norm(getOriginalItemName(role)),
  );
  if (match) {
    state.role = match[0];
    state.roleRank = role.system.rank;
  }
  for (const key of Object.keys(state.stats)) {
    const stat = source.stats?.[key.toLowerCase()];
    state.stats[key] = stat?.max ?? stat?.value ?? state.stats[key];
  }
  for (const [id, mapping] of Object.entries(FVTT_SKILL_NAMES)) {
    const name =
      typeof mapping === "string"
        ? mapping
        : mapping.prefix +
          " (" +
          (state.skillSpecs[id] || mapping.defaultSpec) +
          ")";
    const skill = skills.find(
      (s) => norm(getOriginalItemName(s)) === norm(name),
    );
    if (skill)
      state.skills[id] = skill._source?.system.level ?? skill.system.level;
  }
  state.housing =
    HOUSING_LIST.find((h) => h.name === source.lifestyle?.housing?.description)
      ?.id ?? state.housing;
  state.lifestyle =
    LIFESTYLE_LIST.find(
      (l) => l.name === source.lifestyle?.lifeStyle?.description,
    )?.id ?? state.lifestyle;
  const drv = computeDerived(state);
  if (!saved) {
    state.statBudget = drv.statSum;
    state.statCap = Math.max(state.statCap, ...Object.values(state.stats));
    state.skillCap = Math.max(state.skillCap, ...Object.values(state.skills));
    state.skillBudget = Math.max(state.skillBudget, drv.skillPts);
    state.cashBudget = Math.max(0, source.wealth?.value ?? 0);
  }
  return structuredClone(state);
}

export function additionalPurchases(cart, previous = {}) {
  return Object.entries(cart).map(([id, qty]) => [
    id,
    Math.max(0, qty - (previous[id] ?? 0)),
  ]);
}

export function previewExistingActor(actor, state, previous, drv) {
  const prior = computeDerived(previous);
  const patch = { "system.lifepath": buildLifepathPayload(state) };
  preserveProgress(actor, state, previous, patch, drv, prior);
  const { hp, humanity } = actor.system.derivedStats;
  drv.hp = patch["system.derivedStats.hp.max"] ?? hp.max;
  drv.health = patch["system.derivedStats.hp.value"] ?? hp.value;
  drv.seriousWound = Math.ceil(drv.hp / 2);
  drv.maxHum = patch["system.derivedStats.humanity.max"] ?? humanity.max;
  drv.curHum = patch["system.derivedStats.humanity.value"] ?? humanity.value;
  drv.effEmp = patch["system.stats.emp.value"] ?? actor.system.stats.emp.value;
  drv.mainLeft = patch["system.wealth.value"] ?? actor.system.wealth.value;
  drv.validations = drv.validations.filter(
    (v) => !v.msg.startsWith("Бюджет в норме"),
  );
}
function preserveProgress(actor, state, previous, patch, drv, prior) {
  const sys = actor.system;
  for (const key of Object.keys(patch)) {
    if (
      key.startsWith("system.derivedStats.") ||
      key === "system.wealth.transactions" ||
      key === "system.information.notes" ||
      key === "system.stats.emp.value" ||
      key === "system.stats.luck.value"
    )
      delete patch[key];
    if (key.startsWith("system.stats.")) {
      const stat = key.split(".")[2].toUpperCase();
      if (state.stats[stat] === previous.stats[stat]) delete patch[key];
    }
    if (
      key.startsWith("system.lifestyle.housing.") &&
      state.housing === previous.housing
    )
      delete patch[key];
    if (
      key.startsWith("system.lifestyle.lifeStyle.") &&
      state.lifestyle === previous.lifestyle
    )
      delete patch[key];
  }
  if (state.stats.LUCK !== previous.stats.LUCK) {
    const luck = sys.stats.luck;
    patch["system.stats.luck.value"] = Math.max(
      0,
      state.stats.LUCK - (luck.max - luck.value),
    );
  }
  if (state.name === previous.name) {
    delete patch.name;
    delete patch["prototypeToken.name"];
  }
  if (state.startIP === previous.startIP)
    delete patch["system.improvementPoints.value"];
  if (state.startRep === previous.startRep)
    delete patch["system.reputation.value"];
  if (state.notes !== previous.notes && state.notes.trim())
    patch["system.information.notes"] =
      (sys.information.notes ?? "") + "<p>" + esc(state.notes) + "</p>";
  const before = buildLifepathPayload(previous);
  for (const [key, value] of Object.entries(patch["system.lifepath"])) {
    if (value !== before[key]) patch["system.lifepath." + key] = value;
  }
  delete patch["system.lifepath"];
  const delta =
    drv.mainPool -
    prior.mainPool -
    Math.max(0, drv.mainSpent - prior.mainSpent);
  if (delta)
    patch["system.wealth.value"] = Math.max(0, sys.wealth.value + delta);
  else delete patch["system.wealth.value"];
  for (const [key, change, loss] of [
    ["hp", drv.hp - prior.hp, 0],
    ["humanity", drv.maxHum - prior.maxHum, drv.curHum - prior.curHum],
  ]) {
    if (!change && !loss) continue;
    const { value, max } = sys.derivedStats[key];
    const nextMax = Math.max(0, max + change);
    const next = Math.min(
      nextMax,
      value + (key === "hp" ? (value === max ? change : 0) : loss),
    );
    patch["system.derivedStats." + key + ".max"] = nextMax;
    patch["system.derivedStats." + key + ".value"] = next;
    if (key === "humanity")
      patch["system.stats.emp.value"] = Math.floor(next / 10);
  }
}

/**
 * Commit all wizard selections onto a Foundry VTT `CPRActor`.
 *
 * @param {Actor} actor - Target character actor
 * @param {object} state - Wizard state
 * @returns {Promise<object>} Summary of applied updates
 */
export async function applyWizardToActor(actor, state, previous = null) {
  if (!actor) throw new Error("CPRCharacterWizard: target actor is missing");

  if (actor.isOwner === false)
    throw new Error(game.i18n.localize("ERROR.NoPermission"));
  const prior = previous ? computeDerived(previous) : null;
  const drv = computeDerived(state);
  const sysId = game?.system?.id || "cyberpunk-red-core";
  const compCache = new Map();
  // Resolve all selected models before editing the actor. A missing expansion
  // must not debit the player or silently turn into a generic implant.
  const chromeDocs = new Map();
  const chromePurchases = additionalPurchases(drv.allChrome, prior?.allChrome);
  for (const [id, qty] of chromePurchases) {
    if (!qty) continue;
    const item = findCatalogItem("cyberware", id);
    if (!item?.docId) continue;
    const doc = await resolveChromeDocument(item, sysId);
    if (doc && enabled("iconic") && iconic(doc))
      throw Error(
        "Этот имплант недоступен по правилам кампании — " + item.name,
      );
    if (doc) chromeDocs.set(id, doc);
  }
  const hObj =
    HOUSING_LIST.find((h) => h.id === state.housing) || HOUSING_LIST[1];
  const lObj =
    LIFESTYLE_LIST.find((l) => l.id === state.lifestyle) || LIFESTYLE_LIST[0];

  const finalName = state.name.trim() || actor.name || "V";

  // 1. Update core actor fields, stats, lifepath, lifestyle, wealth, and notes
  const cashLeft = Math.max(0, drv.mainLeft);
  const actorUpdate = {
    name: finalName,
    "prototypeToken.name": finalName,
    "system.stats.int.value": state.stats.INT,
    "system.stats.ref.value": state.stats.REF,
    "system.stats.dex.value": state.stats.DEX,
    "system.stats.tech.value": state.stats.TECH,
    "system.stats.cool.value": state.stats.COOL,
    "system.stats.will.value": state.stats.WILL,
    "system.stats.luck.max": state.stats.LUCK,
    "system.stats.luck.value": state.stats.LUCK,
    "system.stats.move.value": state.stats.MOVE,
    "system.stats.body.value": state.stats.BODY,
    "system.stats.emp.max": state.stats.EMP,
    "system.stats.emp.value": drv.effEmp,
    "system.derivedStats.hp.max": drv.hp,
    "system.derivedStats.hp.value": drv.hp,
    "system.derivedStats.humanity.max": drv.maxHum,
    "system.derivedStats.humanity.value": drv.curHum,
    "system.wealth.value": cashLeft,
    "system.improvementPoints.value": state.startIP,
    "system.reputation.value": state.startRep,
    "system.wealth.transactions": [
      [
        `Стартовый капитал (Мастер RED ${state.era2077 ? "2077" : "2045"})`,
        `${cashLeft} €$`,
      ],
    ],
    "system.lifestyle.housing.cost": hObj.rent,
    "system.lifestyle.housing.description": hObj.name,
    "system.lifestyle.lifeStyle.cost": lObj.cost,
    "system.lifestyle.lifeStyle.description": lObj.name,
    "system.lifepath": buildLifepathPayload(state),
    "system.information.notes": buildCharacterNotesHtml(state, drv),
    [`flags.${sysId}.charWizardDone`]: true,
    [`flags.${sysId}.charWizardEra`]: state.era2077 ? "2077" : "2045",
  };
  if (previous)
    preserveProgress(actor, state, previous, actorUpdate, drv, prior);
  await actor.update(actorUpdate);

  // 2. Role Item (pull from core_roles compendium so native Role Abilities work!)
  const fvttRoleName = FVTT_ROLE_NAMES[state.role] || "Solo";
  const existingRoles = actor.itemTypes?.role ?? [];
  const currentRole = existingRoles.find(
    (r) => norm(getOriginalItemName(r)) === norm(fvttRoleName),
  );
  if (currentRole && previous && state.roleRank !== previous.roleRank) {
    await currentRole.update({ "system.rank": state.roleRank });
  }
  const hasMatchingRole = existingRoles.some(
    (r) => norm(getOriginalItemName(r)) === norm(fvttRoleName),
  );
  if (
    !hasMatchingRole &&
    (!previous || previous.role !== state.role || !existingRoles.length)
  ) {
    if (!previous && existingRoles.length > 0) {
      await actor.deleteEmbeddedDocuments(
        "Item",
        existingRoles.map((r) => r.id),
      );
    }
    let roleDoc = await resolveCompendiumItem(
      "core_roles",
      fvttRoleName,
      compCache,
    );
    if (!roleDoc) {
      const roleObj = getRoleObj(state.role);
      roleDoc = {
        name: fvttRoleName,
        type: "role",
        img: `systems/${sysId}/icons/compendium/roles/${state.role}.svg`,
        system: {
          rank: state.roleRank,
          mainRoleAbility: roleObj.ability,
          description: { value: `<p>${esc(roleObj.desc2045)}</p>` },
        },
      };
    } else {
      roleDoc.system = roleDoc.system || {};
      roleDoc.system.rank = state.roleRank;
      // Apply Tech Maker or Medtech sub-ability points when present
      if (state.role === "tech" && Array.isArray(roleDoc.system.abilities)) {
        const tm = state.roleOptions.techMaker;
        const mapTech = {
          "field expertise": tm.field,
          "upgrade expertise": tm.upgrade,
          "fabrication expertise": tm.fabrication,
          "invention expertise": tm.invention,
        };
        for (const ab of roleDoc.system.abilities) {
          const k = norm(ab.name);
          if (k in mapTech) ab.rank = mapTech[k];
        }
      } else if (
        state.role === "medtech" &&
        Array.isArray(roleDoc.system.abilities)
      ) {
        const mp = state.roleOptions.medtechPts;
        for (const ab of roleDoc.system.abilities) {
          const k = norm(ab.name);
          if (k === "surgery skill") ab.rank = mp.surgery * 2;
          else if (k === "surgery") ab.rank = mp.surgery;
          else if (k === "medical tech skill") ab.rank = mp.pharma + mp.cryo;
          else if (k.includes("pharma")) ab.rank = mp.pharma;
          else if (k.includes("cryo")) ab.rank = mp.cryo;
        }
      }
    }
    const createdRoles = await actor.createEmbeddedDocuments("Item", [roleDoc]);
    if (createdRoles?.[0]) {
      await actor.update({
        "system.roleInfo.activeRole": createdRoles[0].name,
        "system.roleInfo.activeNetRole": createdRoles[0].id,
      });
    }
  }

  // 3. Skills (update embedded core skills + create Native Language & trained specializations)
  const existingSkills = actor.itemTypes?.skill ?? [];
  const skillByOrig = new Map();
  for (const skItem of existingSkills) {
    skillByOrig.set(norm(getOriginalItemName(skItem)), skItem);
    skillByOrig.set(norm(skItem.name), skItem);
  }

  const skillUpdates = [];
  const skillsToCreate = [];

  for (const sk of SKILLS) {
    if (
      previous &&
      state.skills[sk.id] === previous.skills[sk.id] &&
      state.skillSpecs[sk.id] === previous.skillSpecs[sk.id]
    )
      continue;
    const lvl = Number(state.skills[sk.id] || 0);
    const mapping = FVTT_SKILL_NAMES[sk.id];
    if (!mapping) continue;

    if (typeof mapping === "string") {
      const existing = skillByOrig.get(norm(mapping));
      if (existing) {
        const upd = { _id: existing.id, "system.level": lvl };
        if (
          sk.id === "local_expert_home" &&
          state.skillSpecs.local_expert_home?.trim()
        ) {
          upd["flags.babele.originalName"] = mapping;
          upd.name = `Знание района (${state.skillSpecs.local_expert_home.trim()})`;
        }
        skillUpdates.push(upd);
      } else if (lvl > 0) {
        skillsToCreate.push({
          name: mapping,
          type: "skill",
          system: {
            level: lvl,
            stat: sk.stat.toLowerCase(),
            category: WIZARD_SKILL_CAT_TO_CPR[sk.cat] || "awarenessSkills",
            difficulty: sk.x2 ? "difficult" : "typical",
            basic: Boolean(sk.basic),
          },
        });
      }
    } else if (lvl > 0) {
      const specText = (state.skillSpecs[sk.id] || mapping.defaultSpec).trim();
      const fullName = `${mapping.prefix} (${specText})`;
      const existing = skillByOrig.get(norm(fullName));
      if (existing) {
        skillUpdates.push({ _id: existing.id, "system.level": lvl });
      } else {
        skillsToCreate.push({
          name: fullName
            .replace("Language (", "Язык (")
            .replace("Science (", "Наука (")
            .replace("Martial Arts (", "Боевые искусства (")
            .replace("Play Instrument (", "Игра на инструменте ("),
          flags: { babele: { originalName: fullName } },
          type: "skill",
          system: {
            level: lvl,
            stat: mapping.stat,
            category: mapping.category,
            difficulty: mapping.difficulty,
            skillType: mapping.skillType,
            core: false,
            basic: false,
          },
        });
      }
    }
  }

  // Free Native Language (Level 4)
  const nativeLang = (state.lifepath.nativeLang || "English").trim();
  const nativeSkillName = `Язык (${nativeLang})`;
  const existingNative =
    skillByOrig.get(norm(nativeSkillName)) ??
    skillByOrig.get(norm(`Language (${nativeLang})`));
  if (!previous || previous.lifepath.nativeLang !== nativeLang) {
    if (existingNative) {
      skillUpdates.push({
        _id: existingNative.id,
        "system.level": Math.max(4, Number(existingNative.system?.level || 0)),
      });
    } else {
      skillsToCreate.push({
        name: nativeSkillName,
        type: "skill",
        system: {
          level: 4,
          stat: "int",
          category: "educationSkills",
          difficulty: "typical",
          skillType: "language",
          core: false,
          basic: false,
        },
      });
    }
  }
  if (skillUpdates.length > 0) {
    await actor.updateEmbeddedDocuments("Item", skillUpdates);
  }
  if (skillsToCreate.length > 0) {
    await actor.createEmbeddedDocuments("Item", skillsToCreate);
  }

  // 4. Weapons, Armor, Gear, and Fashion/Clothing
  const itemsToCreate = [];

  for (const [id, qty] of additionalPurchases(
    drv.allWeapons,
    prior?.allWeapons,
  )) {
    if (!qty) continue;
    const item = findCatalogItem("weapons", id);
    if (!item) continue;
    const lookup = FVTT_COMPENDIUM_LOOKUP[id];
    const isGrenadeOrAmmo = id.startsWith("a_") || !item.skill;
    if (isGrenadeOrAmmo) {
      let doc = lookup
        ? await resolveCompendiumItem(lookup.pack, lookup.name, compCache)
        : null;
      if (doc) {
        doc.system = doc.system || {};
        if (doc.type === "ammo") {
          const packSize = Number(doc.system.amount) || 1;
          doc.system.amount = packSize * qty;
          itemsToCreate.push(doc);
        } else if (doc.type === "itemUpgrade") {
          itemsToCreate.push(doc);
          for (let i = 1; i < qty; i += 1) {
            itemsToCreate.push(foundry.utils.duplicate(doc));
          }
        } else {
          if (typeof doc.system.amount === "number") doc.system.amount = qty;
          itemsToCreate.push(doc);
        }
      } else if (id === "a_frag" || id === "a_flash") {
        itemsToCreate.push({
          name: item.name,
          type: "ammo",
          img: `systems/${sysId}/icons/compendium/ammo/grenade_${id === "a_flash" ? "flashbang" : "armorpiercing"}.svg`,
          system: {
            description: { value: `<p>${esc(item.note || "")}</p>` },
            variety: "grenade",
            type: id === "a_flash" ? "flashbang" : "armorPiercing",
            amount: qty,
            price: { market: Number(item.cost) || 100 },
          },
        });
      } else {
        itemsToCreate.push(buildFallbackGearOrAmmo(item, qty));
      }
      continue;
    }
    for (let i = 0; i < qty; i += 1) {
      let doc = lookup
        ? await resolveCompendiumItem(lookup.pack, lookup.name, compCache)
        : null;
      if (doc) {
        doc.system = doc.system || {};
        doc.system.equipped = "equipped";
      } else {
        doc = buildFallbackWeapon(item);
      }
      itemsToCreate.push(doc);
    }
  }

  for (const [id, qty] of additionalPurchases(drv.allArmor, prior?.allArmor)) {
    if (!qty) continue;
    const item = findCatalogItem("armor", id);
    if (!item) continue;
    const lookup = FVTT_COMPENDIUM_LOOKUP[id];
    for (let i = 0; i < qty; i += 1) {
      let doc = lookup
        ? await resolveCompendiumItem(lookup.pack, lookup.name, compCache)
        : null;
      if (doc) {
        doc.system = doc.system || {};
        doc.system.equipped = "equipped";
      } else {
        doc = buildFallbackArmor(item);
      }
      itemsToCreate.push(doc);
    }
  }

  for (const [id, qty] of additionalPurchases(drv.allGear, prior?.allGear)) {
    if (!qty) continue;
    const item = findCatalogItem("gear", id);
    if (!item) continue;
    const lookup = FVTT_COMPENDIUM_LOOKUP[id];
    let doc = lookup
      ? await resolveCompendiumItem(lookup.pack, lookup.name, compCache)
      : null;
    if (doc) {
      doc.system = doc.system || {};
      if (typeof doc.system.amount === "number") doc.system.amount = qty;
      doc.system.equipped = id === "g_deck" ? "equipped" : "carried";
    } else {
      doc = buildFallbackGearOrAmmo(item, qty);
    }
    itemsToCreate.push(doc);
  }

  for (const [id, qty] of additionalPurchases(
    state.cartFashion || {},
    previous?.cartFashion,
  )) {
    if (!qty) continue;
    const item = findCatalogItem("fashion", id);
    if (!item) continue;
    itemsToCreate.push(buildFallbackClothing(item, qty));
  }

  // Paired dermal armor items required by CPR for Subdermal Armor / Skin Weave SP tracking.
  for (const [chromeId, armorName, fallbackSp] of [
    ["ce_subdermal", "Subdermal Armor", 11],
    ["ce_skinweave", "Skin Weave", 7],
  ]) {
    if ((drv.allChrome[chromeId] || 0) > (prior?.allChrome[chromeId] ?? 0)) {
      let dermalDoc = await resolveCompendiumItem(
        "core_armor",
        armorName,
        compCache,
      );
      if (dermalDoc) {
        dermalDoc.system = dermalDoc.system || {};
        dermalDoc.system.equipped = "equipped";
      } else {
        dermalDoc = buildFallbackArmor({
          name: armorName,
          loc: "both",
          sp: fallbackSp,
          pen: 0,
          cost: 0,
          note: armorName,
        });
      }
      itemsToCreate.push(dermalDoc);
    }
  }

  if (itemsToCreate.length > 0) {
    await actor.createEmbeddedDocuments("Item", itemsToCreate);
  }

  // 5. Cyberware creation & safe auto-installation into foundational slots
  const existingNeuroport = (actor.itemTypes?.cyberware ?? []).find(
    (cw) =>
      cw.flags?.[sysId]?.isNeuroport2077 ||
      (/\bneuroport\b|нейропорт/i.test(cw.name || "") &&
        !/cyberdeck\s*port|порт.*кибердек/i.test(cw.name || "")),
  );
  if (!previous && !drv.hasNeuroport && existingNeuroport) {
    await actor.deleteEmbeddedDocuments("Item", [existingNeuroport.id]);
  }

  const foundationalPayloads = [];
  const optionPayloads = [];

  for (const [id, qty] of chromePurchases) {
    if (!qty) continue;
    if (id === "c77_neuroport" && existingNeuroport) continue;
    const item = findCatalogItem("cyberware", id);
    if (!item) continue;
    const lookup = FVTT_COMPENDIUM_LOOKUP[id];
    const original = chromeDocs.get(id);
    for (let i = 0; i < qty * (item.copies ?? 1); i += 1) {
      let doc =
        original?.toObject() ??
        (lookup
          ? await resolveCompendiumItem(lookup.pack, lookup.name, compCache)
          : null);
      if (!doc) doc = buildFallbackCyberware(item);
      delete doc._id;
      if (original) {
        doc.name = original.name;
        doc.flags ??= {};
        doc.flags[sysId] = { ...doc.flags[sysId], wizardChromeId: id };
      }
      if (
        doc.system?.isFoundational ||
        item.direct ||
        (item.type === "borgware" && !item.req)
      )
        foundationalPayloads.push(doc);
      else optionPayloads.push(doc);
    }
  }

  if (foundationalPayloads.length > 0) {
    const createdFound = await actor.createEmbeddedDocuments(
      "Item",
      foundationalPayloads,
    );
    for (const cw of createdFound || []) {
      try {
        if (typeof actor.installItems === "function") {
          await actor.installItems([cw]);
        }
      } catch (err) {
        LOGGER.warn(`Wizard: failed installing foundational ${cw.name}`, err);
      }
    }
  }

  if (optionPayloads.length > 0) {
    const createdOpts = await actor.createEmbeddedDocuments(
      "Item",
      optionPayloads,
    );
    const optionOrder = (cw) =>
      findCatalogItem("cyberware", cw.flags?.[sysId]?.wizardChromeId);
    const ordered = [...(createdOpts ?? [])].sort(
      (a, b) =>
        Number(!!optionOrder(a)?.finger) - Number(!!optionOrder(b)?.finger) ||
        (b.system?.size ?? 0) - (a.system?.size ?? 0),
    );
    for (const cw of ordered) {
      try {
        const target = (actor.itemTypes?.cyberware ?? []).find(
          (host) =>
            host.id !== cw.id &&
            host.system?.isInstalled &&
            (optionOrder(cw)?.finger
              ? optionOrder(host)?.fingerSlots
              : host.system?.isFoundational) &&
            host.system?.installedItems?.allowed !== false &&
            host.system?.type === cw.system?.type &&
            typeof host.availableInstallSlots === "function" &&
            host.availableInstallSlots() >= (cw.system?.size ?? 1),
        );
        if (target && typeof target.installItems === "function") {
          const installed = await target.installItems([cw]);
          if (installed === false)
            ui.notifications.warn("Не удалось установить имплант — " + cw.name);
        } else if (
          cw.system?.type === "cyberArm" &&
          /wolvers|tool\s*hand|subdermal\s*grip/i.test(
            `${cw.flags?.babele?.originalName || ""} ${cw.name || ""}`,
          ) &&
          typeof actor.installItems === "function"
        ) {
          await actor.installItems([cw]);
        } else if (optionOrder(cw)) {
          ui.notifications.warn(
            "Нет подходящего слота. Имплант остался в инвентаре — " + cw.name,
          );
        }
      } catch (err) {
        LOGGER.warn(`Wizard: failed installing option ${cw.name}`, err);
      }
    }
  }

  // 6. Final atomic sync of exact HP, Humanity, Effective EMP, BODY, and Wardrobe 2077 preset
  const aeBodyBonus =
    Number(actor.system?.stats?.body?.value ?? state.stats.BODY) -
    state.stats.BODY;
  const targetBody = aeBodyBonus > 0 ? state.stats.BODY : drv.effBody;
  const wardrobeUpdate = buildActorWardrobeUpdateFromWizard(actor, state);
  const finalActorUpdate = {
    "system.stats.body.value": targetBody,
    "system.stats.emp.max": state.stats.EMP,
    "system.stats.emp.value": drv.effEmp,
    "system.derivedStats.hp.max": drv.hp,
    "system.derivedStats.hp.value": drv.hp,
    "system.derivedStats.humanity.max": drv.maxHum,
    "system.derivedStats.humanity.value": drv.curHum,
  };
  if (previous) {
    for (const key of Object.keys(finalActorUpdate))
      delete finalActorUpdate[key];
    for (const [key, value] of Object.entries(actorUpdate)) {
      if (
        key.startsWith("system.derivedStats.") ||
        key === "system.stats.emp.value"
      )
        finalActorUpdate[key] = value;
    }
  }
  if (
    wardrobeUpdate &&
    (!previous ||
      JSON.stringify(previous.fashionPreset) !==
        JSON.stringify(state.fashionPreset))
  ) {
    finalActorUpdate[`flags.${sysId}.==wardrobe2077`] =
      wardrobeUpdate.wardrobeState;
    finalActorUpdate[`flags.${sysId}.ripperdocBodyVariant`] =
      wardrobeUpdate.bodyGender;
  }
  finalActorUpdate[`flags.${sysId}.creationChoices`] = JSON.stringify({
    ...state,
    step: 0,
    ui: undefined,
  });
  await actor.update(finalActorUpdate);

  if (!previous && typeof actor.updateTrackedArmor === "function") {
    const equippedArmors = (actor.itemTypes?.armor ?? []).filter(
      (a) => a.system?.equipped === "equipped",
    );
    const pickBest = (pred, scoreFn) => {
      let best = null;
      let bestScore = -1;
      for (const a of equippedArmors) {
        if (!pred(a)) continue;
        const sc = Number(scoreFn(a)) || 0;
        if (sc > bestScore) {
          bestScore = sc;
          best = a;
        }
      }
      return best;
    };
    const bestHead = pickBest(
      (a) => a.system?.isHeadLocation,
      (a) => a.system?.headLocation?.sp,
    );
    const bestBody = pickBest(
      (a) => a.system?.isBodyLocation,
      (a) => a.system?.bodyLocation?.sp,
    );
    const bestShield = pickBest(
      (a) => a.system?.isShield,
      (a) => a.system?.shieldHitPoints?.max ?? a.system?.shieldHitPoints?.value,
    );
    for (const [loc, armorDoc] of [
      ["head", bestHead],
      ["body", bestBody],
      ["shield", bestShield],
    ]) {
      if (!armorDoc) continue;
      try {
        await actor.updateTrackedArmor(loc, armorDoc.id);
      } catch (err) {
        LOGGER.warn(`Wizard: updateTrackedArmor(${loc}) skipped`, err);
      }
    }
  }

  return {
    name: finalName,
    hp: previous ? actor.system.derivedStats.hp.value : drv.hp,
    humanity: previous ? actor.system.derivedStats.humanity.value : drv.curHum,
    maxHumanity: previous ? actor.system.derivedStats.humanity.max : drv.maxHum,
    cashLeft: previous ? actor.system.wealth.value : cashLeft,
    fashionPresetName: wardrobeUpdate?.presetName || "",
    fashionPresetSlot: wardrobeUpdate?.slotIdx ?? null,
  };
}
