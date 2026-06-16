import { useEffect, useMemo, useState } from "react";
import type { EventRow } from "../../components/ui/EventTable";
import ConsentDetailPanel from "./ConsentDetailPanel";
import type { ConsentRow } from "./ConsentTable";

const PANEL_EXIT_DURATION_MS = 280;

export default function EventDetailPanel({
  row,
  onClose,
}: {
  row: EventRow | null;
  onClose: () => void;
}) {
  const [displayRow, setDisplayRow] = useState<EventRow | null>(row);

  useEffect(() => {
    if (row) {
      setDisplayRow(row);
      return;
    }

    const timeout = window.setTimeout(() => setDisplayRow(null), PANEL_EXIT_DURATION_MS);
    return () => window.clearTimeout(timeout);
  }, [row]);

  const sharedRow = useMemo<ConsentRow | null>(() => {
    if (!displayRow) return null;

    return {
      id: displayRow.id,
      timestamp: displayRow.timestamp,
      timestampValue: displayRow.timestampValue,
      server: displayRow.server,
      connector: displayRow.connector ?? displayRow.server,
      tool: displayRow.tool,
      risk: displayRow.risk,
      summary: displayRow.summary,
      executionSummary: displayRow.executionSummary,
      toolDomain: displayRow.toolDomain,
      operationType: displayRow.operationType,
      targetType: displayRow.targetType,
      targetScope: displayRow.targetScope,
      classificationConfidence: displayRow.classificationConfidence,
      riskSubtype: displayRow.riskSubtype,
      subtypeConfidence: displayRow.subtypeConfidence,
      policyRuleTriggered: displayRow.policyRuleTriggered,
      consentId: displayRow.consentId,
      resolvedAt: displayRow.resolvedAt,
      status:
        displayRow.status === "blocked" && !displayRow.consentId
          ? "blocked"
          : displayRow.resolution ?? displayRow.status ?? "pending",
      resolution:
        displayRow.status === "blocked" && !displayRow.consentId
          ? undefined
          : displayRow.resolution ?? undefined,
      riskCategory: displayRow.category,
      description: displayRow.description,
      gist: displayRow.gist,
      classifiedBy: displayRow.classifiedBy,
      modelUsed: displayRow.modelUsed,
      agent: displayRow.agent,
      triggerSource: displayRow.agentContext,
      declaredIntent: displayRow.declaredIntent,
      declaredIntentTypes: displayRow.declaredIntentTypes,
      intentMatch: displayRow.intentMatch,
      intentMatchReason: displayRow.intentMatchReason,
      intentAnalysisTier: displayRow.intentAnalysisTier,
      reason: displayRow.summary,
    };
  }, [displayRow]);

  return (
    <ConsentDetailPanel
      row={sharedRow}
      open={!!row}
      onClose={onClose}
      kind="event"
    />
  );
}
