/**
 * Compact native Foundry VTT v14 `DialogV2` forms for creating & editing 3D
 * Night City markers (no custom bulky HTML dashboards).
 */

import { PIN_CATEGORIES } from "../data/categories.js";

/**
 * Open a linked Foundry document (Actor, JournalEntry, Scene, Item) by UUID.
 *
 * @param {string} uuid
 */
export async function openLinkedDocument(uuid) {
  if (!uuid) return;
  try {
    const loader = foundry?.utils?.fromUuid ?? globalThis.fromUuid;
    const doc = typeof loader === "function" ? await loader(uuid.trim()) : null;
    if (!doc) {
      ui.notifications?.warn(game.i18n.localize("CPR_NCM.toast.linkNotFound"));
      return;
    }
    if (doc.documentName === "Scene") {
      await doc.view();
    } else {
      await doc.sheet?.render({ force: true });
    }
  } catch {
    ui.notifications?.warn(game.i18n.localize("CPR_NCM.toast.linkNotFound"));
  }
}

/**
 * Show Foundry's native DialogV2 to create or edit a 3D map pin.
 *
 * @param {object} initial
 * @param {boolean} isEdit
 * @returns {Promise<object|null>}
 */
export async function showPinDialog(initial = {}, isEdit = false) {
  const esc = (v) => foundry.utils.escapeHTML(String(v ?? ""));
  const isGM = Boolean(game.user?.isGM);
  const selectedCat = initial.category || "gig";

  const optionsHtml = PIN_CATEGORIES.map((cat) => {
    const label = esc(game.i18n.localize(cat.labelKey));
    const sel = cat.id === selectedCat ? "selected" : "";
    return `<option value="${cat.id}" ${sel}>${label}</option>`;
  }).join("");

  const gmRow = isGM
    ? `
      <div class="form-group">
        <label for="ncm-dlg-gm">${esc(game.i18n.localize("CPR_NCM.dialog.gmOnly"))}</label>
        <div class="form-fields">
          <input id="ncm-dlg-gm" type="checkbox" name="gmOnly" ${initial.gmOnly ? "checked" : ""} />
        </div>
      </div>
    `
    : "";

  const content = `
    <div class="cpr-ncm-dialog-form">
      <div class="form-group">
        <label for="ncm-dlg-name">${esc(game.i18n.localize("CPR_NCM.dialog.name"))}</label>
        <div class="form-fields">
          <input id="ncm-dlg-name" type="text" name="name" value="${esc(initial.name)}" placeholder="${esc(game.i18n.localize("CPR_NCM.dialog.namePlaceholder"))}" required autofocus />
        </div>
      </div>
      <div class="form-group">
        <label for="ncm-dlg-cat">${esc(game.i18n.localize("CPR_NCM.dialog.category"))}</label>
        <div class="form-fields">
          <select id="ncm-dlg-cat" name="category">${optionsHtml}</select>
        </div>
      </div>
      <div class="form-group stacked">
        <label for="ncm-dlg-notes">${esc(game.i18n.localize("CPR_NCM.dialog.notes"))}</label>
        <textarea id="ncm-dlg-notes" name="notes" rows="3" placeholder="${esc(game.i18n.localize("CPR_NCM.dialog.notesPlaceholder"))}">${esc(initial.notes)}</textarea>
      </div>
      <div class="form-group">
        <label for="ncm-dlg-uuid">${esc(game.i18n.localize("CPR_NCM.dialog.linkedUuid"))}</label>
        <div class="form-fields">
          <input id="ncm-dlg-uuid" type="text" name="linkedUuid" value="${esc(initial.linkedUuid)}" placeholder="Actor.xxx / JournalEntry.xxx / Scene.xxx" />
        </div>
      </div>
      ${gmRow}
    </div>
  `;

  return foundry.applications.api.DialogV2.prompt({
    window: {
      title: game.i18n.localize(
        isEdit ? "CPR_NCM.dialog.editTitle" : "CPR_NCM.dialog.title",
      ),
      icon: "fa-solid fa-location-dot",
    },
    content,
    ok: {
      label: game.i18n.localize(
        isEdit ? "CPR_NCM.dialog.save" : "CPR_NCM.dialog.create",
      ),
      icon: "fa-solid fa-check",
      callback: async (_event, button) => {
        const form = button.form;
        const name = String(form.elements.name?.value ?? "").trim();
        if (!name) return null;
        const linkedUuid = String(form.elements.linkedUuid?.value ?? "").trim();
        let linkedName = initial.linkedName || "";
        if (linkedUuid && linkedUuid !== initial.linkedUuid) {
          try {
            const doc = await foundry.utils.fromUuid(linkedUuid);
            linkedName = doc?.name || linkedUuid;
          } catch {
            linkedName = linkedUuid;
          }
        } else if (!linkedUuid) {
          linkedName = "";
        }
        return {
          ...initial,
          name,
          category: String(form.elements.category?.value ?? "note"),
          notes: String(form.elements.notes?.value ?? "").trim(),
          linkedUuid,
          linkedName,
          gmOnly: Boolean(form.elements.gmOnly?.checked),
        };
      },
    },
    rejectClose: false,
  });
}

/**
 * Confirm marker deletion using Foundry's native DialogV2.
 *
 * @param {string} name
 * @returns {Promise<boolean>}
 */
export async function confirmDeletePin(name) {
  return Boolean(
    await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize("CPR_NCM.dialog.deleteTitle") },
      content: `<p>${game.i18n.format("CPR_NCM.dialog.deleteBody", {
        name: foundry.utils.escapeHTML(name),
      })}</p>`,
      modal: true,
    }),
  );
}
