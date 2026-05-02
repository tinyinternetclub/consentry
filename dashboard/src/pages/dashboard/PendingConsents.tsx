import { ShieldAlert, Clock } from 'lucide-react';
import { useConsentRequests } from '../../hooks/useSupabase';
import Badge from '../../components/ui/Badge';
import EmptyState from '../../components/ui/EmptyState';

export default function PendingConsents() {
  const { requests, loading } = useConsentRequests('pending');

  if (loading) {
    return (
      <div className="p-8 flex justify-center">
        <div className="w-6 h-6 border-2 border-teal-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (requests.length === 0) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="No pending consents"
        description="All clear. No actions awaiting your approval."
      />
    );
  }

  const formatTime = (ts: string) => {
    const d = new Date(ts);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };

  return (
    <div className="divide-y divide-slate-100">
      {requests.map((req) => {
        const event = (req as unknown as Record<string, unknown>).event as Record<string, string> | undefined;
        return (
          <div key={req.id} className="px-5 py-4 hover:bg-slate-50 transition-colors">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center flex-shrink-0 mt-0.5">
                <ShieldAlert className="w-4 h-4 text-amber-500" />
              </div>
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-slate-900 truncate">
                    {event?.tool_name || 'Unknown tool'}
                  </p>
                  <div className="flex items-center gap-1 text-xs text-slate-400 flex-shrink-0">
                    <Clock className="w-3 h-3" />
                    {formatTime(req.created_at)}
                  </div>
                </div>
                <p className="text-xs text-slate-500 truncate">{req.reason}</p>
                <div className="flex items-center gap-1.5">
                  <Badge variant="status" status="pending">pending</Badge>
                  <span className="text-xs text-slate-400">code {req.code}</span>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
