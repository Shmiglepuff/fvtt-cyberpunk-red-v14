import { ledgerChange } from "../../../blocks/actor-ledger.js";
import { dt } from "../../../../gm-console/apps/downtime-text.js";
import { humanity } from "../../../../gm-console/core/downtime.js";
import CPR from "../../../../system/config.js";
import SystemUtils from "../../../../utils/cpr-systemUtils.js";
import CPRDocumentBrowser from "../../../../apps/browser/cpr-document-browser.js";

export {
  RIPPERDOC_BODY_VARIANTS,
  RIPPERDOC_ZONES,
  buildCyanLadder,
  buildHumanityLadder,
  buildRipperdocData,
  resolveBodyVariant,
  valueToLadderTopPct,
} from "./character-ripperdoc-data.js";

const DialogV2 = foundry?.applications?.api?.DialogV2;
const Roll = foundry?.dice?.Roll ?? globalThis.Roll;

/**
 * Interactive Ripperdoc Body-Map mechanics for CPRCharacterActorSheet:
 * - Open pre-filtered Ripperdoc Catalog (CPRDocumentBrowser)
 * - Click any empty `+` slot to install owned cyberware, open catalog, or create chrome
 * - Cyberpunk RED Therapy mechanic (Standard 2d6 / 500 eb, Extreme 4d6 / 1000 eb)
 * - Interactive hover & click sync between anatomical zones and central body SVG
 */

function escapeHtml(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
 * Open CPR's Document Browser pre-filtered to Cyberware (optionally scoped to a
 * specific anatomical cyberware type) with the shopping cart linked to this actor.
 *
 * @param {object} sheet
 * @param {string} [zoneType]
 */
export function openRipperdocBrowser(sheet, zoneType = "") {
  const browser = new CPRDocumentBrowser({ mode: "item" });
  browser.filterState.types.cyberware = "only";
  if (zoneType && CPR.cyberwareTypes?.[zoneType]) {
    browser.filterState.sets.cyberware = {
      cyberwareType: { [zoneType]: "only" },
    };
  }
  if (sheet?.actor?.id) {
    browser.cartActorId = sheet.actor.id;
  }
  browser.render({ force: true });
}

/**
 * Create a new owned cyberware item pre-configured for `zoneType` and open its sheet.
 *
 * @param {object} sheet
 * @param {string} zoneType
 */
export async function createZoneCyberware(sheet, zoneType) {
  if (!sheet?.isEditable || !sheet.actor) return null;
  const typeLabel = SystemUtils.Localize(
    CPR.cyberwareTypes?.[zoneType] ?? "CPR.global.itemTypes.cyberware",
  );
  const isCoreContainer = [
    "fashionware",
    "cyberwareInternal",
    "cyberwareExternal",
  ].includes(zoneType);
  const created = await sheet.actor.createEmbeddedDocuments("Item", [
    {
      name: SystemUtils.Format("CPR.actorSheets.commonActions.new", {
        item: typeLabel,
      }),
      type: "cyberware",
      system: {
        type: zoneType,
        isFoundational: !isCoreContainer,
      },
    },
  ]);
  const item = created?.[0];
  item?.sheet?.render({ force: true });
  return item ?? null;
}

/**
 * Open the Ripperdoc Zone Install Picker when the user clicks an empty `+` slot
 * in a specific anatomical zone. Lists any owned uninstalled cyberware for that
 * zone with 1-click official install, plus instant buttons to open the Ripperdoc
 * Catalog or create a custom implant.
 *
 * @param {object} sheet
 * @param {string} zoneType
 */
export async function openZoneInstallPicker(sheet, zoneType) {
  if (!sheet?.actor) return;
  const actor = sheet.actor;
  const zoneLabel = SystemUtils.Localize(
    CPR.cyberwareTypes?.[zoneType] ?? "CPR.global.itemTypes.cyberware",
  );
  const uninstalled = (actor.itemTypes?.cyberware ?? []).filter(
    (cw) =>
      cw.system?.type === zoneType &&
      !cw.system?.isInstalled &&
      !cw.system?.core,
  );

  const canCreate =
    sheet.isEditable &&
    (game.user.isGM ||
      Boolean(game.settings.get(game.system.id, "playersCreateInventory")));

  let listHtml;
  if (uninstalled.length > 0 && sheet.isEditable) {
    const rows = uninstalled
      .map((cw) => {
        const roleTag = cw.system.isFoundational
          ? SystemUtils.Localize("CPR.characterSheet.ripperdoc.foundationalTag")
          : SystemUtils.Localize("CPR.characterSheet.ripperdoc.optionTag");
        const hlText = `${cw.system.humanityLoss?.static ?? 0} (${cw.system.humanityLoss?.roll ?? "0"})`;
        const installBtnLabel = SystemUtils.Localize(
          "CPR.characterSheet.ripperdoc.installNow",
        );
        return `
          <div class="cpr-ripper-picker-row">
            <img class="cpr-ripper-picker-img" src="${escapeHtml(cw.img)}" alt="" />
            <div class="cpr-ripper-picker-info">
              <div class="cpr-ripper-picker-name">${escapeHtml(cw.name)}</div>
              <div class="cpr-ripper-picker-meta">
                <span class="cpr-ripper-picker-tag">${escapeHtml(roleTag)}</span>
                <span>HL: ${escapeHtml(hlText)}</span>
              </div>
            </div>
            <button type="button" class="cpr-ripper-picker-install" data-install-id="${escapeHtml(cw.id)}">
              <i class="fa-solid fa-plug-circle-plus"></i> ${escapeHtml(installBtnLabel)}
            </button>
          </div>`;
      })
      .join("");
    listHtml = `<div class="cpr-ripper-picker-list">${rows}</div>`;
  } else {
    listHtml = `<p class="cpr-ripper-picker-empty">${escapeHtml(
      SystemUtils.Localize("CPR.characterSheet.ripperdoc.noOwnedForZone"),
    )}</p>`;
  }

  const content = `
    <div class="cpr-ripper-picker">
      <div class="cpr-ripper-picker-head">
        <span>${escapeHtml(zoneLabel)}</span>
      </div>
      ${listHtml}
    </div>`;

  const buttons = [
    {
      action: "browser",
      icon: "fa-solid fa-microchip",
      label: SystemUtils.Localize("CPR.characterSheet.ripperdoc.openCatalog"),
    },
  ];
  if (canCreate) {
    buttons.push({
      action: "create",
      icon: "fa-solid fa-plus",
      label: SystemUtils.Localize("CPR.characterSheet.ripperdoc.createImplant"),
    });
  }
  buttons.push({
    action: "close",
    icon: "fa-solid fa-xmark",
    label: SystemUtils.Localize("CPR.dialog.common.cancel"),
  });

  let selectedInstallId = null;

  const choice = await DialogV2.wait({
    window: {
      title: `${SystemUtils.Localize("CPR.characterSheet.ripperdoc.installTitle")} // ${zoneLabel}`,
    },
    classes: ["cpr", "cpr-dialog", "cpr-ripper-dialog"],
    position: { width: 440 },
    content,
    buttons,
    rejectClose: false,
    render: (_event, dialog) => {
      const el = dialog?.element ?? dialog;
      el?.querySelectorAll(".cpr-ripper-picker-install").forEach((btn) => {
        btn.addEventListener("click", async () => {
          selectedInstallId = btn.dataset.installId;
          await dialog.close();
        });
      });
    },
  });

  if (selectedInstallId) {
    await actor.installCyberware(selectedInstallId);
    return;
  }
  if (choice === "browser") {
    openRipperdocBrowser(sheet, zoneType);
  } else if (choice === "create") {
    await createZoneCyberware(sheet, zoneType);
  }
}

/**
 * Cyberpunk RED Therapy mechanic (Core Rulebook p. 230):
 * Restores 2d6 Humanity (Standard, 500 eb) or 4d6 Humanity (Extreme, 1000 eb),
 * clamped to `humanity.max`, updates current EMP, optionally deducts eb from
 * wealth ledger, and posts a stylized chat result card.
 *
 * @param {object} sheet
 */
export async function openTherapyDialog(sheet) {
  if (!sheet?.isEditable || !sheet.actor) return;
  const actor = sheet.actor;
  const hum = actor.system?.derivedStats?.humanity;
  if (!hum) return;

  const currentHum = Number(hum.value) || 0;
  const maxHum = Number(hum.max) || 0;
  const wealth = Number(actor.system?.wealth?.value) || 0;

  if (currentHum >= maxHum) {
    SystemUtils.DisplayMessage(
      "info",
      SystemUtils.Localize("CPR.characterSheet.ripperdoc.therapyAlreadyMax"),
    );
    return;
  }

  const content = `
    <div class="cpr-ripper-therapy-form">
      <div class="cpr-ripper-therapy-stat">
        <span>${escapeHtml(SystemUtils.Localize("CPR.characterSheet.leftPane.humanity"))}:</span>
        <strong>${currentHum} / ${maxHum}</strong>
        <span class="cpr-ripper-therapy-eb">(${wealth.toLocaleString()} eb)</span>
      </div>
      <label class="cpr-ripper-therapy-option">
        <input type="radio" name="therapyTier" value="standard" checked />
        <span>
          <strong>${escapeHtml(SystemUtils.Localize("CPR.characterSheet.ripperdoc.therapyStandard"))}</strong>
          <small>2d6 HUM · 500 eb</small>
        </span>
      </label>
      <label class="cpr-ripper-therapy-option">
        <input type="radio" name="therapyTier" value="extreme" />
        <span>
          <strong>${escapeHtml(SystemUtils.Localize("CPR.characterSheet.ripperdoc.therapyExtreme"))}</strong>
          <small>4d6 HUM · 1,000 eb</small>
        </span>
      </label>
      <label class="cpr-ripper-therapy-check">
        <input type="checkbox" name="elapsed" /><span>${escapeHtml(dt("course"))}</span>
      </label>
      <label class="cpr-ripper-therapy-check">
        <input type="checkbox" name="payEurobucks" checked />
        <span>${escapeHtml(SystemUtils.Localize("CPR.characterSheet.ripperdoc.therapyDeductEb"))}</span>
      </label>
    </div>`;

  const result = await DialogV2.wait({
    window: {
      title: SystemUtils.Localize("CPR.characterSheet.ripperdoc.therapyTitle"),
    },
    classes: ["cpr", "cpr-dialog", "cpr-ripper-dialog"],
    position: { width: 390 },
    content,
    rejectClose: false,
    buttons: [
      {
        action: "confirm",
        icon: "fa-solid fa-heart-pulse",
        label: SystemUtils.Localize("CPR.characterSheet.ripperdoc.therapyRun"),
        default: true,
        callback: (_event, button) => {
          const form = button.form;
          const tier =
            form?.querySelector('input[name="therapyTier"]:checked')?.value ??
            "standard";
          const pay = Boolean(
            form?.querySelector('input[name="payEurobucks"]')?.checked,
          );
          return {
            tier,
            pay,
            elapsed: form?.querySelector('[name="elapsed"]')?.checked,
          };
        },
      },
      {
        action: "cancel",
        icon: "fa-solid fa-xmark",
        label: SystemUtils.Localize("CPR.dialog.common.cancel"),
      },
    ],
  });

  if (!result || typeof result !== "object") return;

  const isExtreme = result.tier === "extreme";
  const formula = isExtreme ? "4d6" : "2d6";
  const cost = isExtreme ? 1000 : 500;
  const tierLabel = SystemUtils.Localize(
    isExtreme
      ? "CPR.characterSheet.ripperdoc.therapyExtreme"
      : "CPR.characterSheet.ripperdoc.therapyStandard",
  );

  if (!result.elapsed) return ui.notifications.warn(dt("short"));
  if (result.pay && actor.system.wealth.value < cost)
    return ui.notifications.warn(dt("broke"));
  const roll = await new Roll(formula).evaluate();
  const live = actor.system.derivedStats.humanity;
  if (live.value >= live.max) return ui.notifications.warn(dt("full"));
  if (result.pay && actor.system.wealth.value < cost)
    return ui.notifications.warn(dt("broke"));
  const {
    value: nextHum,
    emp: nextEmp,
    delta: healed,
  } = humanity(live.value, live.max, roll.total);
  await actor.update({
    "system.derivedStats.humanity.value": nextHum,
    "system.stats.emp.value": nextEmp,
    ...(result.pay ? ledgerChange(actor, "wealth", -cost, tierLabel) : {}),
  });
  const chatHtml = `
    <div class="cpr-ripper-therapy-card">
      <div class="cpr-ripper-therapy-card-head">
        <i class="fa-solid fa-brain"></i>
        <span>${escapeHtml(tierLabel)}</span>
      </div>
      <div class="cpr-ripper-therapy-card-body">
        <div>+${healed} HUM (${formula}) → <strong>${nextHum} / ${live.max}</strong></div>
        <div>EMP: <strong>${nextEmp}</strong>${result.pay ? ` · -${cost} eb` : ""}</div>
      </div>
    </div>`;

  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: chatHtml,
  });
}

/**
 * Persist the actor's preferred 3D Ripperdoc body silhouette (`female` | `male`)
 * in an actor flag (synchronized with the Inventory tab avatar).
 *
 * @param {object} sheet
 * @param {"female"|"male"} variant
 */
export async function setRipperdocBodyVariant(sheet, variant) {
  if (!["female", "male"].includes(variant)) return;
  if (sheet?.isEditable && typeof sheet.actor?.setFlag === "function") {
    await sheet.actor.setFlag(game.system.id, "ripperdocBody", variant);
  }
}

/**
 * Bind hover highlighting on the 9 anatomical cyberware zones, updating the
 * live telemetry readout bar under the 3D cybernetic body.
 *
 * @param {HTMLElement} root
 */
export function bindRipperdocHoverSync(root) {
  const stage = root?.querySelector(".cpr-ripper-stage");
  if (!stage) return;

  const telemetryEl = stage.querySelector(".cpr-ripper-telemetry-live");
  const defaultTelemetry = telemetryEl?.dataset?.defaultText ?? "";

  const setActiveZone = (zone) => {
    stage.querySelectorAll(".cpr-ripper-zone").forEach((el) => {
      el.classList.toggle("is-hotspot-active", Boolean(zone) && el === zone);
    });
    if (!telemetryEl) return;
    const liveText = zone?.dataset?.telemetry;
    if (liveText) {
      telemetryEl.textContent = liveText;
      telemetryEl.classList.add("is-zone-locked");
    } else {
      telemetryEl.textContent = defaultTelemetry;
      telemetryEl.classList.remove("is-zone-locked");
    }
  };

  stage.addEventListener("mouseover", (event) => {
    const zone = event.target?.closest?.(".cpr-ripper-zone");
    if (zone && stage.contains(zone)) {
      setActiveZone(zone);
    }
  });

  stage.addEventListener("mouseleave", () => {
    setActiveZone(null);
  });
}
