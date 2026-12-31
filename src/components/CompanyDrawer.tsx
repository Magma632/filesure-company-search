import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Calendar,
  Check,
  Copy,
  History,
  IndianRupee,
  Layers,
  MapPin,
  X,
} from 'lucide-react';
import {
  decodeCin,
  formatCapitalCompact,
  formatCapitalExact,
  formatDate,
  getCompanyAgeLabel,
  getCompanyClass,
  getStatusStyle,
} from '../lib/formatters.ts';
import type { RelatedCompany } from '../lib/searchEngine.ts';
import type { Company } from '../types/company.ts';
import { StatusBadge } from './StatusBadge.tsx';

interface CompanyDrawerProps {
  company: Company | null;
  related: RelatedCompany[];
  onClose: () => void;
  onSelectCompany: (cin: string) => void;
}

export function CompanyDrawer({
  company,
  related,
  onClose,
  onSelectCompany,
}: CompanyDrawerProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [company?.company_number]);

  // Prevent background scroll while drawer is open
  useEffect(() => {
    if (!company) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [company]);

  if (!company) return null;

  const cinInfo = decodeCin(company.company_number);
  const statusStyle = getStatusStyle(company.status);
  const companyClass = getCompanyClass(company.company_number);
  const ageLabel = getCompanyAgeLabel(company.incorporated);

  const handleCopy = () => {
    navigator.clipboard?.writeText(company.company_number).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-company-name"
    >
      {/* Backdrop */}
      <div
        className="animate-fade-in fixed inset-0 bg-slate-900/35 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer Panel */}
      <aside className="animate-drawer-in relative flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
        {/* Top bar */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={company.status} />
              <span className="text-xs font-medium text-slate-500">
                {companyClass}
              </span>
            </div>
            <h2
              id="drawer-company-name"
              className="mt-2 text-lg leading-snug font-semibold text-slate-900 sm:text-xl"
            >
              {company.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close company details"
            className="shrink-0 rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          {/* Status note */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-xs text-slate-600">
            <span className={`font-semibold ${statusStyle.text}`}>
              {company.status}:
            </span>{' '}
            {statusStyle.description}
          </div>

          {/* CIN + Copy + Anatomy */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                Company Identification Number (CIN)
              </p>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600" />
                    <span className="text-emerald-700">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy CIN
                  </>
                )}
              </button>
            </div>
            <p className="mt-1.5 font-mono text-base font-semibold tracking-wide text-slate-900 tabular-nums sm:text-lg">
              {company.company_number}
            </p>

            {cinInfo.isValidFormat && (
              <div className="mt-3.5 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 sm:grid-cols-6">
                <CinPart code={cinInfo.listingCode} label={cinInfo.listingLabel} />
                <CinPart code={cinInfo.nicCode} label="NIC Code" />
                <CinPart code={cinInfo.stateCode} label={cinInfo.stateName} />
                <CinPart code={cinInfo.year} label="Year" />
                <CinPart code={cinInfo.companyClassCode} label="Class" />
                <CinPart code={cinInfo.registrationNumber} label="Reg. No." />
              </div>
            )}
          </section>

          {/* Name history */}
          {company.old_name && (
            <section className="rounded-xl border border-blue-200/80 bg-blue-50/45 p-4">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-blue-800 uppercase">
                <History className="h-3.5 w-3.5" />
                Previous Name on Record
              </div>
              <div className="mt-2 flex flex-col gap-1.5 text-sm">
                <p className="text-slate-600 line-through decoration-slate-400">
                  {company.old_name}
                </p>
                <div className="flex items-center gap-1.5 text-xs font-medium text-blue-900">
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                  <span>Currently registered as {company.name}</span>
                </div>
              </div>
            </section>
          )}

          {/* Master Data Grid */}
          <section>
            <h3 className="mb-2.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">
              Master Data Summary
            </h3>
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <dt className="flex items-center gap-1.5 text-xs text-slate-500">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  Registered State
                </dt>
                <dd className="mt-1 text-sm font-semibold text-slate-900">
                  {company.state}
                </dd>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <dt className="flex items-center gap-1.5 text-xs text-slate-500">
                  <Building2 className="h-3.5 w-3.5 text-slate-400" />
                  Company Class
                </dt>
                <dd className="mt-1 text-sm font-semibold text-slate-900">
                  {companyClass}
                </dd>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <dt className="flex items-center gap-1.5 text-xs text-slate-500">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  Incorporated
                </dt>
                <dd className="mt-1 text-sm font-semibold text-slate-900 tabular-nums">
                  {formatDate(company.incorporated)}
                </dd>
                {ageLabel && (
                  <p className="mt-0.5 text-[11.5px] text-slate-500">{ageLabel}</p>
                )}
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <dt className="flex items-center gap-1.5 text-xs text-slate-500">
                  <IndianRupee className="h-3.5 w-3.5 text-slate-400" />
                  Paid-up Capital
                </dt>
                <dd className="mt-1 text-sm font-semibold text-slate-900 tabular-nums">
                  {formatCapitalCompact(company.paid_up_capital_inr)}
                </dd>
                <p className="mt-0.5 text-[11.5px] text-slate-500 tabular-nums">
                  {formatCapitalExact(company.paid_up_capital_inr)}
                </p>
              </div>
            </dl>
          </section>

          {/* Related / Same-name / Near-twin companies */}
          {related.length > 0 && (
            <section>
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  <Layers className="h-3.5 w-3.5 text-amber-600" />
                  Similar &amp; Same-Name Companies ({related.length})
                </h3>
              </div>
              <p className="mb-2.5 text-xs text-slate-500">
                Always verify CIN, state, and incorporation year before filing or
                referencing a company.
              </p>
              <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200">
                {related.map((item) => (
                  <button
                    key={item.company.company_number}
                    type="button"
                    onClick={() => onSelectCompany(item.company.company_number)}
                    className="flex w-full items-start justify-between gap-3 bg-white px-3.5 py-3 text-left transition hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-slate-900">
                        {item.company.name}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                        {item.company.company_number}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-600">
                        <span
                          className={`rounded px-1.5 py-px font-medium ${
                            item.relation === 'exact-name'
                              ? 'bg-amber-50 text-amber-800'
                              : item.relation === 'formerly-this-name' ||
                                  item.relation === 'current-matches-former'
                                ? 'bg-blue-50 text-blue-800'
                                : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {item.label}
                        </span>
                        <span>{item.company.state}</span>
                        <span>· {formatDate(item.company.incorporated)}</span>
                      </div>
                    </div>
                    <StatusBadge status={item.company.status} compact />
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-slate-200 bg-slate-50/70 px-5 py-3 text-[11.5px] text-slate-500 sm:px-6">
          Synthetic sample record for the FileSure company search demo. Press{' '}
          <kbd className="rounded border border-slate-300 bg-white px-1 py-px font-mono text-[10px] text-slate-600">
            Esc
          </kbd>{' '}
          to close.
        </div>
      </aside>
    </div>
  );
}

function CinPart({ code, label }: { code: string; label: string }) {
  return (
    <div className="rounded-md bg-slate-50 px-1.5 py-1.5 text-center ring-1 ring-slate-200/70 ring-inset">
      <div className="font-mono text-[11.5px] font-semibold text-slate-800 tabular-nums">
        {code}
      </div>
      <div className="mt-0.5 truncate text-[9.5px] text-slate-500" title={label}>
        {label}
      </div>
    </div>
  );
}
