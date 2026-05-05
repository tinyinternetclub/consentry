import { useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatLabel } from '../../lib/utils';
import RiskBadge, { RiskLevel } from './RiskBadge';
import FilterDropdown from './FilterDropdown';
import { Typography } from './Typography';

export interface EventRow {
  timestamp: string;
  agent: string;
  tool: string;
  risk: RiskLevel;
  status?: string;      // decision: allowed | blocked | allowed_once | allowed_session
  resolution?: string;  // allow_once | allow_session | deny | pending
}

interface FilterOptions {
  Level?: string[];
  Agent?: string[];
  Categories?: string[];
  Resolution?: string[];
}

interface EventTableProps {
  rows: EventRow[];
  showResolution?: boolean;
  showStatusColumns?: boolean;
  showFilterBar?: boolean;
  filterOptions?: FilterOptions;
  showFooter?: boolean;
  footerLeft?: React.ReactNode;
  footerRight?: React.ReactNode;
  paginate?: boolean;
}

function SortChevron() {
  return <ChevronDown className="inline w-3 h-3 ml-0.5 opacity-50" strokeWidth={1.5} />;
}

const RESOLUTION_OPTIONS = ['Approve once', 'Approve always', 'Deny once', 'Deny always'];
const PER_PAGE_OPTIONS = [10, 20, 50] as const;

const thBase = 'pb-2.5 pr-4 text-left whitespace-nowrap';

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; className: string }> = {
    allowed:         { label: 'Allowed',   className: 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30' },
    allowed_once:    { label: 'Consented', className: 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/30' },
    allowed_session: { label: 'Consented', className: 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/30' },
    blocked:         { label: 'Blocked',   className: 'text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-900/30' },
  };
  const entry = map[status] ?? { label: status, className: 'text-neutral-500 bg-neutral-100 dark:bg-neutral-800' };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${entry.className}`}>
      {entry.label}
    </span>
  );
}

function ResolutionLabel({ resolution }: { resolution: string }) {
  const map: Record<string, string> = {
    allow_once:    'Allow once',
    allow_session: 'Allow session',
    deny:          'Denied',
    pending:       'Pending',
  };
  return (
    <span className="text-xs text-neutral-500 dark:text-neutral-400">
      {map[resolution] ?? resolution}
    </span>
  );
}

export default function EventTable({
  rows,
  showResolution = false,
  showStatusColumns = false,
  showFilterBar = false,
  filterOptions = {},
  showFooter = false,
  footerLeft,
  footerRight,
  paginate = false,
}: EventTableProps) {
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const [resolution, setResolution] = useState<Record<number, string>>({});

  // Controlled filters
  const [filterLevel, setFilterLevel] = useState<string | null>(null);
  const [filterAgent, setFilterAgent] = useState<string | null>(null);
  const [filterCategory, setFilterCategory] = useState<string | null>(null);
  const [filterResolution, setFilterResolution] = useState<string | null>(null);
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');

  const hasActiveFilter =
    filterLevel !== null ||
    filterAgent !== null ||
    filterCategory !== null ||
    filterResolution !== null ||
    filterDateFrom !== '' ||
    filterDateTo !== '';

  function clearFilters() {
    setFilterLevel(null);
    setFilterAgent(null);
    setFilterCategory(null);
    setFilterResolution(null);
    setFilterDateFrom('');
    setFilterDateTo('');
  }

  // Pagination
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState<10 | 20 | 50>(10);

  const RESOLUTION_DISPLAY: Record<string, string> = {
    allow_once:    'Allow once',
    allow_session: 'Allow session',
    deny:          'Denied',
    pending:       'Pending',
  };

  // Apply filters
  const filtered = rows.filter((row) => {
    if (filterLevel && row.risk.toLowerCase() !== filterLevel.toLowerCase()) return false;
    if (filterAgent && row.agent !== filterAgent) return false;
    if (filterResolution && row.resolution) {
      const display = RESOLUTION_DISPLAY[row.resolution] ?? row.resolution;
      if (display !== filterResolution) return false;
    } else if (filterResolution && !row.resolution) {
      return false;
    }
    if (filterDateFrom || filterDateTo) {
      const ts = new Date(row.timestamp);
      if (filterDateFrom && ts < new Date(filterDateFrom)) return false;
      if (filterDateTo) {
        const to = new Date(filterDateTo);
        to.setDate(to.getDate() + 1);
        if (ts >= to) return false;
      }
    }
    return true;
  });

  // Apply pagination
  const totalRows = filtered.length;
  const totalPages = paginate ? Math.max(1, Math.ceil(totalRows / perPage)) : 1;
  const clampedPage = Math.min(page, totalPages);
  const displayRows = paginate
    ? filtered.slice((clampedPage - 1) * perPage, clampedPage * perPage)
    : filtered;

  const startIdx = paginate ? (clampedPage - 1) * perPage + 1 : 1;
  const endIdx = paginate ? Math.min(clampedPage * perPage, totalRows) : totalRows;

  return (
    <div>
      {showFilterBar && (
        <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
          {footerLeft && (
            <div className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-300">
              {footerLeft}
            </div>
          )}
          <div className="flex items-center gap-2 flex-wrap ml-auto">
            {hasActiveFilter && (
              <button
                onClick={clearFilters}
                className="text-xs text-neutral-400 dark:text-neutral-500 hover:text-neutral-600 dark:hover:text-neutral-300 transition-colors"
              >
                Clear filters
              </button>
            )}
            {filterOptions.Agent && (
              <FilterDropdown label="Agent" options={filterOptions.Agent} value={filterAgent} onChange={setFilterAgent} />
            )}
            {filterOptions.Categories && (
              <FilterDropdown label="Categories" options={filterOptions.Categories} value={filterCategory} onChange={setFilterCategory} />
            )}
            {filterOptions.Level && (
              <FilterDropdown label="Level" options={filterOptions.Level} value={filterLevel} onChange={setFilterLevel} />
            )}
            {filterOptions.Resolution && (
              <FilterDropdown label="Resolution" options={filterOptions.Resolution} value={filterResolution} onChange={setFilterResolution} />
            )}
            <input
              type="date"
              value={filterDateFrom}
              onChange={(e) => { setFilterDateFrom(e.target.value); setPage(1); }}
              className="h-[30px] px-2.5 text-xs border border-neutral-200 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 focus:outline-none focus:ring-1 focus:ring-neutral-400 cursor-pointer"
            />
            <input
              type="date"
              value={filterDateTo}
              onChange={(e) => { setFilterDateTo(e.target.value); setPage(1); }}
              className="h-[30px] px-2.5 text-xs border border-neutral-200 dark:border-neutral-700 rounded-lg bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 focus:outline-none focus:ring-1 focus:ring-neutral-400 cursor-pointer"
            />
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-neutral-200 dark:border-neutral-800">
              <Typography variant="small" uppercase as="th" className={`${thBase} min-w-[120px]`}>Timestamp<SortChevron /></Typography>
              {!showResolution && (
                <Typography variant="small" uppercase as="th" className={thBase}>Agent <SortChevron /></Typography>
              )}
              <Typography variant="small" uppercase as="th" className={thBase}>Tool <SortChevron /></Typography>
              <Typography variant="small" uppercase as="th" className={thBase}>Risk <SortChevron /></Typography>
              {showStatusColumns && (
                <>
                  <Typography variant="small" uppercase as="th" className={thBase}>Status</Typography>
                  <Typography variant="small" uppercase as="th" className={thBase}>Resolution</Typography>
                </>
              )}
              {showResolution && (
                <>
                  <Typography variant="small" uppercase as="th" className={thBase}>Resolution</Typography>
                  <th className="pb-2.5" />
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {displayRows.map((row, i) => (
              <tr
                key={i}
                className={`hover:bg-neutral-50 dark:hover:bg-neutral-900/40 transition-colors${i < displayRows.length - 1 ? " border-b border-neutral-100 dark:border-neutral-800/60" : ""}`}
              >
                <td className="py-3 pr-4 text-sm text-neutral-600 dark:text-neutral-400 whitespace-nowrap">
                  {row.timestamp}
                </td>
                {!showResolution && (
                  <td className="py-3 pr-4 text-sm text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5">
                      {row.agent}
                      <span className="text-neutral-400 dark:text-neutral-500">›</span>
                    </span>
                  </td>
                )}
                <td className="py-3 pr-4 text-sm text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                  {formatLabel(row.tool)}
                </td>
                <td className="py-3 pr-4 whitespace-nowrap">
                  <RiskBadge risk={row.risk} />
                </td>
                {showStatusColumns && (
                  <>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      {row.status ? <StatusBadge status={row.status} /> : <span className="text-xs text-neutral-400">—</span>}
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      {row.resolution ? <ResolutionLabel resolution={row.resolution} /> : <span className="text-xs text-neutral-400">—</span>}
                    </td>
                  </>
                )}
                {showResolution && (
                  <>
                    <td className="py-3 pr-4">
                      <div className="relative inline-block">
                        <select
                          value={resolution[i] ?? RESOLUTION_OPTIONS[0]}
                          onChange={(e) => setResolution((prev) => ({ ...prev, [i]: e.target.value }))}
                          className="appearance-none pl-3 pr-7 py-1.5 text-sm border border-neutral-200 dark:border-neutral-700 rounded bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 cursor-pointer focus:outline-none focus:ring-1 focus:ring-neutral-400"
                        >
                          {RESOLUTION_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>{opt}</option>
                          ))}
                        </select>
                        <ChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 text-neutral-400" strokeWidth={1.5} />
                      </div>
                    </td>
                    <td className="py-3">
                      <input
                        type="checkbox"
                        checked={checked[i] ?? false}
                        onChange={(e) => setChecked((prev) => ({ ...prev, [i]: e.target.checked }))}
                        className="w-4 h-4 rounded border-neutral-300 dark:border-neutral-600 accent-neutral-900 dark:accent-neutral-100 cursor-pointer"
                      />
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="h-px bg-neutral-200 dark:bg-neutral-800 mt-0" />

      {showFooter && (
        <div className="mt-3 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            {footerLeft && !showFilterBar && (
              <div className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400">
                {footerLeft}
              </div>
            )}
            {paginate && (
              <div className="flex items-center gap-1.5 text-xs text-neutral-400 dark:text-neutral-600">
                <span>Show</span>
                {PER_PAGE_OPTIONS.map((n) => (
                  <button
                    key={n}
                    onClick={() => { setPerPage(n); setPage(1); }}
                    className={`px-1.5 py-0.5 rounded transition-colors ${
                      perPage === n
                        ? 'text-neutral-900 dark:text-neutral-100 font-medium'
                        : 'hover:text-neutral-600 dark:hover:text-neutral-300'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex items-center gap-3">
            {paginate && totalRows > 0 && (
              <span className="text-xs text-neutral-400 dark:text-neutral-600">
                Viewing {startIdx}–{endIdx} of {totalRows} Events
              </span>
            )}
            {!paginate && footerRight && (
              <div className="text-xs text-neutral-600 dark:text-neutral-400 text-right">{footerRight}</div>
            )}
            {paginate && (
              <div className="flex items-center gap-1">
                <button
                  disabled={clampedPage <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="p-1 rounded text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-300 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
                <button
                  disabled={clampedPage >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="p-1 rounded text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-300 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
