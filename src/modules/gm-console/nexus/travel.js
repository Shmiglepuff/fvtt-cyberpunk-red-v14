import { asGM } from "../core/sockets.js";
import { permitted, accepts, requestIds, moveBatch } from "./routing.js";
import { t, route } from "./store.js";

export async function executeTransfer(data, userId) {
  const user = game.users.get(userId);
  const from = game.scenes.get(data?.from);
  const dest = game.scenes.get(data?.to);
  const ids = requestIds(data?.ids);
  if (
    !user?.active ||
    !from ||
    !dest ||
    from === dest ||
    !ids.length ||
    !permitted(user, dest, route(dest))
  )
    return { error: "denied" };
  if (
    !user.isGM &&
    ((!from.active && user.viewedScene !== from.id) ||
      (!from.active && !from.testUserPermission(user, "OBSERVER")))
  )
    return { error: "denied" };
  const tokens = ids.map((id) => from.tokens.get(id));
  if (tokens.some((tok) => !accepts(user, tok))) return { error: "denied" };
  if (
    [...game.combats].some(
      (c) =>
        (c.scene?.id ?? c._source?.scene) === from.id &&
        c.combatants.some((row) => ids.includes(row.tokenId)),
    )
  )
    return { error: "combatLock" };
  const result = await moveBatch(from, dest, tokens, route(dest).entry);
  if (!result.error && user.isGM && data.all === true)
    await dest.activate({ pullUsers: true });
  return result;
}

export async function travel(from, dest, tokens, all = false) {
  const result = await asGM(
    "nightNexusMove",
    { from: from.id, to: dest.id, ids: tokens.map((t) => t.id), all },
    { timeout: 35000 },
  );
  if (!result || result.error)
    return ui.notifications.warn(t(result?.error || "retry"));
  if (canvas.scene?.id !== dest.id && !canvas.loading) await dest.view();
  ui.notifications.info(t("moved") + " · " + result.count);
  return result;
}
