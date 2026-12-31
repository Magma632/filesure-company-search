import { ArrowUpDown, MapPin, X } from 'lucide-react';
import type { FilterState, SortOption } from '../types/company.ts';
import { SelectMenu } from './SelectMenu.tsx';

interface FilterBarProps {
  states: Array<{ name: string; count: number }>;
  statuses: Array<{ name: string; count: number }>;
  filters: FilterState;
  sort: SortOption;
  isQueryActive: boolean;
  onStateChange: (state: string) => void;
  onStatusChange: (status: string) => void;
  onSortChange: (sort: SortOption) => void;
  onClearFilters: () => void;
}

export function FilterBar({
  states,
  statuses,
  filters,
  sort,
  isQueryActive,
  onStateChange,
  onStatusChange,
  onSortChange,
  onClearFilters,
}: FilterBarProps) {
  const hasFilters = Boolean(filters.state || filters.status);

  return (
    <div className="space-y-3">
      {/* Row 1: State dropdown, Status pills (scrollable on mobile), Sort dropdown */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Status quick-filter pills */}
        <div
          className="no-scrollbar -mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-0.5 lg:mx-0 lg:flex-wrap lg:px-0 lg:pb-0"
          role="group"
          aria-label="Filter by company status"
        >
          <button
            type="button"
            onClick={() => onStatusChange('')}
            aria-pressed={filters.status === ''}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
              filters.status === ''
                ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            All statuses
          </button>
          {statuses.map((st) => {
            const active = filters.status === st.name;
            return (
              <button
                key={st.name}
                type="button"
                onClick={() => onStatusChange(active ? '' : st.name)}
                aria-pressed={active}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'border-blue-700 bg-blue-700 text-white shadow-xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <span>{st.name}</span>
                <span
                  className={`rounded-full px-1.5 py-px text-[10px] tabular-nums ${
                    active ? 'bg-blue-600 text-blue-50' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {st.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* State & Sort selects */}
        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center lg:shrink-0">
          <SelectMenu
            ariaLabel="Filter by state"
            value={filters.state}
            active={Boolean(filters.state)}
            onChange={onStateChange}
            icon={<MapPin className="h-3.5 w-3.5" />}
            align="left"
            className="sm:w-48"
            options={[
              { value: '', label: 'All states' },
              ...states.map((s) => ({
                value: s.name,
                label: s.name,
                meta: String(s.count),
              })),
            ]}
          />

          <SelectMenu
            ariaLabel="Sort results"
            value={sort}
            onChange={(val) => onSortChange(val as SortOption)}
            icon={<ArrowUpDown className="h-3.5 w-3.5" />}
            align="right"
            className="sm:w-44"
            options={[
              {
                value: 'relevance',
                label: isQueryActive ? 'Best match' : 'Active first',
              },
              { value: 'name-asc', label: 'Name (A–Z)' },
              { value: 'newest', label: 'Newest incorporated' },
              { value: 'oldest', label: 'Oldest incorporated' },
              { value: 'capital-desc', label: 'Highest capital' },
            ]}
          />
        </div>
      </div>

      {/* Row 2: Active filter removable pills */}
      {hasFilters && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-medium text-slate-500">Active filters:</span>
          {filters.state && (
            <button
              type="button"
              onClick={() => onStateChange('')}
              className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-medium text-blue-800 transition hover:bg-blue-100"
            >
              State: {filters.state}
              <X className="h-3 w-3" />
            </button>
          )}
          {filters.status && (
            <button
              type="button"
              onClick={() => onStatusChange('')}
              className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-medium text-blue-800 transition hover:bg-blue-100"
            >
              Status: {filters.status}
              <X className="h-3 w-3" />
            </button>
          )}
          <button
            type="button"
            onClick={onClearFilters}
            className="font-medium text-slate-500 underline decoration-slate-300 underline-offset-2 transition hover:text-slate-900"
          >
            Clear all
          </button>
        </div>
      )}
    </div>
  );
}
