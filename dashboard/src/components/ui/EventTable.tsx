import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bot,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Search,
  X,
} from "lucide-react";
import {
  cn,
  formatLabel,
  formatServerName,
  formatUnknownConnector,
  isOpaqueServerIdentifier,
  parseDashboardTimestamp,
} from "../../lib/utils";
import { useTimeFormat } from "../../context/TimeFormatContext";
import RiskBadge, { RiskLevel, RISK_LEVEL_ICONS } from "./RiskBadge";
import Badge from "./Badge";
import ActivityFilterDropdown from "./ActivityFilterDropdown";
import DateRangeDropdown, { formatDateRangeLabel } from "./DateRangeDropdown";
import EmptyState from "./EmptyState";
import { Typography } from "./Typography";
import type {
  ActivityFilterOptions,
  ActivityFilters,
} from "../../hooks/useActivityFilters";
import RiskCategoryBadge from "./RiskCategoryBadge";
import { getDecisionRiskCategoryIcon } from "./riskCategoryIcons";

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
  description?: string;
  gist?: string;
  classifiedBy?: string;
  modelUsed?: string;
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
  expiresAt?: string;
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
  isLoading?: boolean;
  agentIcons?: Record<string, string | null>;
}

const CATEGORY_NONE_VALUE = "__none__";

function SortChevron({ active, dir }: { active: boolean; dir: SortDir }) {
  const cls = `h-3 w-3 shrink-0 transition-colors ${
    active
      ? "text-neutral-700 dark:text-neutral-200"
      : "text-neutral-500 dark:text-neutral-400"
  }`;
  return dir === "asc" && active ? (
    <ChevronUp className={cls} strokeWidth={1} />
  ) : (
    <ChevronDown className={cls} strokeWidth={1} />
  );
}

const PER_PAGE_OPTIONS = [10, 20, 50] as const;

const thBase =
  "pb-3 pr-4 text-left whitespace-nowrap tracking-wide select-none";

function HeaderLabel({
  label,
  chevron,
}: {
  label: string;
  chevron?: React.ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[10px]">
      <span>{label}</span>
      {chevron}
    </span>
  );
}

function TruncatedCellText({
  value,
  className = "",
}: {
  value: string;
  className?: string;
}) {
  return (
    <span
      className={`block w-full truncate whitespace-nowrap ${className}`.trim()}
      title={value}
    >
      {value}
    </span>
  );
}

function TruncatedCell({
  value,
  className = "",
}: {
  value: string;
  className?: string;
}) {
  return (
    <div className={`min-w-0 overflow-hidden ${className}`.trim()}>
      <TruncatedCellText value={value} />
    </div>
  );
}

function formatTimestamp(
  timestamp: string,
  timestampValue: string | undefined,
  formatTime: (date: Date) => string,
) {
  const parsed = parseDashboardTimestamp(timestampValue ?? timestamp);
  if (Number.isNaN(parsed.getTime())) return timestamp;
  return `${parsed.toLocaleDateString("en-US", { month: "short", day: "numeric" })}, ${formatTime(parsed)}`;
}

const STATUS_MAP: Record<string, { label: string; className: string }> = {
  // Policy outcome set by Consentry without user input
  allow: {
    label: "Allowed",
    className:
      "text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30",
  },
  allowed: {
    label: "Allowed",
    className:
      "text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30",
  },
  // Consent was required, so the status reflects the request state rather than the user resolution
  require_consent: {
    label: "Approval requested",
    className:
      "text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/30",
  },
  requires_consent: {
    label: "Approval requested",
    className:
      "text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/30",
  },
  allowed_once: {
    label: "Approved",
    className:
      "text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30",
  },
  allowed_session: {
    label: "Approved for session",
    className:
      "text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30",
  },
  // Still being evaluated or awaiting consent
  pending: {
    label: "Approval requested",
    className:
      "text-neutral-600 dark:text-neutral-400 bg-neutral-100 dark:bg-neutral-800",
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
    <Badge variant="status" status={status} className="rounded-md">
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

export const RESOLUTION_OPTIONS = [
  { value: "allowed", label: "Allowed" },
  { value: "approved", label: "Approved" },
  { value: "approved_session", label: "Approved for session" },
  { value: "denied", label: "Denied" },
  { value: "blocked", label: "Blocked" },
  { value: "pending", label: "Pending" },
  { value: "expired", label: "Expired" },
] as const;

function formatResolution(resolution: string): string {
  return RESOLUTION_MAP[resolution] ?? formatLabel(resolution);
}

function compareText(a: string | undefined, b: string | undefined) {
  return (a ?? "").localeCompare(b ?? "", undefined, { sensitivity: "base" });
}

function getRiskRank(risk: RiskLevel) {
  if (risk === "critical") return 4;
  if (risk === "high") return 3;
  if (risk === "medium") return 2;
  return 1;
}

function compareEventRows(a: EventRow, b: EventRow, sortBy: SortCol) {
  switch (sortBy) {
    case "timestamp":
      return (
        parseDashboardTimestamp(a.timestampValue ?? a.timestamp).getTime() -
        parseDashboardTimestamp(b.timestampValue ?? b.timestamp).getTime()
      );
    case "agent":
      return compareText(a.agent, b.agent);
    case "server":
      return compareText(a.server, b.server);
    case "tool":
      return compareText(a.tool, b.tool);
    case "category":
      return compareText(a.category, b.category);
    case "risk":
      return getRiskRank(a.risk) - getRiskRank(b.risk);
    case "status":
      return compareText(
        a.policyDecision
          ? (STATUS_MAP[a.policyDecision]?.label ??
              formatLabel(a.policyDecision))
          : "",
        b.policyDecision
          ? (STATUS_MAP[b.policyDecision]?.label ??
              formatLabel(b.policyDecision))
          : "",
      );
    case "resolution":
      return compareText(
        a.outcome ? formatResolution(a.outcome) : "",
        b.outcome ? formatResolution(b.outcome) : "",
      );
    default:
      return 0;
  }
}

function PolicyDecisionLabel({ decision }: { decision: string }) {
  return <StatusBadge status={decision} />;
}

function OutcomeLabel({ outcome }: { outcome: string }) {
  return (
    <Badge variant="status" status={outcome} className="rounded-md">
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
  isLoading = false,
  agentIcons = {},
}: EventTableProps) {
  const { formatTime } = useTimeFormat();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [headerElevated, setHeaderElevated] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [localSortBy, setLocalSortBy] = useState<SortCol>("timestamp");
  const [localSortDir, setLocalSortDir] = useState<SortDir>("desc");
  const [localPage, setLocalPage] = useState(1);
  const [localPerPage, setLocalPerPage] =
    useState<(typeof PER_PAGE_OPTIONS)[number]>(10);
  const controlledFilters: ActivityFilters = filters ?? {
    search: "",
    level: [],
    agent: [],
    server: [],
    category: [],
    resolution: [],
    dateFrom: "",
    dateTo: "",
    sortBy: "timestamp",
    sortDir: "desc",
    page: 1,
    perPage: 10,
  };
  const isControlled = Boolean(filters && onFiltersChange);
  const activeSortBy = isControlled ? controlledFilters.sortBy : localSortBy;
  const activeSortDir = isControlled ? controlledFilters.sortDir : localSortDir;
  const activePage = isControlled ? controlledFilters.page : localPage;
  const activePerPage = isControlled ? controlledFilters.perPage : localPerPage;

  // Filters
  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;

    const handleScroll = () => {
      setHeaderElevated(node.scrollTop > 0);
      setCanScrollRight(
        node.scrollLeft + node.clientWidth < node.scrollWidth - 1,
      );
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
    controlledFilters.agent.length > 0 ||
    controlledFilters.server.length > 0 ||
    controlledFilters.category.length > 0 ||
    controlledFilters.resolution.length > 0 ||
    controlledFilters.dateFrom !== "" ||
    controlledFilters.dateTo !== "";

  useEffect(() => {
    if (!isControlled) {
      setLocalPage(1);
    }
  }, [isControlled]);

  function handleSortClick(col: SortCol) {
    if (isControlled) {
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
      return;
    }

    if (activeSortBy === col) {
      setLocalSortDir((current) => (current === "asc" ? "desc" : "asc"));
    } else {
      setLocalSortBy(col);
      setLocalSortDir(col === "timestamp" ? "desc" : "asc");
    }
    setLocalPage(1);
  }

  const hasRowsWithoutCategory = rows.some((row) => !row.category);
  const categoryOptions = (filterOptions.Categories ?? []).map((option) => ({
    label: formatLabel(option),
    value: option,
    icon: (() => {
      const Icon = getDecisionRiskCategoryIcon(option);
      return Icon ? (
        <Icon size={14} strokeWidth={1} aria-hidden="true" />
      ) : undefined;
    })(),
  }));
  const categoryFilterOptions = hasRowsWithoutCategory
    ? [
        ...categoryOptions,
        {
          label: "None",
          value: CATEGORY_NONE_VALUE,
          icon: (() => {
            const Icon = getDecisionRiskCategoryIcon("none");
            return Icon ? (
              <Icon size={14} strokeWidth={1} aria-hidden="true" />
            ) : undefined;
          })(),
        },
      ]
    : categoryOptions;

  const sortedRows = useMemo(() => {
    if (isControlled) return rows;

    return [...rows].sort((a, b) => {
      const comparison = compareEventRows(a, b, activeSortBy);
      return activeSortDir === "asc" ? comparison : -comparison;
    });
  }, [activeSortBy, activeSortDir, isControlled, rows]);

  const totalVisibleRows = totalRows ?? rows.length;
  const totalPages = paginate
    ? Math.max(1, Math.ceil(totalVisibleRows / activePerPage))
    : 1;
  const clampedPage = Math.min(activePage, totalPages);
  const displayRows = useMemo(() => {
    if (!paginate || isControlled) return sortedRows;
    const start = (clampedPage - 1) * activePerPage;
    return sortedRows.slice(start, start + activePerPage);
  }, [activePerPage, clampedPage, isControlled, paginate, sortedRows]);

  const startIdx =
    totalVisibleRows === 0
      ? 0
      : paginate
        ? (clampedPage - 1) * activePerPage + 1
        : 1;
  const endIdx = paginate
    ? Math.min(clampedPage * activePerPage, totalVisibleRows)
    : totalVisibleRows;
  const activeFilterCount = [
    controlledFilters.search.trim() !== "",
    controlledFilters.level.length > 0,
    controlledFilters.agent.length > 0,
    controlledFilters.server.length > 0,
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

  function handlePerPageChange(value: (typeof PER_PAGE_OPTIONS)[number]) {
    if (isControlled) {
      onFiltersChange?.({ perPage: value, page: 1 });
      return;
    }
    setLocalPerPage(value);
    setLocalPage(1);
  }

  function handlePageChange(nextPage: number) {
    if (isControlled) {
      onFiltersChange?.({ page: nextPage });
      return;
    }
    setLocalPage(nextPage);
  }

  const filterChips = [
    ...controlledFilters.level.map((value) => ({
      key: `level-${value}`,
      label: `Level: ${value}`,
      onRemove: () =>
        onFiltersChange?.({
          level: controlledFilters.level.filter((entry) => entry !== value),
          page: 1,
        }),
    })),
    ...controlledFilters.category.map((value) => ({
      key: `category-${value}`,
      label: `Category: ${value === CATEGORY_NONE_VALUE ? "None" : formatLabel(value)}`,
      onRemove: () =>
        onFiltersChange?.({
          category: controlledFilters.category.filter(
            (entry) => entry !== value,
          ),
          page: 1,
        }),
    })),
    ...controlledFilters.resolution.map((value) => ({
      key: `resolution-${value}`,
      label: `Outcome: ${formatResolution(value)}`,
      onRemove: () =>
        onFiltersChange?.({
          resolution: controlledFilters.resolution.filter(
            (entry) => entry !== value,
          ),
          page: 1,
        }),
    })),
    ...controlledFilters.agent.map((value) => ({
      key: `agent-${value}`,
      label: `Agent: ${value}`,
      onRemove: () =>
        onFiltersChange?.({
          agent: controlledFilters.agent.filter((entry) => entry !== value),
          page: 1,
        }),
    })),
    ...controlledFilters.server.map((value) => ({
      key: `server-${value}`,
      label: `Server: ${
        isOpaqueServerIdentifier(value)
          ? formatUnknownConnector(value)
          : formatServerName(value)
      }`,
      onRemove: () =>
        onFiltersChange?.({
          server: controlledFilters.server.filter((entry) => entry !== value),
          page: 1,
        }),
    })),
    ...(controlledFilters.dateFrom || controlledFilters.dateTo
      ? [
          {
            key: "date-range",
            label: formatDateRangeLabel(
              controlledFilters.dateFrom,
              controlledFilters.dateTo,
            ),
            onRemove: () =>
              onFiltersChange?.({ dateFrom: "", dateTo: "", page: 1 }),
          },
        ]
      : []),
  ];

  return (
    <div>
      {showFilterBar && (displayRows.length > 0 || hasActiveFilter) && (
        <div className="mb-4">
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
              <div className="flex flex-col gap-5 md:flex-row md:items-end md:gap-8">
                <div className="relative min-w-0 w-full md:w-[320px]">
                  {controlledFilters.search ? (
                    <button
                      type="button"
                      onClick={() => onFiltersChange?.({ search: "", page: 1 })}
                      className="absolute right-1 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300"
                    >
                      <X className="h-4 w-4" strokeWidth={1} />
                    </button>
                  ) : (
                    <Search
                      className="pointer-events-none absolute right-1 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400"
                      strokeWidth={1}
                    />
                  )}
                  <input
                    type="text"
                    value={controlledFilters.search}
                    onChange={(e) => {
                      onFiltersChange?.({ search: e.target.value, page: 1 });
                    }}
                    placeholder="Search tools, agents, or servers"
                    className="h-9 w-full border-0 border-b border-neutral-200 bg-transparent pl-1 pr-7 text-[13px] text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-400 focus:outline-none focus:ring-0 dark:border-neutral-800 dark:text-neutral-100"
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
                    multiSelect
                    placeholder="Agent"
                    anyLabel="Any agent"
                    searchable
                    options={filterOptions.Agent.map((o) => ({
                      label: o,
                      value: o,
                    }))}
                    value={controlledFilters.agent}
                    onChange={(value) => {
                      onFiltersChange?.({
                        agent: (value ?? []) as string[],
                        page: 1,
                      });
                    }}
                  />
                )}
                {filterOptions.Server && (
                  <ActivityFilterDropdown
                    nullable
                    multiSelect
                    placeholder="Server"
                    anyLabel="Any server"
                    searchable
                    options={filterOptions.Server.map((o) => ({
                      label: isOpaqueServerIdentifier(o)
                        ? formatUnknownConnector(o)
                        : formatServerName(o),
                      value: o,
                    }))}
                    value={controlledFilters.server}
                    onChange={(value) => {
                      onFiltersChange?.({
                        server: (value ?? []) as string[],
                        page: 1,
                      });
                    }}
                  />
                )}
                {filterOptions.Categories && (
                  <ActivityFilterDropdown
                    nullable
                    placeholder="Category"
                    anyLabel="Any category"
                    multiSelect
                    options={categoryFilterOptions}
                    value={controlledFilters.category}
                    onChange={(value) => {
                      onFiltersChange?.({
                        category: value as string[],
                        page: 1,
                      });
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
                      icon: (() => {
                        const Icon =
                          RISK_LEVEL_ICONS[o.toLowerCase() as RiskLevel];
                        return Icon ? (
                          <Icon
                            size={14}
                            strokeWidth={1}
                            aria-hidden="true"
                          />
                        ) : undefined;
                      })(),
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
                    options={filterOptions.Resolution.map((value) => ({
                      label: formatResolution(value),
                      value,
                    }))}
                    value={controlledFilters.resolution}
                    onChange={(value) => {
                      onFiltersChange?.({
                        resolution: value as string[],
                        page: 1,
                      });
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
                    <X className="h-3 w-3" strokeWidth={1} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <div
        className={cn(
          "relative overflow-hidden rounded-[4px] transition-opacity duration-200",
          isLoading && "opacity-50",
        )}
      >
        {canScrollRight && (
          <div className="pointer-events-none absolute inset-y-0 right-0 z-20 w-24 bg-gradient-to-r from-transparent via-neutral-50/70 to-neutral-50 dark:via-neutral-950/70 dark:to-neutral-950" />
        )}
        <div
          ref={scrollRef}
          className={cn(
            "max-h-[720px] overflow-auto scrollbar-thin",
            displayRows.length === 0 && "hidden",
          )}
        >
          <table className="w-max min-w-[978px] border-collapse table-fixed">
            <colgroup>
              <col style={{ width: "152px" }} />
              <col style={{ width: "120px" }} />
              <col style={{ width: "120px" }} />
              <col style={{ width: "120px" }} />
              <col style={{ width: "100px" }} />
              <col style={{ width: "130px" }} />
              <col style={{ width: "96px" }} />
              <col style={{ width: "140px" }} />
            </colgroup>
            <thead>
              <tr
                className={cn(
                  "sticky top-0 z-10 shadow-[inset_0_-1px_0_0_rgb(229_229_229)] dark:shadow-[inset_0_-1px_0_0_rgb(23_23_23)]",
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
                  <HeaderLabel
                    label="Timestamp"
                    chevron={
                      showSortIndicators ? (
                        <SortChevron
                          active={activeSortBy === "timestamp"}
                          dir={activeSortDir}
                        />
                      ) : null
                    }
                  />
                </Typography>
                <Typography
                  variant="small"
                  uppercase
                  as="th"
                  {...thProps("agent")}
                  className={`${thBase} w-px pr-4 pt-3 cursor-pointer hover:text-neutral-700 dark:hover:text-neutral-300`}
                >
                  <HeaderLabel
                    label="Agent"
                    chevron={
                      showSortIndicators ? (
                        <SortChevron
                          active={activeSortBy === "agent"}
                          dir={activeSortDir}
                        />
                      ) : null
                    }
                  />
                </Typography>
                <Typography
                  variant="small"
                  uppercase
                  as="th"
                  {...thProps("resolution")}
                  className={`${thBase} w-px pr-4 pt-3 cursor-pointer hover:text-neutral-700 dark:hover:text-neutral-300`}
                >
                  <HeaderLabel
                    label="Resolution"
                    chevron={
                      showSortIndicators ? (
                        <SortChevron
                          active={activeSortBy === "resolution"}
                          dir={activeSortDir}
                        />
                      ) : null
                    }
                  />
                </Typography>
                <Typography
                  variant="small"
                  uppercase
                  as="th"
                  {...thProps("server")}
                  className={`${thBase} w-px pt-3 cursor-pointer hover:text-neutral-700 dark:hover:text-neutral-300`}
                >
                  <HeaderLabel
                    label="Server"
                    chevron={
                      showSortIndicators ? (
                        <SortChevron
                          active={activeSortBy === "server"}
                          dir={activeSortDir}
                        />
                      ) : null
                    }
                  />
                </Typography>
                <Typography
                  variant="small"
                  uppercase
                  as="th"
                  {...thProps("tool")}
                >
                  <HeaderLabel
                    label="Tool"
                    chevron={
                      showSortIndicators ? (
                        <SortChevron
                          active={activeSortBy === "tool"}
                          dir={activeSortDir}
                        />
                      ) : null
                    }
                  />
                </Typography>
                <Typography
                  variant="small"
                  uppercase
                  as="th"
                  {...thProps("category")}
                  className={`${thBase} w-px pr-4 pt-3 cursor-pointer hover:text-neutral-700 dark:hover:text-neutral-300`}
                >
                  <HeaderLabel
                    label="Category"
                    chevron={
                      showSortIndicators ? (
                        <SortChevron
                          active={activeSortBy === "category"}
                          dir={activeSortDir}
                        />
                      ) : null
                    }
                  />
                </Typography>
                <Typography
                  variant="small"
                  uppercase
                  as="th"
                  {...thProps("risk")}
                  className={`${thBase} w-px px-4 pt-3 cursor-pointer hover:text-neutral-700 dark:hover:text-neutral-300`}
                >
                  <HeaderLabel
                    label="Risk"
                    chevron={
                      showSortIndicators ? (
                        <SortChevron
                          active={activeSortBy === "risk"}
                          dir={activeSortDir}
                        />
                      ) : null
                    }
                  />
                </Typography>
                <Typography
                  variant="small"
                  uppercase
                  as="th"
                  {...thProps("status")}
                  className={`${thBase} w-px px-4 pt-3 text-right cursor-pointer hover:text-neutral-700 dark:hover:text-neutral-300`}
                >
                  <HeaderLabel
                    label="Policy Decision"
                    chevron={
                      showSortIndicators ? (
                        <SortChevron
                          active={activeSortBy === "status"}
                          dir={activeSortDir}
                        />
                      ) : null
                    }
                  />
                </Typography>
              </tr>
            </thead>
            <tbody>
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
                    <div className="flex min-h-[40px] min-w-0 items-center text-sm leading-tight text-neutral-900 dark:text-neutral-100">
                      <TruncatedCell
                        value={formatTimestamp(
                          row.timestamp,
                          row.timestampValue,
                          formatTime,
                        )}
                        className="w-[120px]"
                      />
                    </div>
                  </td>
                  <td className="py-3 pr-4 align-middle whitespace-nowrap">
                    <div className="flex min-h-[40px] min-w-0 items-center gap-2">
                      {(() => {
                        const icon = agentIcons[row.agent] ?? null;
                        return (
                          <div className="w-5 h-5 rounded-[4px] border border-neutral-100 dark:border-neutral-700 bg-white dark:bg-neutral-800 flex items-center justify-center flex-shrink-0 overflow-hidden">
                            {icon ? (
                              <img
                                src={icon}
                                alt={row.agent}
                                className=" p-0.5 animate-[fade-in_0.3s_ease-out_both]"
                              />
                            ) : (
                              <Bot
                                className="w-3 h-3 text-neutral-400 dark:text-neutral-500 animate-[fade-in_0.3s_ease-out_both]"
                                strokeWidth={1}
                              />
                            )}
                          </div>
                        );
                      })()}
                      <div className="w-[100px] min-w-0 text-sm leading-tight text-neutral-900 dark:text-neutral-100">
                        <TruncatedCell value={row.agent} />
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
                      isOpaqueServerIdentifier(row.server) ? (
                        <div className="flex min-h-[40px] flex-col justify-center">
                          <div className="text-sm leading-tight text-neutral-500 dark:text-neutral-400">
                            Unknown connector
                          </div>
                          <div
                            className="mt-0.5 font-mono text-[11px] leading-tight text-neutral-400 dark:text-neutral-500"
                            title={row.server}
                          >
                            {formatUnknownConnector(row.server).replace(
                              "Unknown connector · ",
                              "",
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="flex min-h-[40px] min-w-0 items-center">
                          <TruncatedCell
                            value={formatServerName(row.server)}
                            className="w-[120px] text-sm leading-tight text-neutral-600 dark:text-neutral-300"
                          />
                        </div>
                      )
                    ) : (
                      <span className="text-xs text-neutral-400">—</span>
                    )}
                  </td>
                  <td className="py-3 pr-4 align-middle">
                    <div className="flex min-h-[40px] min-w-0 items-center py-1">
                      <div className="w-[100px] min-w-0 translate-y-[1px] font-mono text-[13px] leading-tight text-neutral-900 dark:text-neutral-100">
                        <TruncatedCell value={row.tool} />
                      </div>
                    </div>
                  </td>
                  <td className="py-3 pr-4 align-middle whitespace-nowrap">
                    {row.category ? (
                      <RiskCategoryBadge category={row.category} />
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
        {displayRows.length === 0 && (
          <EmptyState
            size="lg"
            title={hasActiveFilter ? "No matching events" : "No events yet"}
            description={
              hasActiveFilter
                ? "Try clearing your filters to see all events."
                : "Events will appear here once your agents start making tool calls."
            }
          />
        )}
      </div>

      {displayRows.length > 0 && (
        <div className="h-px bg-neutral-200 dark:bg-neutral-800 mt-0" />
      )}

      {showFooter && displayRows.length > 0 && (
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
                      handlePerPageChange(n);
                    }}
                    className={`px-1.5 py-0.5 rounded transition-colors ${
                      activePerPage === n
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
                {startIdx}–{endIdx} of {totalVisibleRows} results
              </span>
            )}
            {paginate && (
              <div className="flex items-center gap-2">
                <button
                  disabled={clampedPage <= 1}
                  onClick={() => handlePageChange(clampedPage - 1)}
                  className="p-1 rounded text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-300 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1} />
                </button>
                <span className="text-xs text-neutral-400 dark:text-neutral-600">
                  Page {clampedPage} of {totalPages}
                </span>
                <button
                  disabled={clampedPage >= totalPages}
                  onClick={() => handlePageChange(clampedPage + 1)}
                  className="p-1 rounded text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-300 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronRight className="w-3.5 h-3.5" strokeWidth={1} />
                </button>
              </div>
            )}
            {footerRight && (
              <div className="text-xs text-neutral-600 dark:text-neutral-400 text-right">
                {footerRight}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
