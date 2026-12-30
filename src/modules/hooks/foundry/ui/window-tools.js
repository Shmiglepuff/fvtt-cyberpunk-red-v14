// Bind once per frame. Foundry replaces individual parts on a partial render.
const frames = new Map();
const bound = new WeakSet();
const iconOnly =
  "button[data-tooltip], a[data-tooltip], [role=button][data-tooltip]";
const queryFields = [
  "[data-pack-search]",
  ".cpr-browser-name-input",
  "input[type=search]",
  "input[data-search]",
  "input[name=search]",
  "input[class*=search]",
  "input[data-skill-search]",
  "input[placeholder*='Поиск']",
].join(",");
const tabs = [
  ".cp-pages [data-view]",
  ".nc-tabs [data-npc-tab]",
  ".tab-pink-underlay a[data-tab]",
  ".gmc-tabs .gmc-tab[data-tab]",
  ".c77-groups button",
  ".cpr-cw-step-btn",
].join(",");

export function nextSection(key, index, length) {
  if (index < 0 || !length) return null;
  switch (key) {
    case "ArrowRight":
      return (index + 1) % length;
    case "ArrowLeft":
      return (index + length - 1) % length;
    case "Home":
      return 0;
    case "End":
      return length - 1;
    default:
      return null;
  }
}

function handleKeys(event) {
  if (event.defaultPrevented || event.isComposing || event.altKey) return;
  const root = event.currentTarget;
  const field = event.target;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f") {
    if (field.closest("[contenteditable=true],textarea,.editor")) return;
    const search = Array.from(root.querySelectorAll(queryFields)).find(
      (el) => !el.disabled && el.getClientRects().length,
    );
    if (!search) return;
    event.preventDefault();
    event.stopPropagation();
    search.focus();
    search.select();
    return;
  }
  if (event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key === "Escape" && field.matches(queryFields) && field.value) {
    event.preventDefault();
    event.stopPropagation();
    field.value = "";
    field.dispatchEvent(new Event("input", { bubbles: true }));
    return;
  }
  if (
    !root.classList.contains("cpr-document-browser") &&
    field.matches("a[role=button],div[role=button],a[data-tab]") &&
    ["Enter", " "].includes(event.key)
  ) {
    if (event.repeat) return;
    event.preventDefault();
    event.stopPropagation();
    field.click();
    return;
  }
  if (!field.matches(tabs)) return;
  const group = field.closest(
    ".cp-pages,.nc-tabs,.tab-pink-underlay,.gmc-tabs,.c77-groups,ol,nav",
  );
  if (!group) return;
  const entries = [...group.querySelectorAll(tabs)].filter(
    (b) => !b.disabled && b.getClientRects().length,
  );
  const target = nextSection(event.key, entries.indexOf(field), entries.length);
  if (target === null) return;
  event.preventDefault();
  event.stopPropagation();
  entries[target].focus();
  entries[target].click();
}

// Use the native popover top layer, even when the frame clips its content.
// Only list applications which the current user has already opened.
function switcher(app, root) {
  const header = root.querySelector(":scope > .window-header");
  if (
    !header ||
    root.matches("dialog,.dialog") ||
    !header.querySelector(".window-title")
  )
    return;
  if (frames.get(app)?.button.isConnected) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "header-control cp-switch";
  button.innerHTML =
    '<i class="fa-solid fa-window-restore" aria-hidden="true"></i>';
  const label = game.i18n.localize("CPR.interface.windows");
  button.setAttribute("aria-label", label);
  button.dataset.tooltip = label;
  button.setAttribute("aria-expanded", "false");
  const list = document.createElement("div");
  list.popover = "auto";
  list.className = "cp-switch-menu";
  list.setAttribute("role", "group");
  list.setAttribute("aria-label", label);
  list.addEventListener("toggle", () =>
    button.setAttribute("aria-expanded", String(list.matches(":popover-open"))),
  );
  header.querySelector(".window-title").after(button);
  root.append(list);
  button.addEventListener("pointerdown", (e) => e.stopPropagation());
  button.addEventListener("click", (ev) => {
    ev.stopPropagation();
    if (list.matches(":popover-open")) return list.hidePopover();
    const box = button.getBoundingClientRect();
    list.replaceChildren();
    for (const [other, entry] of frames) {
      if (other === app || !entry.button.isConnected) continue;
      const item = document.createElement("button");
      item.type = "button";
      item.textContent =
        other.element.querySelector(".window-title")?.textContent.trim() ||
        other.title;
      item.addEventListener("click", async () => {
        list.hidePopover();
        if (other.minimized) await other.maximize();
        other.bringToFront();
        entry.button.focus({ preventScroll: true });
      });
      list.append(item);
    }
    if (!list.children.length) return;
    list.style.left =
      Math.max(8, Math.min(innerWidth - 300, box.right - 284)) + "px";
    list.style.top =
      Math.max(6, Math.min(innerHeight - 286, box.bottom + 5)) + "px";
    list.showPopover();
    list.firstElementChild.focus();
  });
  list.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      list.hidePopover();
      button.focus();
    } else if (["ArrowDown", "ArrowUp"].includes(ev.key)) {
      ev.preventDefault();
      const items = Array.from(list.children);
      items[
        (items.indexOf(ev.target) +
          (ev.key === "ArrowDown" ? 1 : -1) +
          items.length) %
          items.length
      ].focus();
    }
  });
  frames.set(app, { button, list });
  updateSwitchers();
}
function updateSwitchers() {
  for (const [app, { button }] of frames)
    if (!button.isConnected) frames.delete(app);
  for (const { button, list } of frames.values()) {
    button.hidden = frames.size < 2;
    if (button.hidden && list.matches(":popover-open")) list.hidePopover();
  }
}

// Dialog templates share a row / column layout. Associate each control with
// its visible caption without changing saved field names or application IDs.
function labelDialogRows(root) {
  for (const field of root.querySelectorAll(
    ".dialog-sheet .dialog-item :is(input:not([type=hidden]),select,textarea)",
  )) {
    if (
      field.labels?.length ||
      field.hasAttribute("aria-label") ||
      field.hasAttribute("aria-labelledby")
    )
      continue;
    const row = field.closest(".dialog-item");
    const cell = row.querySelector(
      ":scope > .dialog-item-name, :scope > .lifepath-label, :scope > .text-semi",
    );
    const label = cell?.querySelector(".text-semi") ?? cell;
    if (!label?.textContent.trim()) continue;
    const captions = [label];
    if (
      row.querySelectorAll("input:not([type=hidden]),select,textarea").length >
      1
    ) {
      const col = [...row.children].findIndex((child) => child.contains(field));
      const heading = row.parentElement.querySelector(
        ":scope > .dialog-item-header",
      )?.children[col];
      if (heading?.textContent.trim()) captions.push(heading);
    }
    for (const el of captions)
      el.id ||= "cpr-label-" + foundry.utils.randomID();
    field.setAttribute(
      "aria-labelledby",
      captions.map((el) => el.id).join(" "),
    );
  }
}

export function prepareWindow(app, root) {
  if (
    !root?.matches?.(
      ".application.cpr,.application.rb-window,.application.rb-dialog,.application.volt-editor,.application.ns-editor,.application.cpr-2077",
    )
  )
    return;
  root.classList.add("cpr-frame");
  if (!bound.has(root)) {
    bound.add(root);
    root.addEventListener("keydown", handleKeys);
  }
  // Long localized captions can wrap after Foundry measures the prompt.
  // Keep the footer visible and let longer lists scroll inside the dialog.
  if (root.classList.contains("cpr-fit")) {
    root.ownerDocument.defaultView.requestAnimationFrame(() => {
      if (!root.isConnected || !app.rendered || app.minimized) return;
      const grid = root.querySelector(".dialog-grid");
      if (grid) {
        const room =
          root.ownerDocument.defaultView.innerHeight - root.offsetHeight - 14;
        const extra = Math.min(room, grid.scrollHeight - grid.clientHeight + 2);
        if (extra > 4) {
          app.setPosition({
            height: root.offsetHeight + extra,
            top: Math.max(6, root.offsetTop - extra / 2),
          });
        }
      }
    });
  }
  switcher(app, root);
  if (root.querySelector(".dialog-sheet")) labelDialogRows(root);
  for (const el of root.querySelectorAll(iconOnly)) {
    if (
      el.getAttribute("aria-label") ||
      el.textContent.trim() ||
      !el.dataset.tooltip
    )
      continue;
    const value = game.i18n.localize(el.dataset.tooltip);
    if (!value.includes("<")) el.setAttribute("aria-label", value);
  }
  for (const el of root.querySelectorAll(
    "a[data-tab]:not([tabindex]),a[role=button]:not([tabindex])",
  )) {
    el.tabIndex = 0;
    if (!el.hasAttribute("role")) el.setAttribute("role", "button");
  }
}

export default function registerWindowTools() {
  Hooks.on("renderApplicationV2", prepareWindow);
  Hooks.on("closeApplicationV2", (app) => {
    if (frames.delete(app)) updateSwitchers();
  });
}
