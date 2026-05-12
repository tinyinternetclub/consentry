import { useMemo, useState } from "react";
import {
  Ban,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Clock3,
  Server,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import SidePanel from "../../components/ui/SidePanel";
import Badge from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import InfoTooltip from "../../components/ui/InfoTooltip";
import { Typography } from "../../components/ui/Typography";
import { useTimeFormat } from "../../context/TimeFormatContext";
import { parseDashboardTimestamp } from "../../lib/utils";
import type { RiskLevel } from "../../types";
import type { ConsentRow, PolicyRule } from "./ConsentTable";
import { api } from "../../lib/api";

interface Props {
  row: ConsentRow | null;
  onClose: () => void;
  kind?: "consent" | "event";
}

type IntentVisualState = "full" | "partial" | "none" | "unknown";

const STATUS_MAP: Record<string, string> = {
  pending: "pending",
  approved: "allow_once",
  denied: "deny",
};

const categoryPhrases: Record<string, string> = {
  filesystem_path: "file system access",
  network_target: "network communication",
  shell_command: "command execution",
  persistence_schedule: "scheduled task creation",
  unknown: "unclassified activity",
  none: "no risk",
};

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function formatLabel(s: string) {
  return s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function humanizeTimestamp(value?: string) {
  if (!value) return "—";
  const parsed = parseDashboardTimestamp(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed;
}

function normalizeIntentMatch(match?: string | null): IntentVisualState {
  switch ((match ?? "").toLowerCase()) {
    case "match":
    case "plausible":
      return "full";
    case "partial":
    case "suspicious":
      return "partial";
    case "mismatch":
    case "contradictory":
      return "none";
    default:
      return "unknown";
  }
}

function intentBadgeLabel(state: IntentVisualState) {
  switch (state) {
    case "full":
      return "Full match";
    case "partial":
      return "Partial match";
    case "none":
      return "No match";
    default:
      return "Unknown";
  }
}

function intentReasonLabel(state: IntentVisualState) {
  switch (state) {
    case "full":
      return "The agent's stated intent matches the detected risk.";
    case "partial":
      return "The agent's stated intent partially matches the detected risks.";
    case "none":
      return "The agent's stated intent does not match the detected risks.";
    default:
      return "Consentry could not verify whether the stated intent matches the detected risks.";
  }
}

function formatIntentType(value?: string) {
  if (!value) return "unknown";
  return value.replace(/_/g, " ").toLowerCase();
}

function formatRiskType(value: string) {
  return value.replace(/_/g, " ").toLowerCase();
}

function joinWithAnd(values: string[]) {
  if (values.length === 0) return "";
  if (values.length === 1) return values[0];
  if (values.length === 2) return `${values[0]} and ${values[1]}`;
  return `${values.slice(0, -1).join(", ")}, and ${values[values.length - 1]}`;
}

function analysisSourceLabel(value?: string) {
  if (value === "keyword") return "Keyword analysis";
  if (value === "api") return "AI assessment";
  return null;
}

function deriveSourceLabel(row: ConsentRow) {
  const explicitSource = row.serverSource?.toLowerCase();
  if (explicitSource === "registry") return "Remote";
  if (explicitSource === "manual" || explicitSource === "auto-detected")
    return "Local";

  const tool = row.tool.toLowerCase();
  if (
    row.riskCategory === "filesystem_path" ||
    row.riskCategory === "shell_command" ||
    tool.startsWith("read_") ||
    tool.startsWith("write_") ||
    tool.startsWith("edit_") ||
    tool.startsWith("list_")
  ) {
    return "Local";
  }

  return "Remote";
}

function parseExecutionSummary(raw?: string) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function findPreferredArgValue(details: Record<string, unknown> | null) {
  if (!details) return null;
  const preferredKeys = [
    "path",
    "file",
    "filepath",
    "url",
    "uri",
    "target",
    "repo",
    "repository",
    "branch",
    "query",
    "id",
    "name",
  ];

  for (const key of preferredKeys) {
    const value = details[key];
    if (typeof value === "string" && value.trim())
      return { key, value: value.trim() };
  }

  for (const [key, value] of Object.entries(details)) {
    if (typeof value === "string" && value.trim())
      return { key, value: value.trim() };
  }

  return null;
}

function findTargetValue(details: Record<string, unknown> | null) {
  if (!details) return null;
  const preferredKeys = [
    "path",
    "paths",
    "file",
    "filepath",
    "url",
    "uri",
    "target",
    "targets",
    "repo",
    "repository",
    "branch",
    "query",
    "id",
    "name",
  ];

  for (const key of preferredKeys) {
    const value = details[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (Array.isArray(value)) {
      const joined = value
        .filter(
          (entry): entry is string =>
            typeof entry === "string" && entry.trim().length > 0,
        )
        .join(", ");
      if (joined) return joined;
    }
  }

  return null;
}

function baseRiskDescription(
  riskCategory?: string,
  riskSubtype?: string,
  subtypeConfidence?: string,
) {
  if (riskCategory === "filesystem_path") {
    if (riskSubtype === "write" && subtypeConfidence === "high")
      return "This action will modify files on your computer. This could create new files or change existing ones.";
    if (riskSubtype === "write" && subtypeConfidence === "medium")
      return "This action may modify files on your computer. This could create new files or change existing ones.";
    if (riskSubtype === "delete" && subtypeConfidence === "high")
      return "This action will delete a file from your computer. This cannot be undone.";
    if (riskSubtype === "delete" && subtypeConfidence === "medium")
      return "This action may delete files from your computer. Deleted files may not be recoverable.";
    return "This action will access files on your computer. It may expose file names and folder structure within that path.";
  }
  if (riskCategory === "shell_command")
    return "This action will run a command on your computer. Shell commands can read, modify, or delete files.";
  if (riskCategory === "network_target") {
    if (riskSubtype === "network_send" && subtypeConfidence === "high")
      return "This action will send data to an external server or website.";
    if (riskSubtype === "network_send" && subtypeConfidence === "medium")
      return "This action may send data to an external server or website.";
    if (
      riskSubtype === "read" &&
      (subtypeConfidence === "high" || subtypeConfidence === "medium")
    )
      return "This action will fetch data from an external server or website. It is not expected to send your data externally.";
    return "This action will connect to an external server or website. It may send or receive data over the network.";
  }
  if (riskCategory === "persistence_schedule")
    return "This action will create a scheduled task that runs automatically, even when you are not actively using the application.";
  if (!riskCategory || riskCategory === "unknown")
    return "The risk profile of this action could not be determined.";
  const phrase =
    categoryPhrases[riskCategory] ?? riskCategory.replace(/_/g, " ");
  return `This action involves ${phrase}.`;
}

function riskLevelSentence(level?: string) {
  if (level === "high") return "It is blocked by your policy.";
  if (level === "medium") return "It requires your approval to proceed.";
  if (level === "low") return "It was allowed automatically.";
  return "";
}

function DeclaredIntentIcon({ state }: { state: IntentVisualState }) {
  const fillClass =
    state === "full"
      ? "bg-neutral-950 dark:bg-neutral-100"
      : state === "partial"
        ? "bg-[linear-gradient(90deg,#171717_50%,transparent_50%)] dark:bg-[linear-gradient(90deg,#f5f5f5_50%,transparent_50%)]"
        : "";

  return (
    <span className="relative inline-flex h-4 w-4 items-center justify-center">
      <span className="absolute inset-0 rounded-full border border-neutral-950 dark:border-neutral-100" />
      {state !== "none" && state !== "unknown" ? (
        <span className={`h-[9px] w-[9px] rounded-full ${fillClass}`} />
      ) : null}
    </span>
  );
}

function ToolCallChip({ children }: { children: string }) {
  return (
    <span className="inline-flex items-center rounded-md bg-neutral-100 px-1 py-0.5 font-mono text-[12px] font-medium leading-5 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-100">
      {children}
    </span>
  );
}

function AnalysisRow({
  icon: Icon,
  title,
  badge,
  children,
  titleIcon,
}: {
  icon: React.ElementType;
  title: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
  titleIcon?: React.ReactNode;
}) {
  return (
    <div className="flex gap-4 border-b border-neutral-300 py-6 last:border-b-0 dark:border-neutral-800">
      <div className="flex-shrink-0">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-neutral-100 dark:bg-neutral-900">
          <Icon
            className="h-5 w-5 text-neutral-800 dark:text-neutral-100"
            strokeWidth={1.6}
          />
        </div>
      </div>
      <div className="min-w-0 flex-1 pt-1">
        <div className="mb-2 flex items-start justify-between gap-4">
          <div className="flex items-center gap-1.5">
            <h3 className="pt-2.5 text-[16px] font-medium leading-tight tracking-wider text-neutral-800 dark:text-neutral-100">
              {title}
            </h3>
            {titleIcon}
          </div>
          <div className="pt-2.5">{badge}</div>
        </div>
        <div className="text-[14px] leading-[1.6] text-neutral-600 dark:text-neutral-300">
          {children}
        </div>
      </div>
    </div>
  );
}

function DetailGrid({ fields }: { fields: [string, string][] }) {
  return (
    <div className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
      {fields.map(([label, value]) => (
        <div key={label} className="contents">
          <span className="text-[13px] text-neutral-400 dark:text-neutral-500">
            {label}:
          </span>
          <span className="break-all text-[13px] text-neutral-700 dark:text-neutral-300">
            {value}
          </span>
        </div>
      ))}
    </div>
  );
}

function RuleList({ rules }: { rules: PolicyRule[] }) {
  return (
    <div className="space-y-3">
      {rules.map((rule, index) => (
        <div
          key={`${rule.rule}-${index}`}
          className="flex items-start justify-between gap-4"
        >
          <Typography
            variant="muted"
            size="sm"
            className="leading-relaxed flex-1"
          >
            {rule.reason}
          </Typography>
          <Badge
            variant="risk"
            level={rule.riskLevel as RiskLevel}
            className="mt-0.5 flex-shrink-0"
          >
            {cap(rule.riskLevel)}
          </Badge>
        </div>
      ))}
    </div>
  );
}

export default function ConsentDetailPanel({
  row,
  onClose,
  kind = "consent",
}: Props) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [submitting, setSubmitting] = useState<
    "approve_once" | "approve_session" | "deny" | null
  >(null);

  const executionSummary = useMemo(
    () => parseExecutionSummary(row?.executionSummary),
    [row?.executionSummary],
  );
  const primaryArg = useMemo(
    () => findPreferredArgValue(executionSummary),
    [executionSummary],
  );
  const { formatTime } = useTimeFormat();

  if (!row) return null;

  const status = (row.status ?? "pending").toLowerCase();
  const isPending = status === "pending";
  const intentState = normalizeIntentMatch(row.intentMatch);
  const connector = row.connector ?? row.server ?? "—";
  const sourceLabel = deriveSourceLabel(row);
  const targetValue = findTargetValue(executionSummary) ?? primaryArg?.value ?? null;
  const summaryTarget = targetValue ?? "this request";
  const detailTarget = targetValue ?? "—";
  const categoryValue = row.riskCategory ? formatLabel(row.riskCategory) : "—";
  const declaredAction = formatIntentType(row.declaredIntentTypes?.[0]);
  const normalizedRiskTypes = (
    row.riskCategories?.length
      ? row.riskCategories
      : row.riskCategory
        ? [row.riskCategory]
        : []
  ).map(formatRiskType);
  const riskPhrase =
    normalizedRiskTypes.length > 0
      ? joinWithAnd(normalizedRiskTypes)
      : "unknown";
  const riskLabel =
    normalizedRiskTypes.length === 1 ? "Risk detected" : "Risks detected";

  const detailFields: [string, string][] = [
    ["Id", row.id],
    ["Category", row.riskCategory ? formatLabel(row.riskCategory) : undefined],
    ["Severity", row.risk ? cap(row.risk) : undefined],
    ["Connector", connector !== "—" ? connector : undefined],
    ["Source", sourceLabel],
    ["Reason", row.reason],
  ].filter((field): field is [string, string] => !!field[1]);

  function formatStatusTimestamp(value?: string) {
    if (!value) return "—";
    const parsed = humanizeTimestamp(value);
    if (!(parsed instanceof Date) || Number.isNaN(parsed.getTime())) return value;
    return `${parsed.toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    })} at ${formatTime(parsed)}`;
  }

  const statusCopy = (() => {
    if (kind === "event") {
      return `This event was recorded on ${formatStatusTimestamp(
        row.timestampValue ?? row.timestamp,
      )}.`;
    }
    if (isPending) {
      return `This tool call was automatically triggered on ${formatStatusTimestamp(
        row.timestampValue ?? row.timestamp,
      )}.`;
    }
    return `This consent request was resolved on ${formatStatusTimestamp(
      row.resolvedAt ?? row.timestampValue ?? row.timestamp,
    )}.`;
  })();

  const handleResolve = async (
    action: "approve_once" | "approve_session" | "deny",
  ) => {
    if (!row.id || submitting) return;
    setSubmitting(action);
    try {
      if (action === "deny") {
        await api.post(`/consent/${row.id}/deny`);
      } else {
        await api.post(`/consent/${row.id}/approve`, {
          scope: action === "approve_session" ? "session" : "once",
        });
      }
      onClose();
    } finally {
      setSubmitting(null);
    }
  };

  const footer = isPending ? (
    <div className="flex flex-col gap-[15px] px-6 py-5">
      <Button
        variant="danger"
        icon={Ban}
        iconPosition="left"
        onClick={() => void handleResolve("deny")}
        disabled={submitting !== null}
        className="rounded-[4px] border-[#B75D55] px-4 py-2 text-[#B75D55] hover:border-[#B75D55] hover:bg-[#B75D55]/5 hover:text-[#B75D55]"
      >
        Deny
      </Button>
      <Button
        variant="outline"
        fullWidth
        icon={CheckCheck}
        iconPosition="left"
        onClick={() => void handleResolve("approve_session")}
        disabled={submitting !== null}
        className="rounded-[4px] border-[#3E5040] px-4 py-2 text-[#3E5040] hover:border-[#3E5040] hover:bg-[#3E5040]/5 hover:text-[#3E5040]"
      >
        Approve for session
      </Button>
      <Button
        variant="primary"
        icon={Check}
        iconPosition="left"
        onClick={() => void handleResolve("approve_once")}
        disabled={submitting !== null}
        className="rounded-[4px] bg-[#217A36] px-4 py-2 text-white hover:bg-[#217A36]/90 dark:bg-[#217A36] dark:text-white"
      >
        Approve
      </Button>
    </div>
  ) : null;

  return (
    <SidePanel open={!!row} onClose={onClose} title={row.tool} footer={footer}>
      <section>
        <Typography variant="small" uppercase className="mb-4">
          Summary
        </Typography>
        <div className="rounded-[5px] border border-dashed border-neutral-400 p-4 dark:border-neutral-700">
            <div className="flex gap-4">
              <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-neutral-100 dark:bg-neutral-900">
                <Server
                  className="h-5 w-5 text-neutral-800 dark:text-neutral-100"
                  strokeWidth={1.5}
                />
              </div>
              <div className="min-w-0 flex-1 pt-1">
                <p className="text-[14px] leading-[1.6] text-neutral-700 dark:text-neutral-200">
                  {row.agent ?? "An agent"} requested the{" "}
                  <ToolCallChip>{row.tool}</ToolCallChip> call from{" "}
                  <ToolCallChip>{connector}</ToolCallChip> for{" "}
                  &ldquo;{summaryTarget}&rdquo;.
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-dashed border-neutral-300 pt-4 dark:border-neutral-800">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-neutral-400">
                  Agent name
                </p>
                <p className="mt-1 text-[14px] text-neutral-800 dark:text-neutral-100">
                  {row.agent ?? "—"}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-neutral-400">
                  Category
                </p>
                <p className="mt-1 text-[14px] text-neutral-800 dark:text-neutral-100">
                  {categoryValue}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-neutral-400">
                  Connector
                </p>
                <p className="mt-1 text-[14px] text-neutral-800 dark:text-neutral-100">
                  {connector}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-neutral-400">
                  Remote or local source
                </p>
                <p className="mt-1 text-[14px] text-neutral-800 dark:text-neutral-100">
                  {sourceLabel}
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-[11px] uppercase tracking-wider text-neutral-400">
                  Target
                </p>
                <p className="mt-1 break-words text-[14px] text-neutral-800 dark:text-neutral-100">
                  {detailTarget}
                </p>
              </div>
            </div>
          </div>
      </section>

      <section className="mt-12">
        <Typography variant="small" uppercase className="-mb-2">
          Consentry Analysis
        </Typography>

        <div className="flex flex-col">
            <AnalysisRow
              icon={Clock3}
              title="Status"
              badge={
                <Badge
                  variant="status"
                  status={STATUS_MAP[(row.resolution ?? status).toLowerCase()] ?? (row.resolution ?? status)}
                >
                  {formatLabel(row.resolution ?? status)}
                </Badge>
              }
            >
              {statusCopy}
            </AnalysisRow>

            <AnalysisRow
              icon={ShieldAlert}
              title="Risk"
              badge={
                <Badge variant="risk" level={row.risk as RiskLevel}>
                  {cap(row.risk)}
                </Badge>
              }
            >
              {baseRiskDescription(
                row.riskCategory,
                row.riskSubtype,
                row.subtypeConfidence,
              )}
              {riskLevelSentence(row.risk)
                ? ` ${riskLevelSentence(row.risk)}`
                : ""}
              {(row.policyRulesCount ?? 0) > 0 ? (
                <div className="mt-4 rounded-lg border border-neutral-200/80 bg-neutral-50/70 p-3 dark:border-neutral-800 dark:bg-neutral-900/40">
                  <p className="mb-3 text-[12px] font-medium uppercase tracking-wider text-neutral-500">
                    Why this needs review
                  </p>
                  <RuleList rules={row.policyRules ?? []} />
                </div>
              ) : null}
            </AnalysisRow>

            <AnalysisRow
              icon={Sparkles}
              title="Intent match"
              badge={
                <Badge variant="neutral">{intentBadgeLabel(intentState)}</Badge>
              }
              titleIcon={
                <span className="mt-2.5">
                  <InfoTooltip text="Weighs the agent’s stated intent against the tool’s known behavior to catch misleading requests." />
                </span>
              }
            >
              <div className="space-y-6">
                <div>
                  {row.intentMatchReason || intentState !== "unknown" ? (
                    <div className="grid grid-cols-[16px_1fr] items-start gap-x-3">
                      <div className="pt-1">
                        <DeclaredIntentIcon state={intentState} />
                      </div>
                      <div className="min-w-0 space-y-2 pt-1 text-neutral-600 dark:text-neutral-300">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="font-normal text-neutral-800 dark:text-neutral-100">
                            Intent detected:
                          </span>
                          <ToolCallChip>{declaredAction}</ToolCallChip>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="font-normal text-neutral-800 dark:text-neutral-100">
                            {riskLabel}:
                          </span>
                          <ToolCallChip>{riskPhrase}</ToolCallChip>
                        </div>
                        <p className="leading-relaxed">
                          <span className="font-normal text-neutral-800 dark:text-neutral-100">
                            Result:
                          </span>{" "}
                          {intentReasonLabel(intentState)}
                        </p>
                      </div>
                    </div>
                  ) : null}
                  {analysisSourceLabel(row.intentAnalysisTier) ? (
                    <div className="mt-3 grid grid-cols-[16px_1fr] items-start gap-x-3">
                      <div />
                      <p className="text-[13px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                        Analysis source:{" "}
                        {analysisSourceLabel(
                          row.intentAnalysisTier,
                        )?.toLocaleLowerCase()}
                      </p>
                    </div>
                  ) : null}
              </div>
            </div>
          </AnalysisRow>
        </div>
      </section>

      {detailFields.length > 0 ? (
        <section className="mb-4 mt-6 border-t border-neutral-200 pt-2 dark:border-neutral-800">
          <button
            onClick={() => setDetailsOpen((open) => !open)}
            className="group flex w-full items-center justify-between py-2"
          >
            <Typography variant="small" uppercase>
              Full request details
            </Typography>
            {detailsOpen ? (
              <ChevronUp
                className="h-4 w-4 text-gray-400 transition-transform"
                strokeWidth={1.5}
              />
            ) : (
              <ChevronDown
                className="h-4 w-4 text-gray-400 transition-transform"
                strokeWidth={1.5}
              />
            )}
          </button>
          {detailsOpen ? (
            <div className="pt-3">
              <DetailGrid fields={detailFields} />
            </div>
          ) : null}
        </section>
      ) : null}
    </SidePanel>
  );
}
