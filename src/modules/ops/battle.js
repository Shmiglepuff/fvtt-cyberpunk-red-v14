import { pending } from "../automation/c93/rolls.js";
import {
  t,
  esc,
  active,
  once,
  sys,
  prompt,
  on,
  check,
  gmQuery,
  warn,
} from "./core.js";
import {
  forecast,
  hit,
  parseAttack,
  damageRequest,
  reverse,
} from "./impact.js";

import { resolveChatActor } from "../chat/chat-actor-resolver.js";
import SystemUtils from "../utils/cpr-systemUtils.js";

function options(form, i) {
  return Object.fromEntries(
    [
      "useShield",
      "damageReductionRole",
      "damageReductionAE",
      "brainDamageReduction",
    ].map((k) => [k, !form || !!form[k + i]]),
  );
}
function summary(actor, attack, data) {
  const p = pending(actor, attack, data);
  const { current, newHp, card, sp } = forecast(actor, p.attack, p.form);
  return (
    (card.rezReduction ? t("rezShort") + " " : t("healthShort") + " ") +
    current +
    " → " +
    newHp +
    (card.armorData.equipped
      ? " · " +
        t("armorShort") +
        " " +
        sp +
        " → " +
        Math.max(0, sp - card.ablation)
      : "") +
    (card.shieldAblation
      ? " · " + t("shield") + " −" + card.shieldAblation
      : "")
  );
}
export async function damageDialog(event) {
  const target = event.target.closest(".clickable");
  const ds = target.dataset,
    source = target.closest("[data-message-id]")?.dataset.messageId;
  const attack = parseAttack(ds);
  const actors =
    ds.scope === "local"
      ? [resolveChatActor(ds)]
      : SystemUtils.getUserTargetedOrSelected("selected").map((x) => x.actor);
  const targets = [
    ...new Map(
      actors
        .filter(
          (a) =>
            a?.isOwner &&
            ["character", "mook", "blackIce", "demon"].includes(a.type),
        )
        .map((a) => [a.uuid, a]),
    ).values(),
  ];
  if (!targets.length)
    return SystemUtils.DisplayMessage(
      "warn",
      actors.length
        ? "CPR.messages.insufficientPermissions"
        : "CPR.chat.damageApplication.noTokenSelected",
    );
  return once(
    "attack" +
      source +
      targets
        .map((a) => a.uuid)
        .sort()
        .join("/"),
    async () => {
      const { renderDamageApplicationCard } =
        await import("../chat/chat-card-renderers.js");
      let form = null;
      if (!event.ctrlKey && !event.metaKey) {
        const labels = [
          "damageReductionRole",
          "damageReductionAE",
          attack.location === "brain" ? "brainDamageReduction" : "useShield",
        ];
        const html = targets
          .map(
            (a, i) =>
              "<fieldset>" +
              check("target" + i, true, a.token?.name ?? a.name) +
              '<output data-preview="' +
              i +
              '">' +
              esc(summary(a, attack, options(null, i))) +
              "</output>" +
              (["blackIce", "demon"].includes(a.type)
                ? ""
                : '<div class="ops-grid">' +
                  labels
                    .map((k) =>
                      check(
                        k + i,
                        true,
                        game.i18n.localize(
                          "CPR.chat.damageApplication.prompt." + k,
                        ),
                      ),
                    )
                    .join("") +
                  "</div>") +
              "</fieldset>",
          )
          .join("");
        form = await prompt(
          t("damage") + " · " + attack.damage,
          "<p>" + t("coverHint") + "</p>" + html,
          "apply",
          650,
          (_, app) => {
            const root = app.element;
            root.addEventListener("change", (e) => {
              const values = Object.fromEntries(new FormData(e.target.form));
              targets.forEach((a, i) => {
                root.querySelector('[data-preview="' + i + '"]').textContent =
                  values["target" + i]
                    ? summary(a, attack, options(values, i))
                    : "—";
              });
            });
          },
        );
        if (!form) return;
      }
      for (const [i, a] of targets.entries()) {
        if (form && !form["target" + i]) continue;
        const opts = options(form, i);
        const ok =
          source && game.users.activeGM && !active()
            ? await gmQuery(
                "impact",
                { uuid: a.uuid, source, form: opts },
                damageRequest,
              )
            : await hit(a, attack, opts, source, renderDamageApplicationCard);
        if (!ok) warn("duplicate");
      }
    },
  );
}
export async function undoImpact(actor, key) {
  const ok =
    game.users.activeGM && !active()
      ? await gmQuery("impact", { uuid: actor.uuid, undo: key }, damageRequest)
      : await reverse(actor, key);
  if (!ok) warn("duplicate");
}

export function registerBattle() {
  CONFIG.queries[sys + ".impact"] = damageRequest;
  Hooks.on("deleteCombat", async (c) => {
    if (!active() || !c.round || !on("Reports")) return;
    const rows = [];
    for (const a of new Set(
      c.combatants.map((x) => x.actor).filter((a) => a?.type === "character"),
    )) {
      const hp = a.system.derivedStats.hp;
      const damaged = a.itemTypes.armor.filter(
        (x) =>
          x.system.bodyLocation?.ablation ||
          x.system.headLocation?.ablation ||
          (x.system.isShield &&
            x.system.shieldHitPoints.value < x.system.shieldHitPoints.max),
      );
      const fired = a.items.reduce((sum, i) => {
        const tally = i.getFlag(sys, "opsRounds");
        return sum + (tally?.combat === c.id ? tally.count : 0);
      }, 0);
      const info = [...damaged, ...(a.itemTypes.criticalInjury ?? [])].map(
        (x) => esc(x.name),
      );
      rows.push(
        "<p><b>" +
          esc(a.name) +
          "</b> · " +
          t("healthShort") +
          " " +
          hp.value +
          "/" +
          hp.max +
          " · " +
          t("spent") +
          " " +
          fired +
          "<br>" +
          info.join(" · ") +
          "</p>",
      );
    }
    if (rows.length)
      await ChatMessage.create({
        whisper: ChatMessage.getWhisperRecipients("GM").map((u) => u.id),
        content: "<b>" + t("combat") + "</b>" + rows.join(""),
      });
  });
}
