// Everyday Items v1.3. All deadlines use Foundry world seconds.
export const sys = "cyberpunk-red-core";
export const key = "everydayItems";
export const path = "flags." + sys + "." + key;
export const read = (document) => document?.getFlag?.(sys, key) ?? {};
export const enabled = () => game.settings.get(sys, key) === true;
export const now = () => game.time.worldTime;
export const escape = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );
export function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}
export function integer(value, min = 1, max = 99999999) {
  const num = Number(value);
  requireThat(
    Number.isSafeInteger(num) && num >= min && num <= max && value !== "",
    "Допустимо целое число от " + min + " до " + max + ".",
  );
  return num;
}
export function endurance(start, time) {
  if (!Number.isFinite(start) || time < start || time >= start + 10800)
    return 0;
  return time < start + 7200 ? 1 : -1;
}
export function patchable(item, location) {
  if (
    item?.type !== "armor" ||
    item.system.isShield ||
    !["headLocation", "bodyLocation"].includes(location)
  )
    return false;
  const s = item.system;
  const { sp, ablation } = s[location];
  return (
    (location === "headLocation" ? s.isHeadLocation : s.isBodyLocation) &&
    sp > 0 &&
    ablation >= 1 &&
    ablation <= 3
  );
}
export const canFill = (cover, state) =>
  !!cover &&
  cover.hp >= 1 &&
  cover.hp < cover.max &&
  !state?.filled &&
  !state?.fill;
export const restored = (hp, max, rolled) =>
  Math.min(max, hp + integer(rolled, 3, 18));
export const firearm = (item) =>
  item.type === "weapon" &&
  /^(assaultRifle|grenadeLauncher|heavyPistol|heavySmg|medPistol|rocketLauncher|shotgun|smg|sniperRifle|vHeavyPistol)$/.test(
    item.system.weaponType,
  );
export const wins = (total, dv) => total > dv;
export const owns = (actor, slug) =>
  actor?.items?.filter(
    (i) => read(i).key === slug && (i.system.amount ?? 1) > 0,
  ) ?? [];
export const masked = (actor) =>
  owns(actor, "mask").some((i) => i.system.equipped === "equipped");
const skillNames = {
  stamina: ["dai7lskmxzohcpZS", "Endurance", "Выносливость", "Стойкость"],
  face: [
    "FxviNlk84J78vEhV",
    "Human Perception",
    "Понимание людей",
    "Знание людей",
    "Проницательность",
  ],
  fake: [
    "wpHLZDqfC7wE00Vw",
    "Forgery",
    "Подделка",
    "Фальсификация",
    "Подделка документов",
  ],
  tech: [
    "4TnbLnA1TqSFnXtq",
    "Electronics/Security Tech",
    "Электроника/безопасность",
    "Электроника и системы безопасности",
    "Электроника/системы безопасности",
  ],
  search: [
    "rIU0OZRG7RavocVV",
    "Conceal/Reveal Object",
    "Скрыть/обнаружить объект",
    "Сокрытие/поиск объекта",
    "Спрятать/найти предмет",
    "Скрыть/найти предмет",
  ],
  gun: [
    "Z41spNxYQPCAPXoC",
    "Weaponstech",
    "Оружейные технологии",
    "Оружейное дело",
  ],
};
const norm = (v) =>
  String(v ?? "")
    .toLowerCase()
    .replace(/[\s/()_-]/g, "");
export function matches(skill, kind) {
  const [id, ...names] = skillNames[kind];
  return (
    skill.type === "skill" &&
    (skill._stats?.compendiumSource?.endsWith("." + id) ||
      names.some((n) => norm(n) === norm(skill.name)))
  );
}
// The mask only applies to an expression check, never to an unrelated EMP roll.
export function everydaySkillMods(actor, skill) {
  if (!enabled()) return [];
  if (matches(skill, "stamina")) {
    const value = endurance(read(actor).enduru, now());
    if (value)
      return [{ source: value > 0 ? "EndurU" : "EndurU · спад", value }];
  }
  return [];
}
export function chopTransfer(state, amount, deposit, funds) {
  integer(amount);
  requireThat(!state.locked, "Чип защищён. Сначала разблокируйте его.");
  if (deposit) {
    requireThat(state.model === "R/WM", "Чоп WORM нельзя пополнить.");
    requireThat(funds >= amount, "Недостаточно денег.");
  } else requireThat(state.balance >= amount, "На чипе недостаточно денег.");
  return {
    balance: state.balance + (deposit ? amount : -amount),
    change: deposit ? -amount : amount,
  };
}
export function remaining(until) {
  const n = Math.max(0, Math.ceil((until - now()) / 60));
  return Math.floor(n / 60) + " ч " + (n % 60) + " мин";
}
