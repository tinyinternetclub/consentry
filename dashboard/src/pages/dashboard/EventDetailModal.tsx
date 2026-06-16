import Modal from '../../components/ui/Modal';
import Badge from '../../components/ui/Badge';
import type { Event } from '../../types';

interface Props {
  event: Event | null;
  onClose: () => void;
}

export default function EventDetailModal({ event, onClose }: Props) {
  if (!event) return null;

  const consent = Array.isArray(event.consent_request)
    ? event.consent_request[0]
    : event.consent_request;

  return (
    <Modal open={!!event} onClose={onClose} title="Event Detail" size="lg">
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Agent" value={event.agent_name} />
          <Field label="Server" value={event.server_name || event.server_id || '—'} />
          <Field label="Tool" value={event.tool_name} />
          <Field label="Trigger" value={event.trigger_source} />
          <Field label="Target" value={event.extracted_target} />
          <Field label="Policy Rule" value={event.policy_rule_triggered} />
          <Field label="Timestamp" value={new Date(event.timestamp).toLocaleString()} />
        </div>

        <div className="flex items-center gap-3">
          <Badge variant="risk" level={event.risk_level}>{event.risk_level} risk</Badge>
          <Badge variant="neutral">{event.risk_category}</Badge>
          {event.resolution && (
            <Badge variant="status" status={event.resolution}>
              {event.resolution.replace('_', ' ')}
            </Badge>
          )}
        </div>

        {consent && (
          <>
            <div className="border-t border-slate-100 pt-4">
              <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
                Consent Request
              </h4>
              <div className="space-y-3">
                <div className="bg-slate-50 rounded-lg p-4 space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-slate-500">Code:</span>
                    <span className="text-xs font-mono text-slate-700">{consent.code}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-slate-500">Type:</span>
                    <span className="text-xs font-mono text-slate-700">{consent.type}</span>
                  </div>
                  <div>
                    <span className="text-xs font-medium text-slate-500">Reason:</span>
                    <p className="text-sm text-slate-700 mt-0.5">{consent.reason}</p>
                  </div>
                </div>

                {consent.risk_context && (
                  <div className="bg-amber-50 border border-amber-100 rounded-lg p-4">
                    <h5 className="text-xs font-semibold text-amber-800 mb-2">Risk Context</h5>
                    <div className="space-y-1">
                      {Object.entries(consent.risk_context).map(([key, val]) => (
                        <div key={key} className="flex gap-2">
                          <span className="text-xs font-medium text-amber-700 capitalize">{key}:</span>
                          <span className="text-xs text-amber-900">{String(val)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {consent.resolution_options && consent.resolution_options.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-slate-500 mb-2">Resolution Options</p>
                    <div className="flex gap-2">
                      {consent.resolution_options.map((opt: string) => (
                        <span
                          key={opt}
                          className="px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-medium text-slate-600"
                        >
                          {opt.replace('_', ' ')}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="text-sm text-slate-900 mt-0.5 font-medium">{value || '—'}</p>
    </div>
  );
}
