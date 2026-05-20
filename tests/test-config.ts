import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { parseConfiguredMcpServers, wrapAllOpenClaw } from "../src/config/index.js";

test("parses Claude Desktop MCP servers into generic configured-server descriptors", () => {
  const servers = parseConfiguredMcpServers(
    "claude_desktop_config",
    JSON.stringify({
      mcpServers: {
        github: {
          command: "npx",
          args: ["-y", "@modelcontextprotocol/server-github"],
        },
      },
    }),
    "/tmp/claude_desktop_config.json",
  );

  assert.equal(servers.length, 1);
  assert.deepEqual(servers[0], {
    name: "github",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-github"],
    entry: {
      command: "npx",
      args: ["-y", "@modelcontextprotocol/server-github"],
    },
    clientSurface: "claude_desktop",
    integrationType: "mcp_stdio",
    configSource: "claude_desktop_config",
    policyEnforcementPath: "stdio_proxy",
    supportsWrapping: true,
    configPath: "/tmp/claude_desktop_config.json",
  });
});

test("parses OpenClaw agent MCP servers into generic configured-server descriptors", () => {
  const servers = parseConfiguredMcpServers(
    "openclaw_config",
    JSON.stringify({
      agents: {
        researcher: {
          mcpServers: {
            filesystem: {
              command: "uvx",
              args: ["mcp-server-filesystem"],
            },
          },
        },
      },
    }),
    "/tmp/openclaw.json",
  );

  assert.equal(servers.length, 1);
  assert.equal(servers[0]?.name, "filesystem");
  assert.equal(servers[0]?.agentName, "researcher");
  assert.equal(servers[0]?.clientSurface, "openclaw_agent");
  assert.equal(servers[0]?.configSource, "openclaw_config");
  assert.equal(servers[0]?.policyEnforcementPath, "stdio_proxy");
});

test("parses current OpenClaw top-level MCP servers into generic configured-server descriptors", () => {
  const servers = parseConfiguredMcpServers(
    "openclaw_config",
    JSON.stringify({
      mcp: {
        servers: {
          "sequential-thinking": {
            command: "consentry",
            args: ["wrap", "--", "npx", "-y", "@modelcontextprotocol/server-sequential-thinking"],
          },
        },
      },
    }),
    "/tmp/openclaw.json",
  );

  assert.equal(servers.length, 1);
  assert.equal(servers[0]?.name, "sequential-thinking");
  assert.equal(servers[0]?.clientSurface, "openclaw_agent");
  assert.equal(servers[0]?.configSource, "openclaw_config");
  assert.equal(servers[0]?.policyEnforcementPath, "stdio_proxy");
});

test("parses PicoClaw MCP servers into generic configured-server descriptors", () => {
  const servers = parseConfiguredMcpServers(
    "picoclaw_config",
    JSON.stringify({
      tools: {
        mcp: {
          servers: {
            notion: {
              command: "docker",
              args: ["run", "--rm", "mcp/notion"],
            },
          },
        },
      },
    }),
    "/tmp/picoclaw.json",
  );

  assert.equal(servers.length, 1);
  assert.equal(servers[0]?.name, "notion");
  assert.equal(servers[0]?.clientSurface, "picoclaw");
  assert.equal(servers[0]?.configSource, "picoclaw_config");
  assert.equal(servers[0]?.supportsWrapping, false);
  assert.equal(servers[0]?.policyEnforcementPath, "client_managed");
});

test("parses ZeroClaw-style TOML MCP servers into generic configured-server descriptors", () => {
  const servers = parseConfiguredMcpServers(
    "zeroclaw_config",
    `
[mcp_servers.filesystem]
command = "npx"
args = ["-y", "@modelcontextprotocol/server-filesystem"]

[mcp_servers.remote]
url = "https://example.com/mcp"
transport = "streamable-http"
`,
    "/tmp/zeroclaw/config.toml",
  );

  assert.equal(servers.length, 2);
  assert.equal(servers[0]?.name, "filesystem");
  assert.equal(servers[0]?.integrationType, "mcp_stdio");
  assert.equal(servers[0]?.clientSurface, "zeroclaw");
  assert.equal(servers[0]?.configSource, "zeroclaw_config");

  assert.equal(servers[1]?.name, "remote");
  assert.equal(servers[1]?.command, "mcp_streamable_http:https://example.com/mcp");
  assert.equal(servers[1]?.integrationType, "mcp_streamable_http");
  assert.equal(servers[1]?.supportsWrapping, false);
});

test("parses current ZeroClaw inline MCP server list into generic configured-server descriptors", () => {
  const servers = parseConfiguredMcpServers(
    "zeroclaw_config",
    `
[mcp]
enabled = true
servers = [{ name = "sequential-thinking", transport = "stdio", command = "consentry", args = ["wrap", "--", "npx", "-y", "@modelcontextprotocol/server-sequential-thinking"] }]
`,
    "/tmp/zeroclaw/config.toml",
  );

  assert.equal(servers.length, 1);
  assert.equal(servers[0]?.name, "sequential-thinking");
  assert.equal(servers[0]?.command, "consentry");
  assert.equal(servers[0]?.integrationType, "mcp_stdio");
  assert.equal(servers[0]?.clientSurface, "zeroclaw");
  assert.equal(servers[0]?.configSource, "zeroclaw_config");
});

test("wrapAllOpenClaw wraps stdio servers per agent without touching existing wrapped entries", () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "consentry-openclaw-"));
  const configPath = path.join(tempDir, "openclaw.json");

  fs.writeFileSync(
    configPath,
    JSON.stringify({
      agents: {
        researcher: {
          mcpServers: {
            filesystem: {
              command: "uvx",
              args: ["mcp-server-filesystem"],
            },
            github: {
              command: "consentry",
              args: ["wrap", "--agent-name", "researcher", "--", "npx", "-y", "@modelcontextprotocol/server-github"],
            },
          },
        },
      },
    }),
    "utf8",
  );

  const result = wrapAllOpenClaw(configPath);
  assert.deepEqual(result.wrapped, ["researcher/filesystem"]);
  assert.deepEqual(result.alreadyWrapped, ["researcher/github"]);

  const updated = JSON.parse(fs.readFileSync(configPath, "utf8")) as {
    agents: Record<string, { mcpServers: Record<string, { command: string; args: string[] }> }>;
  };

  assert.equal(updated.agents.researcher.mcpServers.filesystem.command, "consentry");
  assert.deepEqual(updated.agents.researcher.mcpServers.filesystem.args, [
    "wrap",
    "--agent-name",
    "researcher",
    "--",
    "uvx",
    "mcp-server-filesystem",
  ]);
  assert.equal(updated.agents.researcher.mcpServers.github.command, "consentry");

  fs.rmSync(tempDir, { recursive: true, force: true });
});
