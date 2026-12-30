// Installed universal booster also applies to treatment by NPCs.
// Combat support only proposes a single Action. Movement is charged by the
// same pathfinder as every other NPC order and rechecked by the director.
export const switches = ["implants", "stims", "firstAid"];
export const day = 86400;
export const hour = 3600;

export function kindOf(item) {
  const name = item?.name?.trim().toLowerCase() ?? "";
  const icon = item?.img?.split("/").at(-1)?.toLowerCase() ?? "";
  if (item?.type === "drug") {
    if (
      icon === "speedheal.svg" ||
      /^(speedheal|спидхил|быстрое лечение|быстролечение)$/u.test(name)
    )
      return "speedheal";
    if (icon === "stim.svg" || /^(stim|стим|стимулятор)$/u.test(name))
      return "stim";
    if (
      icon === "black_lace.svg" ||
      /^(black lace|ч[её]рное кружево|ч[её]рные кружева|блэк лейс)$/u.test(name)
    )
      return "lace";
  }
  if (item?.type === "cyberware") {
    if (/apogee|апогей|experimental|эксперимент/u.test(name)) return null;
    if (
      /sandevistan|сандевистан|сандэвистан/u.test(name) ||
      icon === "sandevistan.svg"
    )
      return "speed";
    if (/^(berserk( implant)?|(имплант )?берсерк)$/u.test(name))
      return "berserk";
    if (
      /trauma response nanomatrix|наноматриц/u.test(name) ||
      icon.includes("trauma_response_nanomatrix")
    )
      return "matrix";
  }
  return null;
}
export function woundDV(hp, max) {
  if (hp >= max) return null;
  if (hp <= 0) return 15;
  return hp < max / 2 ? 13 : 10;
}
export function doseHealing(patient) {
  if (patient.hp <= 0) return 0;
  return Math.max(
    0,
    Math.min(
      patient.max - patient.hp,
      patient.body + patient.will + (patient.booster ? 5 : 0),
    ),
  );
}
export function inReach(board, p, q) {
  return board.distance(p, q) <= 2.001 && board.clear(p, q);
}
export function supportChoices(provider, patients, options) {
  const choices = [];
  if (!options?.enabled) return choices;
  for (const u of patients) {
    const dv = woundDV(u.hp, u.max);
    if (u.dead || u.player || (!u.self && !options.firstAid)) continue;
    const add = (action, priority, item = null, extra = {}) =>
      choices.push({
        action,
        priority,
        item: item?.id,
        label: item?.name,
        target: u.id,
        p: u.p,
        self: u.self,
        ...extra,
      });
    if (dv && !u.self && !u.stable && !u.attempted && provider.skill) {
      add("stabilize", dv === 15 ? 150 : dv === 13 ? 42 : 18, null, {
        dv,
        skill: provider.skill,
        base: provider.base,
      });
    }
    if (u.hp <= 0) continue;
    if (u.self && options.implants && provider.matrix)
      add("repair", 74, provider.matrix, { armor: provider.armor });
    if (!dv || u.unconscious) continue;
    const meds = options.stims && provider.medtech && provider.injector;
    const healing = doseHealing(u);
    if (
      meds &&
      provider.speedheal &&
      !u.usedHeal &&
      (dv === 13 || healing >= Math.max(6, u.body + u.will))
    )
      add("speedheal", dv === 13 ? 95 : 52, provider.speedheal, { healing });
    if (dv !== 13 || u.relief) continue;
    if (u.self && options.implants && provider.berserk)
      add("berserk", 88, provider.berserk);
    if (meds && provider.stim && !u.usedStim) add("stim", 81, provider.stim);
    if (
      u.self &&
      options.stims &&
      provider.lace &&
      u.humanity > 12 &&
      !u.addiction
    )
      add("lace", 57, provider.lace);
  }
  return choices;
}

export function carePlan(board, self, targets, role, explore, route) {
  const choices = board.care;
  if (!choices?.length) return null;
  let best = null;
  const budget = choices.some((u) => !u.self)
    ? Math.max(self.run, self.walk)
    : 0;
  const search =
    budget && choices.some((u) => u.dv === 15) ? budget + 12 : budget;
  explore(board, self.p, search, (node) => {
    const running = node.cost > self.walk + 0.001;
    for (const option of choices) {
      const rescue = option.action === "stabilize" && option.dv === 15;
      if (running && !rescue) continue;
      if (!option.self && !inReach(board, node.p, option.p)) continue;
      const danger = targets.filter((t) => board.clear(t.p, node.p)).length;
      // Dressing a minor wound can wait until both combatants are safe.
      if (
        option.action === "stabilize" &&
        !rescue &&
        targets.length &&
        (danger || targets.some((t) => board.clear(t.p, option.p)))
      )
        continue;
      const score =
        option.priority -
        (running ? 32 : 0) -
        node.cost * 0.9 -
        Math.min(4, danger) * 4;
      if (!best || score > best.score) best = { score, node, option, running };
    }
  });
  if (!best) return null;
  const { option, running } = best;
  let node = best.node;
  while (node.previous && node.cost > budget + 0.001) node = node.previous;
  if (running && !node.cost) return null;
  return {
    role,
    action: running ? "rescueRun" : option.action,
    care: option,
    target: option.target,
    dv: running ? null : option.dv,
    move: route(node),
    meters: node.cost,
    back: [],
  };
}
