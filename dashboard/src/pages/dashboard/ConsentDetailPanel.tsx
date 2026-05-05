import { useState } from 'react';
import { ChevronDown, ChevronUp, Clock, ShieldAlert, ListChecks, Bot, Check, X } from 'lucide-react';
import SidePanel from '../../components/ui/SidePanel';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import { Typography } from '../../components/ui/Typography';
import type { RiskLevel } from '../../types';
import type { ConsentRow, PolicyRule } from './ConsentTable';
import { formatServerName } from '../../lib/utils';

interface Props {
  row: ConsentRow | null;
  onClose: () => void;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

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

const MATCH_DESCRIPTIONS: Record<string, string> = {
  match: 'The requested action aligns with the agent\'s stated reason.',
  mismatch: 'The requested action does not appear to align with the agent\'s stated reason.',
  partial: 'The requested action partially aligns with the agent\'s stated reason.',
  unknown: 'Consentry could not determine whether the action matches the stated reason.',
};

const STATUS_MAP: Record<string, string> = {
  pending: 'pending',
  approved: 'allow_once',
  denied: 'deny',
};

const categoryPhrases: Record<string, string> = {
  filesystem:   'file system',
  network:      'network',
  shell:        'shell execution',
  smart_home:   'smart home device',
  data_access:  'data',
  code:         'code execution',
  database:     'database',
};

function riskDescription(
  riskCategory?: string,
  riskSubtype?: string,
  subtypeConfidence?: string,
): React.ReactNode {
  if (riskCategory === 'filesystem') {
    if (riskSubtype === 'write' && subtypeConfidence === 'high') {
      return 'This action will modify files on your computer. This could create new files or change existing ones.';
    }
    if (riskSubtype === 'write' && subtypeConfidence === 'medium') {
      return 'This action may modify files on your computer. This could create new files or change existing ones.';
    }
    if (riskSubtype === 'delete' && subtypeConfidence === 'high') {
      return 'This action will delete a file from your computer. This cannot be undone.';
    }
    if (riskSubtype === 'delete' && subtypeConfidence === 'medium') {
      return 'This action may delete files from your computer. Deleted files may not be recoverable.';
    }
    return 'This action will access files on your computer. It may expose file names and folder structure within that path.';
  }

  if (riskCategory === 'shell') {
    return 'This action will run a command on your computer. Shell commands can read, modify, or delete files.';
  }

  if (riskCategory === 'network') {
    if (riskSubtype === 'network_send' && subtypeConfidence === 'high') {
      return 'This action will send data to an external server or website.';
    }
    if (riskSubtype === 'network_send' && subtypeConfidence === 'medium') {
      return 'This action may send data to an external server or website.';
    }
    if (riskSubtype === 'read' && (subtypeConfidence === 'high' || subtypeConfidence === 'medium')) {
      return 'This action will fetch data from an external server or website. It is not expected to send your data externally.';
    }
    return 'This action will connect to an external server or website. It may send or receive data over the network.';
  }

  if (riskCategory === 'persistence_schedule') {
    return 'This action will create a scheduled task that runs automatically, even when you are not actively using the application.';
  }

  const phrase = riskCategory
    ? (categoryPhrases[riskCategory] ?? riskCategory.replace(/_/g, ' '))
    : null;
  if (!phrase) return 'The risk level reflects the potential impact of this type of tool call.';
  return `This action involves ${phrase}.`;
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
            <Badge variant="risk" level={r.riskLevel as RiskLevel}>{cap(r.riskLevel)}</Badge>
          </div>
          <Typography variant="muted" size="sm" className="leading-relaxed">
            {r.reason}
          </Typography>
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
  const matchDescription = row.intentMatch ? MATCH_DESCRIPTIONS[row.intentMatch] ?? row.intentMatch : null;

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
          <Typography variant="small" uppercase className="mb-2">
            Summary
          </Typography>
          <Typography variant="muted" className="leading-relaxed">
            {row.summary}
          </Typography>
        </div>
      )}

      <div className="flex flex-col gap-2">
        {/* Status */}
        <InfoCard
          icon={Clock}
          label="Status"
          value={<Badge variant="status" status={STATUS_MAP[status.toLowerCase()] ?? status}>{cap(status)}</Badge>}
          defaultOpen={isPending}
        >
          {isPending ? (
            <div className="flex flex-col gap-2">
              <Typography variant="muted" className="leading-relaxed">
                This tool call was automatically triggered at {row.timestamp}.
              </Typography>
              <div className="flex flex-col gap-1.5">
                <Button variant="outline" fullWidth icon={Check} iconPosition="left">Allow once</Button>
                <Button variant="outline" fullWidth icon={Check} iconPosition="left">Allow for session</Button>
                <Button variant="danger" fullWidth icon={X} iconPosition="left">Deny</Button>
              </div>
            </div>
          ) : (
            <Typography variant="muted" className="leading-relaxed">
              <StatusDescription status={status} scope={row.scope} timestamp={row.timestamp} resolvedAt={row.resolvedAt} />
            </Typography>
          )}
        </InfoCard>

        {/* Risk */}
        <InfoCard
          icon={ShieldAlert}
          label="Risk"
          value={<Badge variant="risk" level={row.risk as RiskLevel}>{cap(row.risk)}</Badge>}
        >
          <div className="space-y-4">
            <div>
              <Typography variant="small" uppercase className="mb-2">
                What this means
              </Typography>
              <Typography variant="muted" className="leading-relaxed">
                {riskDescription(row.riskCategory, row.riskSubtype, row.subtypeConfidence)}
              </Typography>
            </div>

            {row.declaredIntent && (
              <div>
                <Typography variant="small" uppercase className="mb-2">
                  The agent&apos;s stated reason
                </Typography>
                <Typography variant="muted" className="leading-relaxed">
                  &quot;{row.declaredIntent}&quot;
                </Typography>
              </div>
            )}

            {matchDescription && row.intentMatch !== 'unknown' && (
              <div>
                <Typography variant="small" uppercase className="mb-2">
                  Intent check
                </Typography>
                <Typography variant="muted" className="leading-relaxed">
                  {row.intentMatchReason || matchDescription}
                </Typography>
              </div>
            )}
          </div>
        </InfoCard>

        {/* Agent */}
        <InfoCard
          icon={Bot}
          label="Agent"
          value={row.agent ?? '—'}
        />

        <InfoCard
          icon={ListChecks}
          label="Server"
          value={row.server ? formatServerName(row.server) : '—'}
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
