/**
 * Fast, zero-dependency bilingual (EN + HE) fuzzy search scorer.
 * Supports exact prefix, word-boundary prefix, substring, typo tolerance
 * (bounded Levenshtein <= 1..2), and ordered subsequence matching.
 */

function boundedEditDistance(a: string, b: string, maxDist: number): number {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  if (la === 0) return lb;
  if (lb === 0) return la;

  let prev = new Int16Array(lb + 1);
  let curr = new Int16Array(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;

  for (let i = 1; i <= la; i++) {
    curr[0] = i;
    let rowMin = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= lb; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      const val = Math.min(prev[j]! + 1, curr[j - 1]! + 1, prev[j - 1]! + cost);
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[lb]!;
}

function isSubsequence(needle: string, haystack: string): boolean {
  let i = 0;
  for (let j = 0; j < haystack.length && i < needle.length; j++) {
    if (haystack.charCodeAt(j) === needle.charCodeAt(i)) i++;
  }
  return i === needle.length;
}

function singularize(word: string): string {
  if (word.length > 4 && word.endsWith('ies')) return word.slice(0, -3) + 'y';
  if (word.length > 4 && word.endsWith('oes')) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('es') && /(s|x|z|ch|sh)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

function scoreToken(token: string, words: string[], fullText: string): number {
  if (!token) return 0;
  const tokenSing = singularize(token);

  let best = 0;
  const maxTypo = token.length >= 6 ? 2 : token.length >= 4 ? 1 : 0;

  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    const wSing = singularize(w);
    const posBonus = i === 0 ? 12 : i === 1 ? 5 : 0;

    if (w === token || wSing === tokenSing) {
      best = Math.max(best, 100 + posBonus);
      continue;
    }
    if (w.startsWith(token) || wSing.startsWith(tokenSing)) {
      best = Math.max(best, 85 + posBonus);
      continue;
    }
    if (w.includes(token)) {
      best = Math.max(best, 60);
      continue;
    }
    if (maxTypo > 0 && Math.abs(w.length - token.length) <= maxTypo) {
      const dist = boundedEditDistance(token, w, maxTypo);
      if (dist <= maxTypo) {
        best = Math.max(best, dist === 1 ? 45 : 30);
      }
    }
  }

  if (best > 0) return best;
  if (fullText.startsWith(token)) return 90;
  if (fullText.includes(token)) return 55;
  // Loose in-order letter match, limited to a single word of similar length.
  // Matching across the whole text made short tokens ("oil") hit almost any
  // long product name and flooded results with unrelated foods.
  if (token.length >= 4) {
    for (const w of words) {
      if (w.length <= token.length * 2 && isSubsequence(token, w)) return 20;
    }
  }
  return 0;
}

/**
 * Score how well a query matches a list of searchable fields.
 * Returns 0 if any query token fails to match.
 * Favors exact/concise primary-name matches over long noisy product names.
 */
export function fuzzyScore(query: string, fields: (string | undefined)[]): number {
  const q = query.toLowerCase().trim();
  if (!q) return 1;

  const primary = (fields[0] ?? '').toLowerCase().trim();
  const fullText = fields
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  if (!fullText) return 0;

  const words = fullText.split(/[\s\-_,./()]+/).filter(Boolean);
  const tokens = q.split(/\s+/).filter(Boolean);

  let total = 0;
  for (const t of tokens) {
    const s = scoreToken(t, words, fullText);
    if (s === 0) return 0;
    total += s;
  }

  let score = total / tokens.length;

  // Boost exact primary name match or primary name starting with the query
  if (primary) {
    const primarySing = singularize(primary);
    const qSing = singularize(q);
    if (primary === q || primarySing === qSing) {
      score += 45;
    } else if (primary.startsWith(`${q},`) || primary.startsWith(`${qSing},`) || primary.startsWith(`${q} (`)) {
      score += 32;
    } else if (primary.startsWith(q)) {
      score += 18;
    }
    // Mild conciseness preference: shorter clean names beat 50-char packaged descriptions
    const extraChars = Math.max(0, primary.length - q.length);
    score -= Math.min(20, extraChars * 0.45);
  }

  // Slight boost for exact multi-word phrase match
  if (tokens.length > 1 && fullText.includes(q)) {
    score += 20;
  }
  return Math.max(1, score);
}
