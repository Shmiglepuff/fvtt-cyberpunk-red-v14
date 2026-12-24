/**
 * GM Procedural Generators for Cyberpunk RED / 2077 (4 Tabs):
 *  1. Loot Forge — draws real items from CPR Core/2077/Black Chrome compendiums by price tier -> Table Loot or Container Actor
 *  2. Mook Scaler — scales a world mook/character into Rookie / Standard / Hardened / Cyberpsycho clone
 *  3. Gig / Contract Generator — Fixer, District, Target, Twist, Payout (eb + IP) -> Whisper / Chat / Campaign Hub
 *  4. NET Architecture Generator — multi-floor NET Architecture (3-12 floors, Passwords, Nodes, Black ICE)
 */

import {
  CSS_ROOT,
  SYSTEM_ID,
  TEMPLATE_BASE,
  compareRu,
  esc,
  formatEb,
  refuse,
} from "../core/util.js";
import { postSimpleCard } from "../core/cards.js";
import SystemAdapter from "../system-adapter.js";
import { postTableLootCard } from "./gm-quick-actions.js";
import { readCampaignHub, saveCampaignHub } from "./campaign-hub.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export const GM_GEN_APP_ID = `${SYSTEM_ID}-gm-generators`;

const LOOT_PACK_IDS = Object.freeze([
  `${SYSTEM_ID}.core_weapons`,
  `${SYSTEM_ID}.core_armor`,
  `${SYSTEM_ID}.core_gear`,
  `${SYSTEM_ID}.core_drugs`,
  `${SYSTEM_ID}.core_ammo`,
  `${SYSTEM_ID}.black-chrome_weapons`,
  `${SYSTEM_ID}.black-chrome_gear`,
  `${SYSTEM_ID}.black-chrome_armor`,
  `${SYSTEM_ID}.cp2077_weapons`,
  `${SYSTEM_ID}.cp2077_gear`,
  `${SYSTEM_ID}.dlc_weapons`,
  `${SYSTEM_ID}.dlc_armor`,
  `${SYSTEM_ID}.dlc_gear`,
  `${SYSTEM_ID}.dlc_consumables`,
]);

const GIG_FIXERS = [
  "Вакако Окада (Джапантаун)",
  "Реджина Джонс (Уотсон)",
  "Дакота Смит (Пустоши)",
  "Эль Капитан (Санто-Доминго)",
  "Падре Ибарра (Хейвуд)",
  "Дино Динович (Центр города)",
  "Мистер Хэндс (Пасифика / Догтаун)",
  "Анонимный корпорат из Arasaka Counter-Intel",
];

const GIG_OBJECTIVES = [
  "Выкрасть зашифрованную биощепку из защищённого сервера",
  "Вытащить заложника-нетраннера из логова банды до допроса",
  "Саботировать поставку прототипа киберимплантов в доках",
  "Подменить конвойный груз, не поднимая тревогу NCPD",
  "Устранить или захватить живьём корпо-перебежчика на сделке",
  "Взломать локальную NET-архитектуру и стереть записи камер",
  "Добыть чёрный ящик сбитого АВИ Trauma Team",
];

const GIG_TWISTS = [
  "Цель добровольно скрывается от заказчика и предлагает двойную цену за эвакуацию.",
  "На объекте уже работает конкурирующая команда наёмников.",
  "Сделка — ловушка: здание окружает автономный дрон-перехватчик.",
  "Щепка заражена вирусом Чёрного Заслона (потеря Человечности при подключении).",
  "Заказчик не сказал, что объект охраняет Закалённый (Hardened) босс.",
  "Через 3 минуты после входа прилетает патруль NCPD / Корпо-охрана.",
];

const NET_ICE_BY_TIER = Object.freeze({
  basic: ["Wisp", "Imp", "Hellhound", "Skunk"],
  standard: ["Asp", "Hellhound", "Killer", "Sabertooth", "Raven"],
  uncommon: ["Giant", "Liche", "Scorpion", "Kraken", "Dragon"],
  advanced: ["Dragon", "Kraken", "Liche", "Hellhound ×2", "Demon (Imp/Efreet)"],
});

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export class GmGeneratorsApp extends HandlebarsApplicationMixin(ApplicationV2) {
  activeTab = "loot";

  lootTier = 500;

  lootCount = 4;

  lootResult = null;

  scalerActorId = "";

  scalerTier = "hardened";

  gigResult = null;

  netFloors = 6;

  netDiff = "standard";

  netResult = null;

  static DEFAULT_OPTIONS = {
    id: GM_GEN_APP_ID,
    classes: ["cpr", CSS_ROOT],
    window: {
      title: "Генераторы ведущего — Найт-Сити",
      icon: "fa-solid fa-dice",
      resizable: true,
    },
    position: { width: 720, height: 580 },
    actions: {
      switchTab: GmGeneratorsApp.#onSwitchTab,
      rollLoot: GmGeneratorsApp.#onRollLoot,
      postLootTable: GmGeneratorsApp.#onPostLootTable,
      createLootContainer: GmGeneratorsApp.#onCreateLootContainer,
      scaleMook: GmGeneratorsApp.#onScaleMook,
      rollGig: GmGeneratorsApp.#onRollGig,
      sendGigWhisper: GmGeneratorsApp.#onSendGigWhisper,
      addGigBeat: GmGeneratorsApp.#onAddGigBeat,
      rollNet: GmGeneratorsApp.#onRollNet,
      sendNetWhisper: GmGeneratorsApp.#onSendNetWhisper,
      copyNetSceneNotes: GmGeneratorsApp.#onCopyNetSceneNotes,
    },
  };

  static PARTS = {
    main: {
      template: `${TEMPLATE_BASE}/apps/gm-console/gm-generators.hbs`,
      scrollable: [".gmc-scroll"],
    },
  };

  static open(tab = null) {
    if (!game.user?.isGM) return refuse("Генераторы ГМ — только для ведущего.");
    const existing = foundry.applications.instances?.get(GM_GEN_APP_ID);
    if (existing) {
      if (tab) existing.activeTab = tab;
      existing.render({ force: true });
      existing.bringToFront();
      return existing;
    }
    const app = new this();
    if (tab) app.activeTab = tab;
    app.render({ force: true });
    return app;
  }

  async _prepareContext() {
    const mooks = (game.actors?.contents ?? [])
      .filter(
        (a) =>
          a.type === "mook" || (a.type === "character" && !a.hasPlayerOwner),
      )
      .sort((a, b) => compareRu(a.name, b.name))
      .map((a) => ({
        id: a.id,
        name: a.name,
        selected: a.id === this.scalerActorId,
      }));
    if (!this.scalerActorId && mooks.length) {
      this.scalerActorId = mooks[0].id;
      mooks[0].selected = true;
    }

    return {
      isLoot: this.activeTab === "loot",
      isScaler: this.activeTab === "scaler",
      isGig: this.activeTab === "gig",
      isNet: this.activeTab === "net",
      lootTier: this.lootTier,
      lootCount: this.lootCount,
      lootResult: this.lootResult,
      mooks,
      scalerTier: this.scalerTier,
      gigResult: this.gigResult,
      netFloors: this.netFloors,
      netDiff: this.netDiff,
      netResult: this.netResult,
    };
  }

  _onRender() {
    const root = this.element;
    if (!root) return;
    const bindVal = (sel, cb) => {
      const el = root.querySelector(sel);
      if (el && !el.dataset.gmcBound) {
        el.dataset.gmcBound = "1";
        el.addEventListener("change", () => cb(el.value));
      }
    };
    bindVal('[data-gen="lootTier"]', (v) => {
      this.lootTier = Number(v) || 500;
    });
    bindVal('[data-gen="lootCount"]', (v) => {
      this.lootCount = Math.clamp(Number(v) || 4, 1, 12);
    });
    bindVal('[data-gen="scalerActor"]', (v) => {
      this.scalerActorId = v;
    });
    bindVal('[data-gen="scalerTier"]', (v) => {
      this.scalerTier = v;
    });
    bindVal('[data-gen="netFloors"]', (v) => {
      this.netFloors = Math.clamp(Number(v) || 6, 3, 12);
    });
    bindVal('[data-gen="netDiff"]', (v) => {
      this.netDiff = v;
    });
  }

  static #onSwitchTab(_ev, target) {
    const tab = target.dataset.tab;
    if (!tab || tab === this.activeTab) return;
    this.activeTab = tab;
    this.render();
  }

  static async #onRollLoot() {
    const maxPrice = Number(this.lootTier) || 500;
    const count = Math.clamp(Number(this.lootCount) || 4, 1, 12);
    const pool = [];

    for (const pid of LOOT_PACK_IDS) {
      const pack = game.packs?.get(pid);
      if (!pack) continue;
      const idx = await pack.getIndex({
        fields: ["system.price.market", "type"],
      });
      for (const e of idx) {
        const price = Number(e.system?.price?.market) || 0;
        if (price > 0 && price <= maxPrice) {
          pool.push({ pack, id: e._id, name: e.name, price });
        }
      }
    }

    if (!pool.length) {
      return refuse("Не найдено предметов в компендиумах CPR для этого тира.");
    }

    const picked = [];
    for (let i = 0; i < count; i += 1) {
      const choice = pick(pool);
      const doc = await choice.pack.getDocument(choice.id);
      if (!doc) continue;
      const obj = doc.toObject();
      delete obj._id;
      if (obj.system?.equipped) obj.system.equipped = "owned";
      picked.push({
        name: doc.name,
        img: doc.img || "icons/svg/item-bag.svg",
        qty: 1,
        price: Number(doc.system?.price?.market) || 0,
        priceText: formatEb(doc.system?.price?.market ?? 0),
        itemData: obj,
      });
    }

    const coins =
      Math.round((maxPrice * (0.3 + Math.random() * 0.9)) / 10) * 10;
    this.lootResult = {
      title: `Схрон Найт-Сити (до ${formatEb(maxPrice)})`,
      coins,
      coinsText: formatEb(coins),
      items: picked,
    };
    this.render();
    return this.lootResult;
  }

  static async #onPostLootTable() {
    if (!this.lootResult) return;
    await postTableLootCard({
      title: this.lootResult.title,
      coins: this.lootResult.coins,
      items: this.lootResult.items,
    });
  }

  static async #onCreateLootContainer() {
    if (!this.lootResult) return;
    const container = await Actor.create({
      name: this.lootResult.title,
      type: "container",
      system: {
        wealth: { value: this.lootResult.coins },
      },
      flags: {
        [SYSTEM_ID]: {
          "container-type": "loot",
        },
      },
    });
    if (container && this.lootResult.items.length) {
      await container.createEmbeddedDocuments(
        "Item",
        this.lootResult.items.map((it) => it.itemData),
      );
      await SystemAdapter.spawnActorTokenAtView(container);
      container.sheet?.render(true);
      ui.notifications?.info(`Создан контейнер «${container.name}» на сцене.`);
    }
  }

  static async #onScaleMook() {
    const src = game.actors?.get(this.scalerActorId);
    if (!src) return refuse("Выберите исходного моба из списка.");

    const presets = {
      rookie: {
        suffix: "Новичок",
        statDelta: -1,
        hpMult: 0.75,
        hardened: false,
      },
      standard: { suffix: "Боец", statDelta: 0, hpMult: 1, hardened: false },
      hardened: {
        suffix: "Закалённый",
        statDelta: 1,
        hpMult: 1.25,
        hardened: true,
      },
      boss: { suffix: "Киберпсих", statDelta: 2, hpMult: 1.6, hardened: true },
    };
    const cfg = presets[this.scalerTier] ?? presets.hardened;
    const data = src.toObject();
    delete data._id;
    data.name = `${src.name} (${cfg.suffix})`;

    for (const stKey of [
      "int",
      "ref",
      "dex",
      "tech",
      "cool",
      "will",
      "move",
      "body",
    ]) {
      const cur = Number(data.system?.stats?.[stKey]?.value) || 5;
      if (data.system?.stats?.[stKey]) {
        data.system.stats[stKey].value = Math.clamp(cur + cfg.statDelta, 2, 10);
      }
    }
    const baseHp = Number(data.system?.derivedStats?.hp?.max) || 30;
    const newHp = Math.max(15, Math.round((baseHp * cfg.hpMult) / 5) * 5);
    if (data.system?.derivedStats?.hp) {
      data.system.derivedStats.hp.max = newHp;
      data.system.derivedStats.hp.value = newHp;
      data.system.derivedStats.seriouslyWounded = Math.ceil(newHp / 2);
    }

    const created = await Actor.create(data, { cprSkipWizard: true });
    if (created) {
      if (canvas?.scene) await SystemAdapter.spawnActorTokenAtView(created);
      created.sheet?.render(true);
      ui.notifications?.info(`Создан «${created.name}» (ПЗ ${newHp}).`);
    }
    return created;
  }

  static #onRollGig() {
    const tiers = [
      { label: "Уличный (500 eb)", eb: 500, ip: 40 },
      { label: "Профессиональный (1 000 eb)", eb: 1000, ip: 60 },
      { label: "Опасный (2 000 eb)", eb: 2000, ip: 80 },
      { label: "Корпо-заказ (5 000 eb)", eb: 5000, ip: 100 },
    ];
    const t = pick(tiers);
    this.gigResult = {
      fixer: pick(GIG_FIXERS),
      objective: pick(GIG_OBJECTIVES),
      twist: pick(GIG_TWISTS),
      payout: `${formatEb(t.eb)} каждому · +${t.ip} IP (${t.label})`,
    };
    this.render();
  }

  static async #onSendGigWhisper() {
    if (!this.gigResult) return;
    const g = this.gigResult;
    await postSimpleCard(
      null,
      "Сгенерированный гиг (Контракт)",
      `<p><strong>Заказчик:</strong> ${esc(g.fixer)}</p>
       <p><strong>Цель:</strong> ${esc(g.objective)}</p>
       <p><strong>Поворот:</strong> ${esc(g.twist)}</p>
       <p><strong>Оплата:</strong> ${esc(g.payout)}</p>`,
      { whisperGm: true, icon: "fa-solid fa-briefcase" },
    );
  }

  static async #onAddGigBeat() {
    if (!this.gigResult) return;
    const hub = readCampaignHub();
    hub.beats = [
      ...(hub.beats ?? []),
      {
        id: foundry.utils.randomID(8),
        done: false,
        title: `Гиг от ${this.gigResult.fixer}`,
        note: `${this.gigResult.objective} | Поворот: ${this.gigResult.twist} (${this.gigResult.payout})`,
      },
    ];
    await saveCampaignHub(hub);
    ui.notifications?.info("Гиг добавлен в План сессии Пульта кампании.");
  }

  static #onRollNet() {
    const count = Math.clamp(Number(this.netFloors) || 6, 3, 12);
    const dvByDiff = { basic: 6, standard: 8, uncommon: 10, advanced: 12 };
    const dv = dvByDiff[this.netDiff] ?? 8;
    const icePool = NET_ICE_BY_TIER[this.netDiff] ?? NET_ICE_BY_TIER.standard;
    const floors = [];

    for (let i = 1; i <= count; i += 1) {
      let type;
      if (i === 1) {
        type = `Лобби · Пароль (DV ${dv}) или лёгкий Лёд (${pick(icePool)})`;
      } else if (i === count) {
        type = `Ядро · Узел управления (DV ${dv + 2}) + Секретный файл (DV ${dv})`;
      } else {
        const r = Math.random();
        if (r < 0.45) type = `Black ICE: ${pick(icePool)}`;
        else if (r < 0.7) type = `Пароль (DV ${dv})`;
        else if (r < 0.88) type = `Файл данных (DV ${dv})`;
        else type = `Узел управления камерами / турелями (DV ${dv})`;
      }
      floors.push({ floor: i, desc: type });
    }

    this.netResult = {
      diff: this.netDiff,
      dv,
      floors,
    };
    this.render();
  }

  static async #onSendNetWhisper() {
    if (!this.netResult) return;
    const list = this.netResult.floors
      .map((f) => `<li><strong>Этаж ${f.floor}:</strong> ${esc(f.desc)}</li>`)
      .join("");
    await postSimpleCard(
      null,
      `NET-Архитектура (${this.netResult.floors.length} эт. · DV ${this.netResult.dv})`,
      `<ol>${list}</ol>`,
      { whisperGm: true, icon: "fa-solid fa-network-wired" },
    );
  }

  static async #onCopyNetSceneNotes() {
    if (!this.netResult || !canvas?.scene) {
      return refuse("Нужна активная сцена и сгенерированная NET-архитектура.");
    }
    const text =
      `NET-Архитектура (${this.netResult.floors.length} эт., DV ${this.netResult.dv}):\n` +
      this.netResult.floors.map((f) => `  ${f.floor}. ${f.desc}`).join("\n");
    const prev = String(
      canvas.scene.getFlag(SYSTEM_ID, "sceneNotes") ?? "",
    ).trim();
    await canvas.scene.setFlag(
      SYSTEM_ID,
      "sceneNotes",
      prev ? `${prev}\n\n${text}` : text,
    );
    ui.notifications?.info("NET-Архитектура добавлена в заметки сцены.");
    return true;
  }
}

export default GmGeneratorsApp;
