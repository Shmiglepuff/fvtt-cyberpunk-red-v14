// Secondary rolls only order contestants on the same initiative count.
// A later reinforcement may join a tie without changing the order of previous winners.
export function compareTie(a, b) {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return b[i] - a[i];
  return b.length - a.length;
}
export async function resolveTies(rows, roll) {
  let pending = [rows];
  for (let depth = 0; pending.length && depth < 32; depth++) {
    const next = [];
    for (const group of pending) {
      if (group.length < 2) continue;
      const byScore = new Map();
      for (const row of group) {
        if (row.dice.length <= depth) row.dice.push(await roll(row));
        const score = row.dice[depth];
        if (!byScore.has(score)) byScore.set(score, []);
        byScore.get(score).push(row);
      }
      for (const same of byScore.values()) if (same.length > 1) next.push(same);
    }
    pending = next;
  }
  return rows;
}
