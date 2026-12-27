import { feature } from "../../../../modules/night-city/registry.js";
/**
 * Live Bridges to Foundry VTT v14 Ecosystem (v2):
 * 1. `cyberpunk-red-core` Actor Wealth Ledger (`deltaLedgerProperty("wealth")`)
 * 2. `cpr-night-city-map` 3D Interactive Map (`getPins()`, `focusPin(pinId)`, `open()`)
 * 3. Foundry Document Drop & Sheet Opener (`fromUuid`)
 * 4. Mirror to Main Foundry Tabletop Chat Log (`ChatMessage.create`)
 */

import { FALLBACK_LOCATIONS, NIGHT_CITY_MAP_MODULE_ID } from "../data/constants.js";
import { escapeHtml, makeId, resolveLang } from "./utils.js";

export function getNightCityMapApi() {
  const mod = feature(NIGHT_CITY_MAP_MODULE_ID);
  if (mod?.active && mod.api) return mod.api;
  return null;
}

export function listNightCityPins(lang = resolveLang()) {
  const api = getNightCityMapApi();
  if (api && typeof api.getPins === "function") {
    const rawPins = api.getPins() ?? [];
    const isGM = Boolean(globalThis.game?.user?.isGM);
    return rawPins
      .filter((p) => isGM || !p.gmOnly)
      .map((p) => ({
        id: String(p.id),
        name: String(p.name || p.id),
        district: String(p.district || "watson"),
        category: String(p.category || "note"),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, lang));
  }

  return FALLBACK_LOCATIONS.map((loc) => ({
    id: loc.id,
    name: lang === "ru" ? loc.nameRu : loc.nameEn,
    district: loc.district,
    category: loc.category,
  }));
}

export async function openPinOnNightCityMap(pinId) {
  const api = getNightCityMapApi();
  if (!api) {
    globalThis.ui?.notifications?.info(
      globalThis.game?.i18n?.localize("CPR_AGENT.map.notActive") ||
        "Night City 3D Map module is not active.",
    );
    return false;
  }
  if (pinId && typeof api.focusPin === "function") {
    await api.focusPin(pinId);
    return true;
  }
  if (typeof api.open === "function") {
    await api.open();
    return true;
  }
  return false;
}

/**
 * Open any Foundry Document (Item, Actor, JournalEntry, Scene) by UUID from a chat card.
 */
export async function openFoundryUuid(uuid) {
  if (!uuid || typeof globalThis.fromUuid !== "function") return false;
  try {
    const doc = await globalThis.fromUuid(uuid);
    if (doc?.sheet?.render) {
      doc.sheet.render(true);
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

/**
 * Mirror an important Agent OS card (Gig, N54 Breaking Broadcast, Message) into Foundry's tabletop chat.
 */
export async function mirrorToFoundryChat({ title, subtitle = "", body = "", accent = "#24f7e4" }) {
  const CM = globalThis.ChatMessage;
  if (typeof CM?.create !== "function") return false;
  const html = `
    <div style="border:1px solid ${escapeHtml(accent)};border-left:4px solid ${escapeHtml(accent)};background:#080e1a;color:#eef6ff;padding:8px 10px;border-radius:3px;">
      <div style="font-weight:800;letter-spacing:0.08em;color:${escapeHtml(accent)};text-transform:uppercase;font-size:0.85em;">${escapeHtml(title)}</div>
      ${subtitle ? `<div style="font-size:0.78em;color:#fcee0a;margin-top:2px;">${escapeHtml(subtitle)}</div>` : ""}
      ${body ? `<div style="margin-top:5px;font-size:0.88em;line-height:1.35;white-space:pre-wrap;">${escapeHtml(body)}</div>` : ""}
    </div>
  `;
  await CM.create({ content: html });
  return true;
}

export function validateEbTransfer({
  fromContact,
  toContact,
  amount,
  isGM = false,
  unlimitedNpcBudget = false,
}) {
  const cleanAmount = Math.trunc(Number(amount) || 0);
  if (cleanAmount <= 0) return { ok: false, reason: "invalid-amount" };
  if (cleanAmount > 10_000_000) return { ok: false, reason: "amount-too-large" };
  if (!fromContact || !toContact || fromContact.id === toContact.id) {
    return { ok: false, reason: "invalid-recipient" };
  }

  const bypassBalance = isGM && (unlimitedNpcBudget || !fromContact.actorId);
  if (!bypassBalance) {
    const balance = Number(fromContact.eurobucks ?? 0);
    if (balance < cleanAmount) {
      return { ok: false, reason: "insufficient-funds", balance };
    }
  }

  return { ok: true, amount: cleanAmount, bypassBalance };
}

export async function applyActorWealthDelta(actor, delta, reason) {
  if (!actor || !Number.isFinite(delta) || delta === 0) return false;
  if (typeof actor.deltaLedgerProperty === "function") {
    await actor.deltaLedgerProperty("wealth", delta, reason);
    return true;
  }
  const current = Number(actor.system?.wealth?.value ?? 0);
  const next = Math.max(0, current + delta);
  await actor.update({ "system.wealth.value": next });
  return true;
}

export async function executeEbTransferOnGM({
  worldState,
  fromContact,
  toContact,
  amount,
  reason = "",
  isSenderGM = false,
  unlimitedNpcBudget = false,
  actorsCollection = globalThis.game?.actors,
  now = Date.now(),
}) {
  const fromActor = fromContact?.actorId ? actorsCollection?.get?.(fromContact.actorId) : null;
  const toActor = toContact?.actorId ? actorsCollection?.get?.(toContact.actorId) : null;

  const liveFromContact = fromActor
    ? { ...fromContact, eurobucks: Number(fromActor.system?.wealth?.value ?? 0) }
    : fromContact;

  const check = validateEbTransfer({
    fromContact: liveFromContact,
    toContact,
    amount,
    isGM: isSenderGM,
    unlimitedNpcBudget,
  });
  if (!check.ok) {
    return { ok: false, reason: check.reason, worldState, transfer: null };
  }

  const cleanReason = String(reason || "").trim().slice(0, 120);
  const debitNote = cleanReason
    ? `Agent → ${toContact.name}: ${cleanReason}`
    : `Agent → ${toContact.name}`;
  const creditNote = cleanReason
    ? `Agent ← ${fromContact.name}: ${cleanReason}`
    : `Agent ← ${fromContact.name}`;

  if (fromActor && !check.bypassBalance) {
    await applyActorWealthDelta(fromActor, -check.amount, debitNote);
  }
  if (toActor) {
    await applyActorWealthDelta(toActor, check.amount, creditNote);
  }

  const transfer = {
    id: makeId("tx"),
    fromId: fromContact.id,
    fromName: fromContact.name,
    toId: toContact.id,
    toName: toContact.name,
    amount: check.amount,
    reason: cleanReason,
    appliedToSheet: Boolean(fromActor || toActor),
    timestamp: now,
  };

  return {
    ok: true,
    worldState: {
      ...worldState,
      transfers: [transfer, ...(worldState.transfers ?? [])].slice(0, 150),
    },
    transfer,
  };
}
