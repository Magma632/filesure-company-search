import type {
  Company,
  FilterState,
  HiddenMatchBreakdown,
  MatchField,
  SearchMatchInfo,
  SearchResponse,
  SearchResult,
  SearchSuggestion,
  SortOption,
} from '../types/company.ts';

export const MAX_QUERY_LENGTH = 120;

const GENERIC_TOKENS = new Set([
  'private',
  'limited',
  'india',
  'company',
  'corp',
  'corporation',
]);

const ABBREVIATION_MAP: Record<string, string> = {
  pvt: 'private',
  priv: 'private',
  prvt: 'private',
  ltd: 'limited',
  lim: 'limited',
  lmtd: 'limited',
  co: 'company',
  intl: 'international',
  ind: 'india',
  pharma: 'pharmaceuticals',
  tech: 'technologies',
};

const STATUS_PRIORITY: Record<string, number> = {
  Active: 3,
  Amalgamated: 2,
  'Under Liquidation': 1,
  'Strike Off': 0,
};

interface IndexedCompany {
  company: Company;
  cinNorm: string;
  cinFolded: string;
  nameNorm: string;
  nameTokens: string[];
  nameCoreTokens: string[];
  oldNameNorm: string;
  oldNameTokens: string[];
  oldNameCoreTokens: string[];
  exactNameCount: number;
  hasFormerNameCollision: boolean;
}

export interface SearchIndex {
  items: IndexedCompany[];
  states: Array<{ name: string; count: number }>;
  statuses: Array<{ name: string; count: number }>;
  /** Unique core words (brands + sectors) used for "Did you mean?" suggestions */
  vocabulary: string[];
  /** Unique normalized -> original display names for suggestion fallback */
  uniqueNames: Array<{ norm: string; display: string; isOldName: boolean }>;
  /** Map from normalized current name -> companies with that exact name */
  byExactName: Map<string, Company[]>;
  /** Map from normalized old_name -> companies that used to have that name */
  byExactOldName: Map<string, Company[]>;
}

/**
 * Normalizes text for resilient Indian corporate name matching:
 * - lowercases
 * - converts '&' to 'and'
 * - strips punctuation including parentheses around "(India)"
 * - expands common legal abbreviations (pvt -> private, ltd -> limited)
 */
export function normalizeText(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  const tokens = cleaned.split(' ').map((tok) => ABBREVIATION_MAP[tok] ?? tok);
  return tokens.join(' ');
}

export function tokenize(normalized: string): string[] {
  return normalized ? normalized.split(' ').filter(Boolean) : [];
}

function getCoreTokens(tokens: string[]): string[] {
  const core = tokens.filter((t) => !GENERIC_TOKENS.has(t));
  // If user literally only typed generic words like "Private Limited", keep them
  return core.length > 0 ? core : tokens;
}

/**
 * Strips spaces, hyphens, underscores, and slashes from a CIN candidate.
 */
export function normalizeCin(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Folds visually confusable characters that frequently appear in OCR / hand-typed CINs.
 */
export function foldCinConfusables(cin: string): string {
  return cin
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
    .replace(/Z/g, '2')
    .replace(/S/g, '5')
    .replace(/B/g, '8');
}

/**
 * Decides whether a query is likely targeting a Company Identification Number (CIN).
 */
export function isCinLikeQuery(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  const compact = normalizeCin(trimmed);
  if (compact.length < 4) return false;
  const digitCount = (compact.match(/\d/g) ?? []).length;
  // Contains mostly code characters with at least 3 digits, or starts like a CIN (U/L + 3+ digits)
  if (/^[UL]\d{2,}/.test(compact)) return true;
  if (/^[A-Z]{2}\d{4}$/.test(compact)) return true;
  if (digitCount >= 4 && compact.length <= 26) return true;
  if (digitCount >= 3 && !trimmed.includes(' ') && compact.length <= 26) return true;
  return false;
}

/**
 * Optimal String Alignment (restricted Damerau-Levenshtein) distance with early exit.
 * Treats adjacent character transpositions (e.g. "Manhtan" -> "Manthan") as 1 edit.
 */
export function damerauLevenshtein(
  a: string,
  b: string,
  maxDist: number,
): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > maxDist) return maxDist + 1;
  if (a === b) return 0;
  if (m === 0) return n;
  if (n === 0) return m;

  // Use 3 rolling rows for O(min) memory and fast execution
  let prevPrev = new Array<number>(n + 1).fill(0);
  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);

  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    const ai = a.charCodeAt(i - 1);

    for (let j = 1; j <= n; j++) {
      const bj = b.charCodeAt(j - 1);
      const cost = ai === bj ? 0 : 1;

      let val = Math.min(
        prev[j] + 1, // deletion
        curr[j - 1] + 1, // insertion
        prev[j - 1] + cost, // substitution
      );

      if (
        i > 1 &&
        j > 1 &&
        ai === b.charCodeAt(j - 2) &&
        a.charCodeAt(i - 2) === bj
      ) {
        val = Math.min(val, prevPrev[j - 2] + 1); // transposition
      }

      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }

    if (rowMin > maxDist) return maxDist + 1;

    const tmp = prevPrev;
    prevPrev = prev;
    prev = curr;
    curr = tmp;
  }

  return prev[n];
}

function maxEditsForToken(length: number): number {
  if (length <= 2) return 0;
  if (length <= 4) return 1;
  if (length <= 7) return 2;
  return 3;
}

/**
 * Builds a reusable in-memory index over the 600 company records.
 * Pre-normalizing avoids re-tokenizing on every keystroke.
 */
export function buildSearchIndex(companies: Company[]): SearchIndex {
  const exactNameCounts = new Map<string, number>();
  const oldNameSet = new Set<string>();
  const byExactName = new Map<string, Company[]>();
  const byExactOldName = new Map<string, Company[]>();
  const stateCounts = new Map<string, number>();
  const statusCounts = new Map<string, number>();
  const vocabSet = new Set<string>();
  const uniqueNamesMap = new Map<string, { display: string; isOldName: boolean }>();

  for (const c of companies) {
    const nameNorm = normalizeText(c.name);
    exactNameCounts.set(nameNorm, (exactNameCounts.get(nameNorm) ?? 0) + 1);

    const group = byExactName.get(nameNorm) ?? [];
    group.push(c);
    byExactName.set(nameNorm, group);

    if (c.old_name) {
      const oldNorm = normalizeText(c.old_name);
      oldNameSet.add(oldNorm);
      const oldGroup = byExactOldName.get(oldNorm) ?? [];
      oldGroup.push(c);
      byExactOldName.set(oldNorm, oldGroup);
      if (!uniqueNamesMap.has(oldNorm)) {
        uniqueNamesMap.set(oldNorm, { display: c.old_name, isOldName: true });
      }
    }

    if (!uniqueNamesMap.has(nameNorm)) {
      uniqueNamesMap.set(nameNorm, { display: c.name, isOldName: false });
    } else {
      // Prefer displaying as current name when both exist
      uniqueNamesMap.set(nameNorm, { display: c.name, isOldName: false });
    }

    stateCounts.set(c.state, (stateCounts.get(c.state) ?? 0) + 1);
    statusCounts.set(c.status, (statusCounts.get(c.status) ?? 0) + 1);

    for (const tok of getCoreTokens(tokenize(nameNorm))) {
      if (tok.length >= 3) vocabSet.add(tok);
    }
    if (c.old_name) {
      for (const tok of getCoreTokens(tokenize(normalizeText(c.old_name)))) {
        if (tok.length >= 3) vocabSet.add(tok);
      }
    }
  }

  const items: IndexedCompany[] = companies.map((company) => {
    const cinNorm = normalizeCin(company.company_number);
    const nameNorm = normalizeText(company.name);
    const nameTokens = tokenize(nameNorm);
    const oldNameNorm = normalizeText(company.old_name);
    const oldNameTokens = tokenize(oldNameNorm);

    return {
      company,
      cinNorm,
      cinFolded: foldCinConfusables(cinNorm),
      nameNorm,
      nameTokens,
      nameCoreTokens: getCoreTokens(nameTokens),
      oldNameNorm,
      oldNameTokens,
      oldNameCoreTokens: getCoreTokens(oldNameTokens),
      exactNameCount: exactNameCounts.get(nameNorm) ?? 1,
      hasFormerNameCollision: oldNameSet.has(nameNorm),
    };
  });

  const states = [...stateCounts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const statusOrder = ['Active', 'Amalgamated', 'Under Liquidation', 'Strike Off'];
  const statuses = [...statusCounts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => statusOrder.indexOf(a.name) - statusOrder.indexOf(b.name));

  return {
    items,
    states,
    statuses,
    vocabulary: [...vocabSet].sort(),
    uniqueNames: [...uniqueNamesMap.entries()].map(([norm, meta]) => ({
      norm,
      display: meta.display,
      isOldName: meta.isOldName,
    })),
    byExactName,
    byExactOldName,
  };
}

interface TokenMatchScore {
  quality: number;
  editDistance: number;
  matchedToken: string;
  isFuzzy: boolean;
}

function scoreSingleQueryToken(
  qTok: string,
  targetTokens: string[],
): TokenMatchScore | null {
  let best: TokenMatchScore | null = null;
  const maxDist = maxEditsForToken(qTok.length);

  for (const tTok of targetTokens) {
    if (qTok === tTok) {
      return { quality: 1.0, editDistance: 0, matchedToken: tTok, isFuzzy: false };
    }

    // Prefix match (only when query token is at least 3 chars so "a" doesn't match everything)
    if (qTok.length >= 3 && tTok.startsWith(qTok)) {
      const prefixScore = 0.86 + 0.1 * (qTok.length / tTok.length);
      if (!best || prefixScore > best.quality) {
        best = {
          quality: prefixScore,
          editDistance: 0,
          matchedToken: tTok,
          isFuzzy: false,
        };
      }
      continue;
    }

    // Substring match for longer tokens (e.g., "peak" inside "bluepeak")
    if (qTok.length >= 4 && tTok.includes(qTok)) {
      const subScore = 0.72;
      if (!best || subScore > best.quality) {
        best = {
          quality: subScore,
          editDistance: 0,
          matchedToken: tTok,
          isFuzzy: false,
        };
      }
      continue;
    }

    // Fuzzy Damerau-Levenshtein match
    if (maxDist > 0) {
      const dist = damerauLevenshtein(qTok, tTok, maxDist);
      if (dist <= maxDist) {
        // Require stronger similarity for short tokens so unrelated words don't leak in
        const maxLen = Math.max(qTok.length, tTok.length);
        const similarity = 1 - dist / maxLen;
        const minSimilarity = qTok.length <= 4 ? 0.66 : 0.56;
        if (similarity >= minSimilarity) {
          const quality = 0.52 + similarity * 0.34;
          if (!best || quality > best.quality) {
            best = {
              quality,
              editDistance: dist,
              matchedToken: tTok,
              isFuzzy: true,
            };
          }
        }
      }
    }
  }

  return best;
}

function scoreCin(item: IndexedCompany, rawQuery: string): SearchMatchInfo | null {
  if (!isCinLikeQuery(rawQuery)) return null;
  const qCin = normalizeCin(rawQuery);
  const qFolded = foldCinConfusables(qCin);

  if (qCin === item.cinNorm) {
    return {
      field: 'cin',
      kind: 'exact-cin',
      label: 'Exact CIN match',
      score: 1000,
      editDistance: 0,
      isFuzzy: false,
      highlightTerms: [item.company.company_number],
    };
  }

  if (qFolded === item.cinFolded && qCin.length === item.cinNorm.length) {
    return {
      field: 'cin',
      kind: 'cin-typo',
      label: 'CIN match (lookalike character corrected)',
      score: 960,
      editDistance: 0,
      isFuzzy: true,
      highlightTerms: [item.company.company_number],
      correctedNote: `Interpreted "${qCin}" as CIN ${item.company.company_number}`,
    };
  }

  if (qCin.length >= 4 && item.cinNorm.includes(qCin)) {
    const isSuffix = item.cinNorm.endsWith(qCin);
    const isPrefix = item.cinNorm.startsWith(qCin);
    return {
      field: 'cin',
      kind: 'partial-cin',
      label: isSuffix
        ? 'CIN serial match'
        : isPrefix
          ? 'CIN prefix match'
          : 'Partial CIN match',
      score: isSuffix ? 890 : isPrefix ? 850 : 810,
      editDistance: 0,
      isFuzzy: false,
      highlightTerms: [qCin],
    };
  }

  if (qFolded.length >= 5 && item.cinFolded.includes(qFolded)) {
    return {
      field: 'cin',
      kind: 'cin-typo',
      label: 'Partial CIN match (typo corrected)',
      score: 790,
      editDistance: 0,
      isFuzzy: true,
      highlightTerms: [item.company.company_number],
      correctedNote: `Matched CIN characters after correcting lookalikes (O/0, I/L/1)`,
    };
  }

  // Fuzzy CIN match for full/near-full CINs (e.g., 1–2 mistyped or swapped digits)
  if (qFolded.length >= 12 && qFolded.length <= 24) {
    const dist = damerauLevenshtein(qFolded, item.cinFolded, 2);
    if (dist <= 2) {
      return {
        field: 'cin',
        kind: 'cin-typo',
        label:
          dist === 1
            ? 'CIN match (1 typo corrected)'
            : `CIN match (${dist} typos corrected)`,
        score: 860 - dist * 55,
        editDistance: dist,
        isFuzzy: true,
        highlightTerms: [item.company.company_number],
        correctedNote: `Closest CIN match (${dist} character ${dist === 1 ? 'difference' : 'differences'})`,
      };
    }
  }

  return null;
}

function scoreNameField(
  field: MatchField,
  targetNorm: string,
  targetTokens: string[],
  targetCoreTokens: string[],
  queryNorm: string,
  queryTokens: string[],
  queryCoreTokens: string[],
): SearchMatchInfo | null {
  if (!targetNorm || !queryNorm) return null;

  const isCurrent = field === 'name';
  // Current name always outranks former name so collisions (e.g. Udayan Healthcare Limited)
  // put the active entity holding that legal name today first.
  const baseExact = isCurrent ? 950 : 720;
  const basePrefix = isCurrent ? 850 : 650;
  const basePhrase = isCurrent ? 770 : 590;
  const baseToken = isCurrent ? 690 : 520;

  if (queryNorm === targetNorm) {
    return {
      field,
      kind: isCurrent ? 'exact-name' : 'exact-old-name',
      label: isCurrent ? 'Exact name match' : 'Former name match',
      score: baseExact,
      editDistance: 0,
      isFuzzy: false,
      highlightTerms: queryCoreTokens,
    };
  }

  // Exact core-name comparison handles "Udayan Healthcare" vs "Udayan Healthcare Limited"
  // while breaking ties by whether generic tokens ("india", "private", "limited") align.
  const targetCoreStr = targetCoreTokens.join(' ');
  const queryCoreStr = queryCoreTokens.join(' ');
  if (queryCoreStr && queryCoreStr === targetCoreStr) {
    let precision = 0;
    const queryHasIndia = queryTokens.includes('india');
    const targetHasIndia = targetTokens.includes('india');
    if (queryHasIndia === targetHasIndia) {
      precision += 10;
    } else if (targetHasIndia && !queryHasIndia) {
      precision -= 6;
    }

    const queryHasPrivate = queryTokens.includes('private');
    const targetHasPrivate = targetTokens.includes('private');
    if (queryTokens.includes('limited') && queryHasPrivate === targetHasPrivate) {
      precision += 8;
    }

    // Slightly prefer shorter exact-core names when the user omitted modifiers
    precision -= Math.max(0, targetTokens.length - queryTokens.length) * 1;

    return {
      field,
      kind: isCurrent ? 'exact-name' : 'exact-old-name',
      label: isCurrent ? 'Exact name match' : 'Former name match',
      score: baseExact - 20 + precision,
      editDistance: 0,
      isFuzzy: false,
      highlightTerms: queryCoreTokens,
    };
  }

  if (queryNorm.length >= 2 && targetNorm.startsWith(queryNorm)) {
    const exactWordBoundary =
      targetNorm.length === queryNorm.length ||
      targetNorm[queryNorm.length] === ' ';
    const targetHasIndia = targetTokens.includes('india');
    const queryHasIndia = queryTokens.includes('india');
    const indiaPenalty = targetHasIndia && !queryHasIndia ? 6 : 0;
    return {
      field,
      kind: isCurrent ? 'name-prefix' : 'old-name-prefix',
      label: isCurrent ? 'Name starts with query' : 'Former name starts with query',
      score: basePrefix + (exactWordBoundary ? 10 : 0) - indiaPenalty,
      editDistance: 0,
      isFuzzy: false,
      highlightTerms: queryCoreTokens,
    };
  }

  if (queryNorm.length >= 3 && targetNorm.includes(queryNorm)) {
    return {
      field,
      kind: isCurrent ? 'name-phrase' : 'old-name-phrase',
      label: isCurrent ? 'Matched company name' : 'Matched former name',
      score: basePhrase,
      editDistance: 0,
      isFuzzy: false,
      highlightTerms: queryCoreTokens,
    };
  }

  // Token-level matching (supports out-of-order words, extra words, and typos)
  const effectiveQueryTokens =
    queryCoreTokens.length > 0 ? queryCoreTokens : queryTokens;

  // Prevent single-character noise from flooding results
  if (effectiveQueryTokens.length === 1 && effectiveQueryTokens[0].length < 2) {
    return null;
  }

  let matchedCount = 0;
  let totalQuality = 0;
  let totalEdits = 0;
  let anyFuzzy = false;
  let brandMatched = false;
  const highlightTerms: string[] = [];
  const corrections: string[] = [];

  for (let i = 0; i < effectiveQueryTokens.length; i++) {
    const qTok = effectiveQueryTokens[i];
    const tokenResult = scoreSingleQueryToken(qTok, targetTokens);
    if (tokenResult) {
      matchedCount++;
      totalQuality += tokenResult.quality;
      totalEdits += tokenResult.editDistance;
      if (tokenResult.isFuzzy) {
        anyFuzzy = true;
        corrections.push(`${qTok} → ${tokenResult.matchedToken}`);
      }
      if (!highlightTerms.includes(tokenResult.matchedToken)) {
        highlightTerms.push(tokenResult.matchedToken);
      }
      if (
        targetCoreTokens.length > 0 &&
        tokenResult.matchedToken === targetCoreTokens[0]
      ) {
        brandMatched = true;
      }
    }
  }

  if (matchedCount === 0) return null;

  const coverage = matchedCount / effectiveQueryTokens.length;

  // Strict noise gate:
  // - 1 token query: must match that token cleanly
  // - 2 token query: both must match, OR brand matched with high quality
  // - 3+ token query: at least 60% of tokens must match
  if (effectiveQueryTokens.length === 2 && coverage < 1.0) {
    return null;
  }
  if (effectiveQueryTokens.length >= 3 && coverage < 0.6) {
    return null;
  }

  const avgQuality = totalQuality / effectiveQueryTokens.length;

  // Require minimum average quality so random strings don't sneak through
  if (avgQuality < 0.56) return null;

  let score = baseToken * avgQuality;
  if (coverage === 1) score += 60;
  if (brandMatched) score += 35;

  // Bonus when generic suffix tokens the user typed (e.g. "Limited" vs "Private Limited")
  // also match — helps distinguish "Vasundhra Agro Limited" from "Vasundhra Agro Private Limited".
  const genericQueryTokens = queryTokens.filter((t) => GENERIC_TOKENS.has(t));
  if (genericQueryTokens.length > 0) {
    let genericMatched = 0;
    for (const gTok of genericQueryTokens) {
      if (targetTokens.includes(gTok)) genericMatched++;
    }
    score += (genericMatched / genericQueryTokens.length) * 30;
    if (
      genericQueryTokens.includes('private') ===
        targetTokens.includes('private') &&
      genericQueryTokens.includes('limited') === targetTokens.includes('limited')
    ) {
      score += 18;
    }
  }

  // Slight penalty if target has extra unmatched tokens (favor tighter match)
  const extraTokens = Math.max(0, targetCoreTokens.length - matchedCount);
  score -= extraTokens * 6;
  if (targetTokens.includes('india') && !queryTokens.includes('india')) {
    score -= 8;
  }

  // Small penalty for total edit distance
  score -= totalEdits * 14;

  const label = isCurrent
    ? anyFuzzy
      ? coverage < 1
        ? 'Closest spelling match'
        : 'Fuzzy name match'
      : coverage < 1
        ? 'Partial name match'
        : 'Matched company name'
    : anyFuzzy
      ? 'Fuzzy former name match'
      : 'Matched former name';

  return {
    field,
    kind: isCurrent
      ? anyFuzzy
        ? 'name-fuzzy'
        : 'name-tokens'
      : 'old-name-fuzzy',
    label,
    score: Math.round(score),
    editDistance: totalEdits,
    isFuzzy: anyFuzzy,
    highlightTerms,
    correctedNote:
      corrections.length > 0 ? corrections.slice(0, 2).join(', ') : undefined,
  };
}

function evaluateCompany(
  item: IndexedCompany,
  rawQuery: string,
  queryNorm: string,
  queryTokens: string[],
  queryCoreTokens: string[],
): SearchMatchInfo | null {
  const candidates: SearchMatchInfo[] = [];

  const cinMatch = scoreCin(item, rawQuery);
  if (cinMatch) candidates.push(cinMatch);

  if (queryNorm) {
    const nameMatch = scoreNameField(
      'name',
      item.nameNorm,
      item.nameTokens,
      item.nameCoreTokens,
      queryNorm,
      queryTokens,
      queryCoreTokens,
    );
    if (nameMatch) candidates.push(nameMatch);

    if (item.oldNameNorm) {
      const oldMatch = scoreNameField(
        'old_name',
        item.oldNameNorm,
        item.oldNameTokens,
        item.oldNameCoreTokens,
        queryNorm,
        queryTokens,
        queryCoreTokens,
      );
      if (oldMatch) candidates.push(oldMatch);
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0];
}

function sortResults(
  results: SearchResult[],
  sort: SortOption,
  isQueryActive: boolean,
): SearchResult[] {
  const copy = [...results];
  copy.sort((a, b) => {
    if (sort === 'name-asc') {
      return (
        a.company.name.localeCompare(b.company.name) ||
        a.company.state.localeCompare(b.company.state)
      );
    }
    if (sort === 'newest') {
      return (
        b.company.incorporated.localeCompare(a.company.incorporated) ||
        a.company.name.localeCompare(b.company.name)
      );
    }
    if (sort === 'oldest') {
      return (
        a.company.incorporated.localeCompare(b.company.incorporated) ||
        a.company.name.localeCompare(b.company.name)
      );
    }
    if (sort === 'capital-desc') {
      return (
        b.company.paid_up_capital_inr - a.company.paid_up_capital_inr ||
        a.company.name.localeCompare(b.company.name)
      );
    }

    // Default: 'relevance'
    if (isQueryActive) {
      const scoreDiff = (b.match?.score ?? 0) - (a.match?.score ?? 0);
      if (scoreDiff !== 0) return scoreDiff;
    }
    const statusDiff =
      (STATUS_PRIORITY[b.company.status] ?? 0) -
      (STATUS_PRIORITY[a.company.status] ?? 0);
    if (statusDiff !== 0) return statusDiff;
    return a.company.name.localeCompare(b.company.name);
  });
  return copy;
}

function buildHiddenBreakdown(unfilteredMatches: SearchResult[]): HiddenMatchBreakdown {
  const stateMap = new Map<string, number>();
  const statusMap = new Map<string, number>();
  for (const r of unfilteredMatches) {
    stateMap.set(r.company.state, (stateMap.get(r.company.state) ?? 0) + 1);
    statusMap.set(r.company.status, (statusMap.get(r.company.status) ?? 0) + 1);
  }
  return {
    total: unfilteredMatches.length,
    byState: [...stateMap.entries()]
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4),
    byStatus: [...statusMap.entries()]
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count),
  };
}

function buildSuggestions(
  index: SearchIndex,
  queryNorm: string,
  queryCoreTokens: string[],
): SearchSuggestion[] {
  const suggestions: SearchSuggestion[] = [];
  const seen = new Set<string>();

  if (queryCoreTokens.length > 0) {
    // 1. Find closest brand/sector words with generous distance for "Did you mean?"
    const candidates: Array<{ word: string; dist: number; ratio: number }> = [];
    const primary = queryCoreTokens[0];
    if (primary.length >= 3) {
      for (const word of index.vocabulary) {
        const maxDist = Math.min(4, Math.ceil(primary.length * 0.45));
        const dist = damerauLevenshtein(primary, word, maxDist);
        if (dist <= maxDist) {
          const ratio = dist / Math.max(primary.length, word.length);
          if (ratio <= 0.48) {
            candidates.push({ word, dist, ratio });
          }
        }
      }
      candidates.sort((a, b) => a.ratio - b.ratio || a.dist - b.dist);
      for (const c of candidates.slice(0, 3)) {
        const display = c.word.charAt(0).toUpperCase() + c.word.slice(1);
        if (!seen.has(display.toLowerCase())) {
          seen.add(display.toLowerCase());
          suggestions.push({ query: display, label: display, reason: 'typo' });
        }
      }
    }
  }

  // 2. If still empty, try matching any prefix of length 2+ against unique company names
  if (suggestions.length === 0 && queryNorm.length >= 3) {
    const first = queryNorm.slice(0, 3);
    for (const entry of index.uniqueNames) {
      if (entry.norm.startsWith(first)) {
        const shortQuery = entry.display.split(' ').slice(0, 2).join(' ');
        if (!seen.has(shortQuery.toLowerCase())) {
          seen.add(shortQuery.toLowerCase());
          suggestions.push({
            query: shortQuery,
            label: shortQuery,
            reason: entry.isOldName ? 'old_name' : 'brand',
          });
        }
        if (suggestions.length >= 3) break;
      }
    }
  }

  return suggestions;
}

/**
 * Executes a full search + filter + sort pass over the indexed dataset.
 */
export function searchCompanies(
  index: SearchIndex,
  rawQuery: string,
  filters: FilterState,
  sort: SortOption = 'relevance',
): SearchResponse {
  const originalLength = rawQuery.length;
  const trimmed = rawQuery.trim();
  const wasTruncated = trimmed.length > MAX_QUERY_LENGTH;
  const effectiveQuery = wasTruncated
    ? trimmed.slice(0, MAX_QUERY_LENGTH).trim()
    : trimmed;

  const isQueryActive = effectiveQuery.length > 0;
  const queryNorm = normalizeText(effectiveQuery);
  const queryTokens = tokenize(queryNorm);
  const queryCoreTokens = getCoreTokens(queryTokens);
  const cinLike = isCinLikeQuery(effectiveQuery);

  // Detect punctuation/symbol-only inputs (e.g. "***" or "!!!")
  const isSymbolOnlyQuery = isQueryActive && !queryNorm && !cinLike;

  const unfilteredMatches: SearchResult[] = [];

  if (!isQueryActive) {
    for (const item of index.items) {
      unfilteredMatches.push({
        company: item.company,
        match: null,
        exactNameCount: item.exactNameCount,
        hasFormerNameCollision: item.hasFormerNameCollision,
      });
    }
  } else if (!isSymbolOnlyQuery) {
    for (const item of index.items) {
      const match = evaluateCompany(
        item,
        effectiveQuery,
        queryNorm,
        queryTokens,
        queryCoreTokens,
      );
      if (match) {
        unfilteredMatches.push({
          company: item.company,
          match,
          exactNameCount: item.exactNameCount,
          hasFormerNameCollision: item.hasFormerNameCollision,
        });
      }
    }
  }

  const filtered = unfilteredMatches.filter((r) => {
    if (filters.state && r.company.state !== filters.state) return false;
    if (filters.status && r.company.status !== filters.status) return false;
    return true;
  });

  const sorted = sortResults(filtered, sort, isQueryActive);

  // Build concise interpretation note when the top result relied on typo correction
  let interpretationNote: string | null = null;
  if (isQueryActive && sorted.length > 0) {
    const topMatch = sorted[0].match;
    if (topMatch?.isFuzzy && topMatch.correctedNote) {
      interpretationNote = topMatch.correctedNote;
    }
  }

  const hasActiveFilter = Boolean(filters.state || filters.status);
  const hiddenByFilters: HiddenMatchBreakdown =
    isQueryActive && sorted.length === 0 && hasActiveFilter && unfilteredMatches.length > 0
      ? buildHiddenBreakdown(unfilteredMatches)
      : { total: 0, byState: [], byStatus: [] };

  const suggestions: SearchSuggestion[] =
    isQueryActive &&
    !isSymbolOnlyQuery &&
    unfilteredMatches.length === 0 &&
    queryNorm.length >= 3
      ? buildSuggestions(index, queryNorm, queryCoreTokens)
      : [];

  return {
    results: sorted,
    totalMatched: sorted.length,
    effectiveQuery,
    wasTruncated,
    originalLength,
    isQueryActive,
    isSymbolOnlyQuery,
    interpretationNote,
    hiddenByFilters,
    suggestions,
  };
}

export interface RelatedCompany {
  company: Company;
  relation: 'exact-name' | 'formerly-this-name' | 'current-matches-former' | 'near-twin';
  label: string;
}

/**
 * Surfaces exact duplicates, former-name collisions, and near-twins for a selected company
 * so CAs and lawyers can verify they are looking at the right legal entity.
 */
export function findRelatedCompanies(
  index: SearchIndex,
  target: Company,
): RelatedCompany[] {
  const related: RelatedCompany[] = [];
  const seen = new Set<string>([target.company_number]);
  const targetNorm = normalizeText(target.name);
  const targetOldNorm = normalizeText(target.old_name);
  const targetBrandTokens = getCoreTokens(tokenize(targetNorm));

  // 1. Exact same current name
  for (const c of index.byExactName.get(targetNorm) ?? []) {
    if (!seen.has(c.company_number)) {
      seen.add(c.company_number);
      related.push({
        company: c,
        relation: 'exact-name',
        label: 'Same exact name',
      });
    }
  }

  // 2. Other companies whose former name matches this company's current name
  for (const c of index.byExactOldName.get(targetNorm) ?? []) {
    if (!seen.has(c.company_number)) {
      seen.add(c.company_number);
      related.push({
        company: c,
        relation: 'formerly-this-name',
        label: `Formerly "${c.old_name}"`,
      });
    }
  }

  // 3. Companies whose current name matches this company's former name
  if (targetOldNorm) {
    for (const c of index.byExactName.get(targetOldNorm) ?? []) {
      if (!seen.has(c.company_number)) {
        seen.add(c.company_number);
        related.push({
          company: c,
          relation: 'current-matches-former',
          label: 'Matches this company’s former name',
        });
      }
    }
  }

  // 4. Near-twins (same core brand + sector, differing by "India", "(India)", or Pvt/Public)
  const targetCoreKey = targetBrandTokens.join(' ');
  if (targetCoreKey) {
    for (const item of index.items) {
      const c = item.company;
      if (seen.has(c.company_number)) continue;
      if (item.nameCoreTokens.join(' ') === targetCoreKey) {
        seen.add(c.company_number);
        related.push({
          company: c,
          relation: 'near-twin',
          label: 'Near-twin name',
        });
      }
    }
  }

  return related.slice(0, 8);
}

/**
 * Splits text into matched / unmatched segments for safe, XSS-free highlighting.
 */
export function getHighlightParts(
  text: string,
  terms: string[],
): Array<{ text: string; highlighted: boolean }> {
  if (!text || !terms.length) return [{ text, highlighted: false }];

  const escaped = terms
    .map((t) => t.trim())
    .filter((t) => t.length >= 2)
    .sort((a, b) => b.length - a.length)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

  if (escaped.length === 0) return [{ text, highlighted: false }];

  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(regex);
  return parts
    .filter((p) => p.length > 0)
    .map((part) => ({
      text: part,
      highlighted: regex.test(part)
        ? ((regex.lastIndex = 0), true)
        : ((regex.lastIndex = 0), false),
    }));
}
