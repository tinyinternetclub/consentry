import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Sailboat,
  Search,
  X,
} from "lucide-react";
import { cn, formatLabel, formatServerName, isServerId, parseDashboardTimestamp } from "../../lib/utils";
import { useTimeFormat } from "../../context/TimeFormatContext";
import RiskBadge, { RiskLevel } from "./RiskBadge";
import Badge from "./Badge";
import ActivityFilterDropdown from "./ActivityFilterDropdown";
import DateRangeDropdown, { formatDateRangeLabel } from "./DateRangeDropdown";
import EmptyState from "./EmptyState";
import { Typography } from "./Typography";
import type { ActivityFilterOptions, ActivityFilters } from "../../hooks/useActivityFilters";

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
  policyDecisionDetails?: {
    control:
      | "file_access"
      | "network_access"
      | "shell_access"
      | "scheduled_tasks"
      | "unclassified_actions"
      | "policy";
    reasonCode: string;
    reasonText: string;
  } | null;
  consentId?: string | null;
  resolvedAt?: string;
  status?: string;
  resolution?: string;
  policyDecision?: string;
  outcome?: string | null;
  declaredIntent?: string;
  declaredIntentTypes?: string[];
  intentMatch?: string;
  intentMatchReason?: string;
  intentAnalysisTier?: string;
}

export const RISK_LEVEL_LABELS = ["Low", "Medium", "High"] as const;

type SortCol = ActivityFilters["sortBy"];
type SortDir = ActivityFilters["sortDir"];

interface EventTableProps {
  rows: EventRow[];
  totalRows?: number;
  onRowClick?: (row: EventRow) => void;
  showSortIndicators?: boolean;
  showFilterBar?: boolean;
  filterOptions?: ActivityFilterOptions;
  filters?: ActivityFilters;
  onFiltersChange?: (patch: Partial<ActivityFilters>) => void;
  onClearFilters?: () => void;
  showFooter?: boolean;
  footerLeft?: React.ReactNode;
  footerRight?: React.ReactNode;
  paginate?: boolean;
}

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
    label: "Approval requested",
    className: "text-neutral-600 dark:text-neutral-400 bg-neutral-100 dark:bg-neutral-800",
  },
  // Policy hard-block
  blocked: {
    label: "Blocked",
    className: "text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-900/30",
  },
};

function StatusBadge({ status }: { status: string }) {
  const entry = STATUS_MAP[status] ?? { label: formatLabel(status) };
  return (
    <Badge variant="status" status={status} className="-translate-y-[1px] rounded-full">
      {entry.label}
    </Badge>
  );
}

export const RESOLUTION_MAP: Record<string, string> = {
  allowed: "Allowed",
  approved: "Approved",
  approved_session: "Approved for session",
  allow_once: "Approved",
  allow_session: "Approved for session",
  deny: "Denied",
  denied: "Denied",
  blocked: "Blocked",
  pending: "Pending",
  expired: "Expired",
};

export const RESOLUTION_LABELS = Object.values(RESOLUTION_MAP);

function formatResolution(resolution: string): string {
  return RESOLUTION_MAP[resolution] ?? formatLabel(resolution);
}

function PolicyDecisionLabel({ decision }: { decision: string }) {
  return <StatusBadge status={decision} />;
}

function OutcomeLabel({ outcome }: { outcome: string }) {
  return (
    <Badge variant="status" status={outcome} className="-translate-y-[1px] rounded-full">
      {formatResolution(outcome)}
    </Badge>
  );
}

export default function EventTable({
  rows,
  totalRows,
  onRowClick,
  showSortIndicators = true,
  showFilterBar = false,
  filterOptions = {},
  filters,
  onFiltersChange,
  onClearFilters,
  showFooter = false,
  footerLeft,
  footerRight,
  paginate = false,
}: EventTableProps) {
  const { formatTime } = useTimeFormat();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [headerElevated, setHeaderElevated] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const controlledFilters: ActivityFilters = filters ?? {
    search: "",
    level: [],
    agent: null,
    server: null,
    category: [],
    resolution: [],
    dateFrom: "",
    dateTo: "",
    sortBy: "timestamp",
    sortDir: "desc",
    page: 1,
    perPage: 10,
  };

  // Filters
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
    controlledFilters.search.trim() !== "" ||
    controlledFilters.level.length > 0 ||
    controlledFilters.agent !== null ||
    controlledFilters.server !== null ||
    controlledFilters.category.length > 0 ||
    controlledFilters.resolution.length > 0 ||
    controlledFilters.dateFrom !== "" ||
    controlledFilters.dateTo !== "";

  function handleSortClick(col: SortCol) {
    if (controlledFilters.sortBy === col) {
      onFiltersChange?.({
        sortDir: controlledFilters.sortDir === "asc" ? "desc" : "asc",
        page: 1,
      });
    } else {
      onFiltersChange?.({
        sortBy: col,
        sortDir: col === "timestamp" ? "desc" : "asc",
        page: 1,
      });
    }
  }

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

  const totalVisibleRows = totalRows ?? rows.length;
  const totalPages = paginate ? Math.max(1, Math.ceil(totalVisibleRows / controlledFilters.perPage)) : 1;
  const clampedPage = Math.min(controlledFilters.page, totalPages);
  const displayRows = rows;

  const startIdx = totalVisibleRows === 0 ? 0 : paginate ? (clampedPage - 1) * controlledFilters.perPage + 1 : 1;
  const endIdx = paginate
    ? Math.min(clampedPage * controlledFilters.perPage, totalVisibleRows)
    : totalVisibleRows;
  const activeFilterCount = [
    controlledFilters.search.trim() !== "",
    controlledFilters.level.length > 0,
    controlledFilters.agent !== null,
    controlledFilters.server !== null,
    controlledFilters.category.length > 0,
    controlledFilters.resolution.length > 0,
    controlledFilters.dateFrom !== "",
    controlledFilters.dateTo !== "",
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

  const filterChips = [
    ...controlledFilters.level.map((value) => ({
      key: `level-${value}`,
      label: `Level: ${value}`,
      onRemove: () => onFiltersChange?.({
        level: controlledFilters.level.filter((entry) => entry !== value),
        page: 1,
      }),
    })),
    ...controlledFilters.category.map((value) => ({
      key: `category-${value}`,
      label: `Category: ${value === CATEGORY_NONE_VALUE ? "None" : formatLabel(value)}`,
      onRemove: () => onFiltersChange?.({
        category: controlledFilters.category.filter((entry) => entry !== value),
        page: 1,
      }),
    })),
    ...controlledFilters.resolution.map((value) => ({
      key: `resolution-${value}`,
      label: `Outcome: ${value}`,
      onRemove: () => onFiltersChange?.({
        resolution: controlledFilters.resolution.filter((entry) => entry !== value),
        page: 1,
      }),
    })),
    ...(controlledFilters.agent ? [{
      key: `agent-${controlledFilters.agent}`,
      label: `Agent: ${controlledFilters.agent}`,
      onRemove: () => onFiltersChange?.({ agent: null, page: 1 }),
    }] : []),
    ...(controlledFilters.server ? [{
      key: `server-${controlledFilters.server}`,
      label: `Server: ${formatServerName(controlledFilters.server)}`,
      onRemove: () => onFiltersChange?.({ server: null, page: 1 }),
    }] : []),
    ...(controlledFilters.dateFrom || controlledFilters.dateTo ? [{
      key: "date-range",
      label: formatDateRangeLabel(controlledFilters.dateFrom, controlledFilters.dateTo),
      onRemove: () => onFiltersChange?.({ dateFrom: "", dateTo: "", page: 1 }),
    }] : []),
  ];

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
                    value={controlledFilters.search}
                    onChange={(e) => {
                      onFiltersChange?.({ search: e.target.value });
                      onFiltersChange?.({ page: 1 });
                    }}
                    placeholder="Search tools, agents, or servers"
                    className="h-11 w-full border-0 border-b border-neutral-200 bg-transparent px-0 pr-7 text-[13px] text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-400 focus:outline-none focus:ring-0 dark:border-neutral-800 dark:text-neutral-100"
                  />
                </div>
                <div className="w-full md:w-[240px]">
                  <DateRangeDropdown
                    dateFrom={controlledFilters.dateFrom}
                    dateTo={controlledFilters.dateTo}
                    onChange={({ dateFrom, dateTo }) => {
                      onFiltersChange?.({ dateFrom, dateTo, page: 1 });
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                {filterOptions.Agent && (
                  <ActivityFilterDropdown
                    nullable
                    placeholder="Agent"
                    anyLabel="Any agent"
                    searchable
                    options={filterOptions.Agent.map((o) => ({
                      label: o,
                      value: o,
                    }))}
                    value={controlledFilters.agent}
                    onChange={(value) => {
                      onFiltersChange?.({ agent: value as string | null, page: 1 });
                    }}
                  />
                )}
                {filterOptions.Server && (
                  <ActivityFilterDropdown
                    nullable
                    placeholder="Server"
                    anyLabel="Any server"
                    searchable
                    options={filterOptions.Server.map((o) => ({
                      label: formatServerName(o),
                      value: o,
                    }))}
                    value={controlledFilters.server}
                    onChange={(value) => {
                      onFiltersChange?.({ server: value as string | null, page: 1 });
                    }}
                  />
                )}
                {filterOptions.Categories && (
                  <ActivityFilterDropdown
                    nullable
                    placeholder="Category"
                    anyLabel="Any category"
                    multiSelect
                    options={categoryOptions}
                    groups={categoryGroups}
                    value={controlledFilters.category}
                    onChange={(value) => {
                      onFiltersChange?.({ category: value as string[], page: 1 });
                    }}
                  />
                )}
                {filterOptions.Level && (
                  <ActivityFilterDropdown
                    nullable
                    placeholder="Level"
                    anyLabel="Any risk level"
                    multiSelect
                    options={filterOptions.Level.map((o) => ({
                      label: o,
                      value: o,
                    }))}
                    value={controlledFilters.level}
                    onChange={(value) => {
                      onFiltersChange?.({ level: value as string[], page: 1 });
                    }}
                  />
                )}
                {filterOptions.Resolution && (
                  <ActivityFilterDropdown
                    nullable
                    placeholder="Outcome"
                    anyLabel="Any outcome"
                    multiSelect
                    options={filterOptions.Resolution.map((o) => ({
                      label: o,
                      value: o,
                    }))}
                    value={controlledFilters.resolution}
                    onChange={(value) => {
                      onFiltersChange?.({ resolution: value as string[], page: 1 });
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
                    onClick={onClearFilters}
                    className="text-xs text-neutral-500 transition-colors hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {filterChips.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {filterChips.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={chip.onRemove}
                    className="inline-flex items-center gap-1.5 rounded-[4px] border border-neutral-200 bg-white px-3 py-1.5 text-[12px] text-neutral-600 transition-colors hover:border-neutral-300 hover:text-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:border-neutral-600 dark:hover:text-neutral-100"
                  >
                    <span>{chip.label}</span>
                    <X className="h-3 w-3" strokeWidth={1.75} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="relative">
        {canScrollRight && (
          <div className="pointer-events-none absolute inset-y-0 right-0 z-20 w-16 bg-gradient-to-r from-transparent to-neutral-50 dark:to-neutral-950" />
        )}
        <div ref={scrollRef} className="max-h-[720px] overflow-auto scrollbar-thin">
          <table className="min-w-full border-collapse table-auto">
            <thead>
              <tr
                className={cn(
                  "sticky top-0 z-10 shadow-[inset_0_-1px_0_0_rgb(229_229_229)] dark:shadow-[inset_0_-1px_0_0_rgb(38_38_38)]",
                  headerElevated
                    ? "bg-[#F7F7F7] dark:bg-neutral-950"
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
                  {showSortIndicators ? (
                    <SortChevron active={controlledFilters.sortBy === "timestamp"} dir={controlledFilters.sortDir} />
                  ) : null}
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
                  Resolution
                  {showSortIndicators ? (
                    <SortChevron active={controlledFilters.sortBy === "resolution"} dir={controlledFilters.sortDir} />
                  ) : null}
                </Typography>
                <Typography
                  variant="small"
                  uppercase
                  as="th"
                  {...thProps("server")}
                  className={`${thBase} w-px pt-3 cursor-pointer hover:text-neutral-700 dark:hover:text-neutral-300`}
                >
                  Server
                  {showSortIndicators ? (
                    <SortChevron active={controlledFilters.sortBy === "server"} dir={controlledFilters.sortDir} />
                  ) : null}
                </Typography>
                <Typography
                  variant="small"
                  uppercase
                  as="th"
                  {...thProps("tool")}
                >
                  Tool
                  {showSortIndicators ? (
                    <SortChevron active={controlledFilters.sortBy === "tool"} dir={controlledFilters.sortDir} />
                  ) : null}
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
                  {showSortIndicators ? (
                    <SortChevron active={controlledFilters.sortBy === "risk"} dir={controlledFilters.sortDir} />
                  ) : null}
                </Typography>
                <Typography
                  variant="small"
                  uppercase
                  as="th"
                  {...thProps("status")}
                  className={`${thBase} w-px px-4 pt-3 text-right cursor-pointer hover:text-neutral-700 dark:hover:text-neutral-300`}
                >
                  Policy Decision
                  {showSortIndicators ? (
                    <SortChevron active={controlledFilters.sortBy === "status"} dir={controlledFilters.sortDir} />
                  ) : null}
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
                    {row.outcome ? (
                      <OutcomeLabel outcome={row.outcome} />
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
                    {row.policyDecision ? (
                      <PolicyDecisionLabel decision={row.policyDecision} />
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
                      onFiltersChange?.({ perPage: n, page: 1 });
                    }}
                    className={`px-1.5 py-0.5 rounded transition-colors ${
                      controlledFilters.perPage === n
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
            {paginate && totalVisibleRows > 0 && (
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
                  onClick={() => onFiltersChange?.({ page: clampedPage - 1 })}
                  className="p-1 rounded text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-300 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
                <button
                  disabled={clampedPage >= totalPages}
                  onClick={() => onFiltersChange?.({ page: clampedPage + 1 })}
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
