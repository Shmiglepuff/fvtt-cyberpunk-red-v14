// A contact can start trading in an existing world without a migration.
// These accounts belong to the market, even for an NPC linked to an actor.
export const MAX_MARKUP = 1000;
export const MAX_BALANCE = Number.MAX_SAFE_INTEGER;
export function wallet(m, id) {
  return m.wallets?.find((w) => w.id === id) ?? { id, balance: 5000, markup: 25, revision: 0 };
}
export function locked(m, id) {
  return m.results.some((r) => r.status === "locking" && r.payment?.fixerId === id);
}
export function resalePrice(total, quantity, markup) {
  // Apply to the agreed price of the whole batch. Round only once, per unit.
  return Math.min(1000000, Math.max(1, Math.ceil((total * (100 + markup)) / (100 * quantity))));
}

function write(m, account, balance, markup) {
  const next = { id: account.id, balance, markup, revision: account.revision + 1 };
  const list = (m.wallets ??= []);
  const index = list.findIndex((w) => w.id === next.id);
  if (index < 0) list.push(next);
  else list[index] = next;
}

export function configureWallet(m, { id, balance, markup, revision }) {
  if (locked(m, id)) throw new Error("Сначала проверь незавершённый расчёт фиксера в заявках.");
  const old = wallet(m, id);
  if (old.revision !== revision) throw new Error("Бюджет изменился. Открой настройки фиксера заново.");
  if (!Number.isSafeInteger(balance) || balance < 0) throw new Error("Укажи бюджет целым числом от 0 €$.");
  if (!Number.isSafeInteger(markup) || markup < 0 || markup > MAX_MARKUP)
    throw new Error("Укажи целую наценку от 0 до " + MAX_MARKUP + "%.");
  write(m, old, balance, markup);
}

export function checkPayment(m, id, delta) {
  if (locked(m, id)) throw new Error("Сначала проверь незавершённый расчёт фиксера в заявках.");
  const next = wallet(m, id).balance + delta;
  if (!Number.isSafeInteger(next)) throw new Error("Проверь сумму и бюджет фиксера.");
  if (next < 0) throw new Error("У фиксера не хватает денег. Предложи меньшую сумму или пополни бюджет.");
}

// The active GM writes the pending amount together with the inventory lock.
// Keep it until delivery is confirmed, even if a disconnect clears the whispers.
export function stagePayment(m, marker, fixerId, delta) {
  checkPayment(m, fixerId, delta);
  marker.payment = { fixerId, delta };
}
export function finishPayment(m, marker, paid) {
  if (!marker.payment) return; // NIGHTNET, or a settlement started before 2.10.
  const { fixerId, delta } = marker.payment;
  if (paid) {
    const w = wallet(m, fixerId);
    write(m, w, w.balance + delta, w.markup);
  }
  delete marker.payment;
}
