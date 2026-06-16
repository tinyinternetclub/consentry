import { useState, useRef, useEffect, useMemo } from "react";
import { ChevronDown, Umbrella } from "lucide-react";
import { useTimeFormat } from "../../context/TimeFormatContext";
import { formatServerName, parseDashboardTimestamp } from "../../lib/utils";
import Divider from "../../components/ui/Divider";
import RiskBadge, { RiskLevel } from "../../components/ui/RiskBadge";
import { Typography } from "../../components/ui/Typography";
import Button from "../../components/ui/Button";
import DropdownMenu from "../../components/ui/DropdownMenu";
import { api } from "../../lib/api";

export interface PolicyRule {
  rule: string;
  riskCategory: string;
  riskLevel: string;
  reason: string;
  decisionDetails?: {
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
}

export interface ConsentRow {
  timestamp: string;
  timestampValue?: string;
  server?: string;
  connector?: string;
  serverSource?: string;
  tool: string;
  risk: RiskLevel;
  summary?: string;
  status?: string;
  resolution?: string;
  scope?: string;
  resolvedAt?: string;
  expiresAt?: string;
  riskCategory?: string;
  description?: string;
  gist?: string;
  classifiedBy?: string;
  modelUsed?: string;
  toolDomain?: string;
  operationType?: string;
  targetType?: string;
  targetScope?: string;
  classificationConfidence?: string;
  riskSubtype?: string;
  policyRuleTriggered?: string;
  consentId?: string | null;
  policyRulesCount?: number;
  policyRules?: PolicyRule[];
  agent?: string;
  agentId?: string;
  triggerSource?: string;
  declaredIntent?: string;
  declaredIntentTypes?: string[];
  intentMatch?: string;
  intentMatchReason?: string;
  intentAnalysisTier?: string;
  subtypeConfidence?: string;
  id?: string;
  reason?: string;
  executionSummary?: string;
  policyDecisionDetails?: PolicyRule["decisionDetails"];
}

const RESOLUTION_OPTIONS = [
  { label: "Approve once", value: "approve_once" },
  { label: "Approve for session", value: "approve_session" },
  { label: "Deny", value: "deny" },
];
const PER_PAGE_OPTIONS = [10, 20, 50] as const;

type SortKey = "timestamp" | "server" | "tool" | "risk";
type SortDir = "asc" | "desc";

function SortChevron({ active, dir }: { active: boolean; dir: SortDir }) {
  const cls = `h-3 w-3 shrink-0 transition-colors ${
    active
      ? "text-neutral-700 dark:text-neutral-200"
      : "text-neutral-500 dark:text-neutral-400"
  }`;

  return (
    <ChevronDown
      className={`${cls} ${active && dir === "asc" ? "rotate-180" : ""}`}
      strokeWidth={1}
    />
  );
}

const thBase =
  "px-4 pb-3 pt-3 text-left whitespace-nowrap tracking-wide select-none";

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

function TruncatedCellText({ value }: { value: string }) {
  return (
    <span className="block w-full truncate whitespace-nowrap" title={value}>
      {value}
    </span>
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

function getRowKey(row: ConsentRow, index: number) {
  return (
    row.id ?? `${row.timestampValue ?? row.timestamp}-${row.tool}-${index}`
  );
}

interface ConsentTableProps {
  rows: ConsentRow[];
  onRowClick?: (row: ConsentRow) => void;
  onResolved?: (resolvedIds: string[]) => void | Promise<void>;
}

export default function ConsentTable({
  rows,
  onRowClick,
  onResolved,
}: ConsentTableProps) {
  const { formatTime } = useTimeFormat();
  const [sortBy, setSortBy] = useState<SortKey>("timestamp");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState<(typeof PER_PAGE_OPTIONS)[number]>(10);
  const rowKeys = useMemo(
    () => rows.map((row, index) => getRowKey(row, index)),
    [rows],
  );
  const [checked, setChecked] = useState<Set<string>>(() => new Set(rowKeys));
  const [resolution, setResolution] = useState(RESOLUTION_OPTIONS[0].value);
  const [submitting, setSubmitting] = useState(false);
  const selectAllRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const previousRowKeysRef = useRef<string[]>(rowKeys);

  useEffect(() => {
    setPage(1);
  }, [rows]);

  const sortedRows = useMemo(() => {
    const rankedRisk = (risk: RiskLevel) => {
      if (risk === "critical") return 4;
      if (risk === "high") return 3;
      if (risk === "medium") return 2;
      return 1;
    };

    return rows
      .map((row, index) => ({ row, rowKey: rowKeys[index] }))
      .sort((a, b) => {
        let comparison = 0;
        switch (sortBy) {
          case "timestamp":
            comparison =
              parseDashboardTimestamp(
                a.row.timestampValue ?? a.row.timestamp,
              ).getTime() -
              parseDashboardTimestamp(
                b.row.timestampValue ?? b.row.timestamp,
              ).getTime();
            break;
          case "server":
            comparison = (a.row.server ?? "").localeCompare(
              b.row.server ?? "",
              undefined,
              { sensitivity: "base" },
            );
            break;
          case "tool":
            comparison = a.row.tool.localeCompare(b.row.tool, undefined, {
              sensitivity: "base",
            });
            break;
          case "risk":
            comparison = rankedRisk(a.row.risk) - rankedRisk(b.row.risk);
            break;
        }
        return sortDir === "asc" ? comparison : -comparison;
      });
  }, [rowKeys, rows, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / perPage));
  const clampedPage = Math.min(page, totalPages);
  const displayRows = useMemo(() => {
    const start = (clampedPage - 1) * perPage;
    return sortedRows.slice(start, start + perPage);
  }, [clampedPage, perPage, sortedRows]);
  const startIdx =
    sortedRows.length === 0 ? 0 : (clampedPage - 1) * perPage + 1;
  const endIdx = Math.min(clampedPage * perPage, sortedRows.length);

  const allChecked = checked.size === rows.length;
  const someChecked = checked.size > 0 && checked.size < rows.length;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someChecked;
    }
  }, [someChecked]);

  useEffect(() => {
    const previousRowKeys = previousRowKeysRef.current;
    const nextRowKeySet = new Set(rowKeys);

    setChecked((prev) => {
      if (previousRowKeys.length === 0) {
        return new Set(rowKeys);
      }

      const next = new Set([...prev].filter((key) => nextRowKeySet.has(key)));
      const hadAllPreviouslySelected = previousRowKeys.every((key) =>
        prev.has(key),
      );

      if (hadAllPreviouslySelected) {
        return new Set(rowKeys);
      }

      return next;
    });

    previousRowKeysRef.current = rowKeys;
  }, [rowKeys]);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;

    const handleScroll = () => {
      setCanScrollRight(
        node.scrollLeft + node.clientWidth < node.scrollWidth - 1,
      );
    };

    handleScroll();
    const ro = new ResizeObserver(handleScroll);
    ro.observe(node);
    node.addEventListener("scroll", handleScroll);

    return () => {
      ro.disconnect();
      node.removeEventListener("scroll", handleScroll);
    };
  }, []);

  if (rows.length === 0) {
    return (
      <div className="rounded-[4px] border border-neutral-200 dark:border-neutral-800 bg-[linear-gradient(180deg,rgba(255,255,255,0.92),rgba(248,249,247,0.92))] dark:bg-[linear-gradient(180deg,rgba(23,23,23,0.92),rgba(20,24,21,0.92))] px-8 py-10">
        <div className="mx-auto flex max-w-md flex-col items-center text-center">
          <Umbrella
            className="h-28 w-28 text-neutral-300 dark:text-neutral-700"
            strokeWidth={1}
            aria-hidden="true"
          />
          <Typography variant="h3" weight="medium" className="mt-2">
            No pending approvals
          </Typography>
          <Typography
            variant="muted"
            className="mt-2 max-w-sm leading-relaxed text-neutral-500 dark:text-neutral-400"
          >
            Nothing is waiting for your review right now. If an agent attempts
            something outside your policy, it will show up here.
          </Typography>
        </div>
      </div>
    );
  }

  const toggleAll = () => {
    setChecked(allChecked ? new Set() : new Set(rowKeys));
  };

  const toggleRow = (key: string) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleSave = async () => {
    if (submitting || checked.size === 0) return;

    const selectedRows = rows.filter(
      (row, index) => checked.has(rowKeys[index]) && row.id,
    );
    const selectedIds = selectedRows
      .map((row) => row.id)
      .filter((value): value is string => Boolean(value));

    if (selectedIds.length === 0) return;

    setSubmitting(true);
    try {
      await Promise.all(
        selectedIds.map((id) => {
          if (resolution === "deny") {
            return api.post(`/consent/${id}/deny`);
          }

          return api.post(`/consent/${id}/approve`, {
            scope: resolution === "approve_session" ? "session" : "once",
          });
        }),
      );

      setChecked(new Set());
      await onResolved?.(selectedIds);
    } finally {
      setSubmitting(false);
    }
  };

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortDir((current) => (current === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(key);
      setSortDir(key === "timestamp" ? "desc" : "asc");
    }
    setPage(1);
  };

  return (
    <div>
      <div className="relative">
        {canScrollRight && (
          <div className="pointer-events-none absolute inset-y-0 right-0 z-20 w-20 bg-gradient-to-r from-transparent via-neutral-50/70 to-neutral-50 dark:via-neutral-950/70 dark:to-neutral-950" />
        )}
        <div ref={scrollRef} className="overflow-x-auto scrollbar-thin">
          <table className="w-full min-w-[540px] border-collapse table-fixed">
            <colgroup>
              <col className="w-12" />
              <col className="w-[30%]" />
              <col className="w-[18%]" />
              <col className="w-[34%]" />
              <col className="w-[18%]" />
            </colgroup>
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800">
                <th className="w-12 px-4 pb-3 pt-3 text-left align-middle">
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    checked={allChecked}
                    onChange={toggleAll}
                    className="h-3.5 w-3.5 rounded-sm border-neutral-300 dark:border-neutral-600 accent-neutral-900 dark:accent-neutral-100 cursor-pointer"
                  />
                </th>
                <Typography
                  variant="small"
                  uppercase
                  as="th"
                  onClick={() => toggleSort("timestamp")}
                  className={`${thBase} cursor-pointer hover:text-neutral-700 dark:hover:text-neutral-300`}
                >
                  <HeaderLabel
                    label="Timestamp"
                    chevron={
                      <SortChevron
                        active={sortBy === "timestamp"}
                        dir={sortDir}
                      />
                    }
                  />
                </Typography>
                <Typography
                  variant="small"
                  uppercase
                  as="th"
                  onClick={() => toggleSort("server")}
                  className={`${thBase} cursor-pointer hover:text-neutral-700 dark:hover:text-neutral-300`}
                >
                  <HeaderLabel
                    label="Server"
                    chevron={
                      <SortChevron active={sortBy === "server"} dir={sortDir} />
                    }
                  />
                </Typography>
                <Typography
                  variant="small"
                  uppercase
                  as="th"
                  onClick={() => toggleSort("tool")}
                  className={`${thBase} cursor-pointer hover:text-neutral-700 dark:hover:text-neutral-300`}
                >
                  <HeaderLabel
                    label="Tool"
                    chevron={
                      <SortChevron active={sortBy === "tool"} dir={sortDir} />
                    }
                  />
                </Typography>
                <Typography
                  variant="small"
                  uppercase
                  as="th"
                  onClick={() => toggleSort("risk")}
                  className={`${thBase} text-right cursor-pointer hover:text-neutral-700 dark:hover:text-neutral-300`}
                >
                  <HeaderLabel
                    label="Risk"
                    chevron={
                      <SortChevron active={sortBy === "risk"} dir={sortDir} />
                    }
                  />
                </Typography>
              </tr>
            </thead>
            <tbody>
              {displayRows.map(({ row, rowKey }, i) => (
                <tr
                  key={rowKey}
                  onClick={() => onRowClick?.(row)}
                  className={`hover:bg-neutral-50 dark:hover:bg-neutral-900/40 transition-colors cursor-pointer${i < displayRows.length - 1 ? " border-b border-neutral-100 dark:border-neutral-800/60" : ""}`}
                >
                  <td className="px-4 py-3 align-middle">
                    <input
                      type="checkbox"
                      checked={checked.has(rowKey)}
                      onChange={() => toggleRow(rowKey)}
                      onClick={(e) => e.stopPropagation()}
                      className="h-3.5 w-3.5 rounded-sm border-neutral-300 dark:border-neutral-600 accent-neutral-900 dark:accent-neutral-100 cursor-pointer"
                    />
                  </td>
                  <td className="px-4 py-3 align-middle text-sm text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                    <div className="flex min-h-[40px] min-w-0 items-center">
                      <TruncatedCellText
                        value={formatTimestamp(
                          row.timestamp,
                          row.timestampValue,
                          formatTime,
                        )}
                      />
                    </div>
                  </td>
                  <td className="px-4 py-3 align-middle text-sm text-neutral-600 dark:text-neutral-400 whitespace-nowrap">
                    <div className="flex min-h-[40px] min-w-0 items-center">
                      <TruncatedCellText
                        value={row.server ? formatServerName(row.server) : "—"}
                      />
                    </div>
                  </td>
                  <td className="px-4 py-3 align-middle font-mono text-[13px] text-neutral-900 dark:text-neutral-100">
                    <div className="flex min-h-[40px] min-w-0 items-center">
                      <TruncatedCellText value={row.tool} />
                    </div>
                  </td>
                  <td className="px-4 py-3 align-middle whitespace-nowrap">
                    <div className="flex min-h-[40px] items-center justify-end">
                      <RiskBadge risk={row.risk} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Divider />

      <div className="mt-3 pl-4 pr-4">
        <div className="text-xs text-neutral-400 dark:text-neutral-600">
          <div className="flex w-full flex-col gap-y-2 md:hidden">
            <div className="flex w-full items-center justify-between gap-x-3">
              <div className="flex items-center gap-1 whitespace-nowrap">
                <span>Show</span>
                {PER_PAGE_OPTIONS.map((value) => (
                  <button
                    key={value}
                    onClick={() => {
                      setPerPage(value);
                      setPage(1);
                    }}
                    className={`px-1 py-0.5 rounded transition-colors ${
                      perPage === value
                        ? "font-medium text-neutral-900 dark:text-neutral-100"
                        : "hover:text-neutral-600 dark:hover:text-neutral-300"
                    }`}
                  >
                    {value}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-end gap-3 whitespace-nowrap">
                {sortedRows.length > 0 && (
                  <span className="whitespace-nowrap">
                    {startIdx}–{endIdx} of {sortedRows.length} results
                  </span>
                )}
                <div className="flex items-center gap-0.5 whitespace-nowrap">
                  <button
                    disabled={clampedPage <= 1}
                    onClick={() =>
                      setPage((current) => Math.max(1, current - 1))
                    }
                    className="rounded p-0.5 text-neutral-400 transition-colors hover:text-neutral-700 disabled:cursor-not-allowed disabled:opacity-30 dark:hover:text-neutral-300"
                  >
                    <ChevronDown
                      className="h-3.5 w-3.5 rotate-90"
                      strokeWidth={1}
                    />
                  </button>
                  <span>
                    Page {clampedPage} of {totalPages}
                  </span>
                  <button
                    disabled={clampedPage >= totalPages}
                    onClick={() =>
                      setPage((current) => Math.min(totalPages, current + 1))
                    }
                    className="rounded p-0.5 text-neutral-400 transition-colors hover:text-neutral-700 disabled:cursor-not-allowed disabled:opacity-30 dark:hover:text-neutral-300"
                  >
                    <ChevronDown
                      className="h-3.5 w-3.5 -rotate-90"
                      strokeWidth={1}
                    />
                  </button>
                </div>
              </div>
            </div>
            <div className="flex w-full justify-end">
              <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                <DropdownMenu
                  value={resolution}
                  options={RESOLUTION_OPTIONS}
                  size="sm"
                  triggerClassName="px-2 py-1"
                  onChange={(value) => {
                    if (value) setResolution(value);
                  }}
                />
                <Button
                  variant="primary"
                  size="sm"
                  className="px-2.5 py-1 text-xs"
                  disabled={checked.size === 0 || submitting}
                  onClick={() => void handleSave()}
                >
                  Apply
                </Button>
              </div>
            </div>
          </div>
          <div className="hidden w-full items-center justify-between gap-x-3 md:flex md:flex-nowrap">
            <div className="flex items-center gap-1 whitespace-nowrap">
              <span>Show</span>
              {PER_PAGE_OPTIONS.map((value) => (
                <button
                  key={value}
                  onClick={() => {
                    setPerPage(value);
                    setPage(1);
                  }}
                  className={`px-1 py-0.5 rounded transition-colors ${
                    perPage === value
                      ? "font-medium text-neutral-900 dark:text-neutral-100"
                      : "hover:text-neutral-600 dark:hover:text-neutral-300"
                  }`}
                >
                  {value}
                </button>
              ))}
            </div>
            <div className="ml-auto flex items-center justify-end gap-3 whitespace-nowrap">
              {sortedRows.length > 0 && (
                <span className="whitespace-nowrap">
                  {startIdx}–{endIdx} of {sortedRows.length} results
                </span>
              )}
              <div className="flex items-center gap-2 whitespace-nowrap">
                <button
                  disabled={clampedPage <= 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  className="rounded p-0.5 text-neutral-400 transition-colors hover:text-neutral-700 disabled:cursor-not-allowed disabled:opacity-30 dark:hover:text-neutral-300"
                >
                  <ChevronDown
                    className="h-3.5 w-3.5 rotate-90"
                    strokeWidth={1}
                  />
                </button>
                <span>
                  Page {clampedPage} of {totalPages}
                </span>
                <button
                  disabled={clampedPage >= totalPages}
                  onClick={() =>
                    setPage((current) => Math.min(totalPages, current + 1))
                  }
                  className="rounded p-0.5 text-neutral-400 transition-colors hover:text-neutral-700 disabled:cursor-not-allowed disabled:opacity-30 dark:hover:text-neutral-300"
                >
                  <ChevronDown
                    className="h-3.5 w-3.5 -rotate-90"
                    strokeWidth={1}
                  />
                </button>
              </div>
              <DropdownMenu
                value={resolution}
                options={RESOLUTION_OPTIONS}
                size="sm"
                triggerClassName="px-2 py-1"
                onChange={(value) => {
                  if (value) setResolution(value);
                }}
              />
              <Button
                variant="primary"
                size="sm"
                className="px-2.5 py-1 text-xs"
                disabled={checked.size === 0 || submitting}
                onClick={() => void handleSave()}
              >
                Apply
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
