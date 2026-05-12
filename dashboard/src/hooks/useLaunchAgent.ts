import { useState, useEffect, useCallback } from 'react';
import { api } from '../lib/api';

export type LaunchAgentState = {
  installed: boolean;
  loading: boolean;
  error: string | null;
};

export type UseLaunchAgentResult = LaunchAgentState & {
  enable: () => Promise<void>;
  disable: () => Promise<void>;
};

/**
 * Hook for managing the Consentry LaunchAgent (macOS auto-start functionality).
 * Provides state and methods to enable/disable auto-start at login.
 */
export function useLaunchAgent(enabled = true): UseLaunchAgentResult {
  const [state, setState] = useState<LaunchAgentState>({
    installed: false,
    loading: false,
    error: null,
  });

  // Check initial status
  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;

    async function checkStatus() {
      try {
        const result = await api.get<{ installed: boolean }>('/daemon/launch-agent');
        if (!cancelled) {
          setState((s) => ({ ...s, installed: result.installed, error: null }));
        }
      } catch (err) {
        if (!cancelled) {
          setState((s) => ({
            ...s,
            error: err instanceof Error ? err.message : 'Failed to check launch agent status',
          }));
        }
      }
    }

    checkStatus();

    return () => {
      cancelled = true;
    };
  }, [enabled]);

  const enable = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));

    // Optimistic update
    setState({ installed: true, loading: true, error: null });

    try {
      await api.post('/daemon/launch-agent');
      setState((s) => ({ ...s, loading: false, error: null }));
    } catch (err) {
      // Revert on error
      setState({
        installed: false,
        loading: false,
        error: err instanceof Error ? err.message : 'Failed to enable auto-start',
      });
    }
  }, []);

  const disable = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));

    // Optimistic update
    setState({ installed: false, loading: true, error: null });

    try {
      await api.del('/daemon/launch-agent');
      setState((s) => ({ ...s, loading: false, error: null }));
    } catch (err) {
      // Revert on error
      setState({
        installed: true,
        loading: false,
        error: err instanceof Error ? err.message : 'Failed to disable auto-start',
      });
    }
  }, []);

  return {
    ...state,
    enable,
    disable,
  };
}
