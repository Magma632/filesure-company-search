import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { parseCompaniesCsv } from '../src/lib/csv.ts';
import {
  buildSearchIndex,
  findRelatedCompanies,
  searchCompanies,
} from '../src/lib/searchEngine.ts';
import { decodeCin, formatCapitalCompact } from '../src/lib/formatters.ts';

const csvPath = path.resolve(process.cwd(), 'public/data/companies.csv');
const csvText = fs.readFileSync(csvPath, 'utf8');
const companies = parseCompaniesCsv(csvText);
const index = buildSearchIndex(companies);
const noFilters = { state: '', status: '' };

describe('Dataset integrity & formatters', () => {
  it('loads all 600 companies cleanly', () => {
    assert.equal(companies.length, 600);
    assert.equal(index.states.length, 10);
    assert.equal(index.statuses.length, 4);
  });

  it('decodes CIN anatomy accurately', () => {
    const info = decodeCin('U63241UP2023PTC100000');
    assert.equal(info.isValidFormat, true);
    assert.equal(info.stateCode, 'UP');
    assert.equal(info.stateName, 'Uttar Pradesh');
    assert.equal(info.year, '2023');
    assert.equal(info.companyClassCode, 'PTC');
    assert.equal(info.registrationNumber, '100000');
  });

  it('formats Indian paid-up capital in Lakhs and Crores', () => {
    assert.equal(formatCapitalCompact(600000), '₹6 L');
    assert.equal(formatCapitalCompact(14200000), '₹1.42 Cr');
    assert.equal(formatCapitalCompact(49900000), '₹4.99 Cr');
  });
});

describe('Company search engine', () => {
  it('finds exact CINs, lowercase/spaced CINs, and partial CINs', () => {
    const exact = searchCompanies(index, 'U26441RJ1988PLC100137', noFilters);
    assert.equal(exact.results[0].company.name, 'Bluepeak Infra India Limited');
    assert.equal(exact.results[0].match?.field, 'cin');

    const spaced = searchCompanies(index, 'u26441 rj-1988 plc 100137', noFilters);
    assert.equal(spaced.results[0].company.company_number, 'U26441RJ1988PLC100137');

    const partial = searchCompanies(index, '100137', noFilters);
    assert.equal(partial.results[0].company.company_number, 'U26441RJ1988PLC100137');
  });

  it('tolerates lookalike and transposed CIN typos', () => {
    const lookalike = searchCompanies(index, 'U6324lUP2O23PTC1OOOOO', noFilters);
    assert.equal(lookalike.results[0].company.company_number, 'U63241UP2023PTC100000');
    assert.equal(lookalike.results[0].match?.isFuzzy, true);

    const transposed = searchCompanies(index, 'U26441RJ1988PLC100173', noFilters);
    assert.equal(transposed.results[0].company.company_number, 'U26441RJ1988PLC100137');
  });

  it('finds companies by misspelled name and out-of-order words', () => {
    const typo = searchCompanies(index, 'blupeek softwr', noFilters);
    assert.ok(typo.results.length > 0);
    assert.ok(typo.results[0].company.name.toLowerCase().includes('bluepeak software'));

    const transposed = searchCompanies(index, 'manhtan logistcs', noFilters);
    assert.ok(transposed.results.length > 0);
    assert.ok(transposed.results[0].company.name.includes('Manthan Logistics'));

    const reordered = searchCompanies(index, 'software bluepeak', noFilters);
    assert.ok(reordered.results.length > 0);
    assert.ok(reordered.results[0].company.name.includes('Bluepeak Software'));

    const spellingVariant = searchCompanies(index, 'vasundhara agro', noFilters);
    assert.ok(spellingVariant.results.some((r) => r.company.name.includes('Vasundhra Agro')));
  });

  it('ranks current name matches above old_name collisions', () => {
    const res = searchCompanies(index, 'Udayan Healthcare Limited', noFilters);
    assert.ok(res.results.length >= 2);
    // Current name must be first
    assert.equal(res.results[0].company.name, 'Udayan Healthcare Limited');
    assert.equal(res.results[0].match?.field, 'name');
    // Former-name match must still appear lower down
    const oldMatch = res.results.find(
      (r) => r.company.old_name === 'Udayan Healthcare Limited',
    );
    assert.ok(oldMatch, 'expected Vasundhra Packaging Limited (formerly Udayan Healthcare Limited)');
    assert.equal(oldMatch.match?.field, 'old_name');
  });

  it('ranks tighter matches without extra India modifier first', () => {
    const plain = searchCompanies(index, 'bluepeak software', noFilters);
    assert.equal(plain.results[0].company.name, 'Bluepeak Software Private Limited');

    const withIndia = searchCompanies(index, 'bluepeak software india', noFilters);
    assert.equal(
      withIndia.results[0].company.name,
      'Bluepeak Software India Private Limited',
    );
  });

  it('normalizes Pvt Ltd and (India) punctuation', () => {
    const oldAbbrev = searchCompanies(index, 'Everline Foods Pvt Ltd', noFilters);
    assert.ok(
      oldAbbrev.results.some((r) => r.company.company_number === 'U91543WB1991PTC100411'),
    );

    const oldExpanded = searchCompanies(index, 'Everline Foods Private Limited', noFilters);
    assert.ok(
      oldExpanded.results.some((r) => r.company.company_number === 'U91543WB1991PTC100411'),
    );

    const parens = searchCompanies(index, 'Girnar Infra India Limited', noFilters);
    assert.equal(parens.results[0].company.name, 'Girnar Infra (India) Limited');
  });

  it('flags exact duplicates and surfaces related near-twins', () => {
    const dupes = searchCompanies(index, 'Chandika Textiles Private Limited', noFilters);
    const exactOnly = dupes.results.filter(
      (r) => r.company.name === 'Chandika Textiles Private Limited',
    );
    assert.equal(exactOnly.length, 3);
    assert.equal(exactOnly[0].exactNameCount, 3);

    const related = findRelatedCompanies(index, exactOnly[0].company);
    assert.ok(related.filter((r) => r.relation === 'exact-name').length === 2);
  });

  it('reports hidden matches when filters block results', () => {
    const res = searchCompanies(index, 'Bluepeak Software', {
      state: 'Gujarat',
      status: '',
    });
    assert.equal(res.results.length, 0);
    assert.ok(res.hiddenByFilters.total > 0);
    assert.ok(res.hiddenByFilters.byState.length > 0);
  });

  it('handles empty, gibberish, symbol-only, and very long queries safely', () => {
    const empty = searchCompanies(index, '   ', noFilters);
    assert.equal(empty.isQueryActive, false);
    assert.equal(empty.results.length, 600);

    const gibberish = searchCompanies(index, 'zzzzqqqxxx', noFilters);
    assert.equal(gibberish.results.length, 0);

    const symbols = searchCompanies(index, '$$$***[.*+?]', noFilters);
    assert.equal(symbols.isSymbolOnlyQuery, true);
    assert.equal(symbols.results.length, 0);

    const veryLong = searchCompanies(index, 'Bluepeak '.repeat(60), noFilters);
    assert.equal(veryLong.wasTruncated, true);
    assert.ok(veryLong.originalLength > 120);
  });

  it('provides Did you mean suggestions for heavily misspelled queries', () => {
    const res = searchCompanies(index, 'bluupekkk', noFilters);
    if (res.results.length === 0) {
      assert.ok(res.suggestions.length > 0);
    }
  });
});
