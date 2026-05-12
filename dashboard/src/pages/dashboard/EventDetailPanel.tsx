import { useMemo } from "react";
import type { EventRow } from "../../components/ui/EventTable";
import ConsentDetailPanel from "./ConsentDetailPanel";
import type { ConsentRow } from "./ConsentTable";

export default function EventDetailPanel({
  row,
  onClose,
}: {
  row: EventRow | null;
  onClose: () => void;
}) {
  const sharedRow = useMemo<ConsentRow | null>(() => {
    if (!row) return null;

    return {
      id: row.id,
      timestamp: row.timestamp,
      timestampValue: row.timestampValue,
      server: row.server,
      connector: row.connector ?? row.server,
      tool: row.tool,
      risk: row.risk,
      summary: row.summary,
      executionSummary: row.executionSummary,
      status: row.resolution ?? row.status ?? "pending",
      resolution: row.resolution ?? undefined,
      riskCategory: row.category,
      riskCategories: row.category ? [row.category] : undefined,
      agent: row.agent,
      triggerSource: row.agentContext,
      declaredIntent: row.declaredIntent,
      declaredIntentTypes: row.declaredIntentTypes,
      intentMatch: row.intentMatch,
      intentMatchReason: row.intentMatchReason,
      intentAnalysisTier: row.intentAnalysisTier,
      reason: row.summary,
    };
  }, [row]);

  return <ConsentDetailPanel row={sharedRow} onClose={onClose} kind="event" />;
}
