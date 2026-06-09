import { useMemo, useState } from "react";
import {
  Ban,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Clock3,
  FileText,
  Server,
  ShieldAlert,
} from "lucide-react";
import SidePanel from "../../components/ui/SidePanel";
import Badge from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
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
  open?: boolean;
}

const STATUS_MAP: Record<string, string> = {
  pending: "pending",
  approved: "allow_once",
  denied: "deny",
};

const STATUS_LABEL_MAP: Record<string, string> = {
  allow: "Allowed",
  allowed: "Allowed",
  allow_once: "Approved",
  allow_session: "Approved for session",
  deny: "Denied",
  denied: "Denied",
  block: "Blocked",
  blocked: "Blocked",
  pending: "Pending",
  expired: "Expired",
  approved: "Approved",
};

function normalizeDecisionLabel(params: {
  kind: "consent" | "event";
  status?: string;
  resolution?: string;
}) {
  const status = (params.status ?? "").toLowerCase();
  const resolution = (params.resolution ?? "").toLowerCase();

  if (params.kind === "event") {
    if (status === "allow" || status === "allowed") return "allowed";
    if (status === "block" || status === "blocked") return "blocked";
  }

  if (resolution === "allow_once" || resolution === "approved") {
    return "allow_once";
  }
  if (resolution === "allow_session" || resolution === "approved_session") {
    return "allow_session";
  }
  if (resolution === "deny" || resolution === "denied") return "deny";
  if (resolution === "block" || resolution === "blocked") return "blocked";
  if (resolution === "pending") return "pending";
  if (resolution === "expired") return "expired";

  if (status === "allow" || status === "allowed") return "allowed";
  if (status === "block" || status === "blocked") return "blocked";
  if (status === "allow_once" || status === "approved") return "allow_once";
  if (status === "allow_session" || status === "approved_session") {
    return "allow_session";
  }
  if (status === "deny" || status === "denied") return "deny";
  if (status === "pending") return "pending";
  if (status === "expired") return "expired";

  return resolution || status;
}

const categoryPhrases: Record<string, string> = {
  filesystem_path: "file system access",
  network_target: "network communication",
  shell_command: "command execution",
  persistence_schedule: "scheduled task creation",
  unknown: "unclassified activity",
  none: "minimal risk",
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

function formatIntentType(value?: string) {
  if (!value) return "unknown";
  return value.replace(/_/g, " ").toLowerCase();
}

function normalizePolicyText(value?: string | null) {
  if (!value) return "";
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

function formatToolDomain(value?: string) {
  if (!value) return "unknown";
  if (value === "filesystem") return "file system";
  return value.replace(/_/g, " ").toLowerCase();
}

function quoteTarget(value?: string | null) {
  if (!value) return null;
  return `"${value}"`;
}

function renderBreakableTarget(value: string) {
  const parts = value.split(/([/._\-])/g);
  return parts.map((part, index) => (
    <span key={`${part}-${index}`}>
      {part}
      {(part === "/" || part === "." || part === "_" || part === "-") ? <wbr /> : null}
    </span>
  ));
}

// Provenance is only surfaced for genuine classifications. "heuristic" is a
// placeholder label for tools that haven't been AI-classified yet (the old
// verb-prefix heuristic classifier was removed), so we don't advertise it —
// those rows just read as unclassified.
function classificationSourceLine(
  classifiedBy?: string,
  modelUsed?: string,
  hasDescription = true,
) {
  // When the tool exposed no description, the AI only had its name and
  // parameters to work from — don't claim a description it never saw.
  const aiInputs = hasDescription
    ? "the tool's name, description, and parameters"
    : "the tool's name and parameters";
  switch ((classifiedBy ?? "").toLowerCase()) {
    case "catalog":
      return "Classified from Consentry's verified catalog of known tools.";
    case "ai":
      return modelUsed
        ? `Classified by AI (${modelUsed}) from ${aiInputs}.`
        : `Classified by AI from ${aiInputs}.`;
    default:
      return null;
  }
}

function confidenceQualifier(classifiedBy?: string, confidence?: string) {
  const source = (classifiedBy ?? "").toLowerCase();
  const level = (confidence ?? "").toLowerCase();
  // Only qualify AI classifications; catalog is verified and heuristic isn't surfaced.
  if (source !== "ai") return null;
  if (level === "low")
    return "Confidence in this classification is low — treat the assessment as a best guess.";
  if (level === "medium")
    return "Confidence in this classification is moderate.";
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

  return "Not verified";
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
  toolDomain?: string,
  operationType?: string,
  targetType?: string,
  _targetScope?: string,
  riskSubtype?: string,
  subtypeConfidence?: string,
  intentType?: string,
  targetValue?: string | null,
) {
  if (
    toolDomain === "filesystem" &&
    operationType === "search" &&
    targetType === "query"
  ) {
    if (targetValue) {
      return `This action will search local content on your computer for "${targetValue}".`;
    }
    return "This action will search local content on your computer.";
  }

  if (!riskCategory || riskCategory === "unknown") {
    if (toolDomain === "filesystem") {
      if (
        (operationType === "read" || operationType === "search") &&
        targetType === "query"
      ) {
        if (targetValue) {
          return `This action will inspect local content on your computer using "${targetValue}" as the search term.`;
        }
        return "This action will inspect local content on your computer.";
      }
      if (operationType === "read") {
        return "This action will read local files on your computer.";
      }
      if (operationType === "write") {
        return "This action will modify local files on your computer.";
      }
    }
    if (toolDomain === "network") {
      return "This action appears to interact with a remote service, but the specific network target could not be classified.";
    }
    if (toolDomain === "shell") {
      return "This action appears to run a local command, but its full risk profile could not be classified.";
    }

    const actionLabel =
      riskSubtype && riskSubtype !== "unknown"
        ? formatIntentType(riskSubtype)
        : intentType
          ? formatIntentType(intentType)
          : null;
    if (actionLabel) {
      return `This action appears to perform a ${actionLabel} operation, but its full risk profile could not be classified.`;
    }
    return "The risk profile of this action could not be determined.";
  }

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
  const phrase =
    categoryPhrases[riskCategory] ?? riskCategory.replace(/_/g, " ");
  return riskCategory === "none"
    ? "Based on the available metadata, this action appears low risk."
    : `This action involves ${phrase}.`;
}

function riskLevelSentence(
  level?: string,
  riskCategory?: string,
  isHardBlock = false,
) {
  const isUnknownCategory = !riskCategory || riskCategory === "unknown";
  if (isHardBlock) {
    return isUnknownCategory
      ? "Because the risk could not be classified, the current policy blocks unclassified actions."
      : "Under the current policy, this action is blocked.";
  }
  if (level === "high" || level === "medium") {
    return isUnknownCategory
      ? "Because the risk could not be classified, the current policy requires approval for unclassified actions."
      : "Under the current policy, this action requires approval before it can proceed.";
  }
  if (level === "low") {
    return isUnknownCategory
      ? "Because the risk could not be classified, the current policy allows unclassified actions automatically."
      : "Under the current policy, this action is currently allowed automatically.";
  }
  return "";
}

function policyControlLabel(
  rule?: string,
  riskCategory?: string,
  toolDomain?: string,
) {
  if (!rule) {
    if (toolDomain === "network" || riskCategory === "network_target")
      return "Network access";
    if (toolDomain === "filesystem" || riskCategory === "filesystem_path")
      return "File access";
    if (toolDomain === "shell" || riskCategory === "shell_command")
      return "Shell access";
    if (toolDomain === "persistence" || riskCategory === "persistence_schedule")
      return "Scheduled tasks";
    return "Policy";
  }
  if (rule.startsWith("network_")) return "Network access";
  if (rule.startsWith("filesystem_")) return "File access";
  if (rule.startsWith("shell_")) return "Shell access";
  if (rule.startsWith("persistence_")) return "Scheduled tasks";
  if (rule.startsWith("unknown_")) return "Unclassified actions";
  return "Policy";
}

function policyGuidance(params: {
  status?: string;
  resolution?: string;
  rule?: string;
  riskCategory?: string;
  toolDomain?: string;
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
}) {
  if (params.decisionDetails?.reasonText) {
    return params.decisionDetails.reasonText;
  }

  const control = policyControlLabel(
    params.rule,
    params.riskCategory,
    params.toolDomain,
  );
  const status = (params.status ?? "").toLowerCase();
  const resolution = (params.resolution ?? "").toLowerCase();
  const isBlocked = status === "blocked";
  const isApprovalFlow =
    resolution === "pending" ||
    status === "require_consent" ||
    status === "requires_consent";

  if (isBlocked) {
    if (control === "Network access") {
      return "Controlled by Network access in the Policy tab. If you want to allow tools like this, enable outbound network access. If you'd prefer review instead of blocking, switch this control to require approval.";
    }
    if (control === "File access") {
      return 'Controlled by File access in the Policy tab. To allow this kind of request, change Access mode from "Project only" to "Unrestricted", turn off "Hide dotfiles" if the path is hidden, or remove the path from "Restricted paths" if it is explicitly blocked.';
    }
    if (control === "Shell access") {
      return "Controlled by Shell access in the Policy tab. Enabling shell access or removing a blocked command will allow tools like this, but it also lets agents run more commands on your machine.";
    }
    if (control === "Scheduled tasks") {
      return "Controlled by Scheduled tasks in the Policy tab. Enabling this will let agents create tasks that keep running after the current session ends.";
    }
    return `Controlled by ${control} in the Policy tab. Review that section if you want to allow tools like this or change them to require approval instead of blocking.`;
  }

  if (isApprovalFlow) {
    if (control === "Network access") {
      return "Controlled by Network access in the Policy tab. If you'd rather allow these actions automatically or block them entirely, you can change that setting there.";
    }
    if (control === "File access") {
      return "Controlled by File access in the Policy tab. You can make requests like this auto-allow or block more often by adjusting Access mode, Hide dotfiles, or Restricted paths there.";
    }
    return `Controlled by ${control} in the Policy tab. You can change that section if you'd rather allow these actions automatically or block them entirely.`;
  }

  return null;
}

function buildStatusCopy(params: {
  kind: "consent" | "event";
  status?: string;
  resolution?: string;
  submittedAt: string;
  resolvedAt?: string | null;
  expiresAt?: string | null;
}) {
  const status = (params.status ?? "").toLowerCase();
  const resolution = (params.resolution ?? "").toLowerCase();
  const submittedAt = params.submittedAt;
  const resolvedAt = params.resolvedAt ?? null;
  const expiresAt = params.expiresAt ?? null;
  const decisionLabel = normalizeDecisionLabel({
    kind: params.kind,
    status: params.status,
    resolution: params.resolution,
  });

  if (decisionLabel === "allowed") {
    return `This tool call reached Consentry and was allowed by policy on ${submittedAt}.`;
  }
  if (decisionLabel === "blocked") {
    return `This tool call reached Consentry and was blocked by policy on ${submittedAt}.`;
  }

  if (decisionLabel === "pending") {
    return `This tool call reached Consentry on ${submittedAt} and is pending review.`;
  }

  if (decisionLabel === "allow_once") {
    if (resolvedAt) {
      return `This tool call reached Consentry on ${submittedAt}. It was approved on ${resolvedAt}.`;
    }
    return `This tool call reached Consentry and was approved on ${submittedAt}.`;
  }

  if (decisionLabel === "allow_session") {
    if (resolvedAt) {
      return `This tool call reached Consentry on ${submittedAt}. It was approved for this session on ${resolvedAt}.`;
    }
    return `This tool call reached Consentry and was approved for this session on ${submittedAt}.`;
  }

  if (decisionLabel === "deny") {
    if (resolvedAt) {
      return `This tool call reached Consentry on ${submittedAt}. It was denied on ${resolvedAt}.`;
    }
    return `This tool call reached Consentry and was denied on ${submittedAt}.`;
  }

  if (decisionLabel === "expired") {
    const expiredOn = expiresAt ?? resolvedAt;
    if (expiredOn) {
      return `This tool call reached Consentry on ${submittedAt}. The approval request expired on ${expiredOn}.`;
    }
    return `This tool call reached Consentry and the approval request expired on ${submittedAt}.`;
  }

  return `This tool call reached Consentry on ${submittedAt}.`;
}

function ToolCallChip({
  children,
}: {
  children: React.ReactNode;
}) {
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
            className="h-5 w-5 text-neutral-600 dark:text-neutral-100"
            strokeWidth={1}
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
        <div className="text-[14px] leading-[1.6] text-neutral-700 dark:text-neutral-300">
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
        <div key={`${rule.rule}-${index}`} className="flex items-start gap-4">
          <Typography
            variant="muted"
            size="sm"
            className="flex-1 leading-relaxed"
          >
            {rule.reason}
          </Typography>
        </div>
      ))}
    </div>
  );
}

export default function ConsentDetailPanel({
  row,
  onClose,
  kind = "consent",
  open,
}: Props) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [policyGuidanceOpen, setPolicyGuidanceOpen] = useState(false);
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
  const activeRow =
    row ??
    ({
      id: "",
      timestamp: "",
      timestampValue: "",
      server: "",
      connector: "",
      tool: "",
      risk: "low",
      summary: "",
      reason: "",
      executionSummary: "",
      toolDomain: undefined,
      operationType: undefined,
      targetType: undefined,
      targetScope: undefined,
      classificationConfidence: undefined,
      riskSubtype: undefined,
      subtypeConfidence: undefined,
      policyRuleTriggered: undefined,
      consentId: undefined,
      resolvedAt: undefined,
      expiresAt: undefined,
      status: "pending",
      resolution: undefined,
      riskCategory: "unknown",
      agent: undefined,
      triggerSource: undefined,
      declaredIntent: undefined,
      declaredIntentTypes: undefined,
      intentMatch: undefined,
      intentMatchReason: undefined,
      intentAnalysisTier: undefined,
      policyDecisionDetails: undefined,
      policyRules: [],
      serverSource: undefined,
    } satisfies ConsentRow);

  const status = (activeRow.status ?? "pending").toLowerCase();
  const isPending = status === "pending";
  const connector = activeRow.connector ?? activeRow.server ?? "—";
  const sourceLabel = deriveSourceLabel(activeRow);
  const isInSessionTool = activeRow.riskCategory === "none";
  const targetValue = isInSessionTool
    ? null
    : (findTargetValue(executionSummary) ?? primaryArg?.value ?? null);
  const summaryTarget = quoteTarget(targetValue);
  const detailTarget = isInSessionTool
    ? "In-session"
    : (quoteTarget(targetValue) ?? "—");
  const effectiveRiskCategory =
    activeRow.riskCategory && activeRow.riskCategory !== "unknown"
      ? activeRow.riskCategory
      : activeRow.toolDomain === "filesystem"
        ? "filesystem_path"
        : activeRow.toolDomain === "network"
          ? "network_target"
          : activeRow.toolDomain === "shell"
            ? "shell_command"
            : activeRow.toolDomain === "persistence"
              ? "persistence_schedule"
              : activeRow.riskCategory;
  const categoryValue =
    effectiveRiskCategory && effectiveRiskCategory !== "unknown"
      ? formatLabel(effectiveRiskCategory)
      : activeRow.toolDomain
        ? cap(formatToolDomain(activeRow.toolDomain))
        : "—";
  // The gist is computed server-side from the tool description (single source,
  // no per-render truncation).
  const toolDescription = activeRow.gist?.trim() || null;
  const classificationLine = classificationSourceLine(
    activeRow.classifiedBy,
    activeRow.modelUsed,
    !!toolDescription,
  );
  const confidenceLine = confidenceQualifier(
    activeRow.classifiedBy,
    activeRow.classificationConfidence,
  );
  const policyHint = policyGuidance({
    status: activeRow.status,
    resolution: activeRow.resolution,
    rule: activeRow.policyRuleTriggered,
    riskCategory: effectiveRiskCategory,
    toolDomain: activeRow.toolDomain,
    decisionDetails: activeRow.policyDecisionDetails,
  });
  const visiblePolicyRules = (activeRow.policyRules ?? []).filter((rule) => {
    const reason = normalizePolicyText(rule.reason);
    return reason && reason !== normalizePolicyText(policyHint);
  });
  const hasDescription = !!toolDescription || !!classificationLine;

  const detailFields: [string, string][] = [
    ["Id", activeRow.id],
    ["Category", categoryValue !== "—" ? categoryValue : undefined],
    ["Severity", activeRow.risk ? cap(activeRow.risk) : undefined],
    ["Connector", connector !== "—" ? connector : undefined],
    ["Source", sourceLabel],
    ["Reason", activeRow.reason],
  ].filter((field): field is [string, string] => !!field[1]);

  function formatStatusTimestamp(value?: string) {
    if (!value) return "—";
    const parsed = humanizeTimestamp(value);
    if (!(parsed instanceof Date) || Number.isNaN(parsed.getTime()))
      return value;
    return `${parsed.toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    })} at ${formatTime(parsed)}`;
  }

  const statusCopy = buildStatusCopy({
    kind,
    status: activeRow.status,
    resolution: activeRow.resolution,
    submittedAt: formatStatusTimestamp(
      activeRow.timestampValue ?? activeRow.timestamp,
    ),
    resolvedAt: activeRow.resolvedAt
      ? formatStatusTimestamp(activeRow.resolvedAt)
      : null,
    expiresAt: activeRow.expiresAt
      ? formatStatusTimestamp(activeRow.expiresAt)
      : null,
  });

  const handleResolve = async (
    action: "approve_once" | "approve_session" | "deny",
  ) => {
    if (!activeRow.id || submitting) return;
    const consentId = activeRow.consentId ?? activeRow.id;
    setSubmitting(action);
    try {
      if (action === "deny") {
        await api.post(`/consent/${consentId}/deny`);
      } else {
        await api.post(`/consent/${consentId}/approve`, {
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
    <SidePanel
      open={open ?? !!row}
      onClose={onClose}
      title={row?.tool ?? ""}
      footer={footer}
    >
      {row ? (
        <>
          <section>
            <Typography variant="small" uppercase className="mb-4">
              Summary
            </Typography>
            <div className="rounded-[5px] border border-dashed border-neutral-400 p-4 dark:border-neutral-700">
              <div className="flex gap-4">
                <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-neutral-100 dark:bg-neutral-900">
                  <Server
                    className="h-5 w-5 text-neutral-800 dark:text-neutral-100"
                    strokeWidth={1}
                  />
                </div>
                <div className="min-w-0 flex-1 pt-1">
                  <p className="text-[14px] leading-[1.6] text-neutral-700 dark:text-neutral-200">
                    {row.agent ?? "An agent"} requested the{" "}
                    <ToolCallChip>{row.tool}</ToolCallChip> call from{" "}
                    <ToolCallChip>{connector}</ToolCallChip> for{" "}
                    {summaryTarget ? (
                      <span className="inline whitespace-normal break-words rounded-md bg-neutral-100 px-1 py-0.5 font-mono text-[12px] font-medium leading-5 text-neutral-800 [box-decoration-break:clone] [-webkit-box-decoration-break:clone] dark:bg-neutral-800 dark:text-neutral-100">
                        {renderBreakableTarget(summaryTarget)}
                      </span>
                    ) : (
                      "this request"
                    )}
                    .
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
                {detailTarget !== "—" ? (
                  <div className="col-span-2">
                    <p className="text-[11px] uppercase tracking-wider text-neutral-400">
                      Target
                    </p>
                    <p className="mt-1 break-words text-[14px] text-neutral-800 dark:text-neutral-100">
                      {detailTarget}
                    </p>
                  </div>
                ) : null}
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
                    status={
                      STATUS_MAP[
                        normalizeDecisionLabel({
                          kind,
                          status,
                          resolution: row.resolution,
                        })
                      ] ??
                      normalizeDecisionLabel({
                        kind,
                        status,
                        resolution: row.resolution,
                      })
                    }
                  >
                    {STATUS_LABEL_MAP[
                      normalizeDecisionLabel({
                        kind,
                        status,
                        resolution: row.resolution,
                      })
                    ] ??
                      formatLabel(
                        normalizeDecisionLabel({
                          kind,
                          status,
                          resolution: row.resolution,
                        }),
                      )}
                  </Badge>
                }
              >
                {statusCopy}
              </AnalysisRow>

              {hasDescription ? (
                <AnalysisRow icon={FileText} title="Description">
                  {toolDescription ? (
                    <p className="text-neutral-700 dark:text-neutral-200">
                      {toolDescription}
                    </p>
                  ) : (
                    <p className="text-neutral-700 dark:text-neutral-400">
                      This tool did not provide a description.
                    </p>
                  )}
                  {classificationLine ? (
                    <p className="mt-3 text-[13px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                      {classificationLine}
                      {confidenceLine ? ` ${confidenceLine}` : ""}
                    </p>
                  ) : null}
                </AnalysisRow>
              ) : null}

              <AnalysisRow
                icon={ShieldAlert}
                title="Risk"
                badge={
                  <Badge variant="risk" level={row.risk as RiskLevel}>
                    {cap(row.risk)}
                  </Badge>
                }
              >
                <p>
                  {baseRiskDescription(
                    effectiveRiskCategory,
                    row.toolDomain,
                    row.operationType,
                    row.targetType,
                    row.targetScope,
                    row.riskSubtype,
                    row.subtypeConfidence,
                    row.declaredIntentTypes?.[0],
                    targetValue,
                  )}
                  {riskLevelSentence(
                    row.risk,
                    effectiveRiskCategory,
                    status === "blocked",
                  )
                    ? ` ${riskLevelSentence(row.risk, effectiveRiskCategory, status === "blocked")}`
                    : ""}
                </p>
                {policyHint ? (
                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={() => setPolicyGuidanceOpen((open) => !open)}
                      className="inline-flex items-center gap-1.5 text-[12px] text-neutral-500 underline decoration-neutral-300 underline-offset-4 transition-colors hover:text-neutral-700 hover:decoration-neutral-500 dark:text-neutral-400 dark:decoration-neutral-700 dark:hover:text-neutral-200 dark:hover:decoration-neutral-500"
                    >
                      <span>
                        {policyGuidanceOpen ? "Hide" : "View"} policy guidance
                      </span>
                      {policyGuidanceOpen ? (
                        <ChevronUp
                          className="h-3.5 w-3.5 transition-transform"
                          strokeWidth={1}
                        />
                      ) : (
                        <ChevronDown
                          className="h-3.5 w-3.5 transition-transform"
                          strokeWidth={1}
                        />
                      )}
                    </button>
                    {policyGuidanceOpen ? (
                      <p className="mt-2 max-w-[52ch] text-[13px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                        {policyHint}
                      </p>
                    ) : null}
                  </div>
                ) : null}
                {visiblePolicyRules.length > 0 ? (
                  <div className="mt-4 rounded-lg border border-neutral-200/80 bg-neutral-50/70 p-3 dark:border-neutral-800 dark:bg-neutral-900/40">
                    <p className="mb-3 text-[12px] font-medium uppercase tracking-wider text-neutral-500">
                      Why this needs review
                    </p>
                    <RuleList rules={visiblePolicyRules} />
                  </div>
                ) : null}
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
                    strokeWidth={1}
                  />
                ) : (
                  <ChevronDown
                    className="h-4 w-4 text-gray-400 transition-transform"
                    strokeWidth={1}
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
        </>
      ) : null}
    </SidePanel>
  );
}
