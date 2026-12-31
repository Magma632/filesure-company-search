export type CompanyStatus =
  | 'Active'
  | 'Amalgamated'
  | 'Strike Off'
  | 'Under Liquidation';

export interface Company {
  company_number: string;
  name: string;
  old_name: string;
  state: string;
  incorporated: string; // YYYY-MM-DD
  status: CompanyStatus;
  paid_up_capital_inr: number;
}

export type MatchField = 'cin' | 'name' | 'old_name';

export type MatchKind =
  | 'exact-cin'
  | 'cin-typo'
  | 'partial-cin'
  | 'exact-name'
  | 'name-prefix'
  | 'name-phrase'
  | 'name-tokens'
  | 'name-fuzzy'
  | 'exact-old-name'
  | 'old-name-prefix'
  | 'old-name-phrase'
  | 'old-name-fuzzy';

export interface SearchMatchInfo {
  field: MatchField;
  kind: MatchKind;
  label: string;
  score: number;
  editDistance?: number;
  isFuzzy: boolean;
  /** Matched query tokens for subtle client-side highlighting */
  highlightTerms: string[];
  /** True when the user likely misspelled a word and we auto-matched */
  correctedNote?: string;
}

export interface SearchResult {
  company: Company;
  match: SearchMatchInfo | null;
  /** Number of companies in the full dataset sharing the exact same name */
  exactNameCount: number;
  /** True when another company's old_name equals this company's current name */
  hasFormerNameCollision: boolean;
}

export type SortOption =
  | 'relevance'
  | 'name-asc'
  | 'newest'
  | 'oldest'
  | 'capital-desc';

export interface FilterState {
  state: string; // '' means all
  status: string; // '' means all
}

export interface SearchSuggestion {
  query: string;
  label: string;
  reason: 'typo' | 'old_name' | 'brand';
}

export interface HiddenMatchBreakdown {
  total: number;
  byState: Array<{ value: string; count: number }>;
  byStatus: Array<{ value: string; count: number }>;
}

export interface SearchResponse {
  results: SearchResult[];
  totalMatched: number;
  effectiveQuery: string;
  wasTruncated: boolean;
  originalLength: number;
  isQueryActive: boolean;
  /** True when query had only whitespace or non-searchable punctuation */
  isSymbolOnlyQuery: boolean;
  /** Summary of typo correction / CIN normalization if triggered */
  interpretationNote: string | null;
  /** Non-zero when matches exist in the registry but are hidden by State/Status filters */
  hiddenByFilters: HiddenMatchBreakdown;
  /** Closest suggestions when 0 results exist even without filters */
  suggestions: SearchSuggestion[];
}

export interface CinBreakdown {
  raw: string;
  listingCode: string;
  listingLabel: string;
  nicCode: string;
  stateCode: string;
  stateName: string;
  year: string;
  companyClassCode: string;
  companyClassLabel: string;
  registrationNumber: string;
  isValidFormat: boolean;
}
