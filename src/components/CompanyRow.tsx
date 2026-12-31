import { useState } from 'react';
import {
  Check,
  ChevronRight,
  Copy,
  CopyCheck,
  History,
  Layers,
  Sparkles,
} from 'lucide-react';
import {
  formatCapitalCompact,
  formatDate,
  getCompanyClass,
} from '../lib/formatters.ts';
import type { SearchResult } from '../types/company.ts';
import { HighlightText } from './HighlightText.tsx';
import { StatusBadge } from './StatusBadge.tsx';

interface CompanyRowProps {
  result: SearchResult;
  isSelected: boolean;
  onSelect: (cin: string) => void;
}

export function CompanyRow({ result, isSelected, onSelect }: CompanyRowProps) {
  const { company, match, exactNameCount, hasFormerNameCollision } = result;
  const [copied, setCopied] = useState(false);

  const companyClass = getCompanyClass(company.company_number);
  const nameTerms = match && match.field === 'name' ? match.highlightTerms : [];
  const oldNameTerms =
    match && match.field === 'old_name' ? match.highlightTerms : [];
  const cinTerms = match && match.field === 'cin' ? match.highlightTerms : [];

  const matchedByOldName = match?.field === 'old_name';
  const matchedByCin = match?.field === 'cin';
  const matchedByFuzzy = Boolean(match?.isFuzzy);

  const handleCopyCin = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard?.writeText(company.company_number).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(company.company_number)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(company.company_number);
        }
      }}
      className={`group relative cursor-pointer transition-colors focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:outline-none focus-visible:ring-inset ${
        isSelected
          ? 'bg-blue-50/70'
          : 'bg-white hover:bg-slate-50/90'
      }`}
    >
      {/* Desktop structured row */}
      <div className="hidden grid-cols-[minmax(0,2.4fr)_minmax(188px,1.25fr)_minmax(108px,0.85fr)_minmax(130px,0.9fr)_minmax(100px,0.75fr)_minmax(86px,0.65fr)_20px] items-center gap-4 px-5 py-4 lg:grid">
        {/* Identity */}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="text-[14.5px] font-semibold text-slate-900 group-hover:text-blue-800">
              <HighlightText text={company.name} terms={nameTerms} />
            </h3>
            {exactNameCount > 1 && (
              <span
                title={`${exactNameCount} companies share this exact registered name. Compare CIN, state, and incorporation year.`}
                className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10.5px] font-medium text-amber-800"
              >
                <Layers className="h-3 w-3" />
                {exactNameCount} same name
              </span>
            )}
            {hasFormerNameCollision && (
              <span
                title="Another company in the registry previously used this exact name."
                className="inline-flex items-center rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-medium text-slate-600"
              >
                Current holder
              </span>
            )}
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
            <span>{companyClass}</span>
            {company.old_name && (
              <span
                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 ${
                  matchedByOldName
                    ? 'bg-blue-50 font-medium text-blue-800 ring-1 ring-blue-200/80 ring-inset'
                    : 'bg-slate-100/90 text-slate-600'
                }`}
              >
                <History className="h-3 w-3 shrink-0" />
                <span>
                  Formerly:{' '}
                  <HighlightText text={company.old_name} terms={oldNameTerms} />
                </span>
              </span>
            )}
            {match && (matchedByFuzzy || matchedByCin) && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700">
                <Sparkles className="h-3 w-3 shrink-0" />
                {match.label}
              </span>
            )}
          </div>
        </div>

        {/* CIN */}
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="font-mono text-[12px] tracking-tight text-slate-700 tabular-nums">
            <HighlightText text={company.company_number} terms={cinTerms} />
          </span>
          <button
            type="button"
            onClick={handleCopyCin}
            aria-label={`Copy CIN ${company.company_number}`}
            title={copied ? 'Copied!' : 'Copy CIN'}
            className="rounded p-1 text-slate-400 opacity-0 transition group-hover:opacity-100 hover:bg-slate-200/70 hover:text-slate-700 focus-visible:opacity-100"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {/* State */}
        <div className="truncate text-[13px] text-slate-700">{company.state}</div>

        {/* Status */}
        <div>
          <StatusBadge status={company.status} />
        </div>

        {/* Incorporated */}
        <div className="text-[13px] whitespace-nowrap text-slate-600 tabular-nums">
          {formatDate(company.incorporated)}
        </div>

        {/* Capital */}
        <div className="text-right text-[13px] font-medium whitespace-nowrap text-slate-800 tabular-nums">
          {formatCapitalCompact(company.paid_up_capital_inr)}
        </div>

        <ChevronRight
          className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-blue-600"
          aria-hidden="true"
        />
      </div>

      {/* Mobile / Tablet card layout */}
      <div className="p-4 lg:hidden">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="text-[15px] leading-snug font-semibold text-slate-900">
              <HighlightText text={company.name} terms={nameTerms} />
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">{companyClass}</p>
          </div>
          <StatusBadge status={company.status} compact />
        </div>

        {(exactNameCount > 1 || company.old_name || matchedByFuzzy || matchedByCin) && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11.5px]">
            {exactNameCount > 1 && (
              <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-medium text-amber-800">
                <Layers className="h-3 w-3" />
                {exactNameCount} companies share this name
              </span>
            )}
            {company.old_name && (
              <span
                className={`inline-flex max-w-full items-center gap-1 rounded px-1.5 py-0.5 ${
                  matchedByOldName
                    ? 'bg-blue-50 font-medium text-blue-800 ring-1 ring-blue-200/80 ring-inset'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                <History className="h-3 w-3 shrink-0" />
                <span className="truncate">
                  Formerly:{' '}
                  <HighlightText text={company.old_name} terms={oldNameTerms} />
                </span>
              </span>
            )}
            {match && (matchedByFuzzy || matchedByCin) && (
              <span className="inline-flex items-center gap-1 rounded bg-blue-50/70 px-1.5 py-0.5 font-medium text-blue-700">
                <Sparkles className="h-3 w-3 shrink-0" />
                {match.label}
              </span>
            )}
          </div>
        )}

        <div className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 ring-1 ring-slate-200/70 ring-inset">
          <span className="truncate font-mono text-[12px] tracking-tight text-slate-800 tabular-nums">
            <HighlightText text={company.company_number} terms={cinTerms} />
          </span>
          <button
            type="button"
            onClick={handleCopyCin}
            aria-label={`Copy CIN ${company.company_number}`}
            className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-600 transition hover:bg-slate-200/70"
          >
            {copied ? (
              <>
                <CopyCheck className="h-3.5 w-3.5 text-emerald-600" />
                <span className="text-emerald-700">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>

        <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-2.5 text-xs">
          <div>
            <dt className="text-[10.5px] font-medium tracking-wide text-slate-400 uppercase">
              State
            </dt>
            <dd className="mt-0.5 truncate font-medium text-slate-700">
              {company.state}
            </dd>
          </div>
          <div>
            <dt className="text-[10.5px] font-medium tracking-wide text-slate-400 uppercase">
              Inc. Date
            </dt>
            <dd className="mt-0.5 whitespace-nowrap font-medium text-slate-700 tabular-nums">
              {formatDate(company.incorporated)}
            </dd>
          </div>
          <div className="text-right">
            <dt className="text-[10.5px] font-medium tracking-wide text-slate-400 uppercase">
              Paid-up Cap.
            </dt>
            <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">
              {formatCapitalCompact(company.paid_up_capital_inr)}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
