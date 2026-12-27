import { updateFeatureFlag } from "../../../../modules/night-city/registry.js";
import { APP_ROUTES, MODULE_ID } from "../data/constants.js";
import {
  actorPhotos,
  actorToContact,
  portraitPath,
} from "../state/contacts-store.js";
import { escapeHtml as esc } from "../state/utils.js";

const openSheets = new WeakSet();
const text = (key) => game.i18n.localize("CPR_AGENT.photos." + key);
const label = (key) => esc(text(key));
const editable = (actor) =>
  Boolean(
    actor?.isOwner && !actor.isToken && game.actors?.get(actor.id) === actor,
  );
const icon = (name) =>
  '<i aria-hidden="true" class="fa-solid fa-' + name + '"></i>';

function photoButtons(photos, kind) {
  const hasPhoto = Boolean(photos[kind]);
  const image = kind === "profile" ? photos.avatar : photos.callAvatar;
  const source = hasPhoto
    ? "separate"
    : kind === "profile"
      ? "fromSheet"
      : "fromProfile";
  const reset = kind === "call" ? "link" : "reset";
  return `<div class="agp-slot">
    <img alt="" src="${esc(image)}">
    <div><b>${label(kind)}</b><small>${label(source)}</small></div>
    <button type="button" data-ag-edit="${kind}" aria-label="${label(kind)} · ${label("change")}">${icon("pen")} ${label(hasPhoto ? "change" : "select")}</button>
    ${hasPhoto ? `<button type="button" data-ag-restore="${kind}" aria-label="${label(kind)} · ${label(reset)}">${icon("rotate-left")} ${label(reset)}</button>` : ""}
  </div>`;
}

export function renderPhotoControls(actor) {
  if (!editable(actor)) return "";
  const photos = actorPhotos(actor);
  return `<div class="agp-photos" data-ag-owner="${esc(actor.id)}">
    <div class="agp-slots">${photoButtons(photos, "profile")}${photoButtons(photos, "call")}</div>
    <div class="agp-edit" hidden>
      <div class="agp-line">
        <img alt="" class="agp-sample">
        <div><b></b><small>${label("photoTip")}</small></div>
      </div>
      <div class="agp-line">
        <input type="text" aria-label="${label("path")}" placeholder="${label("path")}" maxlength="2048" autocomplete="off">
        <button type="button" data-ag-browse aria-label="${label("browse")}" title="${label("browse")}">${icon("folder-open")}</button>
      </div>
      <div class="agp-line">
        <button type="button" data-ag-cancel>${label("cancel")}</button>
        <button type="button" data-ag-save disabled>${icon("check")} ${label("save")}</button>
      </div>
    </div>
    <div class="agp-error" role="alert" hidden></div>
  </div>`;
}

export function bindPhotoControls(container) {
  const box = container.querySelector(".agp-photos");
  if (!box || box.dataset.bound) return;
  const actor = game.actors.get(box.dataset.agOwner);
  if (!editable(actor)) return;
  box.dataset.bound = "true";
  const find = (s) => box.querySelector(s);
  const slots = find(".agp-slots");
  const editor = find(".agp-edit");
  const input = find("input");
  const sample = find(".agp-sample");
  const hero = container.querySelector(".agp-hero img");
  const save = find("[data-ag-save]");
  const message = find(".agp-error");
  let kind,
    readyPath,
    timer,
    request = 0,
    pending = false;
  function showMessage(key) {
    message.hidden = !key;
    message.textContent = key ? text(key) : "";
  }
  function preview(immediate = false) {
    const current = ++request;
    clearTimeout(timer);
    save.disabled = true;
    readyPath = "";
    showMessage();
    const saved = actorPhotos(actor);
    if (hero) hero.src = saved.callAvatar;
    sample.src = kind === "call" ? saved.callAvatar : saved.avatar;
    const path = portraitPath(input.value);
    if (!path) {
      if (input.value.trim()) showMessage("invalid");
      return;
    }
    const load = () => {
      const probe = new Image();
      probe.onload = () => {
        if (current !== request || !box.isConnected) return;
        sample.src = readyPath = path;
        if (hero && (kind === "call" || !saved.call)) hero.src = path;
        save.disabled = false;
      };
      probe.onerror = () => {
        if (current === request) showMessage("invalid");
      };
      probe.src = path;
    };
    if (immediate) load();
    else timer = setTimeout(load, 350);
  }
  async function write(slot, path) {
    if (pending || !["profile", "call"].includes(slot)) return;
    if (!editable(actor)) return showMessage("failed");
    pending = true;
    const flag = slot === "call" ? "callImage" : "profileImage";
    try {
      if (path) await updateFeatureFlag(actor, MODULE_ID,  flag, path);
      else await updateFeatureFlag(actor, MODULE_ID, flag, null);
      // Foundry re-renders open sheets and updateActor refreshes Agent OS.
      if (box.isConnected) {
        if (hero) hero.src = actorPhotos(actor).callAvatar;
        box.outerHTML = renderPhotoControls(actor);
        bindPhotoControls(container);
      }
    } catch (error) {
      showMessage("failed");
      console.warn(MODULE_ID, error);
    } finally {
      pending = false;
    }
  }
  input.oninput = () => preview();
  input.onkeydown = (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      if (!save.disabled) save.click();
    }
  };
  box.onclick = (event) => {
    const btn = event.target.closest("button");
    if (!btn) return;
    event.stopPropagation();
    if (pending) return;
    const data = btn.dataset;
    if (data.agEdit) {
      kind = data.agEdit;
      const photos = actorPhotos(actor);
      slots.hidden = true;
      editor.hidden = false;
      editor.querySelector("b").textContent = text(kind);
      sample.src = kind === "call" ? photos.callAvatar : photos.avatar;
      input.value = photos[kind];
      save.disabled = true;
      showMessage();
      input.focus();
      input.select();
    } else if (data.agRestore) {
      write(data.agRestore, "");
    } else if (btn.hasAttribute("data-ag-cancel")) {
      request++;
      clearTimeout(timer);
      editor.hidden = true;
      slots.hidden = false;
      if (hero) hero.src = actorPhotos(actor).callAvatar;
      showMessage();
      find('[data-ag-edit="' + kind + '"]').focus();
    } else if (btn.hasAttribute("data-ag-browse")) {
      const Picker =
        globalThis.foundry?.applications?.apps?.FilePicker?.implementation ||
        globalThis.FilePicker;
      if (!Picker) return showMessage("noFiles");
      const selectedSlot = kind;
      try {
        new Picker({
          type: "image",
          callback(path) {
            if (!box.isConnected || editor.hidden || selectedSlot !== kind)
              return;
            input.value = path;
            preview(true);
          },
        }).render(true);
      } catch {
        showMessage("noFiles");
      }
    } else if (
      btn === save &&
      readyPath &&
      readyPath === portraitPath(input.value)
    ) {
      write(kind, readyPath);
    }
  };
}

function panelHtml(contact, actor) {
  return `<aside class="agp-drawer" aria-label="${label("agent")}">
    <div class="agp-head">${icon("mobile-screen-button")}<b>${label("agent")}</b>
      <button type="button" data-ag-close aria-label="${label("close")}">${icon("xmark")}</button>
    </div>
    <div class="agp-body">
      <div class="agp-hero">
        <img src="${esc(contact.callAvatar)}" alt="${label("call")}">
        <div class="agp-caption">${icon("phone-volume")} ${label("preview")}</div>
        <div class="agp-who"><strong>${esc(contact.name)}</strong><small>${esc(contact.handle)}</small></div>
        <div class="agp-wave" aria-hidden="true">${[10, 18, 8, 24, 32, 14, 24, 17, 8, 19, 12, 6].map((h) => '<i style="height:' + h + 'px"></i>').join("")}</div>
      </div>
      ${renderPhotoControls(actor)}
      <div class="agp-apps">
        <button type="button" data-ag-route="PROFILE">${icon("id-card")} ${label("profilePage")}</button>
        <button type="button" data-ag-route="CITINET">${icon("tower-broadcast")} ${label("feed")}</button>
        <button type="button" data-ag-route="CONTACTS">${icon("address-book")} ${label("contacts")}</button>
      </div>
      <button type="button" class="agp-launch" data-ag-route="HOME">${icon("mobile-screen-button")} ${label("phone")}</button>
      ${game.user.isGM ? `<button type="button" class="agp-launch" data-ag-route="NETWATCH">${icon("tower-broadcast")} NETWATCH</button>` : ""}
    </div>
  </aside>`;
}

export function mountSheetAgent(sheet, element, phone) {
  const actor = sheet.actor;
  const root = element?.querySelector(".actor-sheet.character");
  const nav = root?.querySelector(".cpr-profile .cp-nav");
  if (
    !nav ||
    !sheet.isEditable ||
    actor?.type !== "character" ||
    nav.querySelector(".agp-trigger")
  )
    return;
  const doc = root.ownerDocument;
  const trigger = doc.createElement("button");
  trigger.type = "button";
  trigger.className = "agp-trigger";
  trigger.setAttribute("aria-label", text("agent"));
  trigger.innerHTML =
    icon("mobile-screen-button") + "<b>" + label("agent") + "</b>";
  nav.insertBefore(trigger, nav.querySelector(":scope > span"));
  const overlay = doc.createElement("div");
  overlay.className = "agp-overlay";
  overlay.hidden = true;
  root.querySelector(".cpr-profile").append(overlay);
  function toggle(open) {
    trigger.setAttribute("aria-expanded", String(open));
    overlay.hidden = !open;
    if (!open) {
      openSheets.delete(sheet);
      overlay.replaceChildren();
      return;
    }
    openSheets.add(sheet);
    const contact = actorToContact(actor);
    overlay.innerHTML = panelHtml(contact, actor);
    if (!editable(actor))
      overlay.querySelector('[data-ag-route="PROFILE"]').hidden = true;
    bindPhotoControls(overlay);
    overlay.querySelector("[data-ag-close]").focus({ preventScroll: true });
  }
  trigger.onclick = () => toggle(overlay.hidden);
  nav.addEventListener("click", (event) => {
    if (!overlay.hidden && !trigger.contains(event.target)) toggle(false);
  });
  const close = () => {
    toggle(false);
    trigger.focus({ preventScroll: true });
  };
  overlay.onclick = (event) => {
    if (event.target === overlay || event.target.closest("[data-ag-close]"))
      return close();
    const link = event.target.closest("[data-ag-route]");
    if (!link) return;
    const route = link.dataset.agRoute;
    toggle(false);
    if(route==="NETWATCH"){
      if(game.user.isGM) void import("./netwatch.js").then(m=>m.openNetwatch(phone));
      return;
    }
    if (route === "CITINET") phone.feedTab = "all";
    phone.open(
      APP_ROUTES[route],
      route === "PROFILE" ? { profileId: "actor-" + actor.id } : {},
    );
    // The phone normally docks below Foundry windows. Lift it just above its source.
    const z = parseInt(getComputedStyle(element).zIndex, 10);
    if (phone.rootEl && Number.isFinite(z))
      phone.rootEl.style.zIndex = String(Math.max(z + 1, 90));
  };
  overlay.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    close();
  });
  toggle(openSheets.has(sheet) && root.hasAttribute("data-profile"));
}
