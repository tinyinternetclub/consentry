import { useState } from 'react';
import { ChevronDown, BarChart3 } from 'lucide-react';
import { formatLabel } from '../../lib/utils';
import RiskBadge, { RiskLevel } from './RiskBadge';
import FilterDropdown from './FilterDropdown';
import { Typography } from './Typography';

export interface EventRow {
  timestamp: string;
  agent: string;
  tool: string;
  risk: RiskLevel;
}

interface FilterOptions {
  Risk?: string[];
  Agent?: string[];
  Categories?: string[];
  Tool?: string[];
}

interface EventTableProps {
  rows: EventRow[];
  showResolution?: boolean;
  showFilterBar?: boolean;
  filterOptions?: FilterOptions;
  showFooter?: boolean;
  footerLeft?: React.ReactNode;
  footerRight?: React.ReactNode;
}

function SortChevron() {
  return <ChevronDown className="inline w-3 h-3 ml-0.5 opacity-50" strokeWidth={1.5} />;
}

const RESOLUTION_OPTIONS = ['Approve once', 'Approve always', 'Deny once', 'Deny always'];

const thBase = 'pb-2.5 pr-4 text-left whitespace-nowrap';

export default function EventTable({
  rows,
  showResolution = false,
  showFilterBar = false,
  filterOptions = {},
  showFooter = false,
  footerLeft,
  footerRight,
}: EventTableProps) {
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const [resolution, setResolution] = useState<Record<number, string>>({});

  return (
    <div>
      {showFilterBar && (
        <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
          {footerLeft && (
            <div className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-300">
              <BarChart3 size={16} strokeWidth={1.5} className="text-neutral-600 dark:text-neutral-400 flex-shrink-0" />
              {footerLeft}
            </div>
          )}
          <div className="flex items-center gap-2 flex-wrap ml-auto">
            {filterOptions.Risk && <FilterDropdown label="Risk" options={filterOptions.Risk} />}
            {filterOptions.Agent && <FilterDropdown label="Agent" options={filterOptions.Agent} />}
            {filterOptions.Categories && <FilterDropdown label="Categories" options={filterOptions.Categories} />}
            {filterOptions.Tool && <FilterDropdown label="Tool" options={filterOptions.Tool} />}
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
              {showResolution && (
                <>
                  <Typography variant="small" uppercase as="th" className={thBase}>Resolution</Typography>
                  <th className="pb-2.5" />
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr
                key={i}
                className={`hover:bg-neutral-50 dark:hover:bg-neutral-900/40 transition-colors${i < rows.length - 1 ? " border-b border-neutral-100 dark:border-neutral-800/60" : ""}`}
              >
                <td className="py-3 pr-4 text-sm text-neutral-600 dark:text-neutral-400 whitespace-nowrap">
                  {row.timestamp}
                </td>
                {!showResolution && (
                  <td className="py-3 pr-4 text-sm  text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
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
        <div className="mt-3 flex items-center justify-between">
          {footerLeft && !showFilterBar ? (
            <div className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400">
              <BarChart3 size={16} strokeWidth={1.5} className="flex-shrink-0" />
              {footerLeft}
            </div>
          ) : (
            <div />
          )}
          {footerRight && (
            <div className="text-xs text-neutral-600 dark:text-neutral-400 text-right">{footerRight}</div>
          )}
        </div>
      )}
    </div>
  );
}
