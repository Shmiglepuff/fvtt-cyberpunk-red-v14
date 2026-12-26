import {
  active,
  read,
  field,
  serial,
  once,
  sys,
  id,
  t,
  history,
  record,
  update,
  prompt,
  check,
  esc,
} from "./core.js";
import { ledgerChange } from "../actor/blocks/actor-ledger.js";
const pending = () => game.settings.get(sys, "pendingReward");
export async function payOne(actor, row, job) {
  return serial(actor.uuid, async () => {
    if (
      read(actor, "lastReward") === job.id ||
      history(actor).some((x) => x.id === job.id)
    )
      return false;
    const patch = { [field("lastReward")]: job.id };
    if (row.ip)
      Object.assign(
        patch,
        ledgerChange(actor, "improvementPoints", row.ip, job.reason),
      );
    if (row.coins)
      Object.assign(
        patch,
        ledgerChange(actor, "wealth", row.coins, job.reason),
      );
    if (row.rep)
      patch["system.reputation.value"] = Math.max(
        0,
        Number(actor.system.reputation.value) + row.rep,
      );
    if (job.resetLuck && actor.system.stats.luck.max > 0)
      patch["system.stats.luck.value"] = actor.system.stats.luck.max;
    const changes = Object.entries(patch)
      .filter(([k]) => k.startsWith("system."))
      .map(([k, v]) => ({
        k,
        before: foundry.utils.getProperty(actor, k),
        after: v,
      }))
      .filter((x) => !x.k.endsWith("transactions"));
    await update(actor, {
      ...patch,
      ...record(actor, {
        id: job.id,
        kind: "reward",
        title: job.reason,
        changes,
      }),
    });
    return true;
  });
}
export async function distribute(rows, reason, resetLuck) {
  if (!active()) throw new Error(t("needGM"));
  const job = { rows, reason, resetLuck, id: id() };
  return serial("party", async () => {
    if (pending()?.id) throw new Error(t("resume"));
    await game.settings.set(sys, "pendingReward", job);
    await finish(job);
  });
}
async function finish(job) {
  for (const row of job.rows) {
    const actor = game.actors.get(row.actorId);
    if (!actor || !active()) throw new Error(t("failed"));
    await payOne(actor, row, job);
  }
  await game.settings.set(sys, "pendingReward", null);
}
export function resume() {
  if (!active() || !pending()?.id) return;
  return once("resume", async () => {
    const job = pending();
    const remaining = job.rows.filter(
      (r) => game.actors.get(r.actorId)?.getFlag(sys, "lastReward") !== job.id,
    );
    const missing = remaining.filter((r) => !game.actors.has(r.actorId));
    const answer = await prompt(
      t("resume"),
      "<b>" +
        esc(job.reason) +
        "</b><p>" +
        remaining
          .map(
            (r) =>
              esc(r.name) +
              " · " +
              r.coins +
              " €$ · " +
              r.ip +
              " " +
              t("experienceShort"),
          )
          .join("<br>") +
        "</p>" +
        (missing.length ? check("skipMissing") : ""),
    );
    if (answer)
      await serial("party", async () => {
        if (pending()?.id === job.id) {
          if (missing.length && !answer.skipMissing) return;
          await finish({
            ...job,
            rows: job.rows.filter((r) => !missing.includes(r)),
          });
        }
      });
  });
}
