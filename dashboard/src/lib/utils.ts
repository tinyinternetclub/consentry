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
  filesystem:  'Filesystem',
  smart_home:  'Smart Home',
  data_access: 'Data Access',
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