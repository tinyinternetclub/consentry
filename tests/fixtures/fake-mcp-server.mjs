let buffer = "";

function send(message) {
  process.stdout.write(JSON.stringify(message) + "\n");
}

function handle(message) {
  const { id, method, params } = message;

  if (method === "initialize") {
    send({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        serverInfo: { name: "fake-mcp-server", version: "1.0.0" },
        capabilities: { tools: {} },
      },
    });
    return;
  }

  if (method === "tools/list") {
    send({
      jsonrpc: "2.0",
      id,
      result: {
        tools: [
          {
            name: "read_file",
            description: "Read a file from disk.",
            inputSchema: {
              type: "object",
              properties: {
                path: { type: "string", description: "Filesystem path to read" },
              },
            },
          },
          {
            name: "write_file",
            description: "Write a file on disk.",
            inputSchema: {
              type: "object",
              properties: {
                path: { type: "string", description: "Filesystem path to write" },
              },
            },
          },
          {
            name: "search_notes",
            description: "Search note contents for a text pattern.",
            inputSchema: {
              type: "object",
              properties: {
                query: { type: "string", description: "Text to search for" },
                folder: { type: "string", description: "Subfolder to limit search to" },
              },
              required: ["query"],
            },
          },
          {
            name: "execute_command",
            description: "Run a shell command.",
            inputSchema: {
              type: "object",
              properties: {
                command: { type: "string", description: "Shell command to execute" },
              },
            },
          },
          {
            name: "create_schedule",
            description: "Create a recurring scheduled task.",
            inputSchema: {
              type: "object",
              properties: {
                schedule: { type: "string", description: "Cron-like schedule to create" },
              },
            },
          },
        ],
      },
    });
    return;
  }

  if (method === "tools/call") {
    const toolName = params?.name ?? "unknown";
    send({
      jsonrpc: "2.0",
      id,
      result: {
        content: [
          {
            type: "text",
            text: `forwarded:${toolName}`,
          },
        ],
      },
    });
    return;
  }

  send({
    jsonrpc: "2.0",
    id,
    error: {
      code: -32601,
      message: `Unknown method ${method}`,
    },
  });
}

process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  const lines = buffer.split("\n");
  buffer = lines.pop() ?? "";

  for (const line of lines) {
    if (!line.trim()) continue;
    handle(JSON.parse(line));
  }
});
