import { ChevronDown, ChevronUp, Clock, ShieldAlert, ListChecks, Bot, Check, CheckCheck, X, Info, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import { useState } from 'react';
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

// formatScope is still used in StatusDescription
const MATCH_DESCRIPTIONS: Record<string, string> = {
  match:    'The requested action aligns with the agent\'s stated reason.',
  mismatch: 'The requested action does not appear to align with the agent\'s stated reason.',
  partial:  'The requested action partially aligns with the agent\'s stated reason.',
  unknown:  'Consentry could not determine whether the action matches the stated reason.',
};

const STATUS_MAP: Record<string, string> = {
  pending:  'pending',
  approved: 'allow_once',
  denied:   'deny',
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

function baseRiskDescription(
  riskCategory?: string,
  riskSubtype?: string,
  subtypeConfidence?: string,
): string {
  if (riskCategory === 'filesystem_path') {
    if (riskSubtype === 'write' && subtypeConfidence === 'high')
      return 'This action will modify files on your computer. This could create new files or change existing ones.';
    if (riskSubtype === 'write' && subtypeConfidence === 'medium')
      return 'This action may modify files on your computer. This could create new files or change existing ones.';
    if (riskSubtype === 'delete' && subtypeConfidence === 'high')
      return 'This action will delete a file from your computer. This cannot be undone.';
    if (riskSubtype === 'delete' && subtypeConfidence === 'medium')
      return 'This action may delete files from your computer. Deleted files may not be recoverable.';
    return 'This action will access files on your computer. It may expose file names and folder structure within that path.';
  }
  if (riskCategory === 'shell_command')
    return 'This action will run a command on your computer. Shell commands can read, modify, or delete files.';
  if (riskCategory === 'network_target') {
    if (riskSubtype === 'network_send' && subtypeConfidence === 'high')
      return 'This action will send data to an external server or website.';
    if (riskSubtype === 'network_send' && subtypeConfidence === 'medium')
      return 'This action may send data to an external server or website.';
    if (riskSubtype === 'read' && (subtypeConfidence === 'high' || subtypeConfidence === 'medium'))
      return 'This action will fetch data from an external server or website. It is not expected to send your data externally.';
    return 'This action will connect to an external server or website. It may send or receive data over the network.';
  }
  if (riskCategory === 'persistence_schedule')
    return 'This action will create a scheduled task that runs automatically, even when you are not actively using the application.';
  if (!riskCategory || riskCategory === 'unknown')
    return 'The risk profile of this action could not be determined.';
  const phrase = categoryPhrases[riskCategory] ?? riskCategory.replace(/_/g, ' ');
  return `This action involves ${phrase}.`;
}

function riskLevelSentence(level?: string): string {
  if (level === 'high')   return 'It is blocked by your policy.';
  if (level === 'medium') return 'It requires your approval to proceed.';
  if (level === 'low')    return 'It was allowed automatically.';
  return '';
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

function InfoCard({ icon: Icon, label, value, children }: {
  icon: React.ElementType;
  label: string;
  value: React.ReactNode;
  defaultOpen?: boolean;
  children?: React.ReactNode;
}) {
  const hasContent = !!children;

  return (
    <div className="overflow-hidden rounded-md border border-neutral-200/80 bg-white shadow-sm dark:border-neutral-700/70 dark:bg-[#222222] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.02)]">
      <div className={`w-full flex items-center gap-3 px-6 text-left ${hasContent ? 'pb-2 pt-5' : 'py-5'}`}>
        <Icon className="w-4 h-4 text-neutral-400 flex-shrink-0" strokeWidth={1.5} />
        <span className="flex-1 text-sm font-medium text-neutral-800 dark:text-neutral-200">{label}</span>
        <span className="text-sm text-neutral-600 dark:text-neutral-400">{value}</span>
      </div>

      {hasContent && (
        <div className="pl-[3.25rem] pr-6 pb-5 pt-0">
          {children}
        </div>
      )}
    </div>
  );
}

function RuleList({ rules }: { rules: PolicyRule[] }) {
  return (
    <div className="flex flex-col gap-4">
      {rules.map((r, i) => (
        <div key={i} className="flex items-start justify-between gap-4">
          <Typography variant="muted" size="sm" className="leading-relaxed flex-1">
            {r.reason}
          </Typography>
          <Badge variant="risk" level={r.riskLevel as RiskLevel} className="flex-shrink-0 mt-0.5">
            {cap(r.riskLevel)}
          </Badge>
        </div>
      ))}
    </div>
  );
}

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

export default function ConsentDetailPanel({ row, onClose }: Props) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [intentOpen, setIntentOpen] = useState(false);

  if (!row) return null;

  const status = row.status ?? 'pending';
  const isPending = status.toLowerCase() === 'pending';
  const matchDescription = row.intentMatch ? MATCH_DESCRIPTIONS[row.intentMatch] ?? row.intentMatch : null;
  const riskCategories = row.riskCategories?.length
    ? row.riskCategories
    : row.riskCategory
      ? [row.riskCategory]
      : [];

  const detailFields: [string, string][] = [
    ['Id',       row.id],
    ['Category', row.riskCategory ? formatLabel(row.riskCategory) : undefined],
    ['Severity', row.risk ? cap(row.risk) : undefined],
    ['Reason',   row.reason],
  ].filter((f): f is [string, string] => !!f[1]);

  return (
    <SidePanel open={!!row} onClose={onClose} title={row.tool}>
      {/* Summary */}
      {row.summary && (
        <div className="mt-2 mb-6">
          <Typography variant="small" uppercase className="mb-2">Summary</Typography>
          <Typography variant="muted" className="leading-relaxed">{row.summary}</Typography>
        </div>
      )}

      <div className="flex flex-col gap-2">
        {/* Status / actions — always first */}
        <InfoCard
          icon={Clock}
          label="Status"
          value={<Badge variant="status" status={STATUS_MAP[status.toLowerCase()] ?? status}>{cap(status)}</Badge>}
          defaultOpen
        >
          {isPending ? (
            <div className="flex flex-col gap-4">
              <Typography variant="muted" className="leading-relaxed">
                This tool call was automatically triggered at {row.timestamp}.
              </Typography>
              <div className="flex flex-col gap-4">
                <Button variant="outline" fullWidth icon={Check} iconPosition="left">Allow once</Button>
                <Button variant="outline" fullWidth icon={CheckCheck} iconPosition="left">Allow for session</Button>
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
          value={
            <Badge
              variant="risk"
              level={row.risk as RiskLevel}
              title={
                row.risk === 'high'   ? 'High — this action violates your policy and is automatically blocked.' :
                row.risk === 'medium' ? 'Medium — this action requires your approval before it can proceed.' :
                row.risk === 'low'    ? 'Low — this action is permitted by your policy.' :
                undefined
              }
            >
              {cap(row.risk)}
            </Badge>
          }
        >
          <div className="space-y-4">
            {/* Description + risk level — one paragraph */}
            <p className="text-[14px] leading-relaxed text-neutral-500 dark:text-neutral-400">
              {baseRiskDescription(row.riskCategory, row.riskSubtype, row.subtypeConfidence)}
              {riskLevelSentence(row.risk) ? ` ${riskLevelSentence(row.risk)}` : ''}
            </p>

            {/* Intent review group */}
            {(row.declaredIntent || (matchDescription && row.intentMatch !== 'unknown')) && (
              <div className="space-y-2.5 rounded-lg border border-neutral-200/80 bg-neutral-50/45 p-3 dark:border-neutral-700/70 dark:bg-neutral-900/15">
                <button
                  type="button"
                  onClick={() => setIntentOpen((open) => !open)}
                  className="flex w-full items-center gap-2 text-left"
                >
                  <span className="text-[15px] font-medium text-neutral-700 dark:text-neutral-200">
                    Intent review
                  </span>
                  <span
                    title="The agent's self-reported reason for this action, and whether Consentry found it consistent with what it's actually asking to do."
                    className="inline-flex cursor-help items-center"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <Info className="h-3.5 w-3.5 text-neutral-400" strokeWidth={1.5} />
                  </span>
                  <span className="ml-auto text-neutral-400">
                    {intentOpen
                      ? <ChevronUp className="h-4 w-4" strokeWidth={1.5} />
                      : <ChevronDown className="h-4 w-4" strokeWidth={1.5} />}
                  </span>
                </button>

                {intentOpen && (
                  <div className="space-y-3.5 pt-0.5">
                    {row.declaredIntent && (
                      <div className="space-y-1.5">
                        <span className="block text-[12px] font-medium text-neutral-500 dark:text-neutral-400">
                          Agent&apos;s stated reason
                        </span>
                        <div className="grid grid-cols-[16px_1fr] items-start gap-x-3">
                          <div className="flex justify-center self-stretch">
                            <div className="w-px self-stretch bg-neutral-200 dark:bg-neutral-700" />
                          </div>
                          <p className="text-[14px] leading-relaxed text-neutral-500 dark:text-neutral-400 italic">
                            &ldquo;{row.declaredIntent}&rdquo;
                          </p>
                        </div>
                      </div>
                    )}

                    {matchDescription && row.intentMatch !== 'unknown' && (
                      <div className="space-y-1.5">
                        <span className="block text-[12px] font-medium text-neutral-500 dark:text-neutral-400">
                          Alignment check
                        </span>
                        <div className="grid grid-cols-[16px_1fr] items-start gap-x-3 gap-y-1">
                          <div className="pt-0.5">
                            {row.intentMatch === 'match' && <CheckCircle2 className="w-4 h-4 text-emerald-500" strokeWidth={1.5} />}
                            {row.intentMatch === 'mismatch' && <XCircle className="w-4 h-4 text-red-500" strokeWidth={1.5} />}
                            {row.intentMatch !== 'match' && row.intentMatch !== 'mismatch' && <AlertTriangle className="w-4 h-4 text-amber-500" strokeWidth={1.5} />}
                          </div>
                          <div className="space-y-1">
                            <p className="text-[14px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                              {row.intentMatch === 'match'
                                ? 'Reason aligns with this action.'
                                : row.intentMatch === 'mismatch'
                                  ? 'Reason does not align with this action.'
                                  : 'Reason partially aligns with this action.'}
                            </p>
                            {row.intentMatchReason && (
                              <p className="text-[13px] leading-relaxed text-neutral-400 dark:text-neutral-500">
                                {/[.!?]$/.test(row.intentMatchReason) ? row.intentMatchReason : `${row.intentMatchReason}.`}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Risk details — separated by divider */}
            {row.riskCategory && (
              <>
                <div className="h-px bg-neutral-200 dark:bg-neutral-700/60" />
                <div>
                  <span className="block text-[12px] font-medium text-neutral-500 dark:text-neutral-400 mb-1">
                    Category
                  </span>
                  <p className="text-[14px] text-neutral-500 dark:text-neutral-400">
                    {formatLabel(row.riskCategory)}
                  </p>
                </div>
              </>
            )}
          </div>
        </InfoCard>

        {/* Agent */}
        <InfoCard icon={Bot} label="Agent" value={row.agent ?? '—'} />

        {/* Server */}
        <InfoCard icon={ListChecks} label="Server" value={row.server ? formatServerName(row.server) : '—'} />

        {/* Why this needs review */}
        {(row.policyRulesCount ?? 0) > 0 && (() => {
          const rules = row.policyRules ?? [];
          const LEVELS = ['high', 'medium', 'low'];
          const topLevel = LEVELS.find((l) => rules.some((r) => r.riskLevel === l)) as RiskLevel | undefined;
          return (
            <InfoCard
              icon={ListChecks}
              label="Why this needs review"
              value={topLevel ? <Badge variant="risk" level={topLevel}>{cap(topLevel)}</Badge> : null}
            >
              <RuleList rules={rules} />
            </InfoCard>
          );
        })()}
      </div>

      {/* Full request details */}
      {detailFields.length > 0 && (
        <div className="mt-12">
          <button
            onClick={() => setDetailsOpen((o) => !o)}
            className="flex items-center gap-2 w-full transition-colors mb-3"
          >
            <Typography variant="small" uppercase className="flex-1 text-left">Full request details</Typography>
            {detailsOpen
              ? <ChevronUp className="w-3.5 h-3.5 text-neutral-400" strokeWidth={1.5} />
              : <ChevronDown className="w-3.5 h-3.5 text-neutral-400" strokeWidth={1.5} />}
          </button>
          {detailsOpen && <DetailGrid fields={detailFields} />}
        </div>
      )}
    </SidePanel>
  );
}
