import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";

export interface ActivityFilters {
  search: string;
  level: string[];
  agent: string | null;
  server: string | null;
  category: string[];
  resolution: string[];
  dateFrom: string;
  dateTo: string;
  sortBy: "timestamp" | "agent" | "server" | "tool" | "category" | "risk" | "status" | "resolution";
  sortDir: "asc" | "desc";
  page: number;
  perPage: 10 | 20 | 50;
}

export interface ActivityFilterOptions {
  Level?: string[];
  Agent?: string[];
  Server?: string[];
  Categories?: string[];
  Resolution?: string[];
}

export const DEFAULT_ACTIVITY_FILTERS: ActivityFilters = {
  search: "",
  level: [],
  agent: null,
  server: null,
  category: [],
  resolution: [],
  dateFrom: "",
  dateTo: "",
  sortBy: "timestamp",
  sortDir: "desc",
  page: 1,
  perPage: 10,
};

const PARAM_KEYS = {
  search: "q",
  level: "level",
  agent: "agent",
  server: "server",
  category: "category",
  resolution: "outcome",
  dateFrom: "from",
  dateTo: "to",
  sortBy: "sort",
  sortDir: "dir",
  page: "page",
  perPage: "perPage",
} as const;

function normalizeNullable(value: string | null): string | null {
  return value && value.trim() ? value : null;
}

function normalizeMultiValue(value: string | null): string[] {
  if (!value?.trim()) return [];
  return value.split(",").map((part) => part.trim()).filter(Boolean);
}

function normalizeResolutionValues(value: string | null): string[] {
  const legacyValueMap: Record<string, string> = {
    "Allowed": "allowed",
    "Approved": "approved",
    "Approved for session": "approved_session",
    "Denied": "denied",
    "Blocked": "blocked",
    "Pending": "pending",
    "Expired": "expired",
    allow_once: "approved",
    allow_session: "approved_session",
    deny: "denied",
  };

  return normalizeMultiValue(value).map((entry) => legacyValueMap[entry] ?? entry);
}

function normalizeText(value: string | null): string {
  return value?.trim() ?? "";
}

function normalizeSortBy(value: string | null): ActivityFilters["sortBy"] {
  switch (value) {
    case "agent":
    case "server":
    case "tool":
    case "category":
    case "risk":
    case "status":
    case "resolution":
      return value;
    default:
      return "timestamp";
  }
}

function normalizeSortDir(value: string | null): ActivityFilters["sortDir"] {
  return value === "asc" ? "asc" : "desc";
}

function normalizePage(value: string | null): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

function normalizePerPage(value: string | null): ActivityFilters["perPage"] {
  const parsed = Number(value);
  return parsed === 20 || parsed === 50 ? parsed : 10;
}

function serializeFilterValue(value: string | number): string {
  return String(value);
}

export function countActiveActivityFilters(filters: ActivityFilters) {
  return [
    filters.search.trim() !== "",
    filters.level.length > 0,
    filters.agent !== null,
    filters.server !== null,
    filters.category.length > 0,
    filters.resolution.length > 0,
    filters.dateFrom !== "",
    filters.dateTo !== "",
  ].filter(Boolean).length;
}

export function useActivityFilters() {
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = useMemo<ActivityFilters>(() => ({
    search: normalizeText(searchParams.get(PARAM_KEYS.search)),
    level: normalizeMultiValue(searchParams.get(PARAM_KEYS.level)),
    agent: normalizeNullable(searchParams.get(PARAM_KEYS.agent)),
    server: normalizeNullable(searchParams.get(PARAM_KEYS.server)),
    category: normalizeMultiValue(searchParams.get(PARAM_KEYS.category)),
    resolution: normalizeResolutionValues(searchParams.get(PARAM_KEYS.resolution)),
    dateFrom: normalizeText(searchParams.get(PARAM_KEYS.dateFrom)),
    dateTo: normalizeText(searchParams.get(PARAM_KEYS.dateTo)),
    sortBy: normalizeSortBy(searchParams.get(PARAM_KEYS.sortBy)),
    sortDir: normalizeSortDir(searchParams.get(PARAM_KEYS.sortDir)),
    page: normalizePage(searchParams.get(PARAM_KEYS.page)),
    perPage: normalizePerPage(searchParams.get(PARAM_KEYS.perPage)),
  }), [searchParams]);

  const updateFilters = useCallback((patch: Partial<ActivityFilters>) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      const merged = { ...filters, ...patch };

      const entries: Array<[keyof ActivityFilters, string]> = [
        ["search", PARAM_KEYS.search],
        ["level", PARAM_KEYS.level],
        ["agent", PARAM_KEYS.agent],
        ["server", PARAM_KEYS.server],
        ["category", PARAM_KEYS.category],
        ["resolution", PARAM_KEYS.resolution],
        ["dateFrom", PARAM_KEYS.dateFrom],
        ["dateTo", PARAM_KEYS.dateTo],
        ["sortBy", PARAM_KEYS.sortBy],
        ["sortDir", PARAM_KEYS.sortDir],
        ["page", PARAM_KEYS.page],
        ["perPage", PARAM_KEYS.perPage],
      ];

      for (const [key, param] of entries) {
        const value = merged[key];
        const normalizedValue = Array.isArray(value)
          ? value.filter(Boolean).join(",")
          : typeof value === "string"
            ? value.trim()
            : value;
        const shouldPersist =
          normalizedValue &&
          !(
            (key === "sortBy" && normalizedValue === DEFAULT_ACTIVITY_FILTERS.sortBy) ||
            (key === "sortDir" && normalizedValue === DEFAULT_ACTIVITY_FILTERS.sortDir) ||
            (key === "page" && normalizedValue === DEFAULT_ACTIVITY_FILTERS.page) ||
            (key === "perPage" && normalizedValue === DEFAULT_ACTIVITY_FILTERS.perPage)
          );
        if (shouldPersist) {
          next.set(param, serializeFilterValue(normalizedValue));
        } else {
          next.delete(param);
        }
      }

      return next;
    }, { replace: true });
  }, [filters, setSearchParams]);

  const clearFilters = useCallback(() => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      Object.values(PARAM_KEYS).forEach((key) => next.delete(key));
      return next;
    }, { replace: true });
  }, [setSearchParams]);

  const activeFilterCount = useMemo(
    () => countActiveActivityFilters(filters),
    [filters],
  );

  return {
    filters,
    activeFilterCount,
    hasActiveFilters: activeFilterCount > 0,
    updateFilters,
    clearFilters,
  };
}
