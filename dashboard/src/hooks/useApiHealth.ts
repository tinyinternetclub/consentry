import { useState, useEffect } from 'react';

export type ApiHealth = 'checking' | 'online' | 'offline';

const POLL_INTERVAL_MS = 7000;
const TIMEOUT_MS = 3000;

export function useApiHealth(enabled = true): ApiHealth {
  const [status, setStatus] = useState<ApiHealth>('checking');

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;

    async function check() {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), TIMEOUT_MS);

      try {
        console.log('[useApiHealth] Checking /api/status...');
        const res = await fetch('/api/status', {
          signal: controller.signal,
          cache: 'no-store',
        });
        if (cancelled) {
          console.log('[useApiHealth] Cancelled, ignoring response');
          return;
        }

        const contentType = res.headers.get('content-type') || 'none';
        console.log('[useApiHealth] Response:', { status: res.status, contentType, ok: res.ok });

        // Only trust a real 200 JSON response from the backend.
        if (res.status === 200 && contentType.includes('application/json')) {
          console.log('[useApiHealth] Setting status to: online');
          setStatus('online');
        } else {
          console.log('[useApiHealth] Setting status to: offline');
          setStatus('offline');
        }
      } catch (err) {
        console.log('[useApiHealth] Fetch error:', err);
        if (!cancelled) {
          console.log('[useApiHealth] Setting status to: offline (error)');
          setStatus('offline');
        }
      } finally {
        window.clearTimeout(timeoutId);
      }
    }

    check();

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        check();
      }
    }, POLL_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        check();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [enabled]);

  return status;
}
