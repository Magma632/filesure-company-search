# FileSure — Indian Company Search

A fast, typo-tolerant company search page over FileSure’s 600-company sample dataset (`public/data/companies.csv`), designed for Chartered Accountants, lawyers, and business owners.

## What it solves

- **Search by current name, former name, or CIN** — including lowercase, spaces/hyphens, partial CINs (`100137`, `MH1991`), and typos.
- **Handles Indian corporate quirks** — normalizes `Pvt` / `Ltd` / `Private Limited`, `(India)` vs `India`, `&` vs `and`, and out-of-order words.
- **Ranks current name matches above former-name collisions** — in this dataset, 30 `old_name` values match another company’s current `name` (e.g., `Udayan Healthcare Limited`). Current holders always rank first, and former-name matches display a highlighted `Formerly:` badge.
- **CIN lookalike & typo tolerance** — uses Damerau-Levenshtein distance (so adjacent transpositions count as 1 edit) plus confusable character folding (`O↔0`, `I/L↔1`, `S↔5`, `B↔8`).
- **Clear disambiguation for near-twins & exact duplicates** — 132 exact company names appear multiple times across states/years (up to 5 entities). Every row displays CIN, state, status, incorporation date, and paid-up capital in Indian format (`₹ L` / `₹ Cr`). Opening any record reveals a CIN anatomy decoder and a list of exact duplicates, former-name collisions, and near-twins.
- **Filters & shareable URLs** — filter by State and Status with live counts, sort by relevance / name / date / capital, and bookmark or share `?q=...&state=...&status=...` links.
- **Thoughtful edge cases**:
  - Empty query: browse all 600 records with one-click example searches.
  - Filter-blocked zero results: reports how many matches exist outside active filters with one-click state switches and **Clear filters**.
  - True zero results: offers **Did you mean?** suggestions and practical next steps.
  - Symbol-only / 1-character queries: clear guidance instead of noisy results.
  - Very long queries (>120 chars): safely truncated with a notice so search never lags.

## Run locally

```bash
npm install
npm run dev
```

## Run tests & build

```bash
npm test
npm run build
```

> Note: `npm test` uses Node’s built-in TypeScript execution (Node 22.6+/24+/25+). On Node 22, run `node --experimental-strip-types --test tests/searchEngine.test.ts`.

## Architecture

```
public/data/companies.csv       # 600-row dataset loaded at runtime
src/types/company.ts            # Shared TypeScript interfaces
src/lib/csv.ts                  # RFC-4180 CSV parser
src/lib/formatters.ts           # INR (L/Cr), date, status styles, CIN decoder
src/lib/searchEngine.ts         # Normalization, indexing, Damerau-Levenshtein fuzzy & CIN search, related-entity lookup
src/components/
  FilterBar.tsx                 # Status pills, state & sort dropdowns, active filter chips
  SelectMenu.tsx                # Accessible custom dropdown menu with option counts
  CompanyRow.tsx                # Responsive desktop grid row & mobile card
  CompanyDrawer.tsx             # Slide-over master data sheet, CIN anatomy & similar entities
  EmptyState.tsx                # Filter-blocked, zero-match, suggestion, and edge-case states
  HighlightText.tsx             # Safe token highlighting (no dangerouslySetInnerHTML)
  StatusBadge.tsx               # Semantic company status pill
tests/searchEngine.test.ts      # Automated checks against the real 600-row CSV
```

## Deploy

The Vite build uses `base: './'` so `dist/` works unchanged on:

- **Vercel**: import the repo (auto-detects Vite).
- **Netlify**: build command `npm run build`, publish directory `dist`.
- **GitHub Pages**: push to `main` and enable **Settings → Pages → Source: GitHub Actions** (workflow included in `.github/workflows/deploy.yml`).
