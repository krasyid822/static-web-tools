/**
 * Technical Glossary Protection
 * Masks protected terms with __GLOSS_N__ placeholders before translation
 * and restores exact original casing afterward.
 */

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Replace protected glossary terms with indexed placeholders.
 * @param {string} text
 * @param {string[]} terms
 * @param {boolean} caseSensitive
 * @returns {{ maskedText: string, map: string[] }}
 */
export function protectTerms(text, terms = [], caseSensitive = false) {
  if (!text || !Array.isArray(terms) || terms.length === 0) {
    return { maskedText: text, map: [] };
  }

  // Sort longest first so multi-word phrases match before single words
  const sortedTerms = [...new Set(terms.map((t) => t.trim()).filter(Boolean))].sort(
    (a, b) => b.length - a.length
  );

  if (sortedTerms.length === 0) {
    return { maskedText: text, map: [] };
  }

  const map = [];
  let maskedText = text;

  // Build alternation pattern; use lookarounds for word boundaries that support
  // trailing dots (et al., e.g., i.e., vs.) and slashes/hyphens (CI/CD, p-value).
  const patternBody = sortedTerms.map(escapeRegex).join('|');
  const flags = caseSensitive ? 'g' : 'gi';
  const regex = new RegExp(`(?<![A-Za-z0-9_])(${patternBody})(?![A-Za-z0-9_])`, flags);

  maskedText = maskedText.replace(regex, (match) => {
    const idx = map.length;
    map.push(match);
    return `__GLOSS_${idx}__`;
  });

  return { maskedText, map };
}

/**
 * Restore __GLOSS_N__ placeholders back to their exact original casing.
 * Tolerates minor spacing or casing variations introduced by NMT models.
 * @param {string} text
 * @param {string[]} map
 * @returns {string}
 */
export function restoreTerms(text, map = []) {
  if (!text || !Array.isArray(map) || map.length === 0) {
    return text;
  }

  return text.replace(/(?:_+\s*)?GLOSS\s*[_\-\s]?\s*(\d+)(?:\s*_+)?/gi, (fullMatch, idxStr) => {
    const idx = Number.parseInt(idxStr, 10);
    if (Number.isInteger(idx) && idx >= 0 && idx < map.length) {
      return map[idx];
    }
    return fullMatch;
  });
}
