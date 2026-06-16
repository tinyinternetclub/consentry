import { useState } from 'react';
import { Clock, ChevronDown, ChevronRight } from 'lucide-react';
import { useSessions, useEvents } from '../../hooks/useDashboardApi';
import Badge from '../../components/ui/Badge';
import StatusDot from '../../components/ui/StatusDot';
import EmptyState from '../../components/ui/EmptyState';
import EventDetailModal from './EventDetailModal';
import { useTimeFormat } from '../../context/TimeFormatContext';
import type { Event } from '../../types';

export default function SessionTimeline() {
  const { sessions, loading } = useSessions();
  const { events } = useEvents();
  const { formatTime: formatTimeCtx } = useTimeFormat();
  const [expandedSession, setExpandedSession] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);

  if (loading) {
    return (
      <div className="p-8 flex justify-center">
        <div className="w-6 h-6 border-2 border-teal-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (sessions.length === 0) {
    return (
      <EmptyState
        icon={Clock}
        title="No sessions yet"
        description="Sessions will appear here once agents start running."
      />
    );
  }

  const getSessionEvents = (sessionId: string) => events.filter((e) => e.session_id === sessionId);

  const formatTime = (ts: string) => formatTimeCtx(new Date(ts));

  const formatDate = (ts: string) => {
    const d = new Date(ts);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };

  return (
    <>
      <div className="divide-y divide-slate-100">
        {sessions.map((session) => {
          const isExpanded = expandedSession === session.id;
          const sessionEvents = getSessionEvents(session.id);
          const agentName = session.agent?.name || 'Unknown Agent';

          return (
            <div key={session.id}>
              <button
                onClick={() => setExpandedSession(isExpanded ? null : session.id)}
                className="w-full px-5 py-4 flex items-center gap-3 hover:bg-slate-50 transition-colors text-left"
              >
                <StatusDot status={session.status} pulse={session.status === 'active'} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-slate-900 truncate">{agentName}</p>
                    <Badge variant="status" status={session.trigger_source}>
                      {session.trigger_source}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {formatDate(session.started_at)} at {formatTime(session.started_at)}
                    {session.ended_at && ` - ${formatTime(session.ended_at)}`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-400">{sessionEvents.length} events</span>
                  {isExpanded ? (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  )}
                </div>
              </button>

              {isExpanded && sessionEvents.length > 0 && (
                <div className="px-5 pb-4">
                  <div className="ml-3 border-l-2 border-slate-200 pl-4 space-y-2">
                    {sessionEvents.map((event) => (
                      <button
                        key={event.id}
                        onClick={() => setSelectedEvent(event)}
                        className="w-full text-left p-3 rounded-lg bg-slate-50 hover:bg-slate-100 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <StatusDot status={event.resolution || 'pending'} />
                            <span className="text-sm font-medium text-slate-700 truncate">
                              {event.tool_name}
                            </span>
                            <Badge variant="risk" level={event.risk_level}>
                              {event.risk_level}
                            </Badge>
                          </div>
                          <span className="text-xs text-slate-400 flex-shrink-0">
                            {formatTime(event.timestamp)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1 truncate">
                          {event.policy_rule_triggered} — {event.extracted_target}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {isExpanded && sessionEvents.length === 0 && (
                <div className="px-5 pb-4 text-center">
                  <p className="text-xs text-slate-400 py-4">No events in this session</p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <EventDetailModal event={selectedEvent} onClose={() => setSelectedEvent(null)} />
    </>
  );
}
