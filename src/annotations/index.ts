import crypto from 'crypto';
import { getDb } from '../db/index.js';
import type { Tool } from '../proxy/index.js';

type RiskType = 'filesystem_path' | 'network_target' | 'shell_command' | 'persistence_schedule' | 'unknown';
type Confidence = 'high' | 'medium' | 'low' | 'none';

interface Classification {
  riskType: RiskType;
  confidence: Confidence;
}

export function classifyArgument(argName: string, description: string = ''): Classification {
  // TODO: implement heuristic rules from spec section 2.3
  return { riskType: 'unknown', confidence: 'none' };
}
// ─────────────────────────────────────────────────────────────────────────────

// Called by the proxy whenever a tools/list response is intercepted.
// Stores one annotation row per argument of each tool.
export async function handleToolsList(serverCommand: string, tools: Tool[]): Promise<void> {
  const db = getDb();
  const serverId = crypto.createHash('sha256').update(serverCommand).digest('hex').slice(0, 16);

  const insert = db.prepare(`
    INSERT OR REPLACE INTO tool_annotations
      (id, server_id, tool_name, argument_name, risk_type, confidence, source, created_at, updated_at)
    VALUES
      (@id, @serverId, @toolName, @argName, @riskType, @confidence, 'heuristic', datetime('now'), datetime('now'))
  `);

  const insertMany = db.transaction((rows: Parameters<typeof insert.run>[0][]) => {
    for (const row of rows) insert.run(row);
  });

  const rows = [];

  for (const tool of tools) {
    const properties = tool.inputSchema?.properties ?? {};

    for (const [argName, argSchema] of Object.entries(properties)) {
      const { riskType, confidence } = classifyArgument(argName, argSchema.description);

      rows.push({
        id: crypto.randomUUID(),
        serverId,
        toolName: tool.name,
        argName,
        riskType,
        confidence,
      });
    }
  }

  insertMany(rows);

  process.stderr.write(`[consentry] annotated ${tools.length} tools (${rows.length} arguments) for server ${serverId}\n`);
}
