import fs from 'fs';
import os from 'os';
import path from 'path';

const REGISTRY_BASE = 'https://registry.modelcontextprotocol.io';
const CACHE_PATH = path.join(os.homedir(), '.consentry', 'registry-cache.json');

// ─── Types ─────────────────────────────────────────────────────────────────────

export interface RegistryPackage {
  registry_name?: string;
  name?: string;
  version?: string;
  identifier?: string;        // npm package identifier, e.g. "@modelcontextprotocol/server-github"
  runtime?: string;           // old schema: "npm", "python", etc.
  registryType?: string;      // new schema: "npm", etc.
  package_arguments?: Array<{
    value?: string;
    default_value?: string;
    description?: string;
    is_required?: boolean;
  }>;
  environmentVariables?: Array<{
    name: string;
    description?: string;
    isRequired?: boolean;
    isSecret?: boolean;
  }>;
  transport?: { type: string };
}

export interface RegistryServer {
  id?: string;
  name: string;
  title?: string;
  description?: string;
  packages?: RegistryPackage[];
}

interface RegistryCache {
  fetchedAt: string;
  servers: RegistryServer[];
}

// ─── Cache helpers ──────────────────────────────────────────────────────────────

function loadCache(): RegistryCache | null {
  if (!fs.existsSync(CACHE_PATH)) return null;
  try {
    return JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8')) as RegistryCache;
  } catch {
    return null;
  }
}

function saveCache(cache: RegistryCache): void {
  fs.mkdirSync(path.dirname(CACHE_PATH), { recursive: true });
  fs.writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 2), 'utf8');
}

// ─── Registry API ──────────────────────────────────────────────────────────────

// Search live — used by consentry search when online
export async function fetchSearchResults(query: string): Promise<RegistryServer[]> {
  const url = `${REGISTRY_BASE}/v0.1/servers?search=${encodeURIComponent(query)}&version=latest`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Registry API error: ${res.status} ${res.statusText}`);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = await res.json() as { servers?: any[] };
  return (data.servers ?? []).map((item) => item.server ?? item) as RegistryServer[];
}

// Sync full registry into local cache — used by consentry registry sync
export async function syncRegistryCache(): Promise<number> {
  let allServers: RegistryServer[] = [];
  let offset = 0;
  const limit = 100;

  while (true) {
    const url = `${REGISTRY_BASE}/v0.1/servers?version=latest&limit=${limit}&offset=${offset}`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`Registry API error: ${res.status} ${res.statusText}`);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data = await res.json() as { servers?: any[] };
    const page = (data.servers ?? []).map((item) => item.server ?? item) as RegistryServer[];
    allServers = allServers.concat(page);
    if (page.length < limit) break;
    offset += limit;
  }

  saveCache({ fetchedAt: new Date().toISOString(), servers: allServers });
  return allServers.length;
}

// ─── Local search ──────────────────────────────────────────────────────────────

export function searchCache(query: string): RegistryServer[] {
  const cache = loadCache();
  if (!cache) return [];
  const q = query.toLowerCase();
  return cache.servers.filter(
    (s) =>
      (s.name ?? '').toLowerCase().includes(q) ||
      (s.title ?? '').toLowerCase().includes(q) ||
      (s.description ?? '').toLowerCase().includes(q),
  );
}

export function cacheInfo(): { fetchedAt: string; count: number } | null {
  const cache = loadCache();
  if (!cache) return null;
  return { fetchedAt: cache.fetchedAt, count: cache.servers.length };
}

// ─── Combined search (live → cache fallback) ───────────────────────────────────

export async function search(query: string): Promise<{
  servers: RegistryServer[];
  fromCache: boolean;
}> {
  try {
    const servers = await fetchSearchResults(query);
    return { servers, fromCache: false };
  } catch {
    const servers = searchCache(query);
    return { servers, fromCache: true };
  }
}

// ─── Run command construction ──────────────────────────────────────────────────

// Returns the { command, args } needed to run the underlying server,
// based on the first npm package in its packages list.
export function getRunCommand(server: RegistryServer): { command: string; args: string[]; identifier: string } | null {
  const npmPkg = server.packages?.find(
    (p) => p.registryType === 'npm' || p.runtime === 'npm' ||
           (p.identifier ?? '').includes('/') || (p.identifier ?? '').startsWith('@'),
  ) ?? server.packages?.[0];

  const identifier = npmPkg?.identifier ?? npmPkg?.name;
  if (!identifier) return null;

  return { command: 'npx', args: ['-y', identifier], identifier };
}
