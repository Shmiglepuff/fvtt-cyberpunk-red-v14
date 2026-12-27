import { sellerId } from "./market-fixers.js";

export const STEP = 4;
export const LIMIT = 5;

// Relationships follow Foundry users across character changes. Never take a buyer ID from a bid.
export function standing(m, fixerId, userId) {
  return (
    m.reputations?.find((r) => r.fixerId === fixerId && r.userId === userId) ?? {
      fixerId,
      userId,
      score: 0,
      revision: 0,
    }
  );
}
export function personalRate(rate, score) {
  return (rate * (100 + score * STEP)) / 100;
}
export function salePrice(price, score) {
  return Math.min(1000000, Math.max(1, Math.round((price * (100 - score * STEP)) / 100)));
}
// Per-user view only. Quantity and goods always live on the shared lot.
export function quotedLot(m, lot, userId) {
  if (!lot || m.channel) return lot;
  const rep = standing(m, sellerId(lot), userId);
  return {
    ...lot,
    price: salePrice(lot.price, rep.score),
    shelfPrice: lot.price,
    rep: rep.score,
    repRevision: rep.revision,
  };
}
export function reputationBids(rows, fixerId, userId) {
  return rows.filter(
    (r) => !r.status && r.fixerId === fixerId && r.author === userId && ["buy", "sell"].includes(r.kind),
  );
}
export function setReputation(m, { id, userId, score, revision, closeBids }, rows) {
  const player = game.users.get(userId);
  if (!player || player.isGM || player.id !== userId) throw new Error("Выбери игрока.");
  const old = standing(m, id, userId);
  if (revision !== old.revision) throw new Error("Репутация уже изменилась. Открой настройки заново.");
  if (!Number.isInteger(score) || Math.abs(score) > LIMIT)
    throw new Error("Репутация должна быть целым числом от −5 до +5.");
  if (score === old.score) return;
  const pending = reputationBids(rows, id, userId);
  if (pending.some((r) => !Array.isArray(closeBids) || !closeBids.includes(r.id)))
    throw new Error("Проверь новые заявки перед сменой репутации.");
  for (const row of pending) m.results.push({ id: row.id, status: "stale" });
  m.reputations = [
    ...(m.reputations ?? []).filter((r) => r.fixerId !== id || r.userId !== userId),
    { fixerId: id, userId, score, revision: revision + 1 },
  ];
}
