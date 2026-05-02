import { useState } from 'react';
import { ChevronDown, ChevronUp, Clock, ShieldAlert, ListChecks, Bot, Check, X } from 'lucide-react';
import SidePanel from '../../components/ui/SidePanel';
import type { ConsentRow, PolicyRule } from './ConsentTable';

interface Props {
  row: ConsentRow | null;
  onClose: () => void;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function statusBadgeClass(status: string) {
  switch (status.toLowerCase()) {
    case 'pending':  return 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400';
    case 'approved': return 'bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-400';
    case 'denied':   return 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-400';
    default:         return 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400';
  }
}

function riskBadgeClass(risk: string) {
  switch (risk.toLowerCase()) {
    case 'critical': return 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-400';
    case 'high':     return 'bg-orange-50 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400';
    case 'medium':   return 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400';
    default:         return 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400';
  }
}

function Badge({ children, className }: { children: React.ReactNode; className: string }) {
  return (
    <span className={`px-2 py-0.5 rounded-md text-[12px] font-medium ${className}`}>
      {children}
    </span>
  );
}

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function formatLabel(s: string) {
  return s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatScope(scope?: string) {
  if (scope === 'once') return 'Single use';
  if (scope === 'session') return 'Current session';
  return scope ?? '—';
}


const categoryPhrases: Record<string, string> = {
  filesystem:   'file system',
  network:      'network',
  shell:        'shell execution',
  smart_home:   'smart home device',
  data_access:  'data',
  code:         'code execution',
  database:     'database',
};

function riskDescription(riskCategory?: string): React.ReactNode {
  const phrase = riskCategory
    ? (categoryPhrases[riskCategory] ?? riskCategory.replace(/_/g, ' '))
    : null;
  if (!phrase) return 'The risk level reflects the potential impact of this type of tool call.';
  return <>The risk associated with this type of tool call involves <strong>{phrase}</strong> access which carries an elevated risk.</>;
}

function StatusDescription({ status, scope, timestamp, resolvedAt }: {
  status: string; scope?: string; timestamp?: string; resolvedAt?: string;
}): React.ReactNode {
  const resolvedTime = resolvedAt ? new Date(resolvedAt).toLocaleString() : null;
  switch (status.toLowerCase()) {
    case 'approved':
      return scope === 'session'
        ? <>This tool call was automatically triggered at {timestamp}. The consent request was <strong>approved</strong> for the current session.</>
        : <>This tool call was automatically triggered at {timestamp}. The consent request was <strong>approved</strong> for a single use.</>;
    case 'expired':
      return <>This tool call was automatically triggered at {timestamp}. The consent request <strong>expired</strong>{resolvedTime ? ` at ${resolvedTime}` : ''}.</>;
    case 'denied':
      return <>This tool call was automatically triggered at {timestamp}. The consent request was <strong>denied</strong>{resolvedTime ? ` at ${resolvedTime}` : ''}. The agent cannot retry for 60 seconds.</>;
    default:
      return null;
  }
}

// ── InfoCard (collapsible) ────────────────────────────────────────────────────

function InfoCard({ icon: Icon, label, value, defaultOpen = false, children }: {
  icon: React.ElementType;
  label: string;
  value: React.ReactNode;
  defaultOpen?: boolean;
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const hasContent = !!children;

  return (
    <div className="bg-white dark:bg-neutral-900 rounded-md shadow-sm overflow-hidden">
      <button
        className="w-full flex items-center gap-3 px-4 py-3 text-left"
        onClick={() => hasContent && setOpen((o) => !o)}
        style={{ cursor: hasContent ? 'pointer' : 'default' }}
      >
        <Icon className="w-4 h-4 text-neutral-400 flex-shrink-0" strokeWidth={1.5} />
        <span className="flex-1 text-sm font-medium text-neutral-800 dark:text-neutral-200">{label}</span>
        <span className="text-sm text-neutral-600 dark:text-neutral-400">{value}</span>
      </button>

      {hasContent && open && (
        <div className="px-4 pb-4 pt-1">
          {children}
        </div>
      )}
    </div>
  );
}

// ── Action buttons for pending state ─────────────────────────────────────────

function ActionButton({ icon: Icon, label, onClick, variant = 'default' }: {
  icon: React.ElementType;
  label: string;
  onClick?: () => void;
  variant?: 'default' | 'deny';
}) {
  const base = 'w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-lg text-[13px] font-medium transition-colors border';
  const cls = variant === 'deny'
    ? `${base} border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400 hover:bg-red-50 hover:text-red-700 hover:border-red-200 dark:hover:bg-red-900/20 dark:hover:text-red-400`
    : `${base} border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800`;
  return (
    <button className={cls} onClick={onClick}>
      <Icon className="w-3.5 h-3.5 flex-shrink-0" strokeWidth={2} />
      {label}
    </button>
  );
}

// ── Rule list for Policy Rules expanded ──────────────────────────────────────

function RuleList({ rules }: { rules: PolicyRule[] }) {
  return (
    <div className="flex flex-col gap-3">
      {rules.map((r, i) => (
        <div key={i}>
          <div className="flex items-center justify-between gap-2 mb-0.5">
            <span className="text-[13px] font-medium text-neutral-700 dark:text-neutral-300">
              {formatLabel(r.rule)}
            </span>
            <Badge className={riskBadgeClass(r.riskLevel)}>{cap(r.riskLevel)}</Badge>
          </div>
          <p className="text-[12px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
            {r.reason}
          </p>
        </div>
      ))}
    </div>
  );
}

// ── Detail row for Full request details ──────────────────────────────────────

function DetailGrid({ fields }: { fields: [string, string][] }) {
  return (
    <div className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
      {fields.map(([label, value]) => (
        <div key={label} className="contents">
          <span className="text-[13px] text-neutral-400 dark:text-neutral-500">{label}:</span>
          <span className="text-[13px] text-neutral-700 dark:text-neutral-300 break-all">{value}</span>
        </div>
      ))}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function ConsentDetailPanel({ row, onClose }: Props) {
  const [detailsOpen, setDetailsOpen] = useState(false);

  if (!row) return null;

  const status = row.status ?? 'pending';
  const isPending = status.toLowerCase() === 'pending';

  const detailFields: [string, string][] = [
    ['Id', row.id],
    ['Category', row.riskCategory ? formatLabel(row.riskCategory) : undefined],
    ['Severity', row.risk ? cap(row.risk) : undefined],
    ['Scope', formatScope(row.scope)],
    ['Reason', row.reason],
  ].filter((f): f is [string, string] => !!f[1]);

  return (
    <SidePanel open={!!row} onClose={onClose} title={row.tool}>
      {/* Summary */}
      {row.summary && (
        <div className="mb-6">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400 dark:text-neutral-500 mb-2">
            Summary
          </p>
          <p className="text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed">
            {row.summary}
          </p>
        </div>
      )}

      <div className="flex flex-col gap-2">
        {/* Status */}
        <InfoCard
          icon={Clock}
          label="Status"
          value={<Badge className={statusBadgeClass(status)}>{cap(status)}</Badge>}
          defaultOpen={isPending}
        >
          {isPending ? (
            <div className="flex flex-col gap-2">
              <p className="text-[13px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
                This tool call was automatically triggered at {row.timestamp}.
              </p>
              <div className="flex flex-col gap-1.5">
                <ActionButton icon={Check} label="Allow once" />
                <ActionButton icon={Check} label="Allow for session" />
                <ActionButton icon={X} label="Deny" variant="deny" />
              </div>
            </div>
          ) : (
            <p className="text-[13px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
              <StatusDescription status={status} scope={row.scope} timestamp={row.timestamp} resolvedAt={row.resolvedAt} />
            </p>
          )}
        </InfoCard>

        {/* Risk */}
        <InfoCard
          icon={ShieldAlert}
          label="Risk"
          value={<Badge className={riskBadgeClass(row.risk)}>{cap(row.risk)}</Badge>}
        >
          <p className="text-[13px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
            {riskDescription(row.riskCategory)}
          </p>
        </InfoCard>

        {/* Agent */}
        <InfoCard
          icon={Bot}
          label="Agent"
          value={row.agent ?? '—'}
        />

        {/* Policy Rules */}
        <InfoCard
          icon={ListChecks}
          label="Policy Rules"
          value={row.policyRulesCount ?? 0}
        >
          {(row.policyRulesCount ?? 0) > 0
            ? <RuleList rules={row.policyRules ?? []} />
            : undefined}
        </InfoCard>
      </div>

      {/* Full request details */}
      {detailFields.length > 0 && (
        <div className="mt-6">
          <button
            onClick={() => setDetailsOpen((o) => !o)}
            className="flex items-center gap-2 w-full text-sm text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200 transition-colors mb-3"
          >
            <span className="flex-1 text-left">Full request details</span>
            {detailsOpen
              ? <ChevronUp className="w-4 h-4" strokeWidth={1.5} />
              : <ChevronDown className="w-4 h-4" strokeWidth={1.5} />}
          </button>
          {detailsOpen && <DetailGrid fields={detailFields} />}
        </div>
      )}
    </SidePanel>
  );
}
