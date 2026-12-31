import type { Company, CompanyStatus } from '../types/company.ts';

const VALID_STATUSES = new Set<CompanyStatus>([
  'Active',
  'Amalgamated',
  'Strike Off',
  'Under Liquidation',
]);

/**
 * Minimal RFC-4180 CSV line parser that supports quoted fields and escaped quotes.
 */
function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

export function parseCompaniesCsv(csvText: string): Company[] {
  const normalized = csvText.replace(/^\uFEFF/, '');
  const lines = normalized.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error('Company CSV appears to be empty.');
  }

  const header = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idx = {
    company_number: header.indexOf('company_number'),
    name: header.indexOf('name'),
    old_name: header.indexOf('old_name'),
    state: header.indexOf('state'),
    incorporated: header.indexOf('incorporated'),
    status: header.indexOf('status'),
    paid_up_capital_inr: header.indexOf('paid_up_capital_inr'),
  };

  if (
    idx.company_number === -1 ||
    idx.name === -1 ||
    idx.state === -1 ||
    idx.status === -1
  ) {
    throw new Error('Company CSV is missing required columns.');
  }

  const companies: Company[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    if (cols.length < 7) continue;

    const statusRaw = cols[idx.status] as CompanyStatus;
    const status: CompanyStatus = VALID_STATUSES.has(statusRaw)
      ? statusRaw
      : 'Active';
    const capital = Number(cols[idx.paid_up_capital_inr]);

    companies.push({
      company_number: cols[idx.company_number],
      name: cols[idx.name],
      old_name: idx.old_name !== -1 ? cols[idx.old_name] : '',
      state: cols[idx.state],
      incorporated: cols[idx.incorporated],
      status,
      paid_up_capital_inr: Number.isFinite(capital) ? capital : 0,
    });
  }

  return companies;
}
