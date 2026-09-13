import { loadConsentryConfig, saveConsentryConfig, type ConsentryConfig } from "../hooks/config.js";

const DURATION_RE = /^(\d+)(m|h|d)?$/i;

export interface ActivePause {
  active: true;
  until: Date;
  remainingMs: number;
}

export interface InactivePause {
  active: false;
  until?: Date;
}

export type PauseStatus = ActivePause | InactivePause;

export function parsePauseDuration(value: string): number | null {
  const match = DURATION_RE.exec(value.trim());
  if (!match) return null;

  const amount = Number(match[1]);
  if (!Number.isSafeInteger(amount) || amount <= 0) return null;

  const unit = (match[2] ?? "h").toLowerCase();
  const multiplier =
    unit === "m" ? 60_000 :
    unit === "h" ? 60 * 60_000 :
    unit === "d" ? 24 * 60 * 60_000 :
    null;

  return multiplier ? amount * multiplier : null;
}

export function getPauseStatus(config: ConsentryConfig = loadConsentryConfig(), now = new Date()): PauseStatus {
  const rawUntil = config.pause?.until;
  if (!rawUntil) return { active: false };

  const until = new Date(rawUntil);
  if (Number.isNaN(until.getTime())) return { active: false };

  const remainingMs = until.getTime() - now.getTime();
  if (remainingMs <= 0) return { active: false, until };

  return { active: true, until, remainingMs };
}

export function isConsentryPaused(config?: ConsentryConfig): boolean {
  return getPauseStatus(config).active;
}

export function pauseConsentry(durationMs: number, now = new Date()): ActivePause {
  const until = new Date(now.getTime() + durationMs);
  const config = loadConsentryConfig();
  saveConsentryConfig({
    ...config,
    pause: {
      ...(config.pause ?? {}),
      until: until.toISOString(),
    },
  });
  return { active: true, until, remainingMs: durationMs };
}

export function resumeConsentry(): void {
  const config = loadConsentryConfig();
  saveConsentryConfig({
    ...config,
    pause: {
      ...(config.pause ?? {}),
      until: null,
    },
  });
}

export function formatPauseRemaining(ms: number): string {
  const totalMinutes = Math.max(1, Math.ceil(ms / 60_000));
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;
  const parts: string[] = [];
  if (days) parts.push(`${days}d`);
  if (hours) parts.push(`${hours}h`);
  if (minutes || parts.length === 0) parts.push(`${minutes}m`);
  return parts.join(" ");
}
