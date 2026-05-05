import { useDeferredValue, useEffect, useRef, useState } from "react";
import {
  CalendarRange,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Search,
} from "lucide-react";
import { cn, formatLabel, formatServerName, isServerId } from "../../lib/utils";
import RiskBadge, { RiskLevel } from "./RiskBadge";
import DropdownMenu, { type DropdownOption } from "./DropdownMenu";
import EmptyState from "./EmptyState";
import { Typography } from "./Typography";

export interface EventRow {
  timestamp: string;
  timestampValue?: string;
  agent: string;
  agentContext?: string;
  server?: string;
  tool: string;
  risk: RiskLevel;
  category?: string;
  summary?: string;
  status?: string; // decision: allowed | blocked | allowed_once | allowed_session
  resolution?: string; // allow_once | allow_session | deny | pending
}

interface FilterOptions {
  Level?: string[];
  Agent?: string[];
  Server?: string[];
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
  return (
    <ChevronDown
      className="inline w-3 h-3 ml-0.5 opacity-50"
      strokeWidth={1.5}
    />
  );
}

const RESOLUTION_OPTIONS: DropdownOption[] = [
  { label: "Approve once", value: "approve_once" },
  { label: "Approve always", value: "approve_always" },
  { label: "Deny once", value: "deny_once" },
  { label: "Deny always", value: "deny_always" },
];
const PER_PAGE_OPTIONS = [10, 20, 50] as const;

const thBase = "pb-3 pr-4 text-left whitespace-nowrap tracking-wide";

function formatTimestampParts(timestamp: string, timestampValue?: string) {
  const parsed = new Date(timestampValue ?? timestamp);
  if (Number.isNaN(parsed.getTime())) {
    const [primary, secondary] = timestamp.split(",");
    return {
      primary: primary?.trim() ?? timestamp,
      secondary: secondary?.trim() ?? "",
    };
  }

  return {
    primary: parsed.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    }),
    secondary: parsed.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    }),
  };
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; className: string }> = {
    allowed: {
      label: "Allowed",
      className:
        "text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30",
    },
    allowed_once: {
      label: "Consented",
      className:
        "text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/30",
    },
    allowed_session: {
      label: "Consented",
      className:
        "text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/30",
    },
    blocked: {
      label: "Blocked",
      className: "text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-900/30",
    },
  };
  const entry = map[status] ?? {
    label: status,
    className: "text-neutral-500 bg-neutral-100 dark:bg-neutral-800",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${entry.className}`}
    >
      {entry.label}
    </span>
  );
}

function ResolutionLabel({ resolution }: { resolution: string }) {
  const map: Record<string, string> = {
    allow_once: "Allow once",
    allow_session: "Allow session",
    deny: "Denied",
    pending: "Pending",
  };
  return (
    <span className="text-xs text-neutral-500 dark:text-neutral-400">
      {map[resolution] ?? resolution}
    </span>
  );
}

function formatDateRangeLabel(dateFrom: string, dateTo: string) {
  if (!dateFrom && !dateTo) return "Date Range";

  const formatDate = (value: string) => {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return value;
    return parsed.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  };

  if (dateFrom && dateTo) return `${formatDate(dateFrom)} - ${formatDate(dateTo)}`;
  if (dateFrom) return `From ${formatDate(dateFrom)}`;
  return `Until ${formatDate(dateTo)}`;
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
  const [resolution, setResolution] = useState<Record<number, string>>(() =>
    Object.fromEntries(
      RESOLUTION_OPTIONS.map((_, i) => [i, RESOLUTION_OPTIONS[0].value]),
    ),
  );

  // Controlled filters
  const [search, setSearch] = useState("");
  const [filterLevel, setFilterLevel] = useState<string | null>(null);
  const [filterAgent, setFilterAgent] = useState<string | null>(null);
  const [filterServer, setFilterServer] = useState<string | null>(null);
  const [filterCategory, setFilterCategory] = useState<string | null>(null);
  const [filterResolution, setFilterResolution] = useState<string | null>(null);
  const [filterDateFrom, setFilterDateFrom] = useState("");
  const [filterDateTo, setFilterDateTo] = useState("");
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const deferredSearch = useDeferredValue(search);
  const datePickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!datePickerOpen) return;
    const onMouseDown = (event: MouseEvent) => {
      if (
        datePickerRef.current &&
        !datePickerRef.current.contains(event.target as Node)
      ) {
        setDatePickerOpen(false);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [datePickerOpen]);

  const hasActiveFilter =
    search.trim() !== "" ||
    filterLevel !== null ||
    filterAgent !== null ||
    filterServer !== null ||
    filterCategory !== null ||
    filterResolution !== null ||
    filterDateFrom !== "" ||
    filterDateTo !== "";

  function clearFilters() {
    setSearch("");
    setFilterLevel(null);
    setFilterAgent(null);
    setFilterServer(null);
    setFilterCategory(null);
    setFilterResolution(null);
    setFilterDateFrom("");
    setFilterDateTo("");
  }

  // Pagination
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState<10 | 20 | 50>(10);

  const RESOLUTION_DISPLAY: Record<string, string> = {
    allow_once: "Allow once",
    allow_session: "Allow session",
    deny: "Denied",
    pending: "Pending",
  };

  // Apply filters
  const filtered = rows.filter((row) => {
    const normalizedSearch = deferredSearch.trim().toLowerCase();
    if (normalizedSearch) {
      const haystack = [
        row.timestamp,
        row.agent,
        row.agentContext,
        row.server,
        row.tool,
        row.category,
        row.summary,
        row.status,
        row.resolution,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(normalizedSearch)) return false;
    }

    if (filterLevel && row.risk.toLowerCase() !== filterLevel.toLowerCase())
      return false;
    if (filterAgent && row.agent !== filterAgent) return false;
    if (filterServer && row.server !== filterServer) return false;
    if (filterCategory && row.category !== filterCategory) return false;
    if (filterResolution && row.resolution) {
      const display = RESOLUTION_DISPLAY[row.resolution] ?? row.resolution;
      if (display !== filterResolution) return false;
    } else if (filterResolution && !row.resolution) {
      return false;
    }
    if (filterDateFrom || filterDateTo) {
      const ts = new Date(row.timestampValue ?? row.timestamp);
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
  const endIdx = paginate
    ? Math.min(clampedPage * perPage, totalRows)
    : totalRows;
  const activeFilterCount = [
    search.trim() !== "",
    filterLevel !== null,
    filterAgent !== null,
    filterServer !== null,
    filterCategory !== null,
    filterResolution !== null,
    filterDateFrom !== "",
    filterDateTo !== "",
  ].filter(Boolean).length;
  const activeFilterLabel =
    activeFilterCount > 0
      ? `${activeFilterCount} active filter${activeFilterCount === 1 ? "" : "s"}`
      : null;

  return (
    <div>
      {showFilterBar && (
        <div className="mb-8">
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
              <div className="flex flex-col gap-5 md:flex-row md:items-end md:gap-8">
                <div className="relative min-w-0 w-full md:w-[320px]">
                  <Search
                    className="pointer-events-none absolute right-1 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400"
                    strokeWidth={1.75}
                  />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search tools, agents, or servers"
                    className="h-11 w-full border-0 border-b border-neutral-200 bg-transparent px-0 pr-7 text-[15px] text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-400 focus:outline-none focus:ring-0 dark:border-neutral-800 dark:text-neutral-100"
                  />
                </div>
                <div className="w-full md:w-[240px]">
                  <div className="relative" ref={datePickerRef}>
                    <button
                      onClick={() => setDatePickerOpen((open) => !open)}
                      className="flex w-full items-center justify-between gap-3 border-0 border-b border-neutral-200 pb-2 text-left dark:border-neutral-800"
                    >
                      <span
                        className={`text-[15px] ${
                          filterDateFrom || filterDateTo
                            ? "text-neutral-700 dark:text-neutral-300"
                            : "text-neutral-400 dark:text-neutral-500"
                        }`}
                      >
                        {formatDateRangeLabel(filterDateFrom, filterDateTo)}
                      </span>
                      <CalendarRange
                        className="h-4 w-4 flex-shrink-0 text-neutral-400"
                        strokeWidth={1.6}
                      />
                    </button>

                    {datePickerOpen && (
                      <div className="absolute right-0 top-full z-20 mt-2 w-[240px] max-w-full rounded-xl border border-neutral-200 bg-white p-3 shadow-lg dark:border-neutral-800 dark:bg-neutral-950">
                        <div className="space-y-3">
                          <div>
                            <label className="mb-1 block text-[11px] uppercase tracking-[0.18em] text-neutral-400 dark:text-neutral-500">
                              From
                            </label>
                            <input
                              type="date"
                              value={filterDateFrom}
                              onChange={(e) => {
                                setFilterDateFrom(e.target.value);
                                setPage(1);
                              }}
                              className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-[14px] text-neutral-700 focus:outline-none focus:ring-1 focus:ring-neutral-400 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] uppercase tracking-[0.18em] text-neutral-400 dark:text-neutral-500">
                              To
                            </label>
                            <input
                              type="date"
                              value={filterDateTo}
                              onChange={(e) => {
                                setFilterDateTo(e.target.value);
                                setPage(1);
                              }}
                              className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-[14px] text-neutral-700 focus:outline-none focus:ring-1 focus:ring-neutral-400 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300"
                            />
                          </div>
                          {(filterDateFrom || filterDateTo) && (
                            <button
                              onClick={() => {
                                setFilterDateFrom("");
                                setFilterDateTo("");
                                setPage(1);
                                setDatePickerOpen(false);
                              }}
                              className="text-xs text-neutral-500 transition-colors hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
                            >
                              Clear dates
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                {filterOptions.Agent && (
                  <DropdownMenu
                    size="sm"
                    nullable
                    placeholder="Agent"
                    options={filterOptions.Agent.map((o) => ({
                      label: o,
                      value: o,
                    }))}
                    value={filterAgent}
                    onChange={(value) => {
                      setFilterAgent(value);
                      setPage(1);
                    }}
                  />
                )}
                {filterOptions.Server && (
                  <DropdownMenu
                    size="sm"
                    nullable
                    placeholder="Server"
                    options={filterOptions.Server.map((o) => ({
                      label: formatServerName(o),
                      value: o,
                    }))}
                    value={filterServer}
                    onChange={(value) => {
                      setFilterServer(value);
                      setPage(1);
                    }}
                  />
                )}
                {filterOptions.Categories && (
                  <DropdownMenu
                    size="sm"
                    nullable
                    placeholder="Category"
                    options={filterOptions.Categories.map((o) => ({
                      label: formatLabel(o),
                      value: o,
                    }))}
                    value={filterCategory}
                    onChange={(value) => {
                      setFilterCategory(value);
                      setPage(1);
                    }}
                  />
                )}
                {filterOptions.Level && (
                  <DropdownMenu
                    size="sm"
                    nullable
                    placeholder="Level"
                    options={filterOptions.Level.map((o) => ({
                      label: o,
                      value: o,
                    }))}
                    value={filterLevel}
                    onChange={(value) => {
                      setFilterLevel(value);
                      setPage(1);
                    }}
                  />
                )}
                {filterOptions.Resolution && (
                  <DropdownMenu
                    size="sm"
                    nullable
                    placeholder="Resolution"
                    options={filterOptions.Resolution.map((o) => ({
                      label: o,
                      value: o,
                    }))}
                    value={filterResolution}
                    onChange={(value) => {
                      setFilterResolution(value);
                      setPage(1);
                    }}
                  />
                )}
              </div>
              <div className="flex items-center gap-3">
                {activeFilterLabel && (
                  <span className="text-xs text-neutral-400 dark:text-neutral-500">
                    {activeFilterLabel}
                  </span>
                )}
                {hasActiveFilter && (
                  <button
                    onClick={clearFilters}
                    className="text-xs text-neutral-500 transition-colors hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-neutral-200/80 bg-white dark:border-neutral-800 dark:bg-neutral-950">
      <div className="max-h-[720px] overflow-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="sticky top-0 z-10 border-b border-neutral-200 bg-neutral-50/95 dark:border-neutral-800 dark:bg-neutral-900/95">
                <Typography
                  variant="small"
                  uppercase
                  as="th"
                  className={`${thBase} px-4 pt-3 min-w-[120px]`}
                >
                  Timestamp
                  <SortChevron />
                </Typography>
                {!showResolution && (
                  <Typography
                    variant="small"
                    uppercase
                    as="th"
                    className={`${thBase} pt-3`}
                  >
                    Agent <SortChevron />
                  </Typography>
                )}
                <Typography
                  variant="small"
                  uppercase
                  as="th"
                  className={`${thBase} pt-3`}
                >
                  Server <SortChevron />
                </Typography>
                <Typography
                  variant="small"
                  uppercase
                  as="th"
                  className={`${thBase} pt-3`}
                >
                  Tool <SortChevron />
                </Typography>
                <Typography
                  variant="small"
                  uppercase
                  as="th"
                  className={`${thBase} pt-3`}
                >
                  Risk <SortChevron />
                </Typography>
                {showStatusColumns && (
                  <>
                    <Typography
                      variant="small"
                      uppercase
                      as="th"
                      className={`${thBase} pt-3`}
                    >
                      Status
                    </Typography>
                    <Typography
                      variant="small"
                      uppercase
                      as="th"
                      className={`${thBase} pt-3`}
                    >
                      Resolution
                    </Typography>
                  </>
                )}
                {showResolution && (
                  <>
                    <Typography
                      variant="small"
                      uppercase
                      as="th"
                      className={`${thBase} pt-3`}
                    >
                      Resolution
                    </Typography>
                    <th className="pb-2.5" />
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {displayRows.length === 0 && (
                <tr>
                  <td colSpan={10}>
                    <EmptyState
                      icon={Inbox}
                      title={
                        hasActiveFilter ? "No matching events" : "No events yet"
                      }
                      description={
                        hasActiveFilter
                          ? "Try clearing your filters to see all events."
                          : "Events will appear here once your agents start making tool calls."
                      }
                    />
                  </td>
                </tr>
              )}
              {displayRows.map((row, i) => (
                <tr
                  key={i}
                  className={cn(
                    "transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-900/40",
                    i < displayRows.length - 1 &&
                      "border-b border-neutral-100 dark:border-neutral-800/60",
                  )}
                >
                  <td className="px-4 py-3 pr-4 whitespace-nowrap">
                    {(() => {
                      const parts = formatTimestampParts(
                        row.timestamp,
                        row.timestampValue,
                      );
                      return (
                        <div>
                          <div className="text-sm text-neutral-900 dark:text-neutral-100">
                            {parts.primary}
                          </div>
                          <div className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                            {parts.secondary}
                          </div>
                        </div>
                      );
                    })()}
                  </td>
                  {!showResolution && (
                    <td className="py-3 pr-4 whitespace-nowrap">
                      <div>
                        <div className="text-sm text-neutral-900 dark:text-neutral-100">
                          {row.agent}
                        </div>
                        {row.agentContext && (
                          <div className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                            {row.agentContext}
                          </div>
                        )}
                      </div>
                    </td>
                  )}
                  <td className="py-3 pr-4 whitespace-nowrap">
                    {row.server ? (
                      isServerId(row.server) ? (
                        <div>
                          <div className="text-sm text-neutral-500 dark:text-neutral-400">
                            Unknown server
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] text-neutral-400 dark:text-neutral-500">
                            {row.server}
                          </div>
                        </div>
                      ) : (
                        <span className="text-sm text-neutral-600 dark:text-neutral-300">
                          {formatServerName(row.server)}
                        </span>
                      )
                    ) : (
                      <span className="text-xs text-neutral-400">—</span>
                    )}
                  </td>
                  <td className="py-3 pr-4">
                    <div className="min-w-[220px] py-1">
                      <div className="font-mono text-[13px] text-neutral-900 dark:text-neutral-100">
                        {row.tool}
                      </div>
                      {row.summary && (
                        <div className="mt-1 line-clamp-2 text-xs text-neutral-500 dark:text-neutral-400">
                          {row.summary}
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="py-3 pr-4">
                    <div className="flex min-w-[110px] flex-col gap-1">
                      <RiskBadge risk={row.risk} />
                      {row.category && (
                        <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                          {formatLabel(row.category)}
                        </span>
                      )}
                    </div>
                  </td>
                  {showStatusColumns && (
                    <>
                      <td className="py-3 pr-4 whitespace-nowrap">
                        {row.status ? (
                          <StatusBadge status={row.status} />
                        ) : (
                          <span className="text-xs text-neutral-400">—</span>
                        )}
                      </td>
                      <td className="py-3 pr-4 whitespace-nowrap">
                        {row.resolution ? (
                          <ResolutionLabel resolution={row.resolution} />
                        ) : (
                          <span className="text-xs text-neutral-400">—</span>
                        )}
                      </td>
                    </>
                  )}
                  {showResolution && (
                    <>
                      <td className="py-3 pr-4">
                        <DropdownMenu
                          value={resolution[i] ?? RESOLUTION_OPTIONS[0].value}
                          options={RESOLUTION_OPTIONS}
                          onChange={(val) => {
                            if (!val) return;
                            setResolution((prev) => ({ ...prev, [i]: val }));
                          }}
                        />
                      </td>
                      <td className="py-3">
                        <input
                          type="checkbox"
                          checked={checked[i] ?? false}
                          onChange={(e) =>
                            setChecked((prev) => ({
                              ...prev,
                              [i]: e.target.checked,
                            }))
                          }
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
                    onClick={() => {
                      setPerPage(n);
                      setPage(1);
                    }}
                    className={`px-1.5 py-0.5 rounded transition-colors ${
                      perPage === n
                        ? "text-neutral-900 dark:text-neutral-100 font-medium"
                        : "hover:text-neutral-600 dark:hover:text-neutral-300"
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
              <div className="text-xs text-neutral-600 dark:text-neutral-400 text-right">
                {footerRight}
              </div>
            )}
            {paginate && !showFilterBar && (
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
