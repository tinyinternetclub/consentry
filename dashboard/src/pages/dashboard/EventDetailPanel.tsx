import { useState } from "react";
import { AlertTriangle, Bot, CheckCircle2, ChevronDown, ChevronUp, Clock3, Info, ListChecks, ShieldAlert, XCircle } from "lucide-react";
import SidePanel from "../../components/ui/SidePanel";
import Badge from "../../components/ui/Badge";
import { Typography } from "../../components/ui/Typography";
import { formatLabel, formatServerName } from "../../lib/utils";
import type { EventRow } from "../../components/ui/EventTable";
import type { RiskLevel } from "../../types";

const MATCH_DESCRIPTIONS: Record<string, string> = {
  match:    "The requested action aligns with the agent's stated reason.",
  mismatch: "The requested action does not appear to align with the agent's stated reason.",
  partial:  "The requested action partially aligns with the agent's stated reason.",
  unknown:  "Consentry could not determine whether the action matches the stated reason.",
};

const APPROVAL_STATE_LABELS: Record<string, string> = {
  allow:             "Allowed",
  allowed:           "Allowed",
  blocked:           "Blocked",
  require_consent:   "Needed review",
  requires_consent:  "Needed review",
  allowed_once:      "Needed review",
  allowed_session:   "Needed review",
  pending:           "Waiting",
};

function formatApprovalState(value?: string | null) {
  if (!value) return null;
  return APPROVAL_STATE_LABELS[value] ?? formatLabel(value);
}

function InfoCard({
  icon: Icon,
  label,
  value,
  children,
}: {
  icon: React.ElementType;
  label: string;
  value: React.ReactNode;
  children?: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const hasContent = !!children;

  return (
    <div className="overflow-hidden rounded-md border border-neutral-200/80 bg-white shadow-sm dark:border-neutral-700/70 dark:bg-[#222222] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.02)]">
      <div className={`w-full flex items-center gap-3 px-6 text-left ${hasContent ? "pb-2 pt-5" : "py-5"}`}>
        <Icon className="h-4 w-4 flex-shrink-0 text-neutral-400" strokeWidth={1.5} />
        <span className="flex-1 text-sm font-medium text-neutral-800 dark:text-neutral-200">{label}</span>
        <span className="text-sm text-neutral-600 dark:text-neutral-400">{value}</span>
      </div>
      {hasContent ? <div className="pl-[3.25rem] pr-6 pb-5 pt-0">{children}</div> : null}
    </div>
  );
}

function Field({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <div className="contents">
      <span className="text-[13px] text-neutral-400 dark:text-neutral-500">{label}:</span>
      <span className="break-all text-[13px] text-neutral-700 dark:text-neutral-300">{value}</span>
    </div>
  );
}

export default function EventDetailPanel({
  row,
  onClose,
}: {
  row: EventRow | null;
  onClose: () => void;
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);

  if (!row) return null;

  const matchDescription = row.intentMatch
    ? MATCH_DESCRIPTIONS[row.intentMatch] ?? row.intentMatch
    : null;

  return (
    <SidePanel open={!!row} onClose={onClose} title={row.tool}>
      {row.summary && (
        <div className="mt-2 mb-6">
          <Typography variant="small" uppercase className="mb-2">Summary</Typography>
          <Typography variant="muted" className="leading-relaxed">{row.summary}</Typography>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <InfoCard
          icon={Clock3}
          label="Status"
          value={
            row.resolution ? (
              <Badge variant="status" status={row.resolution}>
                {formatLabel(row.resolution)}
              </Badge>
            ) : "—"
          }
        >
          <Typography variant="muted" className="leading-relaxed">
            This event was recorded at {new Date(row.timestampValue ?? row.timestamp).toLocaleString()}.
          </Typography>
        </InfoCard>

        <InfoCard
          icon={ShieldAlert}
          label="Risk"
          value={<Badge variant="risk" level={row.risk as RiskLevel}>{formatLabel(row.risk)}</Badge>}
        >
          <div className="space-y-4">
            {row.declaredIntent && (
              <div className="border-l-2 border-neutral-200 dark:border-neutral-700 pl-4">
                <div className="flex items-center gap-1.5 mb-1.5">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
                    Agent&apos;s stated reason
                  </span>
                  <span
                    title="This is what the agent told Consentry it was trying to do. It may not reflect what it actually did."
                    className="cursor-help"
                  >
                    <Info className="w-3 h-3 text-neutral-400" strokeWidth={1.5} />
                  </span>
                </div>
                <p className="text-[14px] leading-relaxed text-neutral-500 dark:text-neutral-400 italic">
                  &ldquo;{row.declaredIntent}&rdquo;
                </p>
              </div>
            )}
            {matchDescription && row.intentMatch !== 'unknown' && (
              <div>
                <div className="flex items-center gap-2 mb-1">
                  {row.intentMatch === 'match' && <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-emerald-500" strokeWidth={1.5} />}
                  {row.intentMatch === 'mismatch' && <XCircle className="w-4 h-4 flex-shrink-0 text-red-500" strokeWidth={1.5} />}
                  {row.intentMatch !== 'match' && row.intentMatch !== 'mismatch' && <AlertTriangle className="w-4 h-4 flex-shrink-0 text-amber-500" strokeWidth={1.5} />}
                  <span className="text-[14px] text-neutral-500 dark:text-neutral-400">
                    {row.intentMatch === 'match'    ? 'Reason aligns with this action' :
                     row.intentMatch === 'mismatch' ? 'Reason does not align with this action' :
                     'Reason partially aligns with this action'}
                  </span>
                </div>
                {row.intentMatchReason && (
                  <p className="text-[13px] leading-relaxed text-neutral-400 dark:text-neutral-500 pl-[1.125rem]">
                    {row.intentMatchReason}
                  </p>
                )}
              </div>
            )}
            {row.category && (
              <>
                <div className="h-px bg-neutral-200 dark:bg-neutral-700/60" />
                <div>
                  <span className="text-[11px] font-medium uppercase tracking-wider text-neutral-400 dark:text-neutral-500 block mb-1">
                    Category
                  </span>
                  <p className="text-[14px] text-neutral-500 dark:text-neutral-400">
                    {formatLabel(row.category)}
                  </p>
                </div>
              </>
            )}
          </div>
        </InfoCard>

        <InfoCard icon={Bot} label="Agent" value={row.agent} />
        <InfoCard
          icon={ListChecks}
          label="Server"
          value={row.server ? formatServerName(row.server) : "—"}
        />
        <InfoCard
          icon={CheckCircle2}
          label="Approval"
          value={formatApprovalState(row.status) ?? "—"}
        />
      </div>

      <div className="mt-12">
        <button
          onClick={() => setDetailsOpen((o) => !o)}
          className="flex items-center gap-2 w-full transition-colors mb-3"
        >
          <Typography variant="small" uppercase className="flex-1 text-left">Event details</Typography>
          {detailsOpen
            ? <ChevronUp className="w-3.5 h-3.5 text-neutral-400" strokeWidth={1.5} />
            : <ChevronDown className="w-3.5 h-3.5 text-neutral-400" strokeWidth={1.5} />}
        </button>
        {detailsOpen && (
          <div className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
            <Field label="Tool" value={row.tool} />
            <Field label="Agent context" value={row.agentContext} />
            <Field label="Category" value={row.category ? formatLabel(row.category) : null} />
            <Field label="Resolution" value={row.resolution ? formatLabel(row.resolution) : null} />
            <Field label="Approval state" value={formatApprovalState(row.status)} />
            <Field label="Intent analysis" value={row.intentAnalysisTier} />
            <Field label="Event id" value={row.id} />
          </div>
        )}
      </div>
    </SidePanel>
  );
}
