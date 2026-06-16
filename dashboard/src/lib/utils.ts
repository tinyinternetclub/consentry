import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Known overrides for backend identifiers that need specific display names.
const LABEL_OVERRIDES: Record<string, string> = {
  bash:        'Bash',
  mcp_call:    'MCP Call',
  mcp:         'MCP',
  api:         'API',
  filesystem_path:  'File System',
  network_target:   'Network',
  shell_command:    'Shell',
  persistence_schedule: 'Persistence',
  unknown: 'Unknown',
  none: 'None',
  sequentialthinking: 'Sequential Thinking',
};

const SERVER_NAME_OVERRIDES: Record<string, string> = {
  filesystem: 'Filesystem',
  github: 'GitHub',
  gmail: 'Gmail',
  gcal: 'Google Calendar',
  notion: 'Notion',
  figma: 'Figma',
  slack: 'Slack',
  canva: 'Canva',
  'obsidian-vault': 'Obsidian Vault',
};

// Converts backend-style identifiers to human-readable display labels.
// Handles snake_case, dot.notation, and mixed forms.
// e.g. "write_file" → "Write File", "shell.exec" → "Shell Exec"
export function formatLabel(value: string): string {
  if (!value) return '';
  const lower = value.toLowerCase();
  if (LABEL_OVERRIDES[lower]) return LABEL_OVERRIDES[lower];
  return value
    .replace(/[_.]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function isServerId(value: string): boolean {
  return /^[a-f0-9]{16}$/i.test(value);
}

export function isOpaqueServerIdentifier(value: string): boolean {
  const trimmed = value.trim();
  const compact = trimmed.replace(/\s+/g, "-");
  return (
    isServerId(trimmed) ||
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      trimmed,
    ) ||
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(compact)
  );
}

export function shortOpaqueIdentifier(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length <= 12) return trimmed;
  return `${trimmed.slice(0, 8)}…${trimmed.slice(-4)}`;
}

export function formatUnknownConnector(value: string): string {
  return `Unknown connector · ${shortOpaqueIdentifier(value)}`;
}

export function formatServerName(value: string): string {
  if (!value) return '';
  const lower = value.toLowerCase();
  if (SERVER_NAME_OVERRIDES[lower]) return SERVER_NAME_OVERRIDES[lower];
  if (isOpaqueServerIdentifier(value)) return value;
  return value
    .replace(/^local-agent-mode-/, '')
    .replace(/[-_.]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Truncates a description to at most `maxSentences` sentences.
 * Splits on sentence-ending punctuation followed by whitespace or end-of-string.
 */
export function truncateToSentences(text: string, maxSentences = 3): string {
  if (!text) return text;
  const sentenceEnd = /[.!?](?:\s|$)/g;
  let count = 0;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = sentenceEnd.exec(text)) !== null) {
    count++;
    lastIndex = match.index + 1; // include the punctuation mark
    if (count >= maxSentences) break;
  }
  if (count === 0) return text; // no sentence breaks — return as-is
  if (count < maxSentences) return text; // fewer sentences than cap — return as-is
  return text.slice(0, lastIndex).trim();
}

// Parses timestamp strings from the dashboard API into Date objects.
// Handles ISO 8601 strings with or without timezone info.
export function parseDashboardTimestamp(value: string): Date {
  const trimmed = value.trim();
  // Detect an explicit timezone: a trailing "Z", or a numeric offset like
  // "+00:00" / "-0700". If present, parse as-is. Otherwise the backend emits
  // space-separated UTC (e.g. "2026-06-08 15:22:31"), so normalize to ISO and
  // append "Z" to treat it as UTC and avoid local-time drift.
  const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/.test(trimmed);
  if (hasTimezone) return new Date(trimmed);
  return new Date(trimmed.replace(' ', 'T') + 'Z');
}
