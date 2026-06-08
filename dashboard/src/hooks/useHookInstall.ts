import { useState, useEffect, useCallback } from 'react';
import { api } from '../lib/api';

export type HookInstallState = {
  installed: boolean;
  loading: boolean;
  error: string | null;
};

export type UseHookInstallResult = HookInstallState & {
  install: () => Promise<void>;
};

/**
 * Hook for managing the Consentry Claude Code PreToolUse hook
 * (`consentry hook` in ~/.claude/settings.json).
 *
 * Initial installed state is read from the shared `/clients/detected`
 * endpoint (`claudeCode` is `isHookRegistered()` on the backend), so we
 * don't add a second status endpoint. Installation POSTs to `/hook/install`,
 * which is idempotent.
 */
export function useHookInstall(enabled = true): UseHookInstallResult {
  const [state, setState] = useState<HookInstallState>({
    installed: false,
    loading: false,
    error: null,
  });

  // Check initial status from the detected-clients endpoint.
  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;

    async function checkStatus() {
      try {
        const result = await api.get<{ claudeCode: boolean }>('/clients/detected');
        if (!cancelled) {
          setState((s) => ({ ...s, installed: result.claudeCode, error: null }));
        }
      } catch (err) {
        if (!cancelled) {
          setState((s) => ({
            ...s,
            error: err instanceof Error ? err.message : 'Failed to check hook status',
          }));
        }
      }
    }

    checkStatus();

    return () => {
      cancelled = true;
    };
  }, [enabled]);

  const install = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));

    try {
      const result = await api.post<{ installed: boolean; alreadyPresent: boolean }>(
        '/hook/install',
      );
      setState({ installed: result.installed, loading: false, error: null });
    } catch (err) {
      setState({
        installed: false,
        loading: false,
        error: err instanceof Error ? err.message : 'Failed to install the hook',
      });
    }
  }, []);

  return {
    ...state,
    install,
  };
}
