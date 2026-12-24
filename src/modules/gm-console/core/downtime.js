// RED, pp. 381–385. Each digit selects a payment row for that d6 face.
const amounts = [
  [0, 100, 300],
  [100, 200, 500],
  [200, 300, 600],
  [300, 500, 800],
];
const tables = {
  rockerboy: ["203332", "рокербой", "рокер", "rocker", "charismatic impact"],
  solo: ["122101", "соло", "combat awareness"],
  netrunner: ["120222", "нетраннер", "нетранер", "interface", "интерфейс"],
  tech: ["012111", "техник", "тех", "techie", "maker"],
  medtech: ["121021", "медтех", "медтехник", "medicine"],
  media: ["322203", "медиа", "credibility"],
  lawman: ["120122", "законник", "полицейский", "backup"],
  exec: ["302332", "корпорат", "корпоратив", "teamwork"],
  fixer: ["222023", "фиксер", "operator"],
  nomad: ["111210", "кочевник", "moto"],
};
export function roleKey(item) {
  for (const raw of [
    item.flags?.babele?.originalName,
    item.name,
    item.system?.mainRoleAbility,
  ]) {
    const name = String(raw ?? "")
      .trim()
      .toLowerCase()
      .replaceAll("ё", "е");
    const key = Object.keys(tables).find(
      (k) => k === name || tables[k].slice(1).includes(name),
    );
    if (key) return key;
  }
  return null;
}
export function roles(actor) {
  return (actor.itemTypes?.role ?? [])
    .map((item) => ({
      id: item.id,
      key: roleKey(item),
      rank: item.system.rank,
      name: item.name,
    }))
    .filter(
      (r) => r.key && Number.isInteger(r.rank) && r.rank >= 1 && r.rank <= 10,
    )
    .sort((a, b) => b.rank - a.rank);
}
export function pay(key, rank, face) {
  if (
    !Object.hasOwn(tables, key) ||
    !Number.isInteger(rank) ||
    rank < 1 ||
    rank > 10 ||
    !Number.isInteger(face) ||
    face < 1 ||
    face > 6
  )
    throw RangeError("Invalid hustle");
  return amounts[tables[key][0][face - 1]][rank >= 8 ? 2 : rank >= 5 ? 1 : 0];
}
export function medicalRank(actor) {
  const doctor = actor.itemTypes?.role?.find(
    (r) => roleKey(r) === "medtech" && r.system.rank > 0,
  );
  const skills = doctor?.system.abilities ?? [];
  const rank = (regex) =>
    skills.reduce(
      (v, s) => (regex.test(s.name) ? v + (Number(s.rank) || 0) : v),
      0,
    );
  return Math.max(
    rank(/medical tech skill|навык мед.*тех/i),
    rank(/pharmaceuticals|cryosystem|фармацевт|криосистем/i),
  );
}
// Crossing a wound threshold counts once. Further hits in that state do not.
export function recordWound(previous = [], month, hp, next) {
  const critical = hp.value > 0 && next <= 0;
  const serious = hp.value >= hp.max / 2 && next > 0 && next < hp.max / 2;
  if (!critical && !serious) return null;
  const old = previous.find((x) => x.month === month);
  return [
    {
      month,
      critical: critical || Boolean(old?.critical),
      serious: Math.min(3, (old?.serious ?? 0) + Number(serious)),
    },
    ...previous.filter((x) => x.month !== month).slice(0, 1),
  ];
}
export function woundFactor(records, month) {
  const found = records?.find((x) => x.month === month);
  return Boolean(found && (found.critical || found.serious >= 3));
}
export function monthly(actor) {
  const { housing, lifeStyle: food } = actor.system.lifestyle;
  return {
    housing: housing.cost,
    food: food.cost,
    total: housing.cost + food.cost,
  };
}
// CEMK p. 29. Only suggest conditions which can be inferred from the sheet.
export function suggestions(actor) {
  const { housing, lifeStyle } = actor.system.lifestyle;
  const home = housing.description,
    food = lifeStyle.description;
  return {
    kibble: /kibble|киббл/i.test(food),
    cube: /cube hotel|куб(?:ический)?[- ]отель/i.test(home),
    fresh: /fresh food|свежая еда/i.test(food),
    suite:
      /corporate conapt|upscale conapt|penthouse|beaverville|корпоративный конапт|престижный конапт|высококлассный конапт|пентхаус|бивервилл/i.test(
        home,
      ),
  };
}
export const environment = {
  kibble: -1,
  city: -1,
  cube: -1,
  corporate: -1,
  grief: -2,
  wounds: -2,
  jail: -2,
  hunger: -2,
  war: -3,
  friend: 1,
  family: 1,
  vacation: 1,
  quiet: 1,
  fresh: 2,
  suite: 2,
};
export function factors(selected) {
  let losses = 0,
    gains = 0,
    loss = 0,
    gain = 0;
  for (const [key, n] of Object.entries(environment)) {
    if (!selected[key]) continue;
    if (n < 0) {
      losses++;
      loss -= n;
    } else {
      gains++;
      gain += n;
    }
  }
  const bonus = gains >= 4 && losses < 3;
  return { gain: gain + (bonus ? 3 : 0), loss, bonus };
}
export function recover(hp, body, days) {
  if (!(hp.value > 0) || !Number.isInteger(days) || days <= 0) return 0;
  return Math.max(0, Math.min(hp.max - hp.value, days * body));
}
export function humanity(current, max, change) {
  const value = Math.min(max, Math.max(-100, current + change));
  return { value, delta: value - current, emp: Math.floor(value / 10) };
}
// RED p. 140. The downtime planner uses whole days and 30-day work months.
export function repairQuote(price, half = false) {
  if (!Number.isFinite(price) || price <= 0) return null;
  const [dv, hours] =
    price < 50
      ? [9, 1]
      : price < 100
        ? [13, 6]
        : price < 500
          ? [17, 24]
          : price < 1000
            ? [21, 168]
            : price < 5000
              ? [24, 336]
              : [29, 720 * Math.ceil(price / 10000)];
  return { dv, hours: hours / (half ? 2 : 1) };
}
export function damaged(actor) {
  return (actor.itemTypes?.armor ?? []).filter((i) => {
    const s = i.system;
    const shield = s.shieldHitPoints;
    const bonus = i.getTotalUpgradeValues?.("shieldHp");
    const max =
      bonus?.type === "override"
        ? bonus.value
        : (shield?.max ?? 0) + (bonus?.value ?? 0);
    return (
      repairQuote(s.price?.market) &&
      (s.bodyLocation?.ablation > 0 ||
        s.headLocation?.ablation > 0 ||
        (s.isShield && shield?.value < max))
    );
  });
}
export function planFor(actor) {
  return {
    id: actor.id,
    activity: "none",
    armor: damaged(actor)[0]?.id ?? "",
    half: false,
    role: roles(actor)[0]?.id ?? "",
    note: "",
    doctor: "",
    stable: Boolean(actor.flags?.["cyberpunk-red-core"]?.npcCare?.stable),
    housing: false,
    food: false,
    hpAtReview: actor.system.derivedStats.hp.value,
    month: false,
    event: 0,
    conditions: suggestions(actor),
  };
}
export function quote(actor, plan, days) {
  const { hp, humanity: hum } = actor.system.derivedStats;
  const therapy = ["therapy", "therapyHeavy"].includes(plan.activity);
  const heavy = plan.activity === "therapyHeavy";
  const fee = therapy
    ? plan.doctor
      ? heavy
        ? 500
        : 100
      : heavy
        ? 1000
        : 500
    : 0;
  const bills = monthly(actor);
  const role = roles(actor).find((r) => r.id === plan.role);
  return {
    role,
    repair:
      plan.activity === "repair"
        ? repairQuote(
            damaged(actor).find((i) => i.id === plan.armor)?.system.price
              .market,
            plan.half,
          )
        : null,
    therapy,
    fee,
    bills,
    cost:
      fee + (plan.housing ? bills.housing : 0) + (plan.food ? bills.food : 0),
    weeks: Math.floor(days / 7),
    dv: heavy ? 17 : 15,
    dice: heavy ? 4 : 2,
    healed: recover(hp, actor.system.stats.body.value, days),
    full: hum.value >= hum.max,
    env: factors(plan.conditions),
  };
}
export function validate(party, plans, days, period, era) {
  const doctors = new Set(),
    problems = new Map();
  for (const actor of party) {
    const p = plans.get(actor.id);
    if (!p) {
      problems.set(actor.id, "stale");
      continue;
    }
    const q = quote(actor, p, days);
    const reject = (reason) => problems.set(actor.id, reason);
    if (actor.statuses?.has("dead") && p.activity !== "none") reject("unsafe");
    else if (!Number.isInteger(days) || days < 0 || days > 90)
      reject("invalidDays");
    else if ((q.therapy || p.activity === "hustle") && !q.weeks)
      reject("short");
    else if (p.activity === "hustle" && !q.role) reject("noRole");
    else if (
      p.activity === "heal" &&
      (!p.stable || actor.system.derivedStats.hp.value <= 0 || !days)
    )
      reject("needStable");
    else if (p.activity === "repair" && !q.repair) reject("noArmor");
    else if (q.repair && q.repair.hours > days * 24) reject("tooShort");
    else if (q.therapy && q.full) reject("full");
    else if (q.therapy && p.doctor) {
      const doctor = party.find((a) => a.id === p.doctor);
      if (
        !doctor ||
        doctor === actor ||
        doctor.statuses?.has("dead") ||
        doctor.statuses?.has("unconscious") ||
        !medicalRank(doctor) ||
        doctor.system.derivedStats.hp.value <= 0 ||
        doctors.has(p.doctor) ||
        plans.get(p.doctor)?.activity !== "none"
      )
        reject("busyDoctor");
      doctors.add(p.doctor);
    }
    const history = actor.flags?.["cyberpunk-red-core"]?.downtime ?? {};
    if (
      (p.housing && history.housing === period) ||
      (p.food && history.food === period) ||
      (p.month && history.environment === period)
    )
      reject("duplicate");
    if (
      ((p.month || p.event) && !era) ||
      !Number.isInteger(p.event) ||
      Math.abs(p.event) > 3
    )
      reject("invalid");
    if (
      p.month &&
      ((p.conditions.cube && p.conditions.suite) ||
        (p.conditions.city && p.conditions.quiet))
    )
      reject("conflict");
    if (q.cost > 0 && actor.system.wealth.value < q.cost) reject("broke");
  }
  return problems;
}
