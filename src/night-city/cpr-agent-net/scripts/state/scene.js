import { safeMediaUrl } from "./utils.js";

export function liveGig(state) {
  return state.gigs?.find((g) => g.scene && !g.scene.archived);
}
export function livePhase(g) {
  if (!g?.scene || g.scene.archived || g.status === "failed" || g.status === "completed") return "closed";
  if (g.scene.result) return "result";
  return g.scene.reveal ? "choice" : "approach";
}

const short = (s, n = 96) =>
  String(s ?? "")
    .trim()
    .slice(0, n);
// Only fields released by the director belong in the shared Agent state.
export function beginScene(input) {
  return {
    cover: safeMediaUrl(input.cover),
    approach: [short(input.loud), short(input.quiet)],
    bonus: Math.max(0, Math.trunc(Number(input.bonus) || 0)),
    votes: [],
    log: [],
  };
}
export function recordCue(g, key, id, at) {
  g.scene[key] = id;
  g.scene.log.push({ key, at });
}
export function vote(g, persona, phase, index, at) {
  if (
    !g?.scene ||
    !g.assignedIds.includes(persona) ||
    !["choice", "approach"].includes(phase) ||
    livePhase(g) !== phase ||
    ![0, 1].includes(index)
  )
    return false;
  const s = g.scene;
  const prev = s.votes.find((v) => v.persona === persona && v.phase === phase);
  if (prev?.index === index) return false;
  s.votes = s.votes.filter((v) => v !== prev);
  s.votes.push({ persona, phase, index, at });
  return true;
}
export function advanceScene(g, p, at) {
  const phase = livePhase(g);
  if (!g?.scene || g.scene.archived) return false;
  const s = g.scene;
  if (p.step === "archive" && phase === "closed") {
    s.archived = true;
  } else if (p.step === "reveal" && phase === "approach" && short(p.reveal)) {
    s.choice = [short(p.first), short(p.second)];
    recordCue(g, "reveal", short(p.reveal, 800), at);
  } else if (p.step === "resolve" && phase === "choice" && [0, 1].includes(p.index)) {
    if (
      p.index === 0 &&
      (!g.assignedIds.length || g.rewardEb + (p.bonus ? s.bonus : 0) < g.assignedIds.length)
    )
      return false;
    s.ending = p.index;
    s.earnedBonus = p.index === 0 && p.bonus ? s.bonus : 0;
    g.rewardEb += s.earnedBonus;
    recordCue(g, "result", short(p.result, 800) || s.choice[p.index], at);
    if (p.index === 1) {
      g.status = "completed";
      s.noPayout = true;
    }
  } else return false;
  return true;
}
