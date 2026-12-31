import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  Info,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { CompanyDrawer } from './components/CompanyDrawer.tsx';
import { CompanyRow } from './components/CompanyRow.tsx';
import { EmptyState } from './components/EmptyState.tsx';
import { FilterBar } from './components/FilterBar.tsx';
import { parseCompaniesCsv } from './lib/csv.ts';
import {
  MAX_QUERY_LENGTH,
  buildSearchIndex,
  findRelatedCompanies,
  searchCompanies,
} from './lib/searchEngine.ts';
import type { Company, FilterState, SortOption } from './types/company.ts';

const PAGE_SIZE = 25;

const EXAMPLE_QUERIES: Array<{ query: string; tag: string }> = [
  { query: 'blupeek softwr', tag: 'Typo' },
  { query: 'Udayan Healthcare', tag: 'Name vs old name' },
  { query: 'Chandika Textiles Private Limited', tag: 'Same name' },
  { query: 'Everline Foods Pvt', tag: 'Former name' },
  { query: 'U26441RJ1988PLC100137', tag: 'CIN' },
  { query: 'U6324lUP2O23PTC1OOOOO', tag: 'CIN typo' },
];

function readInitialUrlParams(): {
  q: string;
  state: string;
  status: string;
  sort: SortOption;
} {
  if (typeof window === 'undefined') {
    return { q: '', state: '', status: '', sort: 'relevance' };
  }
  const params = new URLSearchParams(window.location.search);
  const sortRaw = params.get('sort') ?? 'relevance';
  const validSorts: SortOption[] = [
    'relevance',
    'name-asc',
    'newest',
    'oldest',
    'capital-desc',
  ];
  return {
    q: params.get('q') ?? '',
    state: params.get('state') ?? '',
    status: params.get('status') ?? '',
    sort: validSorts.includes(sortRaw as SortOption)
      ? (sortRaw as SortOption)
      : 'relevance',
  };
}

export default function App() {
  const initial = useMemo(() => readInitialUrlParams(), []);

  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState(initial.q);
  const [filters, setFilters] = useState<FilterState>({
    state: initial.state,
    status: initial.status,
  });
  const [sort, setSort] = useState<SortOption>(initial.sort);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [selectedCin, setSelectedCin] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);

  // Load CSV dataset from public/data/companies.csv
  const loadData = () => {
    setLoading(true);
    setError(null);
    fetch('./data/companies.csv')
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load dataset (HTTP ${res.status})`);
        return res.text();
      })
      .then((text) => {
        const parsed = parseCompaniesCsv(text);
        setCompanies(parsed);
        setLoading(false);
      })
      .catch((err: unknown) => {
        setError(
          err instanceof Error
            ? err.message
            : 'Could not load the company directory.',
        );
        setLoading(false);
      });
  };

  useEffect(() => {
    loadData();
  }, []);

  // Build search index once per dataset load
  const searchIndex = useMemo(() => buildSearchIndex(companies), [companies]);

  // Run search + filter + sort
  const response = useMemo(
    () => searchCompanies(searchIndex, query, filters, sort),
    [searchIndex, query, filters, sort],
  );

  // Reset pagination whenever search criteria change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [query, filters.state, filters.status, sort]);

  // Sync URL query params for shareable search links
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim().slice(0, MAX_QUERY_LENGTH));
    if (filters.state) params.set('state', filters.state);
    if (filters.status) params.set('status', filters.status);
    if (sort !== 'relevance') params.set('sort', sort);
    const qs = params.toString();
    const newUrl = qs
      ? `${window.location.pathname}?${qs}`
      : window.location.pathname;
    window.history.replaceState(null, '', newUrl);
  }, [query, filters.state, filters.status, sort]);

  // Global keyboard shortcuts: "/" focuses search, "Escape" closes drawer
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedCin) {
          setSelectedCin(null);
        } else if (document.activeElement === inputRef.current && query) {
          setQuery('');
        }
        return;
      }

      if (
        e.key === '/' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement) &&
        !(e.target instanceof HTMLSelectElement)
      ) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedCin, query]);

  const selectedCompany = useMemo(
    () =>
      selectedCin
        ? (companies.find((c) => c.company_number === selectedCin) ?? null)
        : null,
    [companies, selectedCin],
  );

  const relatedCompanies = useMemo(
    () =>
      selectedCompany ? findRelatedCompanies(searchIndex, selectedCompany) : [],
    [searchIndex, selectedCompany],
  );

  const visibleResults = response.results.slice(0, visibleCount);
  const remainingCount = Math.max(0, response.totalMatched - visibleResults.length);

  const handleClearFilters = () => setFilters({ state: '', status: '' });
  const handleResetAll = () => {
    setQuery('');
    setFilters({ state: '', status: '' });
    setSort('relevance');
    inputRef.current?.focus();
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      {/* Compact Brand Header */}
      <header className="border-b border-slate-200/90 bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <button
            type="button"
            onClick={handleResetAll}
            className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 rounded-md"
          >
            <svg
              width="28"
              height="28"
              viewBox="0 0 32 32"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect width="32" height="32" rx="7" fill="#0F3D8A" />
              <path
                d="M9 9h14v3.4H12.6v3.4h8.2v3.4h-8.2V24H9V9z"
                fill="white"
              />
              <circle cx="22.5" cy="22.5" r="3" fill="#38BDF8" />
            </svg>
            <span className="flex items-baseline gap-2">
              <span className="text-[16px] font-bold tracking-tight text-slate-900">
                FileSure
              </span>
              <span className="hidden rounded bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-medium text-slate-600 sm:inline-block">
                Company Search
              </span>
            </span>
          </button>

          <div className="flex items-center gap-3">
            {!loading && !error && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11.5px] font-medium text-slate-600 tabular-nums">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {companies.length.toLocaleString('en-IN')} companies
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-12 sm:px-6 sm:pt-8">
        {/* Search Hero (tight & task-first) */}
        <section className="mb-6">
          <div className="max-w-3xl">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[28px]">
              Search Indian Companies
            </h1>
            <p className="mt-1 text-sm text-slate-600 sm:text-[15px]">
              Find any entity by registered name, former name, or 21-digit CIN — typos tolerated.
            </p>
          </div>

          {/* Search Input */}
          <div className="relative mt-4">
            <Search
              className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="text"
              inputMode="search"
              autoComplete="off"
              spellCheck={false}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, old name, or CIN…"
              aria-label="Search companies by name, former name, or CIN"
              className="w-full rounded-xl border border-slate-300 bg-white py-3.5 pr-16 pl-12 text-[15px] text-slate-900 shadow-xs transition placeholder:text-slate-400 hover:border-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-600/12 focus:outline-none sm:text-base"
            />
            <div className="absolute top-1/2 right-3 flex -translate-y-1/2 items-center gap-1.5">
              {query ? (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    inputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : (
                <kbd className="hidden rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-400 sm:inline-block">
                  /
                </kbd>
              )}
            </div>
          </div>

          {/* Subtle truncation warning for very long inputs */}
          {response.wasTruncated && (
            <div
              role="status"
              className="mt-2.5 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
            >
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span>
                Your query is{' '}
                <strong className="tabular-nums">
                  {response.originalLength.toLocaleString('en-IN')}
                </strong>{' '}
                characters long. Showing results using the first {MAX_QUERY_LENGTH}{' '}
                characters — try a shorter company name or 21-character CIN.
              </span>
            </div>
          )}

          {/* One-click try chips when query is empty */}
          {!query && !loading && !error && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="mr-0.5 font-medium text-slate-500">Try:</span>
              {EXAMPLE_QUERIES.map((ex) => (
                <button
                  key={ex.query}
                  type="button"
                  onClick={() => setQuery(ex.query)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-slate-700 transition hover:border-blue-300 hover:bg-blue-50/70 hover:text-blue-800"
                >
                  <span className="font-medium">{ex.query}</span>
                  <span className="hidden text-[10.5px] text-slate-400 sm:inline">
                    {ex.tag}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Loading State */}
        {loading && (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="divide-y divide-slate-100">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="animate-pulse p-5">
                  <div className="h-4 w-64 rounded bg-slate-200" />
                  <div className="mt-2.5 flex gap-4">
                    <div className="h-3 w-40 rounded bg-slate-100" />
                    <div className="h-3 w-24 rounded bg-slate-100" />
                    <div className="h-3 w-20 rounded bg-slate-100" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Error State */}
        {error && !loading && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-6 py-10 text-center">
            <AlertCircle className="mx-auto h-7 w-7 text-rose-600" />
            <h2 className="mt-3 text-base font-semibold text-rose-900">
              Unable to load company directory
            </h2>
            <p className="mt-1 text-sm text-rose-700">{error}</p>
            <button
              type="button"
              onClick={loadData}
              className="mt-4 rounded-lg bg-rose-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-rose-800"
            >
              Retry
            </button>
          </div>
        )}

        {/* Active Search Interface */}
        {!loading && !error && (
          <>
            {/* Filters & Sort */}
            <section className="mb-4">
              <FilterBar
                states={searchIndex.states}
                statuses={searchIndex.statuses}
                filters={filters}
                sort={sort}
                isQueryActive={response.isQueryActive}
                onStateChange={(state) =>
                  setFilters((prev) => ({ ...prev, state }))
                }
                onStatusChange={(status) =>
                  setFilters((prev) => ({ ...prev, status }))
                }
                onSortChange={setSort}
                onClearFilters={handleClearFilters}
              />
            </section>

            {/* Result Summary & Query Interpretation Note */}
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <div className="flex flex-wrap items-center gap-2">
                <p>
                  {response.totalMatched === 0 ? (
                    <span className="font-medium text-slate-700">0 results</span>
                  ) : (
                    <>
                      Showing{' '}
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {visibleResults.length}
                      </span>{' '}
                      of{' '}
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {response.totalMatched}
                      </span>{' '}
                      {response.totalMatched === 1 ? 'company' : 'companies'}
                    </>
                  )}
                  {response.isQueryActive && !response.isSymbolOnlyQuery && (
                    <>
                      {' '}
                      for{' '}
                      <span className="font-medium text-slate-900">
                        “{response.effectiveQuery.length > 40
                          ? `${response.effectiveQuery.slice(0, 40)}…`
                          : response.effectiveQuery}
                        ”
                      </span>
                    </>
                  )}
                </p>

                {response.interpretationNote && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-800">
                    <Sparkles className="h-3 w-3 text-blue-600" />
                    {response.interpretationNote}
                  </span>
                )}
              </div>

              {response.totalMatched > 0 && (
                <p className="hidden text-[11.5px] text-slate-400 sm:block">
                  Select any row for CIN breakdown &amp; similar entities
                </p>
              )}
            </div>

            {/* Results or Empty State */}
            {response.totalMatched === 0 ? (
              <EmptyState
                query={response.effectiveQuery}
                filters={filters}
                isSymbolOnly={response.isSymbolOnlyQuery}
                hiddenByFilters={response.hiddenByFilters}
                suggestions={response.suggestions}
                onApplyQuery={(q) => setQuery(q)}
                onApplyStateFilter={(state) =>
                  setFilters({ state, status: '' })
                }
                onApplyStatusFilter={(status) =>
                  setFilters({ state: '', status })
                }
                onClearFilters={handleClearFilters}
                onResetAll={handleResetAll}
              />
            ) : (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
                {/* Desktop Column Headers */}
                <div
                  className="hidden grid-cols-[minmax(0,2.4fr)_minmax(188px,1.25fr)_minmax(108px,0.85fr)_minmax(130px,0.9fr)_minmax(100px,0.75fr)_minmax(86px,0.65fr)_20px] items-center gap-4 border-b border-slate-200 bg-slate-50/90 px-5 py-2.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase lg:grid"
                  aria-hidden="true"
                >
                  <div>Company Name</div>
                  <div>CIN</div>
                  <div>State</div>
                  <div>Status</div>
                  <div>Incorporated</div>
                  <div className="text-right">Capital</div>
                  <div />
                </div>

                {/* Result Rows */}
                <div className="divide-y divide-slate-200/80">
                  {visibleResults.map((result) => (
                    <CompanyRow
                      key={result.company.company_number}
                      result={result}
                      isSelected={selectedCin === result.company.company_number}
                      onSelect={setSelectedCin}
                    />
                  ))}
                </div>

                {/* Pagination Bar */}
                {remainingCount > 0 && (
                  <div className="flex flex-col items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3.5 sm:flex-row">
                    <p className="text-xs text-slate-500 tabular-nums">
                      {remainingCount} more{' '}
                      {remainingCount === 1 ? 'company' : 'companies'} available
                    </p>
                    <button
                      type="button"
                      onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 shadow-2xs transition hover:bg-slate-50 sm:w-auto"
                    >
                      Show {Math.min(PAGE_SIZE, remainingCount)} more
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-2 px-4 py-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:px-6">
          <p>
            Demo directory over 600 synthetic company records built for the FileSure
            take-home assignment.
          </p>
          <a
            href="./data/companies.csv"
            download="companies.csv"
            className="inline-flex items-center gap-1.5 font-medium text-slate-700 transition hover:text-blue-700"
          >
            <Download className="h-3.5 w-3.5" />
            Download CSV
          </a>
        </div>
      </footer>

      {/* Detail Slide-over Drawer */}
      <CompanyDrawer
        company={selectedCompany}
        related={relatedCompanies}
        onClose={() => setSelectedCin(null)}
        onSelectCompany={(cin) => setSelectedCin(cin)}
      />
    </div>
  );
}
