export const canDrive = (actor) =>
  Boolean(actor?.isOwner && ["character", "mook"].includes(actor.type));

export function pickPilot(controlled, actors, assigned, chosen) {
  if (controlled.length) {
    const token = controlled[0];
    return controlled.length === 1 && canDrive(token.actor)
      ? { actor: token.actor, token: token.document }
      : null;
  }
  const actor =
    actors.find((a) => a.id === chosen && canDrive(a)) ??
    (canDrive(assigned) ? assigned : null) ??
    actors.find((a) => a.type === "character" && canDrive(a)) ??
    actors.find(canDrive);
  return actor ? { actor, token: null } : null;
}

export function fraction(stat) {
  const max = Number(stat?.max);
  if (!(max > 0)) return 0;
  return Math.min(1, Math.max(0, (Number(stat.value) || 0) / max));
}

// The wizard atlas is a fallback for documents still using Foundry or RED's
// anonymous artwork. An explicit portrait or token image always wins.
const roleTiles = [
  /solo|соло/i,
  /netrunner|нетран/i,
  /^tech|^техн/i,
  /medtech|медте/i,
  /rocker|рокер/i,
  /media|медиа|журналист/i,
  /lawman|закон|полиц|силовик/i,
  /exec|корпор|управлен/i,
  /fixer|фиксер/i,
  /nomad|кочев/i,
];
export function portrait(actor, token, automatic = false) {
  const saved = automatic
    ? null
    : actor.getFlag?.(game.system.id, "hotbarPortrait");
  if (saved?.src) return saved;
  const custom = [
    actor.img,
    token?.texture?.src,
    actor.prototypeToken?.texture?.src,
  ].find(
    (p) =>
      p &&
      !/(mystery[-_ ]?man|mystery[-_ ]?woman|icons\/svg\/(?:cowled|item-bag)\.svg|\.(?:webm|mp4)(?:\?|$))/i.test(
        p,
      ),
  );
  if (custom) return { src: custom };
  const role = actor.itemTypes.role?.[0]?.name ?? "";
  const tile = /maxtac|макс[ -]?так/i.test(actor.name)
    ? 6
    : roleTiles.findIndex((r) => r.test(role));
  return { tile: tile < 0 ? 6 : tile };
}

export function quickSkills(actor) {
  const skills = actor.itemTypes.skill ?? [];
  const find = (re) => skills.find((s) => re.test(s.name.trim()));
  return {
    evade: find(/^(evasion|уклонение|уворачивание)$/i),
    perception: find(
      /^(perception|внимательность|восприятие|наблюдательность)$/i,
    ),
  };
}
