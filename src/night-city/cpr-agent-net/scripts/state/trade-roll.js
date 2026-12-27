// The active GM evaluates both sides. Only a GM whisper can record the result.
const names = new Set(["trading", "торговля", "торг", "сделка", "y4rvjmuncrebip4n"]);
const key = (s) =>
  String(s || "")
    .trim()
    .toLowerCase();
const trading = (item) =>
  names.has(key(item?.name ?? item)) ||
  names.has(key(item?._id)) ||
  names.has(key(item?._stats?.compendiumSource?.split(".").pop()));
export const needsRoll = (row) =>
  row.kind === "sell" ||
  (!!row.fixerId &&
    row.kind === "buy" &&
    (row.rounds?.[0]?.price < row.offer?.price || row.rounds?.length > 1));
export const playerWon = (r) => r.contest && r.contest.player.total > r.contest.fixer.total;
export function canAccept(r) {
  return !needsRoll(r) || (!!r.contest && (playerWon(r) || !!r.agreed));
}
export function tradeBase(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 40 && value !== "" && value != null ? n : 12;
}

function fromSheet(actor) {
  const skills = actor.itemTypes?.skill || [];
  const skill = skills.find(trading);
  const roles = actor.itemTypes?.role || [];
  const sub = (role) =>
    role.system?.abilities?.find(
      (a) =>
        a.stat === "cool" && (trading(a.skill) || ["haggle", "торг", "торговаться"].includes(key(a.name))),
    );
  const role = roles.find((r) => sub(r));
  const ability = role && sub(role);
  if (ability && skill && (ability.skill?.name ?? ability.skill) === skill.name) {
    return role.createRoll("roleAbility", actor, {
      rollSubType: "subRoleAbility",
      subRoleName: ability.name,
    });
  }
  // An untrained skill uses COOL. The native item roll includes wounds and active modifiers.
  const roll = skill ? skill.createRoll("skill", actor) : actor.createRoll("stat", "cool");
  const rank = Number(ability?.rank ?? 0);
  if (rank) roll.addMod([{ value: rank, source: "Торг" }]);
  return roll;
}

async function side(actor, base) {
  let roll, total, die, bonus;
  if (actor) {
    roll = fromSheet(actor);
    await roll.roll();
    total = Number(roll.resultTotal);
    die = Number(roll.initialRoll);
    bonus = Number(roll.criticalRoll ?? 0);
  } else {
    const RollClass = globalThis.foundry?.dice?.Roll ?? globalThis.Roll;
    roll = await new RollClass("1d10red").evaluate();
    die = Number(roll.dice[0].results[0].result);
    bonus = roll.total - die;
    total = tradeBase(base) + roll.total;
  }
  if (![die, bonus, total].every(Number.isFinite) || die < 1 || die > 10)
    throw new Error("Система не вернула бросок Торговли.");
  return { roll, score: { die, bonus, total, base: total - die - bonus } };
}

export async function rollTrade(actor, npc) {
  const a = await side(actor);
  const target = npc.source === "foundry-actor" && game.actors.get(npc.actorId);
  const b = await side(target, npc.tradeBase);
  return { rolls: [a.roll, b.roll], contest: { player: a.score, fixer: b.score } };
}

export function validContest(row, msg, f) {
  return (
    row &&
    !row.contest &&
    msg.author?.isGM &&
    f.buyer === row.author &&
    f.lot === row.ref &&
    f.actorId === row.actorId &&
    f.fixerId === row.fixerId &&
    f.start === row.rounds[0].price &&
    f.quantity === row.quantity &&
    f.name === row.name &&
    f.snapshot === row.snapshot &&
    [f.contest?.player, f.contest?.fixer].every(
      (s) =>
        s && [s.die, s.bonus, s.base, s.total].every(Number.isFinite) && s.total === s.die + s.bonus + s.base,
    )
  );
}
