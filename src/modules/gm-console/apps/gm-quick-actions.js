/**
 * One-click Live GM Quick Actions for Cyberpunk RED / 2077:
 *  1. «⚡ Прохожий на коленке» (Improv Night City NPC card + Token / CRM / Reroll)
 *  2. «💰 Добыча на стол» (Interactive chat loot card with anti-dupe `serialKey` & CPR Ledger)
 *  3. «🎲 Живой запрос проверки» (Real-time party check tracker with server-side `1d10red` anti-cheat)
 */

import {
  CSS_ROOT,
  SYSTEM_ID,
  compareRu,
  esc,
  formatEb,
  partyActors,
  refuse,
} from "../core/util.js";
import { registerChatAction } from "../core/chat-actions.js";
import { asGM, registerGMHandler } from "../core/sockets.js";
import SystemAdapter from "../system-adapter.js";
import { QUICK_NPC_ROLES, resolveQuickNpcRole } from "../cpr-adapter-data.js";

const { DialogV2 } = foundry.applications.api;

/* -------------------------------------------------------------------------- */
/*  1. «⚡ Прохожий на коленке» (Improv Night City NPC in 1 click)            */
/* -------------------------------------------------------------------------- */

export function openQuickNpcPicker() {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    const tiles = QUICK_NPC_ROLES.map(
      (r) => `
      <button type="button" class="gmc-role-tile" data-qrole="${esc(r.key)}">
        <i class="${esc(r.icon)}" aria-hidden="true"></i>
        <span>${esc(r.label)}</span>
      </button>`,
    ).join("");

    const dlg = new DialogV2({
      window: {
        title: "⚡ Прохожий на коленке (Найт-Сити)",
        icon: "fa-solid fa-bolt",
      },
      classes: ["cpr", CSS_ROOT],
      position: { width: 480 },
      content: `<div class="gmc-form">
        <p class="gmc-muted">Один клик — готовый НИП (имя, голос, мотив, секрет и статы) падает шёпотом ведущему в чат.</p>
        <div class="gmc-quick-roles-grid">${tiles}</div>
      </div>`,
      buttons: [{ action: "cancel", label: "Закрыть" }],
      render: (_ev, app) => {
        const root = app.element;
        if (!root || root.dataset.gmcQnpcBound) return;
        root.dataset.gmcQnpcBound = "1";
        root.addEventListener("click", (ev) => {
          const btn = ev.target.closest("[data-qrole]");
          if (!btn) return;
          finish(btn.dataset.qrole);
          app.close();
        });
      },
      close: () => finish(null),
    });
    dlg.render({ force: true });
  });
}

/** Generate an improvised Night City NPC and whisper an interactive GM card. */
export async function quickImprovNpc(roleOrQuery = "", { location = "" } = {}) {
  if (!game.user?.isGM)
    return refuse("Генератор НИП доступен только ведущему.");
  let roleKey =
    typeof roleOrQuery === "string"
      ? resolveQuickNpcRole(roleOrQuery)
      : (roleOrQuery?.key ?? null);
  if (!roleKey) {
    roleKey = await openQuickNpcPicker();
    if (!roleKey) return null;
  }

  const bp = SystemAdapter.generateImprovNpcBlueprint(roleKey, {
    location: location || canvas?.scene?.name || "Найт-Сити",
  });
  const roleObj =
    QUICK_NPC_ROLES.find((r) => r.key === bp.roleKey) ?? QUICK_NPC_ROLES[7];

  const content = `<div class="gmc-card">
    <header class="gmc-card-head">
      <span class="gmc-card-glyph"><i class="${esc(roleObj.icon)}" aria-hidden="true"></i></span>
      <div class="gmc-card-ident">
        <span class="gmc-card-name">${esc(bp.name)}</span>
        <span class="gmc-card-sub">${esc(bp.roleLabel)} · ПЗ ${bp.hpEst} · SP ${bp.spEst} · ${formatEb(bp.coins)}</span>
      </div>
    </header>
    <div class="gmc-card-body">
      <p><strong>Оружие:</strong> ${esc(bp.weaponLabel)} (база ~${bp.baseSkill})</p>
      <p><strong>Внешность:</strong> ${esc(bp.appearance)}</p>
      <p><strong>Голос / манера:</strong> ${esc(bp.voice)}</p>
      <p><strong>Привычка:</strong> ${esc(bp.trait)}</p>
      <p><strong>Мотив:</strong> ${esc(bp.motivation)}</p>
      <p><strong>Секрет:</strong> ${esc(bp.secret)}</p>
      <div class="gmc-card-actions">
        <button type="button" class="gmc-btn primary gmc-gm-only" data-gmc-act="quickNpcSpawn" data-tooltip="Создать mook-актора и поставить токен на сцену">
          <i class="fa-solid fa-chess-pawn"></i> Токен на сцену
        </button>
        <button type="button" class="gmc-btn cyan gmc-gm-only" data-gmc-act="quickNpcSave" data-tooltip="Создать актёра и записать в Реестр НИП (Штаб кампании)">
          <i class="fa-solid fa-address-book"></i> В Реестр НИП
        </button>
        <button type="button" class="gmc-btn gmc-gm-only" data-gmc-act="quickNpcReroll" data-role="${esc(bp.roleKey)}" data-tooltip="Сгенерировать другого прохожего этой роли">
          <i class="fa-solid fa-dice"></i> Ещё
        </button>
      </div>
    </div>
  </div>`;

  const msg = await ChatMessage.create(
    {
      content,
      speaker: { alias: "Прохожий Найт-Сити" },
      flags: {
        [SYSTEM_ID]: { quickNpc: { bp, roleKey: bp.roleKey, createdUuid: "" } },
      },
    },
    { messageMode: "gm" },
  );
  SystemAdapter.playSfx("agent-ping");
  return { bp, message: msg };
}

async function realizeQuickNpc(
  message,
  { spawnOnScene = false, openSheet = false } = {},
) {
  if (!game.user?.isGM) return null;
  const data = message?.flags?.[SYSTEM_ID]?.quickNpc;
  if (!data?.bp) return null;

  if (data.createdUuid) {
    const existing = await fromUuid(data.createdUuid).catch(() => null);
    if (existing) {
      if (spawnOnScene && canvas?.scene) {
        await SystemAdapter.spawnActorTokenAtView(existing);
        ui.notifications?.info(`Токен «${existing.name}» выставлен на сцену.`);
      } else {
        existing.sheet?.render(true);
      }
      return existing;
    }
  }

  const actor = await SystemAdapter.createNpcActor(data.bp, {
    spawnOnScene,
    openSheet,
  });
  if (actor) {
    await message
      .setFlag(SYSTEM_ID, "quickNpc", { ...data, createdUuid: actor.uuid })
      .catch(() => {});
    ui.notifications?.info(
      spawnOnScene
        ? `НИП «${actor.name}» создан и выставлен на сцену.`
        : `НИП «${actor.name}» добавлен в Реестр НИП.`,
    );
  }
  return actor;
}

/* -------------------------------------------------------------------------- */
/*  2. «💰 Добыча на стол» (Interactive Loot Card with anti-dupe serialKey)   */
/* -------------------------------------------------------------------------- */

function renderTableLootHtml(state) {
  const claimed = state.claimedBy ?? {};
  const heroes = state.heroes ?? [];
  const totalShare =
    state.coins > 0 && heroes.length > 0
      ? Math.floor(state.coins / heroes.length)
      : 0;
  const remainder =
    state.coins > 0 && heroes.length > 0
      ? state.coins - totalShare * heroes.length
      : 0;

  const coinBlock =
    state.coins > 0
      ? `<div>
          <p><i class="fa-solid fa-coins"></i> <strong>${formatEb(state.coins)}</strong> · по <strong>${formatEb(totalShare)}</strong> на героя${remainder ? ` (+${remainder} eb ост.)` : ""}</p>
          <div class="gmc-chips">
            ${heroes
              .map((h) => {
                const got = Boolean(claimed[h.id]);
                return `<span class="gmc-tag ${got ? "ok" : ""}">${got ? "✓" : "○"} ${esc(h.name)}</span>`;
              })
              .join("")}
          </div>
          <div class="gmc-card-actions">
            ${
              heroes.some((h) => !claimed[h.id])
                ? `<button type="button" class="gmc-btn primary" data-gmc-act="claimTableLootShare">
                    <i class="fa-solid fa-hand-holding-dollar"></i> Забрать долю (${formatEb(totalShare)})
                  </button>
                  <button type="button" class="gmc-btn gmc-gm-only" data-gmc-act="distributeAllTableLoot">
                    <i class="fa-solid fa-users"></i> Зачислить всем
                  </button>`
                : `<span class="gmc-tag ok"><i class="fa-solid fa-check-double"></i> Все эдди розданы</span>`
            }
          </div>
        </div>`
      : "";

  const itemsBlock = (state.items ?? []).length
    ? `<div class="gmc-form">
        ${state.items
          .map(
            (it, idx) => `
          <div class="gmc-list-row">
            <span>
              <img src="${esc(it.img || "icons/svg/item-bag.svg")}" alt="" style="width:1.25rem;height:1.25rem;vertical-align:middle;margin-right:0.25rem">
              <strong>${esc(it.name)}</strong>${it.qty > 1 ? ` ×${it.qty}` : ""}
            </span>
            ${
              it.claimedByName
                ? `<span class="gmc-tag ok">✓ ${esc(it.claimedByName)}</span>`
                : `<button type="button" class="gmc-mini-btn cyan" data-gmc-act="claimTableLootItem" data-item-idx="${idx}"><i class="fa-solid fa-hand"></i> Забрать</button>`
            }
          </div>`,
          )
          .join("")}
      </div>`
    : "";

  const subParts = [];
  if (heroes.length) subParts.push(`Отряд (${heroes.length})`);
  if (state.coins) subParts.push(formatEb(state.coins));
  if (state.items?.length) subParts.push(`предметов: ${state.items.length}`);

  return `<div class="gmc-card">
    <header class="gmc-card-head">
      <span class="gmc-card-glyph"><i class="fa-solid fa-sack-dollar" aria-hidden="true"></i></span>
      <div class="gmc-card-ident">
        <span class="gmc-card-name">${esc(state.title || "Добыча на столе")}</span>
        <span class="gmc-card-sub">${esc(subParts.join(" · "))}</span>
      </div>
    </header>
    <div class="gmc-card-body">${coinBlock}${itemsBlock}</div>
  </div>`;
}

function normalizeTableLootItem(it) {
  if (!it) return null;
  const rawObj = it.itemData
    ? foundry.utils.deepClone(it.itemData)
    : typeof it.toObject === "function"
      ? it.toObject()
      : it.type && it.system
        ? foundry.utils.deepClone(it)
        : null;
  const qty = Math.max(
    1,
    Math.floor(
      Number(
        it.qty ?? it.amount ?? it.system?.amount ?? rawObj?.system?.amount ?? 1,
      ) || 1,
    ),
  );
  if (rawObj?.system && "amount" in rawObj.system) rawObj.system.amount = qty;
  return {
    name: String(it.name || rawObj?.name || "Предмет"),
    img: it.img || rawObj?.img || "icons/svg/item-bag.svg",
    qty,
    itemData: rawObj,
    claimedById: "",
    claimedByName: "",
  };
}

/** Post an interactive Table Loot card into public chat. */
export async function postTableLootCard({
  title = "Добыча на столе",
  coins = 0,
  items = [],
  heroes = null,
} = {}) {
  if (!game.user?.isGM) {
    return refuse("Выкладывать добычу на стол может только ведущий.");
  }
  const party = (
    Array.isArray(heroes) && heroes.length ? heroes : partyActors()
  ).filter((a) => a?.type === "character");
  const cleanCoins = Math.max(0, Math.floor(Number(coins) || 0));
  const cleanItems = (Array.isArray(items) ? items : [])
    .map(normalizeTableLootItem)
    .filter(Boolean);

  if (!cleanCoins && !cleanItems.length) {
    return refuse("Укажите сумму евробаксов или хотя бы один предмет.");
  }
  if (cleanCoins > 0 && !party.length) {
    return refuse("Нет персонажей партии для дележа евробаксов.");
  }

  const state = {
    title: String(title || "Добыча на столе").trim(),
    coins: cleanCoins,
    currency: "eb",
    heroes: party.map((a) => ({ id: a.id, name: a.name })),
    claimedBy: {},
    items: cleanItems,
  };
  const msg = await ChatMessage.create(
    {
      speaker: { alias: "Добыча отряда" },
      content: renderTableLootHtml(state),
      flags: { [SYSTEM_ID]: { tableLoot: state } },
    },
    { messageMode: "public" },
  );
  SystemAdapter.playSfx("terminal-ok");
  return msg;
}

/** Open the interactive "Drop Loot on the Table" builder dialog. */
export async function openShareLootDialog({
  coins = 0,
  title = "",
  items = [],
} = {}) {
  if (!game.user?.isGM) return refuse("Только для ведущего.");
  const party = partyActors();
  const worldItems = (game.items?.contents ?? [])
    .slice(0, 80)
    .sort((a, b) => compareRu(a.name, b.name));
  const itemOpts =
    `<option value="">— добавить предмет из мира —</option>` +
    worldItems
      .map((i) => `<option value="${esc(i.uuid)}">${esc(i.name)}</option>`)
      .join("");

  const containers = (game.actors?.contents ?? [])
    .filter((a) => a.type === "container")
    .sort((a, b) => compareRu(a.name, b.name));
  const containerOpts =
    `<option value="">— выбрать контейнер / магазин / схрон —</option>` +
    containers
      .map(
        (c) =>
          `<option value="${esc(c.uuid)}">${esc(c.name)} (${c.items.size} предм. · ${formatEb(c.system?.wealth?.value ?? 0)})</option>`,
      )
      .join("");

  const selActor = canvas?.tokens?.controlled?.[0]?.actor ?? null;
  const staged = (Array.isArray(items) ? items : [])
    .map(normalizeTableLootItem)
    .filter(Boolean);

  const res = await DialogV2.wait({
    window: {
      title: "💰 Добыча на стол (Найт-Сити)",
      icon: "fa-solid fa-sack-dollar",
    },
    classes: ["cpr", CSS_ROOT],
    position: { width: 520 },
    content: `<div class="gmc-form">
      <div class="gmc-card-actions">
        <button type="button" class="gmc-btn cyan" data-import-selected>
          <i class="fa-solid fa-skull"></i> С выделенного токена${selActor ? ` (${esc(selActor.name)})` : ""}
        </button>
        <label class="gmc-check-row"><input type="checkbox" name="incChrome"> + хром (Рипердок)</label>
      </div>
      <div class="gmc-form-row">
        <select name="pickContainer">${containerOpts}</select>
        <button type="button" class="gmc-btn" data-import-container><i class="fa-solid fa-box-open"></i> Из контейнера</button>
      </div>
      <div class="gmc-form-row">
        <label>Заголовок
          <input type="text" name="title" value="${esc(title)}" placeholder="Тайник банды / Оплата фиксера">
        </label>
        <label>Евробаксы (eb, всего)
          <input type="number" name="coins" value="${Math.max(0, Number(coins) || 0)}" min="0" step="10">
        </label>
      </div>
      <p class="gmc-muted">Отряд (${party.length} чел.) — по <strong data-per>0</strong> eb каждому.</p>
      <div class="gmc-form-row">
        <select name="pickItem">${itemOpts}</select>
        <button type="button" class="gmc-btn" data-add-item><i class="fa-solid fa-plus"></i> Добавить</button>
      </div>
      <div class="gmc-drop-zone" data-drop-zone>Перетащите сюда любой Item или Actor мышью…</div>
      <div class="gmc-chips" data-staged-list></div>
    </div>`,
    render: (_ev, app) => {
      const root = app.element;
      if (!root || root.dataset.gmcTlootBound) return;
      root.dataset.gmcTlootBound = "1";
      const titleEl = root.querySelector('input[name="title"]');
      const coinsEl = root.querySelector('input[name="coins"]');
      const chromeEl = root.querySelector('input[name="incChrome"]');
      const perEl = root.querySelector("[data-per]");
      const stagedEl = root.querySelector("[data-staged-list]");

      const updatePer = () => {
        const c = Math.max(0, Math.floor(Number(coinsEl?.value) || 0));
        if (perEl)
          perEl.textContent = String(
            party.length ? Math.floor(c / party.length) : 0,
          );
      };
      const renderStaged = () => {
        if (!stagedEl) return;
        stagedEl.innerHTML = staged
          .map(
            (it, idx) =>
              `<span class="gmc-tag cyan">${esc(it.name)}${it.qty > 1 ? ` ×${it.qty}` : ""} <button type="button" class="gmc-mini-btn" data-rm-idx="${idx}">×</button></span>`,
          )
          .join("");
      };
      const importFromActor = async (actor) => {
        if (!actor) return refuse("Выделите токен врага, тела или контейнера.");
        const extracted = await SystemAdapter.extractLootFromActor(actor, {
          includeCyberware: Boolean(chromeEl?.checked),
        });
        if (!extracted || (!extracted.coins && !extracted.items.length)) {
          ui.notifications?.info(`У «${actor.name}» не найдено трофеев.`);
          return null;
        }
        if (titleEl && !titleEl.value.trim()) titleEl.value = extracted.title;
        if (coinsEl && extracted.coins > 0) {
          coinsEl.value = String(
            Math.max(0, Math.floor(Number(coinsEl.value) || 0)) +
              extracted.coins,
          );
          updatePer();
        }
        for (const it of extracted.items) {
          staged.push(normalizeTableLootItem(it));
        }
        renderStaged();
        ui.notifications?.info(
          `Импортировано из «${actor.name}»: ${formatEb(extracted.coins)}, предм.: ${extracted.items.length}.`,
        );
        return extracted;
      };

      coinsEl?.addEventListener("input", updatePer);
      updatePer();
      renderStaged();

      root
        .querySelector("[data-import-selected]")
        ?.addEventListener("click", () => {
          importFromActor(canvas?.tokens?.controlled?.[0]?.actor ?? null);
        });
      root
        .querySelector("[data-import-container]")
        ?.addEventListener("click", async () => {
          const uuid = root.querySelector(
            'select[name="pickContainer"]',
          )?.value;
          if (!uuid) return;
          const doc = await fromUuid(uuid).catch(() => null);
          await importFromActor(doc);
        });
      root
        .querySelector("[data-add-item]")
        ?.addEventListener("click", async () => {
          const uuid = root.querySelector('select[name="pickItem"]')?.value;
          if (!uuid) return;
          const doc = await fromUuid(uuid).catch(() => null);
          if (doc?.documentName === "Item") {
            staged.push(normalizeTableLootItem(doc));
            renderStaged();
          }
        });
      stagedEl?.addEventListener("click", (ev) => {
        const b = ev.target.closest("[data-rm-idx]");
        if (!b) return;
        staged.splice(Number(b.dataset.rmIdx), 1);
        renderStaged();
      });

      const drop = root.querySelector("[data-drop-zone]");
      drop?.addEventListener("dragover", (ev) => {
        ev.preventDefault();
      });
      drop?.addEventListener("drop", async (ev) => {
        ev.preventDefault();
        let raw;
        try {
          raw = JSON.parse(ev.dataTransfer.getData("text/plain"));
        } catch {
          return;
        }
        if (!raw?.uuid) return;
        const doc = await fromUuid(raw.uuid).catch(() => null);
        if (doc?.documentName === "Item") {
          staged.push(normalizeTableLootItem(doc));
          renderStaged();
        } else if (doc?.documentName === "Actor") {
          await importFromActor(doc);
        }
      });
    },
    buttons: [
      {
        action: "post",
        label: "Выложить в чат",
        default: true,
        callback: (_ev, btn) => {
          const f = btn.form.elements;
          return {
            title: String(f.title?.value ?? "").trim() || "Добыча на столе",
            coins: Math.max(0, Math.floor(Number(f.coins?.value) || 0)),
            items: [...staged],
          };
        },
      },
      { action: "cancel", label: "Отмена" },
    ],
    rejectClose: false,
  });
  if (!res || res === "cancel") return null;
  return postTableLootCard(res);
}

/**
 * Serialized GM-side claim handler (`serialKey: messageId`) preventing
 * race-condition item dupes and spoofed player cards.
 */
async function performTableLootClaim(
  { messageId, op, actorId, itemIdx },
  userId,
) {
  const msg = game.messages?.get(messageId);
  const state = foundry.utils.deepClone(msg?.flags?.[SYSTEM_ID]?.tableLoot);
  if (!msg || !state || !msg.author?.isGM) return false;
  const user = game.users?.get(userId);
  if (!user) return false;

  if (op === "distributeAll") {
    if (!user.isGM) return false;
    const share = state.heroes?.length
      ? Math.floor((state.coins || 0) / state.heroes.length)
      : 0;
    if (share <= 0) return false;
    state.claimedBy ??= {};
    for (const h of state.heroes) {
      if (state.claimedBy[h.id]) continue;
      const a = game.actors?.get(h.id);
      if (a)
        await SystemAdapter.grantCurrency(
          a,
          share,
          "eb",
          state.title || "Добыча",
        );
      state.claimedBy[h.id] = true;
    }
    await msg.update({
      content: renderTableLootHtml(state),
      [`flags.${SYSTEM_ID}.tableLoot`]: state,
    });
    return true;
  }

  const actor = game.actors?.get(actorId);
  if (!actor || actor.type !== "character") return false;
  if (!user.isGM && !actor.testUserPermission(user, "OWNER")) return false;

  if (op === "share") {
    state.claimedBy ??= {};
    if (!state.heroes?.some((h) => h.id === actor.id)) return false;
    if (state.claimedBy[actor.id]) return false;
    const share = Math.floor((state.coins || 0) / state.heroes.length);
    if (share > 0) {
      await SystemAdapter.grantCurrency(
        actor,
        share,
        "eb",
        state.title || "Добыча",
      );
    }
    state.claimedBy[actor.id] = true;
    await msg.update({
      content: renderTableLootHtml(state),
      [`flags.${SYSTEM_ID}.tableLoot`]: state,
    });
    return true;
  }

  if (op === "item") {
    const it = state.items?.[Number(itemIdx)];
    if (!it || it.claimedById) return false;
    if (it.itemData) {
      const obj = foundry.utils.deepClone(it.itemData);
      delete obj._id;
      await actor.createEmbeddedDocuments("Item", [obj]);
    } else {
      await actor.createEmbeddedDocuments("Item", [
        {
          name: it.name,
          type: "gear",
          img: it.img,
          system: { amount: it.qty || 1 },
        },
      ]);
    }
    it.claimedById = actor.id;
    it.claimedByName = actor.name;
    await msg.update({
      content: renderTableLootHtml(state),
      [`flags.${SYSTEM_ID}.tableLoot`]: state,
    });
    return true;
  }
  return false;
}

function resolveClaimingHero() {
  const sel = canvas?.tokens?.controlled?.find(
    (tk) => tk.actor?.type === "character" && tk.actor.isOwner,
  )?.actor;
  if (sel) return sel;
  if (
    game.user?.character?.type === "character" &&
    game.user.character.isOwner
  ) {
    return game.user.character;
  }
  return game.actors?.find((a) => a.type === "character" && a.isOwner) ?? null;
}

/* -------------------------------------------------------------------------- */
/*  3. «🎲 Живой запрос проверки» (Live Check Prompt with Server Anti-Cheat)  */
/* -------------------------------------------------------------------------- */

export function renderLivePromptCheckHtml(st) {
  const results = st.results ?? {};
  const heroes = st.heroes ?? [];
  const passed = Object.values(results).filter(
    (r) => r.success === true,
  ).length;
  const rolled = Object.keys(results).length;

  const chipFor = (id, name) => {
    const r = results[id];
    if (!r) return `<span class="gmc-tag">⏳ ${esc(name)}</span>`;
    const cls =
      r.success === true ? "ok" : r.success === false ? "bad" : "cyan";
    const icon = r.success === true ? "✓" : r.success === false ? "✗" : "•";
    return `<span class="gmc-tag ${cls}">${icon} ${esc(name)}: <strong>${r.total}</strong></span>`;
  };

  const extraRolled = Object.entries(results).filter(
    ([id]) => !heroes.some((h) => h.id === id),
  );
  const summary =
    rolled && st.dc !== null && st.dc !== undefined
      ? `<p class="gmc-muted">Прошли: <strong>${passed}</strong> из ${rolled}${heroes.length ? ` (всего ${heroes.length})` : ""}</p>`
      : "";

  return `<div class="gmc-card">
    <header class="gmc-card-head">
      <span class="gmc-card-glyph"><i class="fa-solid fa-bullhorn" aria-hidden="true"></i></span>
      <div class="gmc-card-ident">
        <span class="gmc-card-name">Запрос проверки: ${esc(st.label)}</span>
        <span class="gmc-card-sub">${esc(st.sub)}</span>
      </div>
    </header>
    <div class="gmc-card-body">
      <div class="gmc-chips">
        ${heroes.map((h) => chipFor(h.id, h.name)).join("")}
        ${extraRolled.map(([id, r]) => chipFor(id, r.name)).join("")}
      </div>
      ${summary}
      <div class="gmc-card-actions">
        <button type="button" class="gmc-btn primary" data-gmc-act="gmPromptCheck"
          data-check-key="${esc(st.checkKey)}" data-dc="${st.dc ?? ""}" data-mod="${st.mod ?? 0}"
          data-mod-label="${esc(st.modLabel ?? "")}">
          <i class="fa-solid fa-dice-d20"></i> Бросить ${esc(st.label)}${st.dc !== null && st.dc !== undefined ? ` (&gt; СЛ ${st.dc})` : ""}
        </button>
      </div>
    </div>
  </div>`;
}

/** Post a live check prompt card to public chat. */
export async function postLiveCheckPrompt({
  checkKey = "skill:perception",
  dc = null,
  mod = 0,
  modLabel = "",
  heroes = null,
} = {}) {
  if (!game.user?.isGM) {
    return refuse("Запрашивать проверки у партии может только ведущий.");
  }
  const label = SystemAdapter.getCheckLabel(checkKey);
  const dcNum =
    dc !== null && dc !== "" && Number.isFinite(Number(dc)) ? Number(dc) : null;
  const modNum = Number(mod) || 0;
  const targetHeroes = (
    Array.isArray(heroes) && heroes.length ? heroes : partyActors()
  ).filter((a) => a?.type === "character");

  const subParts = [];
  if (dcNum !== null) subParts.push(`СЛ ${dcNum} (нужно > ${dcNum})`);
  else subParts.push("Открытая проверка");
  if (modNum) {
    subParts.push(
      `Поправка ${modNum > 0 ? `+${modNum}` : modNum}${modLabel ? ` (${modLabel})` : ""}`,
    );
  }

  const st = {
    checkKey,
    dc: dcNum,
    mod: modNum,
    modLabel: String(modLabel || ""),
    label,
    sub: subParts.join(" · "),
    heroes: targetHeroes.map((a) => ({ id: a.id, name: a.name })),
    results: {},
  };

  return ChatMessage.create(
    {
      speaker: { alias: "Экран ведущего" },
      content: renderLivePromptCheckHtml(st),
      flags: { [SYSTEM_ID]: { gmPromptCheck: st } },
    },
    { messageMode: "public" },
  );
}

/**
 * Record a player's roll on the live prompt card on `activeGM` (never trusts
 * player-submitted `total` — verifies genuine `ChatMessage.rolls`).
 */
export async function recordPromptCheckResult(
  { messageId, actorId, total, success } = {},
  userId = game.user?.id,
) {
  const msg = game.messages?.get(messageId);
  const st = foundry.utils.deepClone(msg?.flags?.[SYSTEM_ID]?.gmPromptCheck);
  if (!msg || !st || !actorId || !msg.author?.isGM) return false;
  const user = game.users?.get(userId);
  const actor = game.actors?.get(actorId);
  if (!user || !actor) return false;
  if (!user.isGM && !actor.testUserPermission?.(user, "OWNER")) return false;

  let finalTotal = Number(total) || 0;
  let finalSuccess = success ?? null;

  if (!user.isGM) {
    const verified = await SystemAdapter.verifyCheckMessage(user.id, {
      actor,
      checkKey: st.checkKey,
      dc: st.dc,
      mod: st.mod ?? 0,
      minTimestamp: (msg.timestamp || Date.now()) - 5000,
    });
    if (!verified) return false;
    finalTotal = verified.total;
    finalSuccess = verified.success;
  }

  st.results ??= {};
  st.results[actor.id] = {
    name: actor.name,
    total: finalTotal,
    success: finalSuccess,
  };
  await msg.update({
    content: renderLivePromptCheckHtml(st),
    [`flags.${SYSTEM_ID}.gmPromptCheck`]: st,
  });
  return true;
}

/** Player click handler for the live check prompt card button. */
export async function handleGmPromptCheck(message, button) {
  const st = message?.flags?.[SYSTEM_ID]?.gmPromptCheck;
  const checkKey =
    st?.checkKey || button?.dataset?.checkKey || "skill:perception";
  const dcRaw = st?.dc ?? button?.dataset?.dc;
  const dc =
    dcRaw !== null && dcRaw !== undefined && dcRaw !== ""
      ? Number(dcRaw)
      : null;
  const mod = Number(st?.mod ?? button?.dataset?.mod ?? 0) || 0;
  const modLabel = st?.modLabel || button?.dataset?.modLabel || "";

  let actor = resolveClaimingHero();
  if (!actor) {
    const owned = (game.actors?.contents ?? []).filter(
      (a) => a.type === "character" && a.isOwner,
    );
    if (owned.length === 1) {
      [actor] = owned;
    } else if (owned.length > 1) {
      const opts = owned
        .map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`)
        .join("");
      const id = await DialogV2.wait({
        window: { title: "Выберите персонажа" },
        classes: ["cpr", CSS_ROOT],
        content: `<div class="gmc-form"><label>Персонаж <select name="a">${opts}</select></label></div>`,
        buttons: [
          {
            action: "ok",
            label: "Бросить",
            default: true,
            callback: (_ev, btn) => btn.form.elements.a?.value ?? null,
          },
        ],
        rejectClose: false,
      });
      actor = id ? game.actors?.get(id) : null;
    }
  }
  if (!actor) return refuse("Выделите токен своего персонажа.");

  const res = await SystemAdapter.rollCheck(actor, checkKey, {
    dc,
    mod,
    modLabel,
    skipDialog: false,
    toChat: true,
    subtitle: "Запрос ведущего",
  });
  if (!res) return null;

  await asGM("recordPromptCheck", {
    messageId: message.id,
    actorId: actor.id,
    total: res.total,
    success: res.success,
  });
  return res;
}

/** Quick check prompt dialog callable from Ctrl+K, GM Screen, or API. */
export async function openQuickCheckPrompt({
  checkKey = "skill:perception",
  dc = 15,
} = {}) {
  if (!game.user?.isGM) return refuse("Только для ведущего.");
  const cat = SystemAdapter.getCheckCatalog();
  const skillOpts = cat.skills
    .map(
      (s) =>
        `<option value="${esc(s.key)}"${s.key === checkKey ? " selected" : ""}>${esc(s.label)} (${esc(s.groupAbbr)})</option>`,
    )
    .join("");
  const statOpts = cat.stats
    .map(
      (s) =>
        `<option value="${esc(s.key)}"${s.key === checkKey ? " selected" : ""}>${esc(s.label)} (${esc(s.abbr)})</option>`,
    )
    .join("");
  const specOpts = cat.specials
    .map(
      (s) =>
        `<option value="${esc(s.key)}"${s.key === checkKey ? " selected" : ""}>${esc(s.label)}</option>`,
    )
    .join("");

  const res = await DialogV2.wait({
    window: {
      title: "Запросить проверку у партии",
      icon: "fa-solid fa-bullhorn",
    },
    classes: ["cpr", CSS_ROOT],
    position: { width: 430 },
    content: `<div class="gmc-form">
      <label>Навык / Характеристика / Проверка
        <select name="checkKey">
          <optgroup label="Навыки CPR">${skillOpts}</optgroup>
          <optgroup label="Характеристики">${statOpts}</optgroup>
          <optgroup label="Особые проверки">${specOpts}</optgroup>
        </select>
      </label>
      <div class="gmc-form-row">
        <label>Сложность (СЛ / DV)
          <input type="number" name="dc" value="${dc ?? ""}" min="1" step="1">
        </label>
        <label>Поправка к броску (±)
          <input type="number" name="mod" value="0" step="1">
        </label>
      </div>
    </div>`,
    buttons: [
      {
        action: "send",
        label: "Отправить партии",
        default: true,
        callback: (_e, btn) => {
          const f = btn.form.elements;
          return {
            checkKey: f.checkKey?.value || "skill:perception",
            dc: f.dc?.value === "" ? null : Number(f.dc?.value),
            mod: Number(f.mod?.value) || 0,
          };
        },
      },
      { action: "cancel", label: "Отмена" },
    ],
    rejectClose: false,
  });
  if (!res || res === "cancel") return null;
  return postLiveCheckPrompt(res);
}

/* -------------------------------------------------------------------------- */
/*  Register GM handlers & Chat Actions                                       */
/* -------------------------------------------------------------------------- */

let handlersRegistered = false;
export function registerGmQuickActions() {
  if (handlersRegistered) return;
  handlersRegistered = true;

  registerGMHandler(
    "tableLootClaim",
    (payload, userId) =>
      performTableLootClaim(payload, userId ?? game.user?.id),
    { serialKey: ({ messageId } = {}) => messageId || null },
  );
  registerGMHandler(
    "recordPromptCheck",
    (payload, userId) =>
      recordPromptCheckResult(payload, userId ?? game.user?.id),
    { serialKey: ({ messageId } = {}) => messageId || null },
  );

  registerChatAction("gmPromptCheck", handleGmPromptCheck);
  registerChatAction("quickNpcSpawn", (msg) =>
    realizeQuickNpc(msg, { spawnOnScene: true, openSheet: false }),
  );
  registerChatAction("quickNpcSave", (msg) =>
    realizeQuickNpc(msg, { spawnOnScene: false, openSheet: true }),
  );
  registerChatAction("quickNpcReroll", (_msg, btn) =>
    quickImprovNpc(btn?.dataset?.role || "ganger"),
  );

  registerChatAction("claimTableLootShare", async (msg) => {
    const hero = resolveClaimingHero();
    if (!hero) return refuse("Выделите токен своего персонажа.");
    const ok = await asGM("tableLootClaim", {
      messageId: msg.id,
      op: "share",
      actorId: hero.id,
    });
    if (ok) {
      SystemAdapter.playSfx("terminal-ok");
      ui.notifications?.info(`${hero.name} забрал свою долю евробаксов.`);
    } else {
      ui.notifications?.info("Доля уже забрана или недоступна.");
    }
    return ok;
  });

  registerChatAction("claimTableLootItem", async (msg, btn) => {
    const hero = resolveClaimingHero();
    if (!hero) return refuse("Выделите токен своего персонажа.");
    const idx = Number(btn?.dataset?.itemIdx);
    const ok = await asGM("tableLootClaim", {
      messageId: msg.id,
      op: "item",
      actorId: hero.id,
      itemIdx: idx,
    });
    if (ok) {
      SystemAdapter.playSfx("terminal-ok");
      ui.notifications?.info(`${hero.name} забрал предмет со стола.`);
    }
    return ok;
  });

  registerChatAction("distributeAllTableLoot", async (msg) => {
    if (!game.user?.isGM) return false;
    const ok = await asGM("tableLootClaim", {
      messageId: msg.id,
      op: "distributeAll",
    });
    if (ok) {
      SystemAdapter.playSfx("terminal-ok");
      ui.notifications?.info("Евробаксы зачислены всем оставшимся героям.");
    }
    return ok;
  });
}

registerGmQuickActions();
