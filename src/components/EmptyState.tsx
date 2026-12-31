import { FilterX, RotateCcw, SearchX, Sparkles } from 'lucide-react';
import type {
  FilterState,
  HiddenMatchBreakdown,
  SearchSuggestion,
} from '../types/company.ts';

interface EmptyStateProps {
  query: string;
  filters: FilterState;
  isSymbolOnly: boolean;
  hiddenByFilters: HiddenMatchBreakdown;
  suggestions: SearchSuggestion[];
  onApplyQuery: (query: string) => void;
  onApplyStateFilter: (state: string) => void;
  onApplyStatusFilter: (status: string) => void;
  onClearFilters: () => void;
  onResetAll: () => void;
}

export function EmptyState({
  query,
  filters,
  isSymbolOnly,
  hiddenByFilters,
  suggestions,
  onApplyQuery,
  onApplyStateFilter,
  onApplyStatusFilter,
  onClearFilters,
  onResetAll,
}: EmptyStateProps) {
  const hasFilters = Boolean(filters.state || filters.status);
  const trimmed = query.trim();

  // Case 1: Only punctuation / symbols
  if (isSymbolOnly) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center shadow-xs">
        <div className="mx-auto mb-3.5 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500">
          <SearchX className="h-5 w-5" />
        </div>
        <h3 className="text-base font-semibold text-slate-900">
          Please enter a company name or CIN
        </h3>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
          Symbols alone can’t be searched. Try letters from a registered or former name,
          or digits from a 21-character CIN.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={onResetAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Browse all companies
          </button>
        </div>
      </div>
    );
  }

  // Case 2: Matches exist, but active State / Status filters are hiding them
  if (hiddenByFilters.total > 0) {
    const activeFilterDesc = [
      filters.state && `${filters.state}`,
      filters.status && `${filters.status}`,
    ]
      .filter(Boolean)
      .join(' · ');

    return (
      <div className="rounded-xl border border-blue-200/90 bg-blue-50/40 px-6 py-10 text-center">
        <div className="mx-auto mb-3.5 flex h-11 w-11 items-center justify-center rounded-full bg-blue-100 text-blue-700">
          <FilterX className="h-5 w-5" />
        </div>
        <h3 className="text-base font-semibold text-slate-900">
          No matches in <span className="text-blue-800">{activeFilterDesc}</span>
        </h3>
        <p className="mx-auto mt-1.5 max-w-lg text-sm text-slate-600">
          We found{' '}
          <span className="font-semibold text-slate-900">
            {hiddenByFilters.total}{' '}
            {hiddenByFilters.total === 1 ? 'company' : 'companies'}
          </span>{' '}
          matching <span className="font-medium text-slate-900">“{trimmed}”</span>{' '}
          outside your current filters.
        </p>

        {hiddenByFilters.byState.length > 0 && filters.state && (
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <span className="text-xs font-medium text-slate-500">Try state:</span>
            {hiddenByFilters.byState.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => onApplyStateFilter(item.value)}
                className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-white px-3 py-1 text-xs font-medium text-blue-800 transition hover:border-blue-300 hover:bg-blue-50"
              >
                {item.value}
                <span className="rounded-full bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-blue-900">
                  {item.count}
                </span>
              </button>
            ))}
          </div>
        )}

        {hiddenByFilters.byStatus.length > 0 && filters.status && (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <span className="text-xs font-medium text-slate-500">Try status:</span>
            {hiddenByFilters.byStatus.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => onApplyStatusFilter(item.value)}
                className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-white px-3 py-1 text-xs font-medium text-blue-800 transition hover:border-blue-300 hover:bg-blue-50"
              >
                {item.value}
                <span className="rounded-full bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-blue-900">
                  {item.count}
                </span>
              </button>
            ))}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onClearFilters}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-blue-800"
          >
            <FilterX className="h-4 w-4" />
            Clear filters to view {hiddenByFilters.total}
          </button>
          <button
            type="button"
            onClick={onResetAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Start over
          </button>
        </div>
      </div>
    );
  }

  // Case 3: Single-character input (avoid flooding results)
  if (trimmed.length === 1) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center shadow-xs">
        <div className="mx-auto mb-3.5 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500">
          <SearchX className="h-5 w-5" />
        </div>
        <h3 className="text-base font-semibold text-slate-900">
          Keep typing to search
        </h3>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
          Enter at least 2 characters of a company name, or 4+ characters of a CIN,
          so we can narrow down the right record.
        </p>
      </div>
    );
  }

  // Case 4: True zero match (even without filters, or browse filter produced 0)
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-6 py-11 text-center shadow-xs">
      <div className="mx-auto mb-3.5 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500">
        <SearchX className="h-5 w-5" />
      </div>
      <h3 className="text-base font-semibold text-slate-900">
        {trimmed ? (
          <>
            No companies matched{' '}
            <span className="break-words text-slate-700">“{trimmed}”</span>
          </>
        ) : (
          'No companies match the selected filters'
        )}
      </h3>
      <p className="mx-auto mt-1.5 max-w-lg text-sm text-slate-600">
        We checked registered names, former names, and CIN numbers across all 600
        records in this directory.
      </p>

      {suggestions.length > 0 && (
        <div className="mt-5 inline-flex flex-wrap items-center justify-center gap-2 rounded-lg border border-blue-100 bg-blue-50/70 px-4 py-2.5">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-900">
            <Sparkles className="h-3.5 w-3.5 text-blue-600" />
            Did you mean:
          </span>
          {suggestions.map((s) => (
            <button
              key={s.query}
              type="button"
              onClick={() => onApplyQuery(s.query)}
              className="rounded-md border border-blue-200 bg-white px-2.5 py-1 text-xs font-semibold text-blue-800 transition hover:border-blue-300 hover:bg-blue-100/60"
            >
              {s.label}
            </button>
          ))}
        </div>
      )}

      <div className="mx-auto mt-6 max-w-md rounded-lg border border-slate-100 bg-slate-50 p-4 text-left">
        <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
          What to try next
        </p>
        <ul className="mt-2 space-y-1.5 text-sm text-slate-700">
          <li className="flex gap-2">
            <span className="text-slate-400">•</span>
            <span>Search just the core name (e.g. “Bluepeak” instead of the full legal name).</span>
          </li>
          <li className="flex gap-2">
            <span className="text-slate-400">•</span>
            <span>Try the company’s previous name if it was renamed or merged.</span>
          </li>
          <li className="flex gap-2">
            <span className="text-slate-400">•</span>
            <span>Enter a CIN or its last 6 digits (e.g. “100137”).</span>
          </li>
        </ul>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        {hasFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <FilterX className="h-4 w-4" />
            Clear filters
          </button>
        )}
        <button
          type="button"
          onClick={onResetAll}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Browse all 600 companies
        </button>
      </div>
    </div>
  );
}
