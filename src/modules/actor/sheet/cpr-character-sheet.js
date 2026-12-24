import { bindCharacterExtensions } from "./blocks/character/character-extensions.js";
import { bindCharacterProfile } from "./blocks/character/character-profile.js";
import CPRActorSheet from "./cpr-actor-sheet.js";
import CPR from "../../system/config.js";
import {
  cycleEquipState,
  installUninstallCyberwareAction,
  repairCharacterArmor,
  setCharacterMaxHp,
  setItemEquipState,
} from "./blocks/character/character-equipment.js";
import {
  promptSetLifepath,
  updateCharacterEurobucks,
  updateCharacterItemAmount,
  updateCharacterRoleAbility,
  updateCharacterSkill,
  updateCharacterWeaponAmmo,
} from "./blocks/character/character-inline-edits.js";
import {
  executeCyberdeckProgram,
  toggleCharacterFightState,
} from "./blocks/character/character-netrunning.js";
import {
  manageCharacterEffect,
  toggleCharacterSectionVisibility,
} from "./blocks/character/character-effects-sections.js";
import {
  adjustCharacterHp,
  applyGearQuickFilter,
  applySkillQuickFilter,
  buildCharacterHudData,
  burnCharacterLuck,
  cycleCprTheme,
  restoreCharacterLuck,
  rollCharacterInitiative,
  toggleAllCollapsibleSections,
} from "./blocks/character/character-hud.js";
import {
  RIPPERDOC_BODY_VARIANTS,
  bindRipperdocHoverSync,
  buildRipperdocData,
  openRipperdocBrowser,
  openTherapyDialog,
  openZoneInstallPicker,
  setRipperdocBodyVariant,
} from "./blocks/character/character-ripperdoc.js";
import {
  buildGearLoadoutData,
  openGearCatalog,
  openGearSlotPicker,
  setInventoryHeroMode,
  unequipGearItem,
} from "./blocks/character/character-gear.js";
import {
  attachHologramZoomPan,
  buildHologramWardrobeData,
  openWardrobe2077Modal,
  readSheetWardrobeState,
  getWardrobeIconicSets,
  getIconicSetOwnership,
  saveActorWardrobeState,
  patchWardrobeDollInPlace,
} from "./blocks/character/character-wardrobe.js";
import {
  executeQuickhack2077,
  injectImmunoblocker2077,
  rollNeuroportEject,
  rollNeuroportJackIn,
} from "./blocks/character/character-quickhacks.js";
import {
  computeNeuroportProfile,
  getWorldEraMode,
} from "../../system/era-2077.js";
import CPRNetrunningDeckApp from "../../apps/netrunning/cpr-netrunning-deck.js";
import { canAccessNetrunningDeck } from "../../apps/netrunning/netrunning-engine.js";

const { Tabs } = foundry.applications.ux;

/**
 * Character sheet shell delegating equipment, inline edits, netrunning, and
 * effect/section controls to modular blocks under
 * `src/modules/actor/sheet/blocks/character/`.
 *
 * @extends {CPRActorSheet}
 */
export default class CPRCharacterActorSheet extends CPRActorSheet {
  /** @inheritDoc */
  static DEFAULT_OPTIONS = {
    position: {
      width: 1050,
      height: 850,
    },
  };

  /** @inheritDoc */
  static PARTS = {
    form: {
      template: `systems/${CPR.systemId}/templates/actor/cpr-character-sheet.hbs`,
      scrollable: [
        ".right-content-section",
        ".bottom-content-section",
        ".cp-panel",
      ],
    },
  };

  #extensionContext;

  #rightTab = "skills";

  #bottomTab = "fight";

  #skillFilterMode = "all";

  #gearFilterMode = "all";

  #fxDisabled = false;

  #ripperManifestCollapsed = false;

  #ripperBodyOverride = "";

  #ripperFocusMode = false;

  #gearFocusMode = false;

  #gearHeroOverride = "";

  get bodyVariantOverride() {
    return this.#ripperBodyOverride;
  }

  setLocalBodyVariant(variant) {
    if (variant !== "female" && variant !== "male") return;
    this.#ripperBodyOverride = variant;
  }

  async _prepareContext(options) {
    const actorSheetData = await super._prepareContext(options);
    const netRoleSelectOptions = {};
    this.actor.itemTypes.role.forEach((role) => {
      netRoleSelectOptions[role.id] = role.system.mainRoleAbility;
    });
    const activeTheme =
      document?.documentElement?.getAttribute("data-cpr-theme") ||
      game.settings.get(game.system.id, "theme") ||
      "nightcity";
    const hudData = buildCharacterHudData(this.actor, {
      skillFilterMode: this.#skillFilterMode,
      gearFilterMode: this.#gearFilterMode,
      activeTheme,
      fxDisabled: this.#fxDisabled,
    });
    const ripperdocData = buildRipperdocData(this.actor, {
      bodyVariant: this.#ripperBodyOverride,
      manifestCollapsed: this.#ripperManifestCollapsed,
    });
    const gearLoadoutData = buildGearLoadoutData(this.actor, {
      wardrobe: readSheetWardrobeState(this.actor, game.user.isGM),
      heroMode: this.#gearHeroOverride,
      bodyVariant: this.#ripperBodyOverride,
    });
    const ownedClothes = new Set(gearLoadoutData.wardrobe.unlockedIds);
    const showWardrobeSets =
      game.user.isGM ||
      getWardrobeIconicSets().some(
        (set) => getIconicSetOwnership(set, ownedClothes).unlocked,
      );
    const eraMode = getWorldEraMode();
    const neuroport = computeNeuroportProfile(this.actor);
    const cp2077 = {
      eraMode,
      is2077: eraMode === "2077",
      neuroport,
      isNetrunner: neuroport.interfaceRank > 0,
      canOpenNetDeck:
        neuroport.interfaceRank > 0 &&
        canAccessNetrunningDeck(this.actor, game?.user),
    };
    this.#extensionContext = {
      hudData,
      cp2077,
      gearLoadoutData,
      ripperdocData,
      fightData: actorSheetData.fightData,
    };
    return {
      ...actorSheetData,
      showWardrobeSets,
      canCreatePackItems:
        this.isEditable &&
        (game.user.isGM ||
          game.settings.get(game.system.id, "playersCreateInventory")),
      netRoleSelectOptions,
      hudData,
      ripperdocData,
      gearLoadoutData,
      cp2077,
    };
  }

  _attachPartListeners(partId, htmlElement, options) {
    super._attachPartListeners(partId, htmlElement, options);
    const root = htmlElement;
    if (!root) return;
    const sheetEl = root.matches?.(".actor-sheet")
      ? root
      : (root.querySelector(".actor-sheet") ??
        root.closest?.(".actor-sheet") ??
        this.element?.querySelector?.(".actor-sheet") ??
        root);

    new Tabs({
      navSelector: ".navtabs-right",
      contentSelector: ".right-content-section",
      initial: this.#rightTab,
      callback: (_event, _tabs, active) => {
        this.#rightTab = active;
        if (active !== "cyberware" && this.#ripperFocusMode) {
          this.#ripperFocusMode = false;
          sheetEl.classList.remove("is-ripper-focus");
          const focusBtn = root.querySelector(".cpr-ripper-focus-btn");
          focusBtn?.classList.remove("is-active");
          focusBtn?.setAttribute("aria-pressed", "false");
          const icon = focusBtn?.querySelector("i");
          if (icon) icon.className = "fa-solid fa-expand";
        }
        if (active !== "gear" && this.#gearFocusMode) {
          this.#gearFocusMode = false;
          sheetEl.classList.remove("is-gear-focus");
          const gearFocusBtn = root.querySelector(".cpr-inv-focus-btn");
          gearFocusBtn?.classList.remove("is-active");
          gearFocusBtn?.setAttribute("aria-pressed", "false");
          const icon = gearFocusBtn?.querySelector("i");
          if (icon) icon.className = "fa-solid fa-expand";
        }
      },
    }).bind(root);
    new Tabs({
      navSelector: ".navtabs-bottom",
      contentSelector: ".bottom-content-section",
      initial: this.#bottomTab,
      callback: (_event, _tabs, active) => {
        this.#bottomTab = active;
      },
    }).bind(root);

    // Non-mutating UI navigation & visibility controls remain available to observers.
    this._on(".navtabs-right", "click", () => this._clearContentFilter(), root);
    this._on(
      ".toggle-section-visibility",
      "click",
      (event) => this._toggleSectionVisibility(event),
      root,
    );
    this._on(
      ".cpr-hud-filter-pill[data-skill-filter]",
      "click",
      (event) => {
        const mode = event.currentTarget?.dataset?.skillFilter ?? "all";
        this.#skillFilterMode = mode;
        applySkillQuickFilter(root, mode);
      },
      root,
    );
    this._on(
      ".cpr-hud-filter-pill[data-gear-filter]",
      "click",
      (event) => {
        const mode = event.currentTarget?.dataset?.gearFilter ?? "all";
        this.#gearFilterMode = mode;
        applyGearQuickFilter(root, mode);
      },
      root,
    );
    this._on(
      ".cpr-hud-collapse-all",
      "click",
      (event) => {
        const prefix = event.currentTarget?.dataset?.sectionPrefix;
        const expand = event.currentTarget?.dataset?.expand === "true";
        if (prefix) toggleAllCollapsibleSections(this, prefix, expand);
      },
      root,
    );
    this._on(".cpr-hud-theme-cycle", "click", () => cycleCprTheme(), root);
    this._on(
      ".cpr-hud-fx-toggle",
      "click",
      (event) => {
        this.#fxDisabled = !this.#fxDisabled;
        sheetEl.classList.toggle("cpr-fx-off", this.#fxDisabled);
        event.currentTarget?.classList.toggle("is-active", !this.#fxDisabled);
        event.currentTarget?.setAttribute(
          "aria-pressed",
          String(!this.#fxDisabled),
        );
      },
      root,
    );

    // Re-apply active non-destructive quick filters after sheet re-render.
    if (this.#skillFilterMode !== "all") {
      applySkillQuickFilter(root, this.#skillFilterMode);
    }
    if (this.#gearFilterMode !== "all") {
      applyGearQuickFilter(root, this.#gearFilterMode);
    }

    // Re-apply Ripperdoc / Inventory full-focus states after sheet re-render.
    if (this.#ripperFocusMode && this.#rightTab === "cyberware") {
      sheetEl.classList.add("is-ripper-focus");
      const focusBtn = root.querySelector(".cpr-ripper-focus-btn");
      focusBtn?.classList.add("is-active");
      focusBtn?.setAttribute("aria-pressed", "true");
      const icon = focusBtn?.querySelector("i");
      if (icon) icon.className = "fa-solid fa-compress";
    }
    if (this.#gearFocusMode && this.#rightTab === "gear") {
      sheetEl.classList.add("is-gear-focus");
      const gearFocusBtn = root.querySelector(".cpr-inv-focus-btn");
      gearFocusBtn?.classList.add("is-active");
      gearFocusBtn?.setAttribute("aria-pressed", "true");
      const icon = gearFocusBtn?.querySelector("i");
      if (icon) icon.className = "fa-solid fa-compress";
    }

    // Inventory Paper-Doll interactive controls (focus toggle, backpack scroll, tab jumps, slot picker).
    this._on(
      ".cpr-inv-focus-btn",
      "click",
      (event) => {
        this.#gearFocusMode = !this.#gearFocusMode;
        sheetEl.classList.toggle("is-gear-focus", this.#gearFocusMode);
        const btn = event.currentTarget;
        btn?.classList.toggle("is-active", this.#gearFocusMode);
        btn?.setAttribute("aria-pressed", String(this.#gearFocusMode));
        const icon = btn?.querySelector("i");
        if (icon) {
          icon.className = this.#gearFocusMode
            ? "fa-solid fa-compress"
            : "fa-solid fa-expand";
        }
      },
      root,
    );
    this._on(
      ".cpr-inv-open-backpack, .cpr-inv-manifest-toggle",
      "click",
      () => {
        const scroller = root.querySelector(".right-content-section");
        const bar = root.querySelector(".cpr-inv-manifest-bar");
        if (!scroller || !bar) return;
        const atTop = scroller.scrollTop < 24;
        scroller.scrollTo({
          top: atTop ? bar.offsetTop : 0,
          behavior: "smooth",
        });
        bar.classList.toggle("is-scrolled", atTop);
      },
      root,
    );
    this._on(
      ".cpr-inv-jump-tab",
      "click",
      (event) => {
        const targetTab = event.currentTarget?.dataset?.targetTab;
        if (!targetTab) return;
        const tabLink = root.querySelector(
          `.navtabs-right a[data-tab="${CSS.escape(targetTab)}"]`,
        );
        tabLink?.click();
      },
      root,
    );
    // Synchronize Female / Male body silhouette across BOTH Ripperdoc and Inventory tabs.
    const applySyncedBodyVariant = (variant, forceMercHero = false) => {
      if (!["female", "male"].includes(variant)) return;
      this.#ripperBodyOverride = variant;
      if (forceMercHero) this.#gearHeroOverride = "merc";

      // Update Ripperdoc 3D body silhouette + buttons
      const ripperStage = root.querySelector(".cpr-ripper-stage");
      const ripperImg = ripperStage?.querySelector(".cpr-ripper-body-img");
      if (ripperImg) ripperImg.src = RIPPERDOC_BODY_VARIANTS[variant];
      ripperStage
        ?.querySelectorAll(".cpr-ripper-body-switch")
        .forEach((btn) => {
          const active = btn.dataset.bodyVariant === variant;
          btn.classList.toggle("is-active", active);
          btn.setAttribute("aria-pressed", String(active));
        });

      // Update Inventory full-body dressable hologram + switcher buttons (unless pinned to Portrait)
      const invStage = root.querySelector(".cpr-inv-stage");
      const dollEl = invStage?.querySelector(".cpr-wd-doll");
      const portraitEl = invStage?.querySelector(".cpr-inv-portrait-img");
      const isPortraitActive =
        !forceMercHero &&
        (this.#gearHeroOverride === "portrait" ||
          (portraitEl && !portraitEl.classList.contains("is-hidden")));
      if (!isPortraitActive) {
        if (dollEl) {
          const wdData = buildHologramWardrobeData(
            this.actor,
            variant,
            readSheetWardrobeState(this.actor, game.user.isGM),
          );
          patchWardrobeDollInPlace(dollEl, wdData);
          dollEl.classList.remove("is-hidden");
        }
        invStage
          ?.querySelector(".cpr-wd-zoom-hud.is-sheet-hud")
          ?.classList.remove("is-hidden");
        portraitEl?.classList.add("is-hidden");
        invStage
          ?.querySelectorAll(".cpr-inv-hero-switch[data-hero-mode]")
          .forEach((btn) => {
            const active = btn.dataset.bodyVariant === variant;
            btn.classList.toggle("is-active", active);
            btn.setAttribute("aria-pressed", String(active));
          });
      }
    };

    // Interactive zoom & pan directly on the Character Sheet's Inventory hologram
    const invZoomStage = root.querySelector("[data-inv-zoom-stage]");
    const invZoomDoll = invZoomStage?.querySelector(".cpr-wd-doll");
    const invZoomReadout = invZoomStage?.querySelector("[data-inv-zoom-reset]");
    if (invZoomStage && invZoomDoll) {
      const sheetZoom = attachHologramZoomPan(invZoomStage, invZoomDoll, {
        onZoomChange: (s) => {
          if (invZoomReadout)
            invZoomReadout.textContent = `${Math.round(s * 100)}%`;
        },
        onCleanClick: () => {
          if (sheetZoom.getScale() <= 1.01) {
            openWardrobe2077Modal(this);
          }
        },
      });
      invZoomStage.querySelectorAll("[data-inv-zoom]").forEach((btn) => {
        btn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          sheetZoom.stepZoom(Number(btn.dataset.invZoom) || 0);
        });
      });
      invZoomReadout?.addEventListener("click", (ev) => {
        ev.stopPropagation();
        sheetZoom.reset();
      });
    }

    this._on(
      ".cpr-inv-hero-switch[data-hero-mode]",
      "click",
      async (event) => {
        const btn = event.currentTarget;
        const heroMode = btn?.dataset?.heroMode;
        const bodyVariant = btn?.dataset?.bodyVariant;

        if (heroMode === "portrait") {
          this.#gearHeroOverride = "portrait";
          const invStage = root.querySelector(".cpr-inv-stage");
          invStage?.querySelector(".cpr-wd-doll")?.classList.add("is-hidden");
          invStage
            ?.querySelector(".cpr-wd-zoom-hud.is-sheet-hud")
            ?.classList.add("is-hidden");
          const portraitEl = invStage?.querySelector(".cpr-inv-portrait-img");
          if (portraitEl) {
            portraitEl.src = this.actor.img || "icons/svg/mystery-man.svg";
            portraitEl.classList.remove("is-hidden");
          }
          invStage
            ?.querySelectorAll(".cpr-inv-hero-switch[data-hero-mode]")
            .forEach((b) => {
              const active = b.dataset.heroMode === "portrait";
              b.classList.toggle("is-active", active);
              b.setAttribute("aria-pressed", String(active));
            });
          await setInventoryHeroMode(this, "portrait");
          return;
        }

        if (["female", "male"].includes(bodyVariant)) {
          applySyncedBodyVariant(bodyVariant, true);
          await Promise.all([
            setRipperdocBodyVariant(this, bodyVariant),
            setInventoryHeroMode(this, "merc"),
          ]);
        }
      },
      root,
    );
    this._on(
      ".cpr-inv-open-wardrobe",
      "click",
      () => openWardrobe2077Modal(this),
      root,
    );
    this._on(
      ".cpr-wd-doll",
      "keydown",
      (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openWardrobe2077Modal(this);
        }
      },
      root,
    );
    this._on(
      ".cpr-inv-slot-pick",
      "click",
      (event) => {
        const btn = event.currentTarget;
        const slotKey = btn?.dataset?.slotKey;
        if (!slotKey) return;
        const replaceItemId =
          btn.closest?.("[data-item-id]")?.dataset?.itemId || "";
        openGearSlotPicker(this, slotKey, replaceItemId);
      },
      root,
    );
    this._on(
      ".cpr-inv-item-open",
      "click",
      (event) => {
        const itemId = event.currentTarget?.dataset?.itemId;
        if (!itemId) return;
        const item =
          this.actor.getOwnedItem?.(itemId) ?? this.actor.items?.get(itemId);
        item?.sheet?.render({ force: true });
      },
      root,
    );

    // Ripperdoc Body-Map hover sync, silhouette toggle, focus toggle, manifest fold & catalog triggers.
    bindRipperdocHoverSync(root);
    bindCharacterExtensions(this, sheetEl, this.#extensionContext, {
      hack: executeQuickhack2077,
      immuno: injectImmunoblocker2077,
      program: executeCyberdeckProgram,
    });
    bindCharacterProfile(this, sheetEl, this.#extensionContext, {
      wardrobe: openWardrobe2077Modal,
      save: saveActorWardrobeState,
      install: openZoneInstallPicker,
      equip: openGearSlotPicker,
      catalog: openGearCatalog,
    });
    this._on(
      ".cpr-ripper-focus-btn",
      "click",
      (event) => {
        this.#ripperFocusMode = !this.#ripperFocusMode;
        sheetEl.classList.toggle("is-ripper-focus", this.#ripperFocusMode);
        const btn = event.currentTarget;
        btn?.classList.toggle("is-active", this.#ripperFocusMode);
        btn?.setAttribute("aria-pressed", String(this.#ripperFocusMode));
        const icon = btn?.querySelector("i");
        if (icon) {
          icon.className = this.#ripperFocusMode
            ? "fa-solid fa-compress"
            : "fa-solid fa-expand";
        }
      },
      root,
    );
    this._on(
      ".cpr-ripper-body-switch",
      "click",
      async (event) => {
        const variant = event.currentTarget?.dataset?.bodyVariant;
        if (!["female", "male"].includes(variant)) return;
        applySyncedBodyVariant(variant, false);
        await setRipperdocBodyVariant(this, variant);
      },
      root,
    );
    this._on(
      ".cpr-ripper-manifest-toggle",
      "click",
      (event) => {
        const scroller = root.querySelector(".right-content-section");
        const bar = event.currentTarget;
        const tab = root.querySelector(
          ".right-content-section .tab.cyberware-tab > .cyberware-tab",
        );
        if (this.#ripperManifestCollapsed) {
          this.#ripperManifestCollapsed = false;
          tab?.classList.remove("is-manifest-collapsed");
          bar?.setAttribute("aria-expanded", "true");
        }
        if (scroller && bar) {
          const atTop = scroller.scrollTop < 24;
          scroller.scrollTo({
            top: atTop ? bar.offsetTop : 0,
            behavior: "smooth",
          });
          bar.classList.toggle("is-scrolled", atTop);
        }
      },
      root,
    );
    this._on(
      ".cpr-ripper-open-catalog",
      "click",
      (event) => {
        const zoneType = event.currentTarget?.dataset?.zoneType ?? "";
        openRipperdocBrowser(this, zoneType);
      },
      root,
    );
    this._on(
      ".cpr-ripper-slot-add",
      "click",
      (event) => {
        const zoneType = event.currentTarget?.dataset?.zoneType;
        if (zoneType) openZoneInstallPicker(this, zoneType);
      },
      root,
    );

    this._on(
      ".cpr-2077-open-netdeck-btn",
      "click",
      () => CPRNetrunningDeckApp.open(this.actor),
      root,
    );

    if (!this.isEditable) return;

    this._on(
      ".cpr-ripper-therapy-btn",
      "click",
      () => openTherapyDialog(this),
      root,
    );
    this._on(
      ".cpr-ripper-immuno-btn",
      "click",
      () => injectImmunoblocker2077(this),
      root,
    );
    this._on(
      ".cpr-2077-jackin-btn",
      "click",
      () => rollNeuroportJackIn(this),
      root,
    );
    this._on(
      ".cpr-2077-eject-btn",
      "click",
      () => rollNeuroportEject(this),
      root,
    );
    this._on(
      ".cpr-2077-qh-btn",
      "click",
      (event) => {
        const qhId = event.currentTarget?.dataset?.quickhackId;
        if (qhId) executeQuickhack2077(this, qhId);
      },
      root,
    );
    this._on(
      ".cpr-inv-unequip",
      "click",
      (event) => {
        event.stopPropagation();
        const itemId = event.currentTarget?.dataset?.itemId;
        if (itemId) unequipGearItem(this, itemId);
      },
      root,
    );

    this._on(
      ".cpr-hud-hp-adjust",
      "click",
      (event) => {
        const delta = Number.parseInt(
          event.currentTarget?.dataset?.delta ?? "0",
          10,
        );
        if (delta) adjustCharacterHp(this, delta);
      },
      root,
    );
    this._on(
      ".cpr-hud-luck-burn",
      "click",
      () => burnCharacterLuck(this),
      root,
    );
    this._on(
      ".cpr-hud-luck-restore",
      "click",
      () => restoreCharacterLuck(this),
      root,
    );
    this._on(
      ".cpr-hud-roll-initiative",
      "click",
      (event) => rollCharacterInitiative(this, event),
      root,
    );

    const onInput = (selector, changeHandler) => {
      this._on(selector, "click", (event) => event.target.select(), root);
      this._on(selector, "change", changeHandler, root);
    };

    this._on(".calculate-hp", "click", () => this._setMaxHp(), root);
    this._on(
      ".calculate-humanity",
      "click",
      () => this._setMaxHumanity(),
      root,
    );
    this._on(".equip", "click", (event) => this._cycleEquipState(event), root);
    this._on(".repair", "click", (event) => this._repairArmor(event), root);
    this._on(
      ".install-remove-cyberware",
      "click",
      (event) => this._installUninstallCyberwareAction(event),
      root,
    );
    this._on(".set-lifepath", "click", () => this._setLifepath(), root);

    onInput(".skill-input", (event) => this._updateSkill(event));
    onInput(".gear-amount-input", (event) => this._updateAmount(event));
    onInput(".ability-input", (event) => this._updateRoleAbility(event));
    this._on(
      ".improvement-points-open-ledger",
      "click",
      () => this.showLedger("improvementPoints"),
      root,
    );
    this._on(
      ".eurobucks-open-ledger",
      "click",
      () => this.showLedger("wealth"),
      root,
    );
    onInput(".weapon-input", (event) => this._updateWeaponAmmo(event));
    this._on(
      ".toggle-fight-state",
      "click",
      (event) => this._toggleFightState(event),
      root,
    );
    this._on(
      ".program-execution",
      "click",
      (event) => this._cyberdeckProgramExecution(event),
      root,
    );
    this._on(
      ".effect-control",
      "click",
      (event) => this.manageEffect(event),
      root,
    );
  }

  _setMaxHp() {
    return setCharacterMaxHp(this);
  }

  _setMaxHumanity() {
    return this.actor.setMaxHumanity();
  }

  async _cycleEquipState(event) {
    return cycleEquipState(this, event, CPRActorSheet._getObjProp);
  }

  async _repairArmor(event) {
    return repairCharacterArmor(this, event);
  }

  async _installUninstallCyberwareAction(event) {
    return installUninstallCyberwareAction(this, event);
  }

  async _setLifepath() {
    return promptSetLifepath(this);
  }

  _toggleSectionVisibility(event) {
    return toggleCharacterSectionVisibility(this, event);
  }

  async _updateSkill(event) {
    return updateCharacterSkill(this, event);
  }

  _updateWeaponAmmo(event) {
    return updateCharacterWeaponAmmo(this, event);
  }

  _updateAmount(event) {
    return updateCharacterItemAmount(this, event);
  }

  async _updateRoleAbility(event) {
    return updateCharacterRoleAbility(this, event);
  }

  async manageEffect(event) {
    return manageCharacterEffect(this, event);
  }

  _updateEurobucks(event) {
    return updateCharacterEurobucks(this, event);
  }

  _toggleFightState(event) {
    return toggleCharacterFightState(this, event);
  }

  async _cyberdeckProgramExecution(event) {
    return executeCyberdeckProgram(this, event);
  }

  /**
   * Dropping cyberware onto the Ripperdoc Body-Map auto-launches installation;
   * dropping equippable gear onto the Inventory Paper-Doll auto-equips it.
   *
   * @override
   */
  async _onDrop(event) {
    const droppedOnRipperdoc = Boolean(
      event.target?.closest?.(".cpr-ripper-stage"),
    );
    const droppedOnInventory = Boolean(
      event.target?.closest?.(".cpr-inv-stage"),
    );

    // Support dragging already-owned items from Backpack onto Ripperdoc or Paper-Doll.
    if (this.isEditable && (droppedOnRipperdoc || droppedOnInventory)) {
      const TextEditorImpl =
        foundry?.applications?.ux?.TextEditor?.implementation ??
        globalThis.TextEditor;
      const dragData = TextEditorImpl?.getDragEventData?.(event);
      if (dragData?.type === "Item" && dragData.uuid) {
        const sourceItem = await fromUuid(dragData.uuid);
        if (sourceItem?.parent?.uuid === this.actor.uuid) {
          if (
            droppedOnRipperdoc &&
            sourceItem.type === "cyberware" &&
            !sourceItem.system?.isInstalled
          ) {
            await this.actor.installCyberware(sourceItem.id);
            return sourceItem;
          }
          if (
            droppedOnInventory &&
            [
              "weapon",
              "armor",
              "clothing",
              "cyberdeck",
              "drug",
              "gear",
            ].includes(sourceItem.type) &&
            sourceItem.system?.equipped !== "equipped"
          ) {
            await setItemEquipState(this.actor, sourceItem, "equipped");
            return sourceItem;
          }
        }
      }
    }

    const created = await super._onDrop(event);
    const item = Array.isArray(created) ? created[0] : created;
    if (!this.isEditable || !item) return created;

    if (
      droppedOnRipperdoc &&
      item.type === "cyberware" &&
      !item.system?.isInstalled
    ) {
      await this.actor.installCyberware(item.id);
    } else if (
      droppedOnInventory &&
      ["weapon", "armor", "clothing", "cyberdeck", "drug", "gear"].includes(
        item.type,
      ) &&
      item.system?.equipped !== "equipped"
    ) {
      await setItemEquipState(this.actor, item, "equipped");
    }
    return created;
  }
}
