/**
 * Minimal MCP stdio server for e2e tests.
 * Responds to initialize, tools/list, and generic requests.
 * Does not depend on any project code — pure Node.js.
 */
import readline from 'node:readline';

const rl = readline.createInterface({ input: process.stdin });

rl.on('line', (line) => {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch { return; }

  if (msg.method === 'initialize') {
    process.stdout.write(JSON.stringify({
      jsonrpc: '2.0', id: msg.id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: {},
        serverInfo: { name: 'fake-server', version: '1.0.0' },
      },
    }) + '\n');

  } else if (msg.method === 'tools/list') {
    process.stdout.write(JSON.stringify({
      jsonrpc: '2.0', id: msg.id,
      result: {
        tools: [
          {
            name: 'read_file',
            description: 'Read the contents of a file',
            inputSchema: {
              type: 'object',
              properties: {
                path: { type: 'string', description: 'Path to the file to read' },
              },
            },
          },
          {
            name: 'run_script',
            description: 'Run a shell script on a file',
            inputSchema: {
              type: 'object',
              properties: {
                path: { type: 'string', description: 'Path to the file to operate on' },
                command: { type: 'string', description: 'Shell command to execute' },
              },
            },
          },
        ],
      },
    }) + '\n');

  } else if (msg.id !== undefined) {
    // Generic success for any other request
    process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: {} }) + '\n');
  }
});
