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

export function formatServerName(value: string): string {
  if (!value) return '';
  const lower = value.toLowerCase();
  if (SERVER_NAME_OVERRIDES[lower]) return SERVER_NAME_OVERRIDES[lower];
  if (isServerId(value)) return value;
  return value
    .replace(/^local-agent-mode-/, '')
    .replace(/[-_.]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

// Parses timestamp strings from the dashboard API into Date objects.
// Handles ISO 8601 strings with or without timezone info.
export function parseDashboardTimestamp(value: string): Date {
  // If the string has no timezone suffix, treat as UTC to avoid local-time drift.
  const normalized = /[Z+\-]\d*$/.test(value.trim()) ? value : value + 'Z';
  return new Date(normalized);
}
