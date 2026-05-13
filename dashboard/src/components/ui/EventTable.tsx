import { useDeferredValue, useEffect, useRef, useState } from "react";
import {
  CalendarRange,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Sailboat,
  Search,
} from "lucide-react";
import { cn, formatLabel, formatServerName, isServerId, parseDashboardTimestamp } from "../../lib/utils";
import { useTimeFormat } from "../../context/TimeFormatContext";
import RiskBadge, { RiskLevel } from "./RiskBadge";
import Badge from "./Badge";
import ActivityFilterDropdown from "./ActivityFilterDropdown";
import EmptyState from "./EmptyState";
import { Typography } from "./Typography";

export interface EventRow {
  id?: string;
  timestamp: string;
  timestampValue?: string;
  agent: string;
  agentContext?: string;
  server?: string;
  connector?: string;
  tool: string;
  risk: RiskLevel;
  category?: string;
  toolDomain?: string;
  operationType?: string;
  targetType?: string;
  targetScope?: string;
  classificationConfidence?: string;
  summary?: string;
  executionSummary?: string;
  riskSubtype?: string;
  subtypeConfidence?: string;
  policyRuleTriggered?: string;
  consentId?: string | null;
  resolvedAt?: string;
  status?: string;
  resolution?: string;
  declaredIntent?: string;
  declaredIntentTypes?: string[];
  intentMatch?: string;
  intentMatchReason?: string;
  intentAnalysisTier?: string;
}

interface FilterOptions {
  Level?: string[];
  Agent?: string[];
  Server?: string[];
  Categories?: string[];
  Resolution?: string[];
}

export const RISK_LEVEL_LABELS = ["Low", "Medium", "High"] as const;

interface EventTableProps {
  rows: EventRow[];
  onRowClick?: (row: EventRow) => void;
  showFilterBar?: boolean;
  filterOptions?: FilterOptions;
  showFooter?: boolean;
  footerLeft?: React.ReactNode;
  footerRight?: React.ReactNode;
  paginate?: boolean;
}

type SortCol = "timestamp" | "server" | "tool" | "risk" | "status" | "resolution";
type SortDir = "asc" | "desc";

const RISK_ORDER: Record<string, number> = { low: 1, medium: 2, high: 3 };
const CATEGORY_NONE_VALUE = "__none__";
const CATEGORY_UNKNOWN_VALUES = new Set(["unknown"]);

function SortChevron({ active, dir }: { active: boolean; dir: SortDir }) {
  const cls = `inline w-3 h-3 ml-0.5 transition-opacity ${active ? "opacity-80" : "opacity-30"}`;
  return dir === "asc" && active
    ? <ChevronUp className={cls} strokeWidth={1.5} />
    : <ChevronDown className={cls} strokeWidth={1.5} />;
}

const PER_PAGE_OPTIONS = [10, 20, 50] as const;

const thBase = "pb-3 pr-4 text-left whitespace-nowrap tracking-wide select-none";

function formatTimestamp(timestamp: string, timestampValue: string | undefined, formatTime: (date: Date) => string) {
  const parsed = parseDashboardTimestamp(timestampValue ?? timestamp);
  if (Number.isNaN(parsed.getTime())) return timestamp;
  return `${parsed.toLocaleDateString("en-US", { month: "short", day: "numeric" })}, ${formatTime(parsed)}`;
}

const STATUS_MAP: Record<string, { label: string; className: string }> = {
  // Policy outcome set by Consentry without user input
  allow: {
    label: "Allowed",
    className: "text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30",
  },
  allowed: {
    label: "Allowed",
    className: "text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30",
  },
  // Consent was required, so the status reflects the request state rather than the user resolution
  require_consent: {
    label: "Approval requested",
    className: "text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/30",
  },
  requires_consent: {
    label: "Approval requested",
    className: "text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/30",
  },
  allowed_once: {
    label: "Approval requested",
    className: "text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/30",
  },
  allowed_session: {
    label: "Approval requested",
    className: "text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/30",
  },
  // Still being evaluated or awaiting consent
  pending: {
    label: "Pending review",
    className: "text-neutral-600 dark:text-neutral-400 bg-neutral-100 dark:bg-neutral-800",
  },
  // Policy hard-block
  blocked: {
    label: "Blocked",
    className: "text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-900/30",
  },
};

function formatStatus(status: string): string {
  return STATUS_MAP[status]?.label ?? formatLabel(status);
}

function StatusBadge({ status }: { status: string }) {
  const entry = STATUS_MAP[status] ?? { label: formatLabel(status) };
  return (
    <Badge variant="status" status={status} className="-translate-y-[1px] rounded-full">
      {entry.label}
    </Badge>
  );
}

export const RESOLUTION_MAP: Record<string, string> = {
  allow_once: "Approved",
  allow_session: "Approved for session",
  deny: "Denied",
  blocked: "Blocked",
  pending: "Pending",
  expired: "Expired",
};

export const RESOLUTION_LABELS = Object.values(RESOLUTION_MAP);

function formatResolution(resolution: string): string {
  return RESOLUTION_MAP[resolution] ?? formatLabel(resolution);
}

function ResolutionLabel({ resolution }: { resolution: string }) {
  return (
    <Badge variant="status" status={resolution} className="-translate-y-[1px] rounded-full">
      {formatResolution(resolution)}
    </Badge>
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
  onRowClick,
  showFilterBar = false,
  filterOptions = {},
  showFooter = false,
  footerLeft,
  footerRight,
  paginate = false,
}: EventTableProps) {
  const { formatTime } = useTimeFormat();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [headerElevated, setHeaderElevated] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  // Filters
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

  // Sort
  const [sortCol, setSortCol] = useState<SortCol>("timestamp");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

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

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;

    const handleScroll = () => {
      setHeaderElevated(node.scrollTop > 0);
      setCanScrollRight(node.scrollLeft + node.clientWidth < node.scrollWidth - 1);
    };

    handleScroll();
    const ro = new ResizeObserver(handleScroll);
    ro.observe(node);
    node.addEventListener("scroll", handleScroll);
    return () => {
      node.removeEventListener("scroll", handleScroll);
      ro.disconnect();
    };
  }, []);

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

  function handleSortClick(col: SortCol) {
    if (sortCol === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortCol(col);
      setSortDir(col === "timestamp" ? "desc" : "asc");
    }
    setPage(1);
  }

  // Pagination
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState<10 | 20 | 50>(10);

  const RESOLUTION_DISPLAY: Record<string, string> = {
    allow_once: "Approved",
    allow_session: "Approved for session",
    deny: "Denied",
    pending: "Pending",
    expired: "Expired",
  };
  const hasRowsWithoutCategory = rows.some((row) => !row.category);
  const categoryOptions = (filterOptions.Categories ?? []).map((option) => ({
    label: formatLabel(option),
    value: option,
  }));
  const knownCategoryOptions = categoryOptions.filter(
    (option) => !CATEGORY_UNKNOWN_VALUES.has(option.value.toLowerCase()),
  );
  const unknownCategoryOptions = categoryOptions.filter((option) =>
    CATEGORY_UNKNOWN_VALUES.has(option.value.toLowerCase()),
  );
  const categoryGroups = [
    knownCategoryOptions.length > 0
      ? { label: "Defined Categories", options: knownCategoryOptions }
      : null,
    hasRowsWithoutCategory
      ? {
          label: "None",
          options: [{ label: "None", value: CATEGORY_NONE_VALUE }],
        }
      : null,
    unknownCategoryOptions.length > 0
      ? { label: "Unknown", options: unknownCategoryOptions }
      : null,
  ].filter((group): group is { label: string; options: { label: string; value: string }[] } => group !== null);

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
    if (filterCategory) {
      if (filterCategory === CATEGORY_NONE_VALUE) {
        if (row.category) return false;
      } else if (row.category !== filterCategory) {
        return false;
      }
    }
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

  // Apply sort
  const sorted = [...filtered].sort((a, b) => {
    let cmp = 0;
    switch (sortCol) {
      case "timestamp": {
        const ta = new Date(a.timestampValue ?? a.timestamp).getTime();
        const tb = new Date(b.timestampValue ?? b.timestamp).getTime();
        cmp = ta - tb;
        break;
      }
      case "server":
        cmp = (a.server ?? "").localeCompare(b.server ?? "", undefined, { sensitivity: "base" });
        break;
      case "tool":
        cmp = a.tool.localeCompare(b.tool, undefined, { sensitivity: "base" });
        break;
      case "risk":
        cmp = (RISK_ORDER[a.risk] ?? 0) - (RISK_ORDER[b.risk] ?? 0);
        break;
      case "status":
        cmp = formatStatus(a.status ?? "").localeCompare(formatStatus(b.status ?? ""), undefined, { sensitivity: "base" });
        break;
      case "resolution":
        cmp = formatResolution(a.resolution ?? "").localeCompare(formatResolution(b.resolution ?? ""), undefined, { sensitivity: "base" });
        break;
    }
    return sortDir === "asc" ? cmp : -cmp;
  });

  // Apply pagination
  const totalRows = sorted.length;
  const totalPages = paginate ? Math.max(1, Math.ceil(totalRows / perPage)) : 1;
  const clampedPage = Math.min(page, totalPages);
  const displayRows = paginate
    ? sorted.slice((clampedPage - 1) * perPage, clampedPage * perPage)
    : sorted;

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

  function thProps(col: SortCol) {
    return {
      onClick: () => handleSortClick(col),
      className: `${thBase} pt-3 cursor-pointer hover:text-neutral-700 dark:hover:text-neutral-300`,
    };
  }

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
                            <label className="mb-1 block text-[11px] uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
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
                            <label className="mb-1 block text-[11px] uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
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
                  <ActivityFilterDropdown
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
                  <ActivityFilterDropdown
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
                  <ActivityFilterDropdown
                    nullable
                    placeholder="Category"
                    options={categoryOptions}
                    groups={categoryGroups}
                    value={filterCategory}
                    onChange={(value) => {
                      setFilterCategory(value);
                      setPage(1);
                    }}
                  />
                )}
                {filterOptions.Level && (
                  <ActivityFilterDropdown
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
                  <ActivityFilterDropdown
                    nullable
                    placeholder="Outcome"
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

      <div className="relative">
        {canScrollRight && (
          <div className="pointer-events-none absolute inset-y-0 right-0 z-20 w-16 bg-gradient-to-r from-transparent to-neutral-50 dark:to-neutral-950" />
        )}
        <div ref={scrollRef} className="max-h-[720px] overflow-auto">
          <table className="min-w-full border-collapse table-auto">
            <thead>
              <tr
                className={cn(
                  "sticky top-0 z-10 shadow-[inset_0_-1px_0_0_rgb(229_229_229)] dark:shadow-[inset_0_-1px_0_0_rgb(38_38_38)]",
                  headerElevated
                    ? "bg-white dark:bg-neutral-950"
                    : "bg-transparent",
                )}
              >
                <Typography
                  variant="small"
                  uppercase
                  as="th"
                  {...thProps("timestamp")}
                  className={`${thBase} w-px px-4 pt-3 cursor-pointer hover:text-neutral-700 dark:hover:text-neutral-300`}
                >
                  Timestamp
                  <SortChevron active={sortCol === "timestamp"} dir={sortDir} />
                </Typography>
                <Typography
                  variant="small"
                  uppercase
                  as="th"
                  className={`${thBase} w-px pr-4 pt-3`}
                >
                  Agent
                </Typography>
                <Typography
                  variant="small"
                  uppercase
                  as="th"
                  {...thProps("resolution")}
                  className={`${thBase} w-px pr-4 pt-3 cursor-pointer hover:text-neutral-700 dark:hover:text-neutral-300`}
                >
                  Outcome
                  <SortChevron active={sortCol === "resolution"} dir={sortDir} />
                </Typography>
                <Typography
                  variant="small"
                  uppercase
                  as="th"
                  {...thProps("server")}
                  className={`${thBase} w-px pt-3 cursor-pointer hover:text-neutral-700 dark:hover:text-neutral-300`}
                >
                  Server
                  <SortChevron active={sortCol === "server"} dir={sortDir} />
                </Typography>
                <Typography
                  variant="small"
                  uppercase
                  as="th"
                  {...thProps("tool")}
                >
                  Tool
                  <SortChevron active={sortCol === "tool"} dir={sortDir} />
                </Typography>
                <Typography
                  variant="small"
                  uppercase
                  as="th"
                  className={`${thBase} w-px pr-4 pt-3`}
                >
                  Category
                </Typography>
                <Typography
                  variant="small"
                  uppercase
                  as="th"
                  {...thProps("risk")}
                  className={`${thBase} w-px px-4 pt-3 cursor-pointer hover:text-neutral-700 dark:hover:text-neutral-300`}
                >
                  Risk
                  <SortChevron active={sortCol === "risk"} dir={sortDir} />
                </Typography>
                <Typography
                  variant="small"
                  uppercase
                  as="th"
                  {...thProps("status")}
                  className={`${thBase} w-px px-4 pt-3 text-right cursor-pointer hover:text-neutral-700 dark:hover:text-neutral-300`}
                >
                  Approval
                  <SortChevron active={sortCol === "status"} dir={sortDir} />
                </Typography>
              </tr>
            </thead>
            <tbody>
              {displayRows.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-0">
                    <div className="flex min-h-[280px] items-center justify-center">
                      <EmptyState
                        icon={Sailboat}
                        size="lg"
                        title={
                          hasActiveFilter ? "No matching events" : "No events yet"
                        }
                        description={
                          hasActiveFilter
                            ? "Try clearing your filters to see all events."
                            : "Events will appear here once your agents start making tool calls."
                        }
                      />
                    </div>
                  </td>
                </tr>
              )}
              {displayRows.map((row, i) => (
                <tr
                  key={i}
                  onClick={() => onRowClick?.(row)}
                  className={cn(
                    "transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-900/40",
                    onRowClick && "cursor-pointer",
                    i < displayRows.length - 1 &&
                      "border-b border-neutral-100 dark:border-neutral-800/60",
                  )}
                >
                  <td className="px-4 py-3 pr-4 align-middle whitespace-nowrap">
                    <div className="flex min-h-[40px] items-center text-sm leading-tight text-neutral-900 dark:text-neutral-100">
                      {formatTimestamp(row.timestamp, row.timestampValue, formatTime)}
                    </div>
                  </td>
                  <td className="py-3 pr-4 align-middle whitespace-nowrap">
                    <div className="flex min-h-[40px] items-center">
                      <div className="text-sm leading-tight text-neutral-900 dark:text-neutral-100">
                        {row.agent}
                      </div>
                    </div>
                  </td>
                  <td className="py-3 pr-4 align-middle whitespace-nowrap">
                    {row.resolution ? (
                      <ResolutionLabel resolution={row.resolution} />
                    ) : (
                      <span className="text-xs text-neutral-400">—</span>
                    )}
                  </td>
                  <td className="py-3 pr-4 align-middle whitespace-nowrap">
                    {row.server ? (
                      isServerId(row.server) ? (
                        <div className="flex min-h-[40px] flex-col justify-center">
                          <div className="text-sm leading-tight text-neutral-500 dark:text-neutral-400">
                            Unknown server
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] leading-tight text-neutral-400 dark:text-neutral-500">
                            {row.server}
                          </div>
                        </div>
                      ) : (
                        <div className="flex min-h-[40px] items-center">
                          <span className="text-sm leading-tight text-neutral-600 dark:text-neutral-300">
                            {formatServerName(row.server)}
                          </span>
                        </div>
                      )
                    ) : (
                      <span className="text-xs text-neutral-400">—</span>
                    )}
                  </td>
                  <td className="py-3 pr-4 align-middle">
                    <div className="flex min-h-[40px] min-w-0 items-center py-1">
                      <div className="translate-y-[1px] font-mono text-[13px] leading-tight text-neutral-900 dark:text-neutral-100">
                        {row.tool}
                      </div>
                    </div>
                  </td>
                  <td className="py-3 pr-4 align-middle whitespace-nowrap">
                    {row.category ? (
                      <Badge variant="neutral" className="rounded-full px-2.5 py-1">
                        {formatLabel(row.category)}
                      </Badge>
                    ) : (
                      <span className="text-xs text-neutral-400">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 align-middle">
                    <RiskBadge risk={row.risk} />
                  </td>
                  <td className="px-4 py-3 align-middle whitespace-nowrap text-right">
                    {row.status ? (
                      <StatusBadge status={row.status} />
                    ) : (
                      <span className="text-xs text-neutral-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="h-px bg-neutral-200 dark:bg-neutral-800 mt-0" />

      {showFooter && (
        <div className="mt-3 flex items-center justify-between gap-4 flex-wrap px-4">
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
            {paginate && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-neutral-400 dark:text-neutral-600">
                  Page {clampedPage} of {totalPages}
                </span>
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
