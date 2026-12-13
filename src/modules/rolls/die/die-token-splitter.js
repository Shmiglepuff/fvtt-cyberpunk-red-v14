/**
 * Param-preserving fused modifier token splitter for CPRDie.
 * Foundry tokenizes adjacent letter-modifiers into a single blob (e.g. `dmgab2`),
 * dropping trailing numeric parameters unless split before core evaluation.
 */

let sortedKeywordsCache = null;

/**
 * Split one (possibly fused) modifier token into param-preserving sub-tokens.
 *
 * @param {string} token - One modifier token (e.g. `dmgab2`, `dmg5`, `xred`).
 * @param {Record<string, string>} modifiers - Registered die modifiers map.
 * @returns {string[]}
 */
export function splitFusedModifierToken(token, modifiers) {
  const command = token.match(/[A-Za-z]+/)?.[0]?.toLowerCase();
  if (!command || command in modifiers) return [token];

  if (!sortedKeywordsCache) {
    sortedKeywordsCache = Object.keys(modifiers).sort(
      (a, b) => b.length - a.length,
    );
  }
  const keywords = sortedKeywordsCache;
  const out = [];
  let rest = token;

  while (rest) {
    const lower = rest.toLowerCase();
    // Pick the longest keyword whose remainder also starts with a valid modifier
    // or ends cleanly (prevents `rred` from greedily splitting as `rr` + `ed`).
    let kw = keywords.find((k) => {
      if (!lower.startsWith(k)) return false;
      const afterKw = lower
        .slice(k.length)
        .replace(/^[^A-Za-z\s(){}[\]+\-*/]+/, "");
      return (
        afterKw.length === 0 ||
        keywords.some((nextKw) => afterKw.startsWith(nextKw))
      );
    });
    if (!kw) {
      kw = keywords.find((k) => lower.startsWith(k));
    }
    if (!kw) break;
    rest = rest.slice(kw.length);
    const params = rest.match(/^[^A-Za-z\s(){}[\]+\-*/]+/)?.[0] ?? "";
    rest = rest.slice(params.length);
    out.push(kw + params);
  }

  if (out.length === 0) return [token];
  return rest ? [...out, rest] : out;
}
