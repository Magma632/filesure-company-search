import type { CinBreakdown, CompanyStatus } from '../types/company.ts';

const STATE_CODE_MAP: Record<string, string> = {
  DL: 'Delhi',
  GJ: 'Gujarat',
  KA: 'Karnataka',
  KL: 'Kerala',
  MH: 'Maharashtra',
  RJ: 'Rajasthan',
  TG: 'Telangana',
  TN: 'Tamil Nadu',
  UP: 'Uttar Pradesh',
  WB: 'West Bengal',
};

const inrFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

/**
 * Formats INR into concise Indian units (Crores / Lakhs) for scannable comparison.
 */
export function formatCapitalCompact(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '—';
  if (amount >= 10_000_000) {
    const cr = amount / 10_000_000;
    return `₹${cr.toFixed(cr >= 10 ? 1 : 2).replace(/\.0+$/, '')} Cr`;
  }
  if (amount >= 100_000) {
    const lakh = amount / 100_000;
    return `₹${lakh.toFixed(lakh >= 10 ? 1 : 2).replace(/\.0+$/, '')} L`;
  }
  return `₹${inrFormatter.format(amount)}`;
}

export function formatCapitalExact(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '—';
  return `₹${inrFormatter.format(amount)}`;
}

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/**
 * Formats YYYY-MM-DD as "22 Jul 2023" without timezone drift.
 */
export function formatDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate || '—';
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIdx < 0 || monthIdx > 11) return isoDate;
  return `${day} ${MONTHS[monthIdx]} ${year}`;
}

export function getIncorporationYear(isoDate: string): string {
  const match = /^(\d{4})-/.exec(isoDate);
  return match ? match[1] : '—';
}

export function getCompanyAgeLabel(isoDate: string, now = new Date()): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  let years = now.getFullYear() - year;
  if (
    now.getMonth() < month ||
    (now.getMonth() === month && now.getDate() < day)
  ) {
    years -= 1;
  }
  if (years <= 0) return 'Less than 1 year old';
  return `${years} ${years === 1 ? 'year' : 'years'} old`;
}

export function getCompanyClass(cin: string): 'Private Limited' | 'Public Limited' | 'Other' {
  if (cin.length >= 15) {
    const cls = cin.slice(12, 15).toUpperCase();
    if (cls === 'PTC') return 'Private Limited';
    if (cls === 'PLC') return 'Public Limited';
  }
  return 'Other';
}

/**
 * Parses a 21-character Indian CIN into its structured MCA components.
 * Example: U63241UP2023PTC100000
 */
export function decodeCin(cin: string): CinBreakdown {
  const clean = cin.trim().toUpperCase();
  const match = /^([UL])(\d{5})([A-Z]{2})(\d{4})([A-Z]{3})(\d{6})$/.exec(clean);
  if (!match) {
    return {
      raw: clean,
      listingCode: '',
      listingLabel: 'Unknown',
      nicCode: '',
      stateCode: '',
      stateName: 'Unknown',
      year: '',
      companyClassCode: '',
      companyClassLabel: 'Unknown',
      registrationNumber: '',
      isValidFormat: false,
    };
  }

  const [, listingCode, nicCode, stateCode, year, classCode, regNo] = match;
  return {
    raw: clean,
    listingCode,
    listingLabel: listingCode === 'L' ? 'Listed' : 'Unlisted',
    nicCode,
    stateCode,
    stateName: STATE_CODE_MAP[stateCode] ?? stateCode,
    year,
    companyClassCode: classCode,
    companyClassLabel:
      classCode === 'PTC'
        ? 'Private Company (PTC)'
        : classCode === 'PLC'
          ? 'Public Company (PLC)'
          : classCode,
    registrationNumber: regNo,
    isValidFormat: true,
  };
}

export interface StatusStyle {
  badge: string;
  dot: string;
  text: string;
  description: string;
}

export function getStatusStyle(status: CompanyStatus): StatusStyle {
  switch (status) {
    case 'Active':
      return {
        badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        dot: 'bg-emerald-500',
        text: 'text-emerald-700',
        description: 'Currently active and compliant on the register.',
      };
    case 'Strike Off':
      return {
        badge: 'bg-rose-50 text-rose-800 border-rose-200',
        dot: 'bg-rose-500',
        text: 'text-rose-700',
        description: 'Removed from the Register of Companies.',
      };
    case 'Amalgamated':
      return {
        badge: 'bg-indigo-50 text-indigo-800 border-indigo-200',
        dot: 'bg-indigo-500',
        text: 'text-indigo-700',
        description: 'Merged into another legal entity.',
      };
    case 'Under Liquidation':
      return {
        badge: 'bg-amber-50 text-amber-800 border-amber-200',
        dot: 'bg-amber-500',
        text: 'text-amber-700',
        description: 'Currently undergoing winding-up / liquidation.',
      };
  }
}
