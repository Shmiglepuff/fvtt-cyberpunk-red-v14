import { computeNeuroportProfile, isEra2077 } from "../../system/era-2077.js";
import { computeCheckModifiers } from "../../actor/sheet/blocks/character/character-quickhacks.js";
import { esc, refuse } from "../core/util.js";
import { postSimpleCard } from "../core/cards.js";
import {
  narrativeDV,
  security,
  utility,
  difficulties,
} from "../core/narrative.js";
import { dt } from "./downtime-text.js";

const signed = (n) => (n > 0 ? "+" + n : String(n));
function options(values) {
  return (
    '<option value="">' +
    esc(dt("ignore")) +
    "</option>" +
    values
      .map(
        (mod, i) =>
          '<option value="' + i + '">' + i + "  (" + signed(mod) + ")</option>",
      )
      .join("")
  );
}
function read(root) {
  const value = (k) => root.querySelector('[name="' + k + '"]').value;
  return {
    runner: Number(value("runner")),
    device: value("device").trim(),
    task: value("task"),
    securityCode: value("security"),
    utilityCode: value("utility"),
    defender: root.querySelector("[name=defender]").checked,
  };
}
export async function openNarrative(party) {
  if (!game.user.isGM || !isEra2077()) return;
  const actors = [
    ...(canvas?.tokens?.controlled ?? []).map((t) => t.actor),
    ...party,
  ].filter((a) => a && computeNeuroportProfile(a).canQuickhack);
  const runners = Array.from(new Map(actors.map((a) => [a.uuid, a])).values());
  if (!runners.length) return refuse(dt("noRunner"));
  const runnerOptions = runners
    .map(
      (a, i) =>
        '<option value="' +
        i +
        '">' +
        esc(a.name) +
        " · " +
        esc(dt("interface")) +
        " " +
        computeNeuroportProfile(a).interfaceRank +
        "</option>",
    )
    .join("");
  const tasks = Object.entries(difficulties)
    .map(
      ([k, v]) =>
        '<option value="' + k + '">' + esc(dt(k)) + " · DV " + v + "</option>",
    )
    .join("");
  const content = `<div class="gmc-form">
 <small>${esc(dt("narrativeHint"))}</small>
 <label>${esc(dt("operator"))}<select name="runner">${runnerOptions}</select></label>
 <input type="text" name="device" maxlength="96" placeholder="${esc(dt("device"))}" aria-label="${esc(dt("device"))}">
 <select name="task" aria-label="${esc(dt("narrative"))}">${tasks}</select>
 <label>${esc(dt("security"))}<select name="security">${options(security)}</select></label>
 <label>${esc(dt("utility"))}<select name="utility">${options(utility)}</select></label>
 <label class="gmc-check-row"><input type="checkbox" name="defender"> ${esc(dt("defender"))}</label>
 <strong data-dv>DV 6</strong>
 </div>`;
  const params = await foundry.applications.api.DialogV2.wait({
    window: { title: dt("narrative"), icon: "fa-solid fa-satellite-dish" },
    classes: ["cpr", "cpr-gmc", "gmc-narrative"],
    position: { width: 455 },
    content,
    rejectClose: false,
    render: (_event, dlg) => {
      const root = dlg.element;
      root.addEventListener("change", () => {
        root.querySelector("[data-dv]").textContent =
          "DV " + narrativeDV(read(root));
      });
    },
    buttons: [
      {
        action: "roll",
        label: dt("roll"),
        default: true,
        callback: (_e, b) => read(b.form),
      },
      {
        action: "cancel",
        label: game.i18n.localize("CPR.dialog.common.cancel"),
        callback: () => false,
      },
    ],
  });
  if (!params || !game.user.isGM || !isEra2077()) return;
  const actor = runners[params.runner];
  const profile = computeNeuroportProfile(actor);
  if (!profile.canQuickhack) return refuse(dt("noRunner"));
  const dv = narrativeDV(params);
  const { totalMod } = computeCheckModifiers(actor, [
    "interface",
    "allActions",
  ]);
  const r = await new foundry.dice.Roll("1d10red + @rank + @mod", {
    rank: profile.interfaceRank,
    mod: totalMod,
  }).evaluate();
  await postSimpleCard(
    actor,
    dt("narrative"),
    "<strong>" +
      esc(params.device || dt(params.task)) +
      "</strong><br>" +
      esc(dt("interface")) +
      " " +
      profile.interfaceRank +
      " · " +
      r.total +
      " / DV " +
      dv +
      " · " +
      esc(dt(r.total > dv ? "success" : "fail")),
    { icon: "fa-solid fa-satellite-dish", rolls: [r] },
  );
}
