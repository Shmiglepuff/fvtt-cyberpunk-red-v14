import { matchesChrome } from "./wizard-cyberware.js";
import { WARDROBE_COLOR_PRESETS } from "../../actor/sheet/blocks/character/character-wardrobe-data.js";
import {
  CATALOG,
  HOUSING_LIST,
  LIFEPATH,
  LIFESTYLE_LIST,
  QUICKHACKS_2077,
  ROLES,
  ROLE_ICONS,
  ROLE_LIFEPATHS,
  ROLE_SKILL_TEMPLATES,
  ROLE_STAT_TABLES,
  SKILLS,
  SKILL_CATEGORIES,
  SKILL_MAP,
  STAT_KEYS,
  STAT_META,
  STEPS,
} from "./character-wizard-data.js";
import {
  esc,
  findCatalogItem,
  fmtEb,
  getEffStat,
  getRoleObj,
} from "./character-wizard-engine.js";
import {
  createDefaultFashionPresetState,
  hasChosenWizardClothing,
  resolveWizardFashionToWardrobe,
  suggestFashionPresetName,
} from "./character-wizard-presets.js";

/**
 * Pure HTML renderers for all 8 steps and the persistent Night City HUD shell
 * inside Foundry VTT v14 `CPRCharacterWizard`.
 */

function imgUrl(file) {
  const sysId = game?.system?.id || "cyberpunk-red-core";
  return `systems/${sysId}/images/wizard/${file}`;
}

function renderStatSegments(val) {
  let html = '<div class="cpr-cw-seg-row" aria-hidden="true">';
  for (let i = 1; i <= 8; i += 1) {
    const cls =
      i <= val
        ? val === 8
          ? "cpr-cw-seg is-peak"
          : "cpr-cw-seg is-on"
        : "cpr-cw-seg";
    html += `<span class="${cls}"></span>`;
  }
  return `${html}</div>`;
}

function renderHumSegments(state, drv, showNums = false) {
  const maxBlocks = Math.ceil(drv.maxHum / 10);
  const curBlocks = Math.max(0, drv.effEmp);
  const totalStart = Math.max(1, Math.min(10, state.stats.EMP));
  let out = "";
  for (let i = 1; i <= 10; i += 1) {
    let cls = "cpr-cw-hum-cell";
    if (i > totalStart) cls += " is-empty";
    else if (i > maxBlocks) cls += " is-locked";
    else if (i <= curBlocks) {
      cls += i <= 2 ? " is-danger" : i <= 3 ? " is-warn" : " is-ok";
    }
    out += `<span class="${cls}">${showNums ? i : ""}</span>`;
  }
  return out;
}

function renderSlotPips(label, used, max) {
  const count = Math.max(max, used);
  let pips = "";
  if (count === 0) {
    pips = "<span>—</span>";
  } else {
    for (let i = 1; i <= count; i += 1) {
      const cls =
        i <= used
          ? i > max
            ? "cpr-cw-pip is-over"
            : "cpr-cw-pip is-on"
          : "cpr-cw-pip";
      pips += `<span class="${cls}"></span>`;
    }
  }
  return `
    <span class="cpr-cw-pip-box">
      <span>${esc(label)}</span>
      <span aria-hidden="true">${pips}</span>
      <strong>${used}/${max}</strong>
    </span>
  `;
}

function weaponBadge(cls) {
  if (!cls) return "";
  if (cls.includes("Силовое")) {
    return `<span class="cpr-cw-badge is-gold">⚡ ${esc(cls)}</span>`;
  }
  if (cls.includes("Умное")) {
    return `<span class="cpr-cw-badge is-cyan">◎ ${esc(cls)}</span>`;
  }
  return `<span class="cpr-cw-badge">${esc(cls)}</span>`;
}

// Each 5 × 2 atlas tile has its own vertical crop for the short role cards.
const PORTRAITS = {
  solo: { tile: 0, align: 40 },
  netrunner: { tile: 1, align: 50 },
  tech: { tile: 2, align: 45 },
  medtech: { tile: 3, align: 43 },
  rockerboy: { tile: 4, align: 47 },
  media: { tile: 5, align: 44 },
  lawman: { tile: 6, align: 46 },
  exec: { tile: 7, align: 40 },
  fixer: { tile: 8, align: 44 },
  nomad: { tile: 9, align: 42 },
};

export function rolePortrait(role) {
  const { tile, align } = PORTRAITS[role] ?? PORTRAITS.solo;
  return `<span aria-hidden="true" class="cpr-cw-portrait" style="--cw-align:${align}%;background-image:url('${imgUrl("role-atlas.png")}?v=3');background-position:${(tile % 5) * 25}% ${Math.floor(tile / 5) * 100}%"></span>`;
}

const STEP_LABELS = {
  setup: "Роль",
  lifepath: "История",
  stats: "Параметры",
  skills: "Навыки",
  gear: "Снаряжение",
  chrome: "Импланты",
  life: "Быт",
  sheet: "Итог",
};

function renderStepSetup(state) {
  const role = getRoleObj(state.role);
  const methods = [
    {
      id: "complete",
      title: "Полный пакет",
      icon: "sliders",
      hint: "Свободный выбор",
      desc: "Распределите очки вручную и выберите покупки.",
    },
    {
      id: "edgerunner",
      title: "Эджраннер",
      icon: "dice-d10",
      hint: "Броски по таблице роли",
      desc: "Бросьте 1d10 для каждой характеристики и распределите очки между 20 навыками роли. Вы получите стартовый комплект и деньги.",
    },
    {
      id: "streetrat",
      title: "Уличная крыса",
      icon: "bolt",
      hint: "Готовый шаблон",
      desc: "Один бросок 1d10 определяет все характеристики. Навыки и снаряжение зависят от роли. Сумму на старте можно изменить.",
    },
  ];
  return `
    <section class="cpr-cw-panel cpr-cw-setup" aria-label="Создание персонажа">
      <div class="cpr-cw-grid-2 cpr-cw-identity">
        <div class="cpr-cw-field">
          <label for="cw-name">Имя или псевдоним</label>
          <input id="cw-name" type="text" class="cpr-cw-input" value="${esc(state.name)}" placeholder="Например, Шрам" />
        </div>
        <div class="cpr-cw-field">
          <label for="cw-notes">Концепция <small>необязательно</small></label>
          <input id="cw-notes" type="text" class="cpr-cw-input" value="${esc(state.notes)}" placeholder="Бывший техник «Арасаки» из Кабуки" />
        </div>
      </div>
      <div role="radiogroup" aria-labelledby="cw-role-title">
        <div class="cpr-cw-section-head">
          <h2 class="cpr-cw-title" id="cw-role-title">Выберите роль</h2>
          <span>${state.era2077 ? "<b>2077</b> · Нейропорт 3-го поколения бесплатно" : "<b>2045</b> · Базовые правила RED"}</span>
        </div>
        <div class="cpr-cw-roles">
          ${ROLES.map(
            (
              r,
            ) => `<label class="cpr-cw-choice cpr-cw-role" title="${esc(r.short)}">
            <input id="cw-role-${r.id}" type="radio" name="cw_role" value="${r.id}" ${state.role === r.id ? "checked" : ""} />
            ${rolePortrait(r.id)}
            <span class="cpr-cw-role-title">${esc(r.name)}</span>
            <i aria-hidden="true" class="fa-solid fa-check"></i>
          </label>`,
          ).join("")}
        </div>
        <details class="cpr-cw-ability">
          <summary>
            <span class="cpr-cw-role-icon" aria-hidden="true">${ROLE_ICONS[role.id] || ""}</span>
            <span><strong>${esc(role.ability)}</strong> ${esc(role.short)}</span>
            <i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
          </summary>
          <p>${esc(role.desc2045)}</p>
          ${state.era2077 ? `<p><strong>2077</strong> ${esc(role.upgrade2077)}</p>` : ""}
        </details>
      </div>
      <div role="radiogroup" aria-labelledby="cw-method-title">
        <div class="cpr-cw-section-head">
          <h2 id="cw-method-title" class="cpr-cw-title">Способ создания</h2>
          ${
            state.method === "complete"
              ? `<label class="cpr-cw-rank" for="cw-stat-budget">Ранг кампании
            <select id="cw-stat-budget" class="cpr-cw-select">
            <option value="" disabled ${[50, 62, 70, 75, 80].includes(state.statBudget) ? "" : "selected"}>Свой бюджет</option>
            ${[
              [50, "Второстепенный персонаж"],
              [62, "Стандартный эджраннер"],
              [70, "Главная роль второго плана"],
              [75, "Второстепенный герой"],
              [80, "Главный герой (легенда)"],
            ]
              .map(
                ([v, l]) =>
                  `<option value="${v}" ${state.statBudget === v ? "selected" : ""}>${v} — ${l}</option>`,
              )
              .join("")}
            </select></label>`
              : ""
          }
        </div>
        <div class="cpr-cw-grid-3 cpr-cw-methods">
          ${methods
            .map(
              (m) => `<label class="cpr-cw-choice cpr-cw-method">
            <input type="radio" id="cw-method-${m.id}" name="cw_method" value="${m.id}" ${state.method === m.id ? "checked" : ""} />
            <i aria-hidden="true" class="fa-solid fa-${m.icon}"></i>
            <span><strong>${m.title}</strong><small>${m.hint}</small></span>
          </label>`,
            )
            .join("")}
        </div>
        <p class="cpr-cw-sub">${methods.find((m) => m.id === state.method)?.desc}</p>
      </div>
      <section class="cpr-cw-card">
        <h2 class="cpr-cw-title">Стартовые условия</h2>
        ${state.resuming ? '<p class="cpr-cw-sub">Редактирование персонажа. Добавятся только новые покупки. Ранее выданные вещи останутся в рюкзаке. Для продажи используйте инвентарь.</p>' : ""}
        <div class="cpr-cw-grid-3">
          ${[
            ...(state.method === "complete"
              ? [
                  ["statBudget", "Очки характеристик"],
                  ["statCap", "Предел характеристики", 2],
                  ["cashBudget", "Деньги, €$"],
                  ["fashionBudget", "Стиль, €$"],
                ]
              : [["kitBudget", "Деньги к комплекту, €$"]]),
            ...(state.method !== "streetrat"
              ? [
                  ["skillBudget", "Очки навыков"],
                  ["skillCap", "Предел навыка", 2],
                ]
              : []),
            ["soulBudget", "Бонус за контракт, €$"],
            ["roleRank", "Ранг роли"],
            ["startIP", "Очки развития"],
            ["startRep", "Репутация"],
          ]
            .map(
              ([key, title, min = 0]) =>
                `<label class="cpr-cw-sub">${title}<input type="number" class="cpr-cw-input" data-budget="${key}" min="${min}" step="1" value="${Number(state[key])}"></label>`,
            )
            .join("")}
        </div>
      </section>
    </section>
  `;
}

function renderStepLifepath(state) {
  const lp = state.lifepath;
  const cul = LIFEPATH.cultures[lp.cultureIdx] || LIFEPATH.cultures[0];
  const rlp = ROLE_LIFEPATHS[state.role] || [];
  const roleObj = getRoleObj(state.role);

  const selectRow = (field, label, options, value) => `
    <div class="cpr-cw-field">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.3rem;">
        <label for="cw-lp-${field}">${esc(label)}</label>
        <button type="button" class="cpr-cw-btn" style="padding:0.12rem 0.4rem;font-size:0.65rem;" data-action="roll-lp" data-field="${field}"><i class="fa-solid fa-dice" aria-hidden="true"></i> 1d${options.length}</button>
      </div>
      <select id="cw-lp-${field}" data-lp-field="${field}" class="cpr-cw-select">
        ${options.map((o) => `<option value="${esc(o)}" ${value === o ? "selected" : ""}>${esc(o)}</option>`).join("")}
      </select>
    </div>
  `;

  return `
    <section class="cpr-cw-panel">
      <div class="cpr-cw-panel-hdr">
        <div>
          <h2 class="cpr-cw-title">Жизненный путь</h2>
          <p class="cpr-cw-sub">Выберите детали вручную или бросьте кости. Родной язык даётся на 4-м уровне бесплатно.</p>
        </div>
        <button type="button" class="cpr-cw-btn is-primary" data-action="roll-all-lp"><i class="fa-solid fa-dice" aria-hidden="true"></i> Создать историю</button>
      </div>

      <div class="cpr-cw-card cpr-cw-grid-2">
        <div class="cpr-cw-field">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <label for="cw-lp-culture">Культурное происхождение</label>
            <button type="button" class="cpr-cw-btn" style="padding:0.12rem 0.4rem;font-size:0.65rem;" data-action="roll-culture"><i class="fa-solid fa-dice" aria-hidden="true"></i> 1d10</button>
          </div>
          <select id="cw-lp-culture" class="cpr-cw-select">
            ${LIFEPATH.cultures.map((c, idx) => `<option value="${idx}" ${lp.cultureIdx === idx ? "selected" : ""}>${idx + 1}. ${esc(c.region)}</option>`).join("")}
          </select>
        </div>
        <div class="cpr-cw-field">
          <label for="cw-lp-native-lang">Родной язык (Бесплатно ур. 4!)</label>
          <input id="cw-lp-native-lang" type="text" list="cw-native-lang-list" class="cpr-cw-input" value="${esc(lp.nativeLang)}" />
          <datalist id="cw-native-lang-list">
            ${cul.langs.map((l) => `<option value="${esc(l)}"></option>`).join("")}
          </datalist>
        </div>
      </div>

      <div class="cpr-cw-grid-2">
        ${selectRow("personality", "Личность", LIFEPATH.personality, lp.personality)}
        ${selectRow("clothing", "Стиль одежды", LIFEPATH.clothing, lp.clothing)}
        ${selectRow("hairstyle", "Причёска", LIFEPATH.hairstyle, lp.hairstyle)}
        ${selectRow("affectation", "Пристрастие / Фишка", LIFEPATH.affectation, lp.affectation)}
        ${selectRow("valueMost", "Что ценнее всего?", LIFEPATH.valueMost, lp.valueMost)}
        ${selectRow("feelPeople", "Отношение к людям", LIFEPATH.feelPeople, lp.feelPeople)}
        ${selectRow("valuedPerson", "Самый близкий человек", LIFEPATH.valuedPerson, lp.valuedPerson)}
        ${selectRow("valuedPossession", "Самая ценная вещь", LIFEPATH.valuedPossession, lp.valuedPossession)}
        ${selectRow("familyBg", "Семейное прошлое", LIFEPATH.familyBg, lp.familyBg)}
        ${selectRow("environment", "Окружение в детстве", LIFEPATH.environment, lp.environment)}
        ${selectRow("crisis", "Семейный кризис", LIFEPATH.crisis, lp.crisis)}
        ${selectRow("lifeGoal", "Главная цель жизни", LIFEPATH.lifeGoal, lp.lifeGoal)}
      </div>

      <div class="cpr-cw-card" style="display:flex;flex-direction:column;gap:0.5rem;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
          <div class="cpr-cw-red-label">РОЛЕВОЙ ПУТЬ: ${esc(roleObj.name)}</div>
          <button type="button" class="cpr-cw-btn" style="padding:0.18rem 0.5rem;font-size:0.68rem;" data-action="roll-role-lp"><i class="fa-solid fa-dice" aria-hidden="true"></i> Случайный путь роли</button>
        </div>
        <div class="cpr-cw-grid-2">
          ${rlp
            .map((q) => {
              const cur = lp.roleAnswers[q.key] || q.opts[0];
              return `
                <div class="cpr-cw-field">
                  <label for="cw-rlp-${q.key}">${esc(q.label)}</label>
                  <select id="cw-rlp-${q.key}" data-rlp-key="${q.key}" class="cpr-cw-select">
                    ${q.opts.map((o) => `<option value="${esc(o)}" ${cur === o ? "selected" : ""}>${esc(o)}</option>`).join("")}
                  </select>
                </div>
              `;
            })
            .join("")}
        </div>
      </div>

      <div class="cpr-cw-grid-3">
        ${[
          ["friends", "Друзья", lp.friends],
          ["enemies", "Враги", lp.enemies],
          ["loves", "Трагич. романы", lp.loves],
        ]
          .map(
            ([key, title, arr]) => `
            <div class="cpr-cw-card" style="display:flex;flex-direction:column;gap:0.35rem;">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span class="cpr-cw-red-label">${title} (${arr.length})</span>
                <div style="display:flex;gap:0.2rem;">
                  <button type="button" class="cpr-cw-btn" style="padding:0.12rem 0.35rem;font-size:0.64rem;" data-action="roll-conn" data-conn="${key}"><i class="fa-solid fa-dice" aria-hidden="true"></i> 1d10-7</button>
                  <button type="button" class="cpr-cw-btn" style="padding:0.12rem 0.38rem;font-size:0.68rem;" data-action="add-conn" data-conn="${key}">+</button>
                </div>
              </div>
              ${
                arr.length === 0
                  ? '<div class="cpr-cw-sub" style="margin:0;">Пусто (1d10 − 7, мин. 0)</div>'
                  : arr
                      .map((item, idx) => {
                        const text =
                          key === "enemies"
                            ? `<strong>${esc(item.who)}</strong>: ${esc(item.cause)} (${esc(item.revenge)})`
                            : esc(item);
                        return `
                          <div style="display:flex;justify-content:space-between;gap:0.35rem;padding:0.25rem 0.35rem;background:var(--cpr-hud-surface-1);border:0.0625rem solid var(--cpr-hud-border-subtle);font-size:0.74rem;">
                            <span>${text}</span>
                            <button type="button" class="cpr-cw-btn is-danger" style="padding:0 0.3rem;height:1.25rem;" data-action="del-conn" data-conn="${key}" data-idx="${idx}">×</button>
                          </div>
                        `;
                      })
                      .join("")
              }
            </div>
          `,
          )
          .join("")}
      </div>
    </section>
  `;
}

function renderStepStats(state, drv) {
  const roleObj = getRoleObj(state.role);
  const tbl = ROLE_STAT_TABLES[state.role];

  let body;
  if (state.method === "complete") {
    const left = state.statBudget - drv.statSum;
    body = `
      <div class="cpr-cw-card" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.5rem;">
        <div>
          ОСТАТОК ОЧКОВ:
          <strong style="font-size:1rem;color:${left === 0 ? "var(--cpr-hud-accent-success)" : left < 0 ? "var(--cpr-hud-accent-danger)" : "var(--cpr-hud-accent-warn)"};">${left}</strong>
          <span class="cpr-cw-sub"> / ${state.statBudget} (границы 2–${state.statCap})</span>
        </div>
        <div style="display:flex;gap:0.35rem;">
          <button type="button" class="cpr-cw-btn is-primary" data-action="stats-rec">Шаблон роли «${esc(roleObj.name)}»</button>
          <button type="button" class="cpr-cw-btn" data-action="stats-flat">Разделить поровну</button>
        </div>
      </div>

      <div class="cpr-cw-grid-2">
        ${STAT_KEYS.map((k) => {
          const m = STAT_META[k];
          const val = state.stats[k];
          const eff = getEffStat(state, k, drv);
          const isRefDodge = k === "REF" && eff >= 8;
          return `
            <div class="cpr-cw-card ${isRefDodge ? "is-selected" : ""}" style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
              <div style="flex:1;min-width:0;">
                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.3rem;">
                  <strong style="color:var(--cpr-hud-accent-primary);">${m.label}</strong>
                  <span>${m.full}</span>
                  ${eff !== val ? `<span class="cpr-cw-badge is-cyan">эфф. ${eff}</span>` : ""}
                  ${isRefDodge ? '<span class="cpr-cw-badge is-gold">⚡ Уклон от пуль</span>' : ""}
                </div>
                <div class="cpr-cw-sub" style="margin-top:0.15rem;">${m.hint}</div>
                ${renderStatSegments(val)}
              </div>
              <div style="display:flex;align-items:center;gap:0.3rem;flex-shrink:0;">
                <button type="button" class="cpr-cw-btn is-sq" data-action="stat-dec" data-stat="${k}" ${val <= 2 ? "disabled" : ""}>−</button>
                <input class="cpr-cw-input" style="width:3.3rem;text-align:center;padding:0.1rem" type="number" step="1" min="2" max="${state.statCap}" data-stat-entry="${k}" value="${val}" aria-label="${esc(m.label)}">
                <button type="button" class="cpr-cw-btn is-sq" data-action="stat-inc" data-stat="${k}" ${val >= state.statCap ? "disabled" : ""}>+</button>
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `;
  } else if (state.method === "streetrat") {
    body = `
      <div class="cpr-cw-card" style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
        <span>Метод <strong>Уличная крыса</strong>: бросьте 1d10 или выберите готовую строку для роли <strong>${esc(roleObj.name)}</strong>.</span>
        <button type="button" class="cpr-cw-btn is-primary" data-action="roll-streetrat"><i class="fa-solid fa-dice" aria-hidden="true"></i> 1d10 (строка ${state.streetratRow + 1})</button>
      </div>
      <div class="cpr-cw-list" style="overflow-x:auto;">
        <table class="cpr-cw-table">
          <thead>
            <tr>
              <th>1d10</th>
              ${STAT_KEYS.map((k) => `<th>${STAT_META[k].label}</th>`).join("")}
              <th>Выбор</th>
            </tr>
          </thead>
          <tbody>
            ${tbl
              .map((row, idx) => {
                const act = idx === state.streetratRow;
                return `
                  <tr class="${act ? "is-active" : ""}">
                    <td><strong>${idx + 1}</strong></td>
                    ${row.map((v) => `<td>${v}</td>`).join("")}
                    <td><button type="button" class="cpr-cw-btn ${act ? "is-primary" : ""}" style="padding:0.14rem 0.45rem;font-size:0.66rem;" data-action="pick-streetrat" data-row="${idx}">${act ? "✓ Выбрано" : "Взять"}</button></td>
                  </tr>
                `;
              })
              .join("")}
          </tbody>
        </table>
      </div>
    `;
  } else {
    body = `
      <div class="cpr-cw-card" style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
        <span>Метод <strong>Эджраннер</strong>: бросьте 1d10 отдельно для каждого из 10 СТАТов по таблице роли <strong>${esc(roleObj.name)}</strong>.</span>
        <button type="button" class="cpr-cw-btn is-primary" data-action="roll-edgerunner-all"><i class="fa-solid fa-dice" aria-hidden="true"></i> Бросить все 10 СТАТов</button>
      </div>
      <div class="cpr-cw-grid-2">
        ${STAT_KEYS.map((k, idx) => {
          const val = state.stats[k];
          const r = state.edgerunnerRolls[idx] + 1;
          return `
            <div class="cpr-cw-card" style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
              <div>
                <strong style="color:var(--cpr-hud-accent-primary);">${STAT_META[k].label}</strong> ${STAT_META[k].full}
                <div class="cpr-cw-sub" style="margin:0;">Выпало 1d10 = ${r} → Значение <strong>${val}</strong></div>
              </div>
              <button type="button" class="cpr-cw-btn" data-action="roll-edgerunner-one" data-idx="${idx}"><i class="fa-solid fa-dice" aria-hidden="true"></i> Переброс</button>
            </div>
          `;
        }).join("")}
      </div>
    `;
  }

  return `
    <section class="cpr-cw-panel">
      <div class="cpr-cw-panel-hdr">
        <div>
          <h2 class="cpr-cw-title">Характеристики и здоровье</h2>
          <p class="cpr-cw-sub">ПЗ = 10 + 5 × ⌈(ТЕЛ + ВОЛЯ)/2⌉ • Тяжёлое ранение = ⌈ПЗ/2⌉ • Человечность = ЭМП × 10 • РЕА 8+ = уклонение от пуль!</p>
        </div>
      </div>
      ${body}
      <div class="cpr-cw-grid-4">
        <div class="cpr-cw-well"><div class="cpr-cw-well-label">ПЗ / Тяж. рана</div><div class="cpr-cw-well-val is-cyan">${drv.hp} / ${drv.seriousWound}</div></div>
        <div class="cpr-cw-well"><div class="cpr-cw-well-label">Испыт. смерти</div><div class="cpr-cw-well-val">&lt; ${drv.deathSave}</div></div>
        <div class="cpr-cw-well"><div class="cpr-cw-well-label">Человечность</div><div class="cpr-cw-well-val is-gold">${drv.curHum} / ${drv.maxHum}</div></div>
        <div class="cpr-cw-well"><div class="cpr-cw-well-label">Шаг / Бег</div><div class="cpr-cw-well-val">${drv.effMove * 2}м / ${drv.effMove * 4}м</div></div>
      </div>
    </section>
  `;
}

function renderStepSkills(state, drv) {
  const isStreetrat = state.method === "streetrat";
  const isEdgerunner = state.method === "edgerunner";
  const tpl = ROLE_SKILL_TEMPLATES[state.role] || {};
  const cat = state.ui.skillCat || "all";
  const q = (state.ui.skillSearch || "").trim().toLowerCase();
  const left = state.skillBudget - drv.skillPts;

  const list = SKILLS.filter((sk) => {
    if (isEdgerunner && !(sk.id in tpl)) return false;
    if (cat === "basic" && !sk.basic) return false;
    if (cat === "trained" && (state.skills[sk.id] || 0) <= 0) return false;
    if (
      cat !== "all" &&
      cat !== "basic" &&
      cat !== "trained" &&
      sk.cat !== cat
    ) {
      return false;
    }
    if (
      q &&
      !sk.name.toLowerCase().includes(q) &&
      !sk.cat.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  const tabs = [
    { id: "all", label: isEdgerunner ? "20 навыков роли" : "Все (67)" },
    { id: "basic", label: "13 Базовых (≥2)" },
    { id: "trained", label: "Прокачанные" },
    ...SKILL_CATEGORIES.map((c) => ({ id: c, label: c })),
  ];

  return `
    <section class="cpr-cw-panel">
      <div class="cpr-cw-panel-hdr">
        <div>
          <h2 class="cpr-cw-title">Навыки и специализации</h2>
          <p class="cpr-cw-sub">Доступно <strong>${state.skillBudget} очков</strong> (макс. уровень ${state.skillCap}, все 13 базовых ≥ 2, сложные ×2 стоят 2 очка за уровень). Родной язык (${esc(state.lifepath.nativeLang)}) на ур. 4 <strong>бесплатен</strong>!</p>
        </div>
        ${
          !isStreetrat
            ? `
          <div style="display:flex;gap:0.35rem;">
            <button type="button" class="cpr-cw-btn is-primary" data-action="skills-template">Шаблон роли</button>
            <button type="button" class="cpr-cw-btn" data-action="skills-reset">Сбросить</button>
          </div>
        `
            : ""
        }
      </div>

      <div class="cpr-cw-card" style="display:flex;justify-content:space-between;align-items:center;">
        <span>ОСТАТОК ОЧКОВ НАВЫКОВ: <strong style="font-size:1rem;color:${left === 0 ? "var(--cpr-hud-accent-success)" : left < 0 ? "var(--cpr-hud-accent-danger)" : "var(--cpr-hud-accent-warn)"};">${left}</strong> / ${state.skillBudget}</span>
        <span class="cpr-cw-badge is-ok">Родной язык: ${esc(state.lifepath.nativeLang)} = 4 + ИНТ (${state.stats.INT + 4})</span>
      </div>

      <div class="cpr-cw-subtabs" role="tablist">
        ${tabs
          .map(
            (t) =>
              `<button type="button" role="tab" class="cpr-cw-subtab" aria-selected="${cat === t.id}" data-action="skill-cat" data-cat="${esc(t.id)}">${esc(t.label)}</button>`,
          )
          .join("")}
      </div>

      <input id="cw-skill-search" type="search" aria-label="Поиск навыка" class="cpr-cw-input" value="${esc(state.ui.skillSearch)}" placeholder="Поиск навыка (напр. Пистолеты, Скрытность, Кибертехника)..." />

      <div class="cpr-cw-list">
        ${list
          .map((sk) => {
            const lvl = state.skills[sk.id] || 0;
            const minLvl = sk.basic || isEdgerunner ? 2 : 0;
            const total = getEffStat(state, sk.stat, drv) + lvl;
            return `
              <div class="cpr-cw-row">
                <div class="cpr-cw-row-info">
                  <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.3rem;">
                    <strong>${esc(sk.name)}</strong>
                    <span class="cpr-cw-badge is-cyan">${STAT_META[sk.stat].label}</span>
                    ${sk.basic ? '<span class="cpr-cw-badge is-ok">Базовый ≥2</span>' : ""}
                    ${sk.x2 ? '<span class="cpr-cw-badge is-warn">×2</span>' : ""}
                  </div>
                  ${
                    sk.specPlaceholder
                      ? `<input type="text" data-skill-spec="${sk.id}" class="cpr-cw-input" style="margin-top:0.25rem;max-width:16rem;padding:0.2rem 0.4rem;font-size:0.74rem;" value="${esc(state.skillSpecs[sk.id] || "")}" placeholder="${esc(sk.specPlaceholder)}" />`
                      : ""
                  }
                </div>
                <div class="cpr-cw-row-controls">
                  <button type="button" class="cpr-cw-btn is-sq" data-action="skill-dec" data-skill="${sk.id}" ${isStreetrat || lvl <= minLvl ? "disabled" : ""}>−</button>
                  <input class="cpr-cw-input" style="width:3.3rem;text-align:center;padding:0.1rem" type="number" step="1" min="${minLvl}" max="${state.skillCap}" data-skill-entry="${sk.id}" value="${lvl}" aria-label="${esc(sk.name)}" ${isStreetrat ? "disabled" : ""}>
                  <button type="button" class="cpr-cw-btn is-sq" data-action="skill-inc" data-skill="${sk.id}" ${isStreetrat || lvl >= state.skillCap ? "disabled" : ""}>+</button>
                  <span style="width:3.2rem;text-align:right;font-family:var(--cpr-font-display);">= <strong style="color:var(--cpr-hud-accent-primary);">${total}</strong></span>
                </div>
              </div>
            `;
          })
          .join("")}
      </div>
    </section>
  `;
}

function renderFashionPresetStudio(state, savedPresets = []) {
  const fp = state.fashionPreset || createDefaultFashionPresetState();
  const hasClothing = hasChosenWizardClothing(state);
  const resolved = resolveWizardFashionToWardrobe(state);
  const suggestedName = suggestFashionPresetName(state);
  const inputVal = fp.name || "";
  const isSavedCurrent = Boolean(fp.savedPresetId);
  const bodyGender = resolved.bodyGender;
  const slotIdx = Number(fp.wardrobeSlotIdx) || 0;

  const savedListHtml =
    savedPresets.length > 0
      ? `
        <div class="cpr-cw-saved-presets">
          <div class="cpr-cw-red-label">СОХРАНЁННЫЕ ПРЕСЕТЫ ОДЕЖДЫ (${savedPresets.length})</div>
          <div class="cpr-cw-saved-preset-grid">
            ${savedPresets
              .map((p) => {
                const isActive = fp.savedPresetId === p.id;
                const pal = WARDROBE_COLOR_PRESETS.find(
                  (c) => c.id === p.paletteId,
                );
                return `
                  <div class="cpr-cw-saved-preset-item${isActive ? " is-active" : ""}">
                    <div class="cpr-cw-saved-preset-meta">
                      <div class="cpr-cw-saved-preset-name" title="${esc(p.name)}">
                        ${pal ? `<span class="cpr-cw-palette-dot" style="background:${esc(pal.primary)};"></span>` : ""}
                        <strong>${esc(p.name)}</strong>
                      </div>
                      <div class="cpr-cw-sub" style="margin:0;">${p.itemCount} шт. · ${fmtEb(p.totalCost)} · Слот ${p.wardrobeSlotIdx + 1}</div>
                    </div>
                    <div class="cpr-cw-saved-preset-actions">
                      <button type="button" class="cpr-cw-btn is-compact" data-action="load-fashion-preset" data-preset-id="${esc(p.id)}">Применить</button>
                      <button type="button" class="cpr-cw-btn is-danger is-sq" data-action="delete-fashion-preset" data-preset-id="${esc(p.id)}" title="Удалить пресет">×</button>
                    </div>
                  </div>
                `;
              })
              .join("")}
          </div>
        </div>
      `
      : "";

  if (!hasClothing) {
    return `
      <div class="cpr-cw-fashion-preset is-empty">
        <div class="cpr-cw-fashion-empty-hint">
          <div class="cpr-cw-kicker">ПРЕСЕТ ОДЕЖДЫ // ГАРДЕРОБ 2077</div>
          <p class="cpr-cw-sub" style="margin:0.15rem 0 0;">Выберите нужную одежду в каталоге ниже — сразу после выбора здесь появится предпросмотр и кнопка <strong>«Сохранить этот пресет»</strong> для Гардероба 2077 и повторного использования.</p>
        </div>
        ${savedListHtml}
      </div>
    `;
  }

  const layersHtml = resolved.preview.layers
    .map(
      (layer) =>
        `<img class="cpr-cw-fashion-layer" src="${esc(layer.asset)}" alt="" style="z-index:${layer.zIndex};filter:${esc(layer.tintFilter)};" />`,
    )
    .join("");

  return `
    <div class="cpr-cw-fashion-preset">
      <div class="cpr-cw-fashion-preset-top">
        <div class="cpr-cw-fashion-preview">
          <div class="cpr-cw-fashion-preview-head">
            <span class="cpr-cw-kicker">ОБРАЗ 2077</span>
            <div class="cpr-cw-gender-switch">
              <button type="button" class="cpr-cw-btn is-compact${bodyGender === "female" ? " is-primary" : ""}" data-action="fashion-gender" data-gender="female">Ж</button>
              <button type="button" class="cpr-cw-btn is-compact${bodyGender === "male" ? " is-primary" : ""}" data-action="fashion-gender" data-gender="male">М</button>
            </div>
          </div>
          <div class="cpr-cw-fashion-doll" aria-label="Предпросмотр выбранного пресета одежды">
            <img class="cpr-cw-fashion-base" src="${esc(resolved.preview.baseMannequinImg)}" alt="" />
            ${layersHtml}
          </div>
        </div>

        <div class="cpr-cw-fashion-controls">
          <div class="cpr-cw-fashion-hdr">
            <div>
              <div class="cpr-cw-kicker">ВЫБРАННАЯ ОДЕЖДА // СОХРАНЕНИЕ ПРЕСЕТА</div>
              <div class="cpr-cw-fashion-title">Сохранить именно этот пресет одежды</div>
            </div>
            ${
              isSavedCurrent
                ? '<span class="cpr-cw-badge is-ok">✓ Пресет сохранён</span>'
                : `<span class="cpr-cw-badge is-gold">${fmtEb(resolved.totalCost)}</span>`
            }
          </div>

          <div class="cpr-cw-preset-chips">
            ${resolved.items
              .map(
                (it) =>
                  `<span class="cpr-cw-badge is-cyan">${esc(it.shortLabel)}${it.qty > 1 ? ` ×${it.qty}` : ""}</span>`,
              )
              .join("")}
          </div>

          <div class="cpr-cw-grid-2">
            <div class="cpr-cw-field">
              <label for="cw-fashion-preset-name">Название пресета</label>
              <input
                id="cw-fashion-preset-name"
                type="text"
                maxlength="64"
                class="cpr-cw-input"
                value="${esc(inputVal)}"
                placeholder="${esc(suggestedName)}"
              />
            </div>
            <div class="cpr-cw-field">
              <label for="cw-fashion-palette">Цветовая гамма (Гардероб 2077)</label>
              <select id="cw-fashion-palette" class="cpr-cw-select">
                <option value="" ${!resolved.paletteId ? "selected" : ""}>Оригинальные цвета вещей</option>
                ${WARDROBE_COLOR_PRESETS.map(
                  (pal) =>
                    `<option value="${esc(pal.id)}" ${resolved.paletteId === pal.id ? "selected" : ""}>${esc(pal.name)}</option>`,
                ).join("")}
              </select>
            </div>
          </div>

          <div class="cpr-cw-fashion-save-row">
            <label class="cpr-cw-fashion-check" for="cw-fashion-save-wardrobe">
              <input id="cw-fashion-save-wardrobe" type="checkbox" ${fp.saveToWardrobe !== false ? "checked" : ""} />
              <span>Сохранить в Гардероб 2077 персонажа</span>
            </label>
            <div class="cpr-cw-fashion-slot-pick">
              <label for="cw-fashion-preset-slot">Слот</label>
              <select id="cw-fashion-preset-slot" class="cpr-cw-select is-compact" ${fp.saveToWardrobe === false ? "disabled" : ""}>
                ${[0, 1, 2, 3, 4, 5]
                  .map(
                    (i) =>
                      `<option value="${i}" ${slotIdx === i ? "selected" : ""}>Слот ${i + 1}</option>`,
                  )
                  .join("")}
              </select>
            </div>
            <button type="button" class="cpr-cw-btn is-primary" data-action="save-fashion-preset">
              <i class="fa-solid fa-floppy-disk" aria-hidden="true"></i>
              <span>${isSavedCurrent ? "Обновить этот пресет" : "Сохранить этот пресет"}</span>
            </button>
          </div>
        </div>
      </div>
      ${savedListHtml}
    </div>
  `;
}

function renderStepGear(state, drv, savedClothingPresets = []) {
  const tab = state.ui.gearTab || "weapons";
  const q = (state.ui.gearSearch || "").trim().toLowerCase();
  const tabs = [
    { id: "weapons", label: "Оружие и Боеприпасы" },
    { id: "armor", label: "Броня и Щиты" },
    { id: "gear", label: "Снаряжение и Софт" },
    { id: "fashion", label: "Одежда и стиль" },
  ];
  const cartKeyMap = {
    weapons: "cartWeapons",
    armor: "cartArmor",
    gear: "cartGear",
    fashion: "cartFashion",
  };
  const kitKeyMap = {
    weapons: "weapons",
    armor: "armor",
    gear: "gear",
    fashion: null,
  };

  const items = (CATALOG[tab] || []).filter((it) => {
    if (it.era === "2077" && !state.era2077) return false;
    if (
      q &&
      !it.name.toLowerCase().includes(q) &&
      !(it.note || "").toLowerCase().includes(q) &&
      !(it.cls || "").toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  const curCart = state[cartKeyMap[tab]];
  const curKit = kitKeyMap[tab] ? drv.kit[kitKeyMap[tab]] || {} : {};

  let loadoutValue = 0;
  for (const [t, ck] of Object.entries(cartKeyMap)) {
    for (const [id, qty] of Object.entries(state[ck])) {
      if (qty > 0) {
        const it = findCatalogItem(t, id);
        if (it) loadoutValue += it.cost * qty;
      }
    }
  }

  const eqWeapons = [];
  for (const [id, qty] of Object.entries(drv.allWeapons)) {
    const w = findCatalogItem("weapons", id);
    if (w && qty > 0 && w.skill) {
      eqWeapons.push({
        id,
        qty,
        item: w,
        paid: (state.cartWeapons[id] || 0) > 0,
      });
    }
  }
  let headArmorName =
    (drv.allChrome.ce_subdermal || 0) > 0
      ? "Подкожная броня"
      : (drv.allChrome.ce_skinweave || 0) > 0
        ? "Тканекожа"
        : "Не надето";
  let bodyArmorName = headArmorName;
  let shieldItem = null;
  for (const [id, qty] of Object.entries(drv.allArmor)) {
    const a = findCatalogItem("armor", id);
    if (!a || qty <= 0) continue;
    if (a.loc === "shield") {
      shieldItem = a;
      continue;
    }
    if ((a.loc === "head" || a.loc === "both") && a.sp === drv.headSp) {
      headArmorName = a.name;
    }
    if ((a.loc === "body" || a.loc === "both") && a.sp === drv.bodySp) {
      bodyArmorName = a.name;
    }
  }
  const hasDeck = Object.entries(drv.allGear).some(
    ([id, qty]) => qty > 0 && id.includes("deck"),
  );
  const cleanName = state.name.trim() || "V";

  return `
    <section class="cpr-cw-panel">
      <div class="cpr-cw-panel-hdr">
        <div>
          <h2 class="cpr-cw-title">Снаряжение и стиль</h2>
          <p class="cpr-cw-sub">${
            state.method === "complete"
              ? `Снаряжение и импланты — <strong>${drv.mainPool} €$</strong>. Одежда и стиль — <strong>${drv.fashionPool} €$</strong>.`
              : `Стартовый пакет роли выдан <strong>бесплатно</strong>. На покупки доступно <strong>${drv.mainPool} €$</strong>.`
          }</p>
        </div>
        <span class="cpr-cw-badge is-gold" style="font-size:0.8rem;padding:0.25rem 0.55rem;">${fmtEb(drv.mainLeft)}</span>
      </div>

      <!-- V // MERC Interactive Equipment Paperdoll -->
      <div class="cpr-cw-paperdoll">
        <div style="display:flex;flex-direction:column;justify-content:space-between;gap:0.5rem;">
          <div style="display:flex;flex-direction:column;gap:0.35rem;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span class="cpr-cw-red-label">ОРУЖИЕ (${eqWeapons.length})</span>
              <button type="button" class="cpr-cw-btn" style="padding:0.1rem 0.4rem;font-size:0.64rem;" data-action="gear-tab" data-tab="weapons">+ Арсенал</button>
            </div>
            ${
              eqWeapons.length === 0
                ? '<div class="cpr-cw-card" style="text-align:center;"><div class="cpr-cw-sub" style="margin:0;">Слоты пусты — добавьте оружие в Ночном Рынке ниже</div></div>'
                : eqWeapons
                    .slice(0, 4)
                    .map(
                      (ew) => `
                  <div class="cpr-cw-weap-card">
                    <div class="cpr-cw-weap-dmg">
                      <span class="cpr-cw-red-label" style="font-size:0.58rem;">УРН</span>
                      <strong style="color:var(--cpr-hud-accent-secondary);font-size:0.78rem;">${esc(ew.item.dmg || "—")}</strong>
                    </div>
                    <div style="flex:1;min-width:0;padding:0.28rem 0.45rem;display:flex;justify-content:space-between;align-items:center;gap:0.35rem;">
                      <div style="min-width:0;">
                        <div style="font-weight:800;font-size:0.78rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(ew.item.name)}${ew.qty > 1 ? ` ×${ew.qty}` : ""}</div>
                        <div class="cpr-cw-red-label" style="font-size:0.6rem;">${esc(ew.item.cls || "Оружие")} · СКА ${ew.item.rof || 1}</div>
                      </div>
                      ${
                        ew.paid
                          ? `<button type="button" class="cpr-cw-btn is-danger" style="padding:0 0.3rem;height:1.3rem;" data-action="cart-dec" data-cart="cartWeapons" data-id="${ew.id}">×</button>`
                          : ""
                      }
                    </div>
                  </div>
                `,
                    )
                    .join("")
            }
          </div>

          <div style="display:flex;flex-direction:column;gap:0.35rem;">
            <div class="cpr-cw-red-label">ПОКАЗАТЕЛИ</div>
            <div class="cpr-cw-grid-3">
              <div class="cpr-cw-well"><div class="cpr-cw-well-label">БРОНЯ</div><div class="cpr-cw-well-val is-cyan">${drv.bodySp}/${drv.headSp}</div></div>
              <div class="cpr-cw-well"><div class="cpr-cw-well-label">ПЗ</div><div class="cpr-cw-well-val is-cyan">${drv.hp}</div></div>
              <div class="cpr-cw-well"><div class="cpr-cw-well-label">ШАГ</div><div class="cpr-cw-well-val is-cyan">${drv.effMove * 2}М</div></div>
            </div>
          </div>
        </div>

        <div class="cpr-cw-doll-stage">
          <div style="display:flex;justify-content:space-between;font-family:var(--cpr-font-display);font-size:0.64rem;color:var(--cpr-hud-accent-secondary);">
            <span>СНАРЯЖЕНИЕ</span>
            <span>ЭМП ${drv.effEmp}</span>
          </div>
          <img class="cpr-cw-doll-img" src="${imgUrl("merc-holo.jpg")}" alt="Голограмма экипированного наёмника" />
          <div style="display:flex;justify-content:space-between;padding:0.25rem 0.45rem;background:var(--cpr-hud-surface-1);border:0.0625rem solid var(--cpr-hud-border-subtle);font-family:var(--cpr-font-display);font-size:0.72rem;font-weight:800;">
            <span>${esc(cleanName)}</span>
            <span style="color:var(--cpr-hud-accent-secondary);">◆ ${fmtEb(loadoutValue)}</span>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:0.4rem;">
          <div class="cpr-cw-slot-box">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span class="cpr-cw-red-label">ГОЛОВА</span>
              <span class="cpr-cw-badge is-cyan">${drv.headSp}/${drv.headSp} ОС</span>
            </div>
            <div style="font-weight:700;font-size:0.76rem;margin-top:0.2rem;">${esc(headArmorName)}</div>
          </div>
          <div class="cpr-cw-slot-box">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span class="cpr-cw-red-label">ВЕРХ / ТЕЛО</span>
              <span class="cpr-cw-badge is-cyan">${drv.bodySp}/${drv.bodySp} ОС</span>
            </div>
            <div style="font-weight:700;font-size:0.76rem;margin-top:0.2rem;">${esc(bodyArmorName)}</div>
          </div>
          <div class="cpr-cw-slot-box">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span class="cpr-cw-red-label">ОСОБОЕ</span>
              <span class="cpr-cw-badge is-gold">${shieldItem ? "10 ПЗ" : hasDeck ? "DECK" : drv.hasNeuroport ? "NP-3" : "—"}</span>
            </div>
            <div style="font-weight:700;font-size:0.76rem;margin-top:0.2rem;">${shieldItem ? esc(shieldItem.name) : hasDeck ? "Кибердека" : drv.hasNeuroport ? "Нейропорт 3-го поколения" : "Свободно"}</div>
          </div>
          <div class="cpr-cw-slot-box" style="border-left-color:var(--cpr-hud-accent-primary);">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span class="cpr-cw-kicker" style="color:var(--cpr-hud-accent-primary);">СТИЛЬ</span>
              <span class="cpr-cw-badge is-cyan">${state.method === "complete" ? fmtEb(drv.fashionLeft) : "ПАКЕТ"}</span>
            </div>
            ${
              hasChosenWizardClothing(state)
                ? `<div class="cpr-cw-sub" style="margin:0.2rem 0 0;font-size:0.68rem;">${
                    state.fashionPreset?.savedPresetId
                      ? `✓ Пресет «${esc(state.fashionPreset.name || suggestFashionPresetName(state))}»`
                      : `Выбрано: ${Object.values(state.cartFashion || {}).reduce((s, q) => s + q, 0)} шт. — можно сохранить пресет`
                  }</div>`
                : ""
            }
            <button type="button" class="cpr-cw-btn" style="width:100%;margin-top:0.3rem;padding:0.18rem;font-size:0.65rem;" data-action="gear-tab" data-tab="fashion">Гардероб 2077 →</button>
          </div>
        </div>
      </div>

      <div class="cpr-cw-subtabs" role="tablist">
        ${tabs
          .map(
            (t) =>
              `<button type="button" role="tab" class="cpr-cw-subtab" aria-selected="${tab === t.id}" data-action="gear-tab" data-tab="${t.id}">${esc(t.label)}</button>`,
          )
          .join("")}
      </div>

      ${tab === "fashion" ? renderFashionPresetStudio(state, savedClothingPresets) : ""}

      <input id="cw-gear-search" type="search" aria-label="Поиск снаряжения" class="cpr-cw-input" value="${esc(state.ui.gearSearch)}" placeholder="Поиск по Ночному Рынку (Unity, Nekomata, Бронекостюм, Кибердека)..." />

      <div class="cpr-cw-list">
        ${items
          .map((it) => {
            const paidQty = curCart[it.id] || 0;
            const freeQty = curKit[it.id] || 0;
            return `
              <div class="cpr-cw-row">
                <div class="cpr-cw-row-info">
                  <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.3rem;">
                    <strong>${esc(it.name)}</strong>
                    ${it.era === "2077" ? '<span class="cpr-cw-badge is-gold">2077</span>' : ""}
                    ${weaponBadge(it.cls)}
                    ${it.sp ? `<span class="cpr-cw-badge is-cyan">ОС ${it.sp}${it.pen ? ` / -${it.pen}` : ""}</span>` : ""}
                    ${it.dmg && it.dmg !== "—" ? `<span class="cpr-cw-badge">${esc(it.dmg)} · СКА ${it.rof}</span>` : ""}
                    ${freeQty > 0 ? `<span class="cpr-cw-badge is-ok">Пакет ×${freeQty}</span>` : ""}
                  </div>
                  <div class="cpr-cw-sub" style="margin-top:0.15rem;">${esc(it.note)}</div>
                </div>
                <div class="cpr-cw-row-controls">
                  <strong style="color:var(--cpr-hud-accent-primary);font-family:var(--cpr-font-display);">${fmtEb(it.cost)}</strong>
                  <button type="button" class="cpr-cw-btn is-sq" data-action="cart-dec" data-cart="${cartKeyMap[tab]}" data-id="${it.id}" ${paidQty <= 0 ? "disabled" : ""}>−</button>
                  <strong style="width:1.25rem;text-align:center;">${paidQty}</strong>
                  <button type="button" class="cpr-cw-btn is-primary is-sq" data-action="cart-inc" data-cart="${cartKeyMap[tab]}" data-id="${it.id}">+</button>
                </div>
              </div>
            `;
          })
          .join("")}
      </div>
    </section>
  `;
}

function renderStepChrome(state, drv) {
  if (!state.era2077 && state.ui.chromeTab === "2077") {
    state.ui.chromeTab = "neural";
  }
  const tab = state.ui.chromeTab || (state.era2077 ? "2077" : "neural");
  const q = (state.ui.chromeSearch || "").trim().toLowerCase();
  const s = drv.slots;

  const tabs = [
    ...(state.era2077 ? [{ id: "2077", label: "Новинки 2077" }] : []),
    { id: "fashion", label: "Стиль" },
    { id: "neural", label: "Нейро" },
    { id: "sense", label: "Оптика и слух" },
    { id: "body", label: "Тело" },
    { id: "limbs", label: "Конечности и борг" },
    { id: "selected", label: "Выбрано" },
  ];

  const list = CATALOG.cyberware.filter((it) => {
    if (it.free2077) return false;
    if (it.era === "2077" && !state.era2077) return false;
    if (it.era === "2045" && state.era2077) return false;
    if (tab === "selected")
      return drv.allChrome[it.id] > 0 && (!q || matchesChrome(it, q));
    if (q) return matchesChrome(it, q);
    if (tab === "2077") return it.era === "2077";
    if (tab === "fashion") return it.fashion;
    if (tab === "neural") {
      return it.cat === "Нейроимпланты" || it.cat === "Нейропорт 2077";
    }
    if (tab === "sense") {
      return it.cat === "Кибероптика" || it.cat === "Кибераудио";
    }
    if (tab === "body") return it.cat === "Внутренние" || it.cat === "Внешние";
    if (tab === "limbs") {
      return it.cat === "Киберконечности" || it.cat === "Боргирование";
    }
    return true;
  });

  return `
    <section class="cpr-cw-panel">
      <div class="cpr-cw-panel-hdr">
        <div>
          <h2 class="cpr-cw-title">Импланты и человечность</h2>
          <p class="cpr-cw-sub">При создании персонажа действует <strong>фиксированная ПЧ</strong>. Импланты с ПЧ выше нуля обычно снижают максимум человечности на 2, борговые — на 4.</p>
        </div>
      </div>

      <!-- Ripperdoc Diagnostic Schematic Hero -->
      <div class="cpr-cw-ripper-hero">
        <div class="cpr-cw-ripper-img-wrap">
          <img class="cpr-cw-ripper-img" src="${imgUrl("ripper-scan.jpg")}" alt="Диагностическая схема киберимплантов рипердока" />
          <span class="cpr-cw-map-tag">Диагностика</span>
          ${state.era2077 ? `<span class="cpr-cw-map-tag is-br">ЛЁД · СЛ ${s.selfIceDv || 6}</span>` : ""}
        </div>

        <div style="padding:0.65rem 0.75rem;display:flex;flex-direction:column;justify-content:space-between;gap:0.55rem;">
          <div>
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.35rem;font-family:var(--cpr-font-display);font-size:0.78rem;">
              <span>ЧЕЛОВЕЧНОСТЬ: <strong style="color:var(--cpr-hud-accent-primary);font-size:0.95rem;">${drv.curHum} / ${drv.maxHum}</strong> (ПЧ −${drv.totalHL})</span>
              <span class="cpr-cw-badge ${drv.psychStatus.level === "error" ? "is-danger" : drv.psychStatus.level === "warn" ? "is-warn" : "is-ok"}">ЭМП ${drv.effEmp} · ${drv.psychStatus.text}</span>
            </div>
            <div class="cpr-cw-hum-grid">${renderHumSegments(state, drv, true)}</div>
          </div>

          <div>
            <div class="cpr-cw-red-label" style="margin-bottom:0.25rem;">СЛОТЫ СИСТЕМ</div>
            <div class="cpr-cw-pips-row">
              ${renderSlotPips("Нейро", s.neuralUsed, s.neuralMax)}
              ${renderSlotPips(`Глаза×${s.eyeCount}`, s.eyeSlotsUsed, s.eyeSlotsMax)}
              ${renderSlotPips(`Аудио×${s.audioCount}`, s.audioSlotsUsed, s.audioSlotsMax)}
              ${renderSlotPips(`Руки×${s.armCount}`, s.armSlotsUsed, s.armSlotsMax)}
              ${renderSlotPips(`Ноги×${s.legCount}`, s.legSlotsUsed, s.legSlotsMax)}
            </div>
          </div>

          ${
            state.era2077
              ? `
            <label class="cpr-cw-card" style="display:flex;align-items:flex-start;gap:0.45rem;border-color:var(--cpr-hud-accent-secondary);cursor:pointer;">
              <input type="checkbox" id="cw-neuroport-2077" ${state.useNeuroport2077 ? "checked" : ""} />
              <div>
                <strong style="color:var(--cpr-hud-accent-secondary);font-size:0.78rem;">НЕЙРОПОРТ 3-ГО ПОКОЛЕНИЯ (БЕСПЛАТНО) — 0 €$ / 0 ПЧ</strong>
                <div class="cpr-cw-sub" style="margin:0.1rem 0 0;">Нейролинк (5 слотов), Голофон, Биомонитор, Вирту, HUD, 2 слота щепок.</div>
              </div>
            </label>
          `
              : ""
          }
        </div>
      </div>

      <!-- Sell Your Soul -->
      <div class="cpr-cw-card" style="border-left:0.2rem solid var(--cpr-hud-accent-danger);display:flex;flex-direction:column;gap:0.45rem;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
          <label style="display:flex;align-items:center;gap:0.4rem;cursor:pointer;font-weight:800;font-size:0.78rem;">
            <input type="checkbox" id="cw-sell-soul" ${state.sellSoul ? "checked" : ""} />
            <span>Контракт «Продать душу» · +${state.soulBudget} €$ на импланты (книга правил, стр. 119)</span>
          </label>
          ${state.sellSoul ? `<span class="cpr-cw-badge is-danger">ОСТАТОК: ${fmtEb(drv.soulLeft)}</span>` : ""}
        </div>
        ${
          state.sellSoul
            ? `
          <select id="cw-soul-patron" class="cpr-cw-select">
            ${[
              "Секретная армия НСША / ФИА / Милитех",
              "Мафия / Крупная ОПГ (выхода нет)",
              "Мегакорпорация (чёрные операции)",
            ]
              .map(
                (p) =>
                  `<option value="${esc(p)}" ${state.soulPatron === p ? "selected" : ""}>${esc(p)}</option>`,
              )
              .join("")}
          </select>
        `
            : ""
        }
      </div>

      <div class="cpr-cw-subtabs" role="tablist">
        ${tabs
          .map(
            (t) =>
              `<button type="button" role="tab" class="cpr-cw-subtab" aria-selected="${tab === t.id}" data-action="chrome-tab" data-tab="${t.id}">${esc(t.label)}</button>`,
          )
          .join("")}
      </div>

      <input id="cw-chrome-search" type="search" aria-label="Поиск имплантов" class="cpr-cw-input" value="${esc(state.ui.chromeSearch)}" placeholder="Поиск по всем имплантам — название, категория или сборник" />

      <div class="cpr-cw-list">
        ${list.length ? "" : '<p class="cpr-cw-sub">' + (q ? "Ничего не найдено." : "Импланты пока не выбраны.") + "</p>"}
        ${list
          .map((it) => {
            const paidQty = state.cartChrome[it.id] || 0;
            const freeQty = drv.kit.chrome[it.id] || 0;
            const limit =
              it.id === "co_eye"
                ? s.eyeLimit
                : it.id === "cl_arm"
                  ? s.armLimit
                  : it.maxQty;
            const atMax = limit && paidQty + freeQty >= limit;
            return `
              <div class="cpr-cw-row">
                <div class="cpr-cw-row-info">
                  <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.3rem;">
                    <strong>${esc(it.name)}</strong>
                    ${it.source ? `<span class="cpr-cw-badge ${it.era === "2077" ? "is-gold" : ""}">${esc(it.source)}</span>` : ""}
                    ${it.borg ? '<span class="cpr-cw-badge is-danger">БОРГ (−' + it.maxHumLoss + " МАКС)</span>" : ""}
                    ${it.fashion ? '<span class="cpr-cw-badge is-ok">СТИЛЬ</span>' : ""}
                    <span class="cpr-cw-badge ${it.hl >= 14 ? "is-danger" : ""}">ПЧ ${it.hl}</span>
                    ${it.slots ? `<span class="cpr-cw-badge is-cyan">${it.slots} сл.</span>` : ""}
                    ${freeQty > 0 ? `<span class="cpr-cw-badge is-ok">Пакет ×${freeQty}</span>` : ""}
                  </div>
                  <div class="cpr-cw-sub" style="margin-top:0.15rem;">${esc(it.note)}</div>
                </div>
                <div class="cpr-cw-row-controls">
                  <strong style="color:var(--cpr-hud-accent-primary);font-family:var(--cpr-font-display);">${fmtEb(it.cost)}</strong>
                  <button type="button" class="cpr-cw-btn is-sq" data-action="cart-dec" data-cart="cartChrome" data-id="${it.id}" ${paidQty <= 0 ? "disabled" : ""}>−</button>
                  <strong style="width:1.25rem;text-align:center;">${paidQty}</strong>
                  <button type="button" class="cpr-cw-btn is-primary is-sq" data-action="cart-inc" data-cart="cartChrome" data-id="${it.id}" ${atMax ? "disabled" : ""}>+</button>
                </div>
              </div>
            `;
          })
          .join("")}
      </div>
    </section>
  `;
}

function renderStepLife(state) {
  const hObj =
    HOUSING_LIST.find((h) => h.id === state.housing) || HOUSING_LIST[1];
  const lObj =
    LIFESTYLE_LIST.find((l) => l.id === state.lifestyle) || LIFESTYLE_LIST[0];
  const roleObj = getRoleObj(state.role);

  let rolePanel;
  if (state.role === "tech") {
    const tm = state.roleOptions.techMaker;
    const sum = tm.field + tm.upgrade + tm.fabrication + tm.invention;
    const fields = [
      ["field", "Полевая экспертиза"],
      ["upgrade", "Улучшение"],
      ["fabrication", "Производство"],
      ["invention", "Изобретательство"],
    ];
    rolePanel = `
      <div class="cpr-cw-card" style="display:flex;flex-direction:column;gap:0.5rem;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong>Специализации Мастера (ранг ${state.roleRank}, до ${state.roleRank} в ветку)</strong>
          <span class="cpr-cw-badge ${sum === state.roleRank * 2 ? "is-ok" : "is-warn"}">${sum} / ${state.roleRank * 2}</span>
        </div>
        <div class="cpr-cw-grid-2">
          ${fields
            .map(
              ([k, lbl]) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:0.35rem 0.5rem;background:var(--cpr-hud-surface-1);border:0.0625rem solid var(--cpr-hud-border-subtle);">
              <span>${lbl}</span>
              <div style="display:flex;align-items:center;gap:0.3rem;">
                <button type="button" class="cpr-cw-btn is-sq" data-action="tech-dec" data-k="${k}" ${tm[k] <= 0 ? "disabled" : ""}>−</button>
                <strong style="width:1.2rem;text-align:center;">${tm[k]}</strong>
                <button type="button" class="cpr-cw-btn is-sq" data-action="tech-inc" data-k="${k}" ${tm[k] >= state.roleRank || sum >= state.roleRank * 2 ? "disabled" : ""}>+</button>
              </div>
            </div>
          `,
            )
            .join("")}
        </div>
      </div>
    `;
  } else if (state.role === "medtech") {
    const mp = state.roleOptions.medtechPts;
    const sum = mp.surgery + mp.pharma + mp.cryo;
    const recipes = [
      "Антибиотики",
      "Рапидетокс",
      "Спидхил",
      "Стимулятор",
      "Всплеск",
    ];
    rolePanel = `
      <div class="cpr-cw-card" style="display:flex;flex-direction:column;gap:0.5rem;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <strong>Очки Медицины (ранг ${state.roleRank})</strong>
          <span class="cpr-cw-badge ${sum === state.roleRank ? "is-ok" : "is-warn"}">${sum} / ${state.roleRank}</span>
        </div>
        <div class="cpr-cw-grid-3">
          ${[
            ["surgery", `Хирургия (${mp.surgery * 2})`],
            ["pharma", `Фармацевтика (${mp.pharma})`],
            ["cryo", `Криосистемы (${mp.cryo})`],
          ]
            .map(
              ([k, lbl]) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:0.35rem 0.5rem;background:var(--cpr-hud-surface-1);border:0.0625rem solid var(--cpr-hud-border-subtle);">
              <span>${lbl}</span>
              <div style="display:flex;align-items:center;gap:0.25rem;">
                <button type="button" class="cpr-cw-btn is-sq" data-action="med-dec" data-k="${k}" ${mp[k] <= 0 ? "disabled" : ""}>−</button>
                <strong>${mp[k]}</strong>
                <button type="button" class="cpr-cw-btn is-sq" data-action="med-inc" data-k="${k}" ${sum >= state.roleRank ? "disabled" : ""}>+</button>
              </div>
            </div>
          `,
            )
            .join("")}
        </div>
        ${
          mp.pharma > 0
            ? `
          <div style="display:flex;flex-wrap:wrap;gap:0.4rem;">
            ${recipes
              .map(
                (rc) => `
              <label style="display:inline-flex;align-items:center;gap:0.3rem;padding:0.22rem 0.45rem;background:var(--cpr-hud-surface-1);border:0.0625rem solid var(--cpr-hud-border-subtle);font-size:0.75rem;cursor:pointer;">
                <input type="checkbox" data-med-recipe="${rc}" ${state.roleOptions.medtechRecipes.includes(rc) ? "checked" : ""} />
                <span>${rc}</span>
              </label>
            `,
              )
              .join("")}
          </div>
        `
            : ""
        }
      </div>
    `;
  } else if (state.role === "exec") {
    rolePanel = `
      <div class="cpr-cw-card cpr-cw-grid-2">
        <div class="cpr-cw-field">
          <label for="cw-exec-role">Сотрудник команды Корпората</label>
          <select id="cw-exec-role" class="cpr-cw-select">
            ${[
              "Телохранитель",
              "Тайный агент",
              "Водитель",
              "Нетраннер",
              "Техник",
            ]
              .map(
                (x) =>
                  `<option value="${x}" ${state.roleOptions.execMemberRole === x ? "selected" : ""}>${x}</option>`,
              )
              .join("")}
          </select>
        </div>
        <div class="cpr-cw-field">
          <label for="cw-exec-name">Имя подчинённого</label>
          <input id="cw-exec-name" type="text" class="cpr-cw-input" value="${esc(state.roleOptions.execMemberName)}" />
        </div>
      </div>
    `;
  } else if (state.role === "nomad") {
    const opts = [
      "Компактный автомобиль (Наземный)",
      "Дорожный байк (Мотоцикл)",
      "Гирокоптер (Воздушный)",
      "Гидроцикл (Водный)",
      "Тяжёлое шасси / Бронирование",
      "Ускоритель НИТРО",
      "Бортовое вооружение / Отсек контрабанды",
      "Автопилот / Маскировка",
    ];
    rolePanel = `
      <div class="cpr-cw-card" style="display:flex;flex-direction:column;gap:0.45rem;">
        <strong>Семейный автопарк Кочевника (ранг ${state.roleRank})</strong>
        <div class="cpr-cw-grid-2">
          ${Array.from({ length: Math.min(20, state.roleRank) }, (_, i) => i)
            .map(
              (i) => `
            <div class="cpr-cw-field">
              <label for="cw-nomad-${i}">Выбор #${i + 1}</label>
              <select id="cw-nomad-${i}" data-nomad-idx="${i}" class="cpr-cw-select">
                ${opts.map((o) => `<option value="${esc(o)}" ${state.roleOptions.nomadPicks[i] === o ? "selected" : ""}>${esc(o)}</option>`).join("")}
              </select>
            </div>
          `,
            )
            .join("")}
        </div>
      </div>
    `;
  } else {
    rolePanel = `
      <div class="cpr-cw-card">
        <strong>${esc(roleObj.name)} — «${esc(roleObj.ability)}» (Ранг ${state.roleRank})</strong>
        <p class="cpr-cw-sub">${esc(roleObj.desc2045)}</p>
        ${state.era2077 ? `<p class="cpr-cw-sub" style="color:var(--cpr-hud-accent-secondary);">${esc(roleObj.upgrade2077)}</p>` : ""}
      </div>
    `;
  }

  return `
    <section class="cpr-cw-panel">
      <div class="cpr-cw-panel-hdr">
        <div>
          <h2 class="cpr-cw-title">Жильё и образ жизни</h2>
          <p class="cpr-cw-sub">Первый месяц жилья и питания <strong>бесплатен</strong> (корбук стр. 106), со 2-го месяца взимается аренда.</p>
        </div>
      </div>

      <div class="cpr-cw-grid-2">
        <div class="cpr-cw-field">
          <label for="cw-housing">Жильё</label>
          <select id="cw-housing" class="cpr-cw-select">
            ${HOUSING_LIST.map((h) => `<option value="${h.id}" ${state.housing === h.id ? "selected" : ""}>${esc(h.name)} (${fmtEb(h.rent)}/мес)</option>`).join("")}
          </select>
          <div class="cpr-cw-sub">${state.era2077 ? esc(hObj.env2077) : `Аренда со 2-го месяца: ${fmtEb(hObj.rent)}`}</div>
        </div>
        <div class="cpr-cw-field">
          <label for="cw-lifestyle">Образ жизни и питание</label>
          <select id="cw-lifestyle" class="cpr-cw-select">
            ${LIFESTYLE_LIST.map((l) => `<option value="${l.id}" ${state.lifestyle === l.id ? "selected" : ""}>${esc(l.name)} (${fmtEb(l.cost)}/мес)</option>`).join("")}
          </select>
          <div class="cpr-cw-sub">${state.era2077 ? esc(lObj.env2077) : `Расход со 2-го месяца: ${fmtEb(lObj.cost)}`}</div>
        </div>
      </div>

      <div class="cpr-cw-card" style="display:flex;justify-content:space-between;align-items:center;">
        <span>Обязательные ежемесячные расходы со 2-го месяца:</span>
        <strong style="color:var(--cpr-hud-accent-primary);font-family:var(--cpr-font-display);">${fmtEb(hObj.rent + lObj.cost)} / мес</strong>
      </div>

      ${rolePanel}
    </section>
  `;
}

function renderChecks(messages) {
  const icons = {
    error: "circle-exclamation",
    warn: "triangle-exclamation",
    ok: "check",
    info: "circle-info",
  };
  return `<ul class="cpr-cw-diag-list">
                ${messages.map((v) => `<li><i class="fa-solid fa-${icons[v.level] || icons.info} is-${v.level}" aria-hidden="true"></i><span>${esc(v.msg)}</span></li>`).join("")}
              </ul>`;
}

function renderStepSheet(state, drv, hasActor) {
  const issues = drv.validations.filter(
    (v) => v.level === "error" || v.level === "warn",
  );
  const roleObj = getRoleObj(state.role);
  const hObj =
    HOUSING_LIST.find((h) => h.id === state.housing) || HOUSING_LIST[1];
  const lObj =
    LIFESTYLE_LIST.find((l) => l.id === state.lifestyle) || LIFESTYLE_LIST[0];
  const lp = state.lifepath;
  const cul = LIFEPATH.cultures[lp.cultureIdx] || LIFEPATH.cultures[0];

  const trainedSkills = SKILLS.filter((sk) => (state.skills[sk.id] || 0) > 0);
  const chromeEntries = Object.entries(drv.allChrome)
    .filter(([, q]) => q > 0)
    .map(([id, q]) => ({ item: findCatalogItem("cyberware", id), qty: q }))
    .filter((x) => x.item);

  const weaponRows = [];
  for (const [id, qty] of Object.entries(drv.allWeapons)) {
    const w = findCatalogItem("weapons", id);
    if (!w || qty <= 0 || !w.skill) continue;
    const skObj = SKILL_MAP[w.skill];
    const base =
      (skObj ? getEffStat(state, skObj.stat, drv) : 0) +
      (state.skills[w.skill] || 0) +
      ((w.cls || "").includes("Умное") ? 1 : 0);
    weaponRows.push({
      name: qty > 1 ? `${w.name} ×${qty}` : w.name,
      skill: skObj ? skObj.name : "—",
      base,
      dmg: w.dmg,
      rof: w.rof,
    });
  }

  return `
    <section class="cpr-cw-panel">
      <div class="cpr-cw-panel-hdr">
        <div>
          <h2 class="cpr-cw-title">Итоговое досье</h2>
          <p class="cpr-cw-sub">${hasActor ? "Проверьте досье. Кнопка «Применить к персонажу» перенесёт данные в лист." : "Проверьте досье и скопируйте его в текстовом формате."}</p>
        </div>
        ${hasActor ? '<button type="button" class="cpr-cw-btn" data-action="copy-md"><i class="fa-solid fa-copy" aria-hidden="true"></i> Копировать текст</button>' : ""}
      </div>

      ${
        issues.length
          ? `<section class="cpr-cw-issues ${issues.some((v) => v.level === "error") ? "has-errors" : ""}">
          <strong>Проверьте перед переносом</strong>
          ${renderChecks(issues)}
        </section>`
          : ""
      }

      <div class="cpr-cw-card cpr-cw-final-id">
        <div style="display:flex;align-items:center;gap:0.75rem;">
          <span class="cpr-cw-final-portrait">${rolePortrait(state.role)}</span>
          <div>
            <div class="cpr-cw-kicker">КИБЕРПАНК ${state.era2077 ? "2077" : "2045"}</div>
            <div style="font-family:var(--cpr-font-display);font-size:1.35rem;font-weight:900;text-transform:uppercase;">${esc(state.name.trim() || "Безымянный Бегущий по Грани")}</div>
            <div class="cpr-cw-sub" style="margin:0;"><strong style="color:var(--cpr-hud-accent-primary);">${esc(roleObj.name)}</strong> (${esc(roleObj.ability)} Ранг ${state.roleRank}) ${state.notes.trim() ? `• ${esc(state.notes.trim())}` : ""}</div>
          </div>
        </div>
        <div class="cpr-cw-well" style="text-align:right;min-width:11rem;">
          <div>€$ НАЛИЧНЫЕ: <strong style="color:var(--cpr-hud-accent-primary);">${fmtEb(Math.max(0, drv.mainLeft))}</strong></div>
          <div style="font-size:0.72rem;">Жильё: ${esc(hObj.name)}</div>
          <div style="font-size:0.72rem;">Питание: ${esc(lObj.name)}</div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:0.3rem;">
        ${STAT_KEYS.map((k) => {
          const eff = getEffStat(state, k, drv);
          return `<div class="cpr-cw-well"><div class="cpr-cw-well-label">${STAT_META[k].label}</div><div class="cpr-cw-well-val is-cyan">${eff}</div></div>`;
        }).join("")}
      </div>

      ${
        weaponRows.length > 0
          ? `
        <div class="cpr-cw-list">
          <table class="cpr-cw-table">
            <thead><tr><th>Оружие</th><th>Навык</th><th>База</th><th>Урон</th><th>СКА</th></tr></thead>
            <tbody>
              ${weaponRows.map((w) => `<tr><td><strong>${esc(w.name)}</strong></td><td>${esc(w.skill)}</td><td><strong style="color:var(--cpr-hud-accent-primary);">+${w.base}</strong></td><td>${esc(w.dmg)}</td><td>${w.rof}</td></tr>`).join("")}
            </tbody>
          </table>
        </div>
      `
          : ""
      }

      ${
        state.role === "netrunner" && state.era2077
          ? `
        <div class="cpr-cw-card">
          <div class="cpr-cw-kicker" style="margin-bottom:0.3rem;">СКРИПТЫ 2077 (ИНТЕРФЕЙС 4 · 3 СЕТ. ДЕЙСТВИЯ)</div>
          <div class="cpr-cw-grid-2">
            ${QUICKHACKS_2077.map((q) => `<div style="font-size:0.73rem;"><strong style="color:var(--cpr-hud-accent-primary);">СЛ ${q.dv} ${esc(q.name)}:</strong> ${esc(q.eff)}</div>`).join("")}
          </div>
        </div>
      `
          : ""
      }

      <div class="cpr-cw-grid-2">
        <div class="cpr-cw-card">
          <div class="cpr-cw-red-label" style="margin-bottom:0.35rem;">НАВЫКИ (${trainedSkills.length + 1})</div>
          <div style="display:flex;flex-wrap:wrap;gap:0.25rem;">
            <span class="cpr-cw-badge is-ok">${esc(lp.nativeLang)} (родн.): ${state.stats.INT + 4}</span>
            ${trainedSkills
              .map((sk) => {
                const tot =
                  getEffStat(state, sk.stat, drv) + (state.skills[sk.id] || 0);
                return `<span class="cpr-cw-badge">${esc(sk.name)}: <strong style="margin-left:0.2rem;color:var(--cpr-hud-accent-primary);">${tot}</strong></span>`;
              })
              .join("")}
          </div>
        </div>
        <div class="cpr-cw-card">
          <div class="cpr-cw-red-label" style="margin-bottom:0.35rem;">КИБЕРИМПЛАНТЫ (${chromeEntries.length}) &amp; ПУТЬ</div>
          <div style="font-size:0.75rem;line-height:1.45;">
            <div><strong>Хром:</strong> ${chromeEntries.length ? chromeEntries.map((c) => `${esc(c.item.name)}${c.qty > 1 ? ` ×${c.qty}` : ""}`).join(", ") : "Нет"}</div>
            <div><strong>Происхождение:</strong> ${esc(cul.region)} (${esc(lp.nativeLang)})</div>
            <div><strong>Цель:</strong> ${esc(lp.lifeGoal)}</div>
          </div>
        </div>
      </div>

      ${(() => {
        if (!hasChosenWizardClothing(state)) return "";
        const fp = state.fashionPreset || createDefaultFashionPresetState();
        const resolved = resolveWizardFashionToWardrobe(state);
        const presetLabel = fp.name?.trim() || suggestFashionPresetName(state);
        const slotNum = (Number(fp.wardrobeSlotIdx) || 0) + 1;
        return `
          <div class="cpr-cw-card cpr-cw-sheet-fashion">
            <div class="cpr-cw-sheet-fashion-info">
              <div class="cpr-cw-kicker">ОДЕЖДА И ПРЕСЕТ ГАРДЕРОБА 2077</div>
              <div class="cpr-cw-preset-chips" style="margin-top:0.3rem;">
                ${resolved.items
                  .map(
                    (it) =>
                      `<span class="cpr-cw-badge is-cyan">${esc(it.shortLabel)}${it.qty > 1 ? ` ×${it.qty}` : ""}</span>`,
                  )
                  .join("")}
              </div>
              <div class="cpr-cw-sub" style="margin-top:0.25rem;">
                Пресет: <strong>«${esc(presetLabel)}»</strong>
                ${fp.saveToWardrobe !== false ? `· запишется в <strong>Гардероб 2077 (Слот ${slotNum})</strong>` : "· запись в Гардероб 2077 отключена"}
              </div>
            </div>
            <div class="cpr-cw-sheet-fashion-actions">
              ${
                fp.savedPresetId
                  ? '<span class="cpr-cw-badge is-ok">✓ Сохранён в библиотеку</span>'
                  : '<button type="button" class="cpr-cw-btn is-primary" data-action="save-fashion-preset"><i class="fa-solid fa-floppy-disk" aria-hidden="true"></i> Сохранить этот пресет</button>'
              }
            </div>
          </div>
        `;
      })()}
    </section>
  `;
}

export function renderWizardShellHtml(
  state,
  drv,
  { hasActor, isApplying, savedClothingPresets = [] },
) {
  const roleObj = getRoleObj(state.role);
  const cleanName = state.name.trim() || "V";
  const isLast = state.step === STEPS.length - 1;

  let stepHtml = "";
  const id = STEPS[state.step].id;
  if (id === "setup") stepHtml = renderStepSetup(state);
  else if (id === "lifepath") stepHtml = renderStepLifepath(state);
  else if (id === "stats") stepHtml = renderStepStats(state, drv);
  else if (id === "skills") stepHtml = renderStepSkills(state, drv);
  else if (id === "gear") {
    stepHtml = renderStepGear(state, drv, savedClothingPresets);
  } else if (id === "chrome") stepHtml = renderStepChrome(state, drv);
  else if (id === "life") stepHtml = renderStepLife(state);
  else if (id === "sheet") {
    stepHtml = renderStepSheet(state, drv, hasActor);
  }

  const statsOK =
    state.method !== "complete" || drv.statSum === state.statBudget;
  const next = STEPS[state.step + 1];
  return `
    <div class="cpr-cw-root" role="region" aria-label="${state.era2077 ? "CP77 // МАСТЕР ПЕРСОНАЖА" : "Мастер персонажа 2045"}">
      <nav aria-label="Этапы создания персонажа">
        <ol class="cpr-cw-tabs">
          ${STEPS.map(
            (s, idx) => `<li>
            <button type="button" class="cpr-cw-step-btn" data-action="goto-step" data-step="${idx}" title="${esc(s.title)}" ${idx === state.step ? 'aria-current="step"' : ""}>
              <span aria-hidden="true">${String(s.num).padStart(2, "0")}</span>${STEP_LABELS[s.id]}
            </button>
          </li>`,
          ).join("")}
        </ol>
      </nav>
      <div class="cpr-cw-body">
        <aside class="cpr-cw-aside" tabindex="0" aria-label="Досье персонажа">
          <div class="cpr-cw-dossier">
            ${rolePortrait(state.role)}
            <div class="cpr-cw-id-tag"><i class="fa-solid fa-location-dot" aria-hidden="true"></i> Найт-Сити &nbsp; / &nbsp; ${state.era2077 ? "2077" : "2045"}</div>
            <div class="cpr-cw-nameplate">
              <span>${esc(cleanName)}</span>
              <strong>${esc(roleObj.name)} &nbsp; / &nbsp; Ранг ${state.roleRank}</strong>
            </div>
          </div>
          <div class="cpr-cw-readout">
            <div class="cpr-cw-vitals">
              <div><small>Здоровье</small><b>${drv.health ?? drv.hp}</b> / ${drv.hp}
                <div class="cpr-cw-hp-bar" aria-hidden="true">${'<span class="cpr-cw-hp-seg"></span>'.repeat(10)}</div>
              </div>
              <div><small>Человечность</small><b>${drv.curHum}</b> / ${drv.maxHum}
                <div class="cpr-cw-humanity" aria-hidden="true" style="--cw-hum:${Math.min(100, Math.max(0, (100 * drv.curHum) / Math.max(1, drv.maxHum)))}%"></div>
              </div>
            </div>
            <div class="cpr-cw-ledger">
              <div>Характеристики <b class="${statsOK ? "" : "is-warn"}">${drv.statSum}${state.method === "complete" ? ` / ${state.statBudget}` : ""}</b></div>
              <div>Навыки <b class="${drv.skillPts > state.skillBudget ? "is-error" : drv.skillPts < state.skillBudget ? "is-warn" : ""}">${drv.skillPts} / ${state.skillBudget}</b></div>
              <div>Евробаксы <b class="${drv.mainLeft < 0 ? "is-error" : ""}">${fmtEb(drv.mainLeft)}</b></div>
              ${state.method === "complete" ? `<div>Стиль <b class="${drv.fashionLeft < 0 ? "is-error" : ""}">${fmtEb(drv.fashionLeft)}</b></div>` : ""}
              ${state.sellSoul ? `<div>Душа · импланты <b class="is-error">${fmtEb(drv.soulLeft)}</b></div>` : ""}
            </div>
            <div class="cpr-cw-ledger">
              <div>Броня · голова / тело <b>${drv.headSp} / ${drv.bodySp}</b></div>
              <div>Шаг / бег <b>${drv.effMove * 2} м / ${drv.effMove * 4} м</b></div>
              <div>Тяжёлая рана <b>≤ ${drv.seriousWound}</b></div>
              <div>Испытание смерти <b>&lt; ${drv.deathSave}</b></div>
              ${state.era2077 ? `<div>Нейропорт · защита <b>СЛ ${drv.slots.selfIceDv || 6}</b></div>` : ""}
              <div>Эмпатия <b class="is-${drv.psychStatus.level}">${drv.effEmp} · ${esc(drv.psychStatus.text)}</b></div>
            </div>
            <div class="cpr-cw-review">
              <img src="${imgUrl("nc-map.jpg")}" class="cpr-cw-map" aria-hidden="true" alt=""/>
              <span class="cpr-cw-kicker">Проверка персонажа</span>
              ${renderChecks(drv.validations)}
            </div>
          </div>
        </aside>
        <div class="cpr-cw-scroll">${stepHtml}</div>
      </div>
      <footer class="cpr-cw-footer">
        <div class="cpr-cw-era" role="radiogroup" aria-label="Эпоха">
          <label><input type="radio" name="cw_era" id="cw-era-2045" value="2045" ${!state.era2077 ? "checked" : ""}/><span>2045</span></label>
          <label><input type="radio" name="cw_era" id="cw-era-2077" value="2077" ${state.era2077 ? "checked" : ""}/><span>2077</span></label>
        </div>
        <button type="button" class="cpr-cw-btn cpr-cw-quiet" data-action="reset-all"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i> Сбросить</button>
        ${hasActor ? '<button type="button" class="cpr-cw-btn cpr-cw-quiet" data-action="skip-to-sheet">Пропустить и открыть лист</button>' : ""}
        <div class="cpr-cw-actions">
          ${state.step ? '<button type="button" class="cpr-cw-btn" data-action="prev-step"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Назад</button>' : ""}
          <button type="button" class="cpr-cw-btn is-primary" data-action="${isLast && hasActor ? "apply-actor" : "next-step"}" ${isApplying ? "disabled" : ""}>
            ${isLast ? (hasActor ? (isApplying ? "Запись…" : "ПРИМЕНИТЬ К ПЕРСОНАЖУ") : "Копировать текст") : `Далее <span>· ${STEP_LABELS[next.id]}</span> <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>`}
          </button>
        </div>
      </footer>
    </div>
  `;
}
