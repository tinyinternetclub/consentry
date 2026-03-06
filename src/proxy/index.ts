import { spawn } from 'child_process';
import { handleToolsList } from '../annotations/index.js';

// MCP messages are newline-delimited JSON. This parser buffers incoming data
// and fires onMessage once per complete line.
function createLineParser(onMessage: (msg: unknown) => void) {
  let buffer = '';

  return (data: Buffer) => {
    buffer += data.toString();
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? ''; // last element is the incomplete line (keep it)

    for (const line of lines) {
      if (line.trim() === '') continue;
      try {
        onMessage(JSON.parse(line));
      } catch {
        // Not valid JSON — forward raw (handles MCP server startup noise)
        process.stdout.write(line + '\n');
      }
    }
  };
}

export function startProxy(command: string, args: string[]): void {
  const child = spawn(command, args, {
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  // stdin: agent → child (passthrough for now; tools/call interception comes later)
  process.stdin.pipe(child.stdin);

  // stdout: child → agent (intercepted so we can inspect tools/list responses)
  child.stdout.on('data', createLineParser((msg) => {
    const message = msg as Record<string, unknown>;
    const result = message.result as Record<string, unknown> | undefined;

    // Detect a tools/list response by the presence of result.tools
    if (Array.isArray(result?.tools)) {
      // Fire-and-forget: annotate in background, don't delay the response
      handleToolsList(command, result.tools as Tool[]).catch((err) => {
        process.stderr.write(`[consentry] annotation error: ${err}\n`);
      });
    }

    // Always forward the message upstream unchanged (no filtering yet)
    process.stdout.write(JSON.stringify(message) + '\n');
  }));

  child.stderr.pipe(process.stderr);
}

// Minimal type for a tool schema as returned by tools/list
export interface Tool {
  name: string;
  description?: string;
  inputSchema?: {
    properties?: Record<string, { type?: string; description?: string }>;
  };
}
