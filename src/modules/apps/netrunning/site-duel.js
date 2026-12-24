// NET combat between two members of one shared architecture. No Foundry globals.
// Only the GM builds the contexts. A request contains choices, never combat stats.
const iceNames = {
  asp: /\basp\b|аспид|гадюк/i,
  giant: /giant|гигант/i,
  hellhound: /hell.?hound|адск.+гонч|цербер/i,
  kraken: /kraken|кракен/i,
  liche: /lich|лич\b|лич$/i,
  raven: /raven|ворон/i,
  scorpion: /scorpion|скорпион/i,
  skunk: /skunk|скунс/i,
  wisp: /wisp|огон[её]к|блуждающ/i,
  dragon: /dragon|дракон/i,
  killer: /killer|убийца|киллер/i,
  sabertooth: /sabe?r.?tooth|саблезуб/i,
};
const attacks = {
  hellbolt: /hell.?bolt|адск.+(болт|молн|стрел)/i,
  vrizzbolt: /vrizz|вриз/i,
  deckkrash: /deck.?krash|крах деки|сбой деки/i,
  superglue: /super.?glue|суперклей/i,
  nervescrub: /nerve.?scrub|нервочист/i,
  poison: /poison.?flatline|ядовита/i,
};
const identify = (rules, s) => Object.keys(rules).find((k) => rules[k].test(s));
export function duelProgram(system, label) {
  const ice =
    system.class === "blackice" ? identify(iceNames, label) : undefined;
  const personnel =
    system.class === "antipersonnelattacker"
      ? identify(attacks, label)
      : undefined;
  const dice = system.damage?.standard;
  return { ice, personnel, standard: /^[1-9]d6$/i.test(dice) ? dice : "1d6" };
}
export function side(member) {
  return Boolean(member?.npcCombat);
}
export function canMeet(a, b) {
  return !!a && !!b && a !== b && a.loc === b.loc && side(a) !== side(b);
}
export function hostileIce(run, g, key) {
  const m = run.members[key];
  if (!m || g.paused) return false;
  return g.owner
    ? !!run.members[g.owner] && side(run.members[g.owner]) !== side(m)
    : !m.defender;
}
export function activePrograms(m, programs) {
  return programs
    .filter(
      (p) => p.toggle && m.active.includes(p.id) && !m.disabled.includes(p.id),
    )
    .map((p) => ({ ...p, rez: m.rez[p.id] ?? p.rez }));
}
export function personal(run, key) {
  return run.guards.filter((g) => g.owner === key);
}
export function canUse(m, p) {
  if (!p || m.disabled.includes(p.id) || m.used.includes(p.id)) return false;
  return !(p.defender || p.personnel === "superglue") || !m.once.includes(p.id);
}
function must(value) {
  if (!value) throw Error("unavailable");
}
export function launchIce(run, c, q, types) {
  const m = run.members[c.key],
    p = c.programs.find((i) => i.id === q.program);
  const copy = personal(run, c.key).find((g) => g.copy === q.program);
  if (q.op === "recall") {
    must(copy);
    run.guards.splice(run.guards.indexOf(copy), 1);
    c.log("recall", copy.name);
    return;
  }
  must(!copy && canUse(m, p) && p.ice && types[p.ice]);
  const stats = types[p.ice],
    target = c.opponent;
  if (target) {
    const other = run.members[target.key];
    must(canMeet(m, other));
    const candidates = activePrograms(other, target.programs);
    const otherIce = personal(run, target.key).filter(
      (g) => g.rez > 0 && g.loc === m.loc,
    );
    must(
      stats[6]
        ? [...candidates, ...otherIce].some((i) => i.id === q.mark)
        : !q.mark,
    );
  } else must(!q.target && !q.mark);
  m.used.push(p.id);
  run.guards.push({
    id: "ice:" + m.token + ":" + p.id,
    owner: c.key,
    copy: p.id,
    name: p.name,
    loc: m.loc,
    kind: p.ice,
    rez: stats[4],
    target: target?.key ?? "",
    prey: q.mark || "",
    waiting: !target,
  });
  c.log(target ? "launch" : "sentry", p.name);
}

// Zap is an Interface ability. Shield and Flak apply only to non-ICE attack programs.
export async function contest(run, c, q, check) {
  const d = c.opponent,
    m = run.members[c.key],
    v = run.members[d?.key];
  must(d && canMeet(m, v));
  const p = q.program && c.programs.find((i) => i.id === q.program);
  must(!q.program || canUse(m, p));
  const active = activePrograms(v, d.programs);
  const mark = q.mark && active.find((i) => i.id === q.mark);
  must(!q.mark || mark);
  must(!p || (mark ? p.attacker : p.personnel));
  if (p) {
    m.used.push(p.id);
    if (p.personnel === "superglue") m.once.push(p.id);
  }
  const attack = await check(c.rank + c.mod + (p?.atk ?? 0), "attack");
  const base = mark ? mark.def : d.rank + d.mod;
  const defense = base + (await c.roll("1d10red"));
  const e = {
    id: "runner:" + v.token,
    phase: "attack",
    kind: "runner",
    peer: v.name,
    mark: mark?.name,
    program: p?.name,
    art: p?.art,
    attack,
    defense,
    hit: attack > defense,
  };
  const disable = (item, destroy = false) => {
    v.active = v.active.filter((id) => id !== item.id);
    e.lost = item.name;
    if (destroy) {
      v.disabled.push(item.id);
      e.destroyed = item.name;
      d.effects.push({ key: "destroyed", name: item.name });
    }
  };
  const has = (rule) => active.find((i) => i.rule === rule);
  const rule = p?.personnel;
  if (e.hit && mark) {
    e.before = mark.rez;
    e.damage = await c.roll(p?.standard ?? "1d6");
    e.remaining = Math.max(0, mark.rez - e.damage);
    v.rez[mark.id] = e.remaining;
    if (!e.remaining) disable(mark);
  } else if (e.hit) {
    if (p && has("flak")) e.blocked = true;
    else if (rule === "deckkrash") e.ejected = true;
    else if (rule === "superglue") {
      e.bound = await c.roll("1d6");
      v.lock = Math.max(v.lock, e.bound + 1);
    } else if (rule === "poison") {
      const pool = d.programs.filter(
        (i) => !i.ice && !v.disabled.includes(i.id),
      );
      if (pool.length)
        disable(pool[(await c.roll("1d" + pool.length)) - 1], true);
      else e.idle = true;
    } else if (rule === "nervescrub") {
      e.penalty = await c.roll("1d6");
      d.effects.push({ key: "nervescrub", name: e.penalty });
    } else if (p && has("shield")) {
      disable(has("shield"));
      e.blocked = true;
    } else {
      e.raw = await c.roll(rule === "hellbolt" ? "2d6" : "1d6");
      e.damage = Math.max(0, e.raw - (has("armor") ? 4 : 0));
      e.blocked = !e.damage;
      d.damage += e.damage;
      if (rule === "hellbolt" && !d.insulated && !v.fire) {
        v.fire = true;
        e.fire = true;
        d.effects.push({ key: "fire" });
      }
      if (rule === "vrizzbolt") {
        v.slow++;
        e.slow = true;
      }
    }
  }
  (c.bouts ??= []).push(e);
  (d.bouts ??= []).push({
    ...e,
    phase: "strike",
    id: "runner:" + m.token,
    peer: m.name,
  });
  const text =
    m.name +
    " → " +
    v.name +
    " · " +
    (p?.name || "Zap") +
    (mark ? " / " + mark.name : "") +
    " · " +
    attack +
    (e.hit ? " > " : " ≤ ") +
    defense +
    (e.damage != null ? " · −" + e.damage + (mark ? " REZ" : " HP") : "") +
    (e.lost ? " · " + e.lost : "");
  const outcome = !e.hit
    ? "evaded"
    : e.ejected
      ? "cut"
      : e.blocked
        ? "absorb"
        : e.fire
          ? "fire"
          : e.slow
            ? "slowed"
            : e.bound
              ? "bound"
              : e.destroyed
                ? "destroyed"
                : "success";
  for (const side of [c, d]) side.log(outcome, text);
  return e;
}
