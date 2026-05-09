import type { ElementType, ReactNode } from 'react';
import { AlertCircle, WifiOff, Loader2 } from 'lucide-react';

interface ErrorStateProps {
  title?: string;
  description?: ReactNode;
  error?: string | Error | null;
  action?: ReactNode;
  size?: 'default' | 'lg';
  className?: string;
  /**
   * If true, assumes the error is due to API/backend being unavailable.
   * When not provided, auto-detects based on error message.
   */
  isBackendError?: boolean;
}

/**
 * Detects if an error is likely due to the backend/API being unavailable.
 * This helps show more helpful error messages to users.
 */
export function isBackendUnavailableError(error: string | Error | null | undefined): boolean {
  if (!error) return false;
  
  const errorStr = error instanceof Error ? error.message : String(error);
  const lowerError = errorStr.toLowerCase();
  
  // Common patterns indicating backend is down
  return (
    lowerError.includes('failed to fetch') ||
    lowerError.includes('networkerror') ||
    lowerError.includes('network error') ||
    lowerError.includes('connrefused') ||
    lowerError.includes('econnrefused') ||
    lowerError.includes('connection refused') ||
    lowerError.includes('connection reset') ||
    lowerError.includes('cannot connect') ||
    lowerError.includes('unreachable') ||
    lowerError.includes('timeout') ||
    lowerError.includes('econnreset') ||
    lowerError.includes('enetunreach') ||
    lowerError.includes('abort') ||
    // HTTP 5xx errors when backend is down
    errorStr.includes('500') ||
    errorStr.includes('502') ||
    errorStr.includes('503') ||
    errorStr.includes('504')
  );
}

/**
 * Get human-readable error message based on error type.
 */
export function getErrorMessage(error: string | Error | null | undefined, context?: string): string {
  if (!error) return 'An unexpected error occurred.';
  
  const errorStr = error instanceof Error ? error.message : String(error);
  
  if (isBackendUnavailableError(error)) {
    return 'Unable to load data. The backend API may not be running. Check the backend service and logs.';
  }
  
  if (context) {
    return `Could not load ${context}. ${errorStr}`;
  }
  
  return errorStr;
}

function isComponent(icon: ElementType | ReactNode): icon is ElementType {
  return typeof icon === 'function' || (typeof icon === 'object' && icon !== null && '$$typeof' in icon && 'render' in icon);
}

export default function ErrorState({ 
  title, 
  description, 
  error,
  action, 
  size = 'default', 
  className = '',
  isBackendError: forceBackendError 
}: ErrorStateProps) {
  const isBackendError = forceBackendError ?? isBackendUnavailableError(error);
  
  // Default messages based on error type
  const defaultTitle = isBackendError ? 'Connection lost' : 'Something went wrong';
  const defaultDescription = isBackendError 
    ? <>Unable to load data.<br />The backend API may not be running, or a server-side error may have occurred.<br />Check the backend service and logs.</>
    : <>Unable to load this data.<br />You may need to refresh or try again later.</>;
  
  const displayTitle = title ?? defaultTitle;
  const displayDescription = description ?? defaultDescription;
  
  // Choose icon based on error type
  const Icon = isBackendError ? WifiOff : AlertCircle;
  
  if (size === 'lg') {
    return (
      <div className={`-mt-5 pt-8 pb-9 flex flex-col items-center gap-2 ${className}`}>
        <Icon className="h-[54px] w-[54px] text-neutral-300 dark:text-neutral-700" strokeWidth={0.4} aria-hidden="true" />
        <div className="text-center">
          <p className="text-[14px] font-medium text-neutral-500 dark:text-neutral-400">
            {displayTitle}
          </p>
          <p className="mt-1 text-[13px] text-neutral-400 dark:text-neutral-500">
            {displayDescription}
          </p>
          {error && !isBackendError && (
            <p className="mt-2 text-[11px] text-neutral-400 dark:text-neutral-600 font-mono bg-neutral-100 dark:bg-neutral-800 px-2 py-1 rounded">
              {error instanceof Error ? error.message : String(error)}
            </p>
          )}
        </div>
        {action && <div className="mt-3">{action}</div>}
      </div>
    );
  }

  return (
    <div className={`flex flex-col items-center justify-center py-20 px-4 ${className}`}>
      <div className="w-9 h-9 rounded-xl bg-red-50 dark:bg-red-900/20 flex items-center justify-center mb-5">
        <Icon className="w-[18px] h-[18px] text-red-500 dark:text-red-400" />
      </div>
      <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 mb-1">{displayTitle}</h3>
      <p className="text-sm text-neutral-500 dark:text-neutral-400 text-center max-w-sm">{displayDescription}</p>
      {error && !isBackendError && (
        <p className="mt-3 text-xs text-neutral-400 dark:text-neutral-500 text-center max-w-sm font-mono bg-neutral-100 dark:bg-neutral-800 px-2 py-1 rounded">
          {error instanceof Error ? error.message : String(error)}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
