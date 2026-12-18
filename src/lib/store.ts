/** Account-bound, single-flight 15-second presentation cache. Failed and stale results are never data. */
import { api } from './api.ts';
import { captureView, onViewInvalidated } from './viewContext.ts';
import type { AppGrant, CatalogAppEntry } from './catalogView.ts';

export interface ActivityEntry {
  type?: string;
  title?: string;
  action?: string;
  detail?: string;
  ip_address?: string;
  created_at?: string;
}

export interface AuthorizationsResponse {
  apps?: CatalogAppEntry[];
  connected?: AppGrant[];
}

const TTL = 15000;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const cache = new Map<string, { at: number; promise: Promise<any> }>();
let version = 0;

export function resetMeStore(): void {
  version++;
  cache.clear();
}

onViewInvalidated(resetMeStore);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function request<T>(key: string, path: string, select: (data: any) => T, force: boolean): Promise<T> {
  const old = cache.get(key);
  if (!force && old && Date.now() - old.at < TTL) return old.promise as Promise<T>;
  const valid = captureView();
  const started = version;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const entry: { at: number; promise: Promise<T> } = { at: Date.now(), promise: Promise.resolve(undefined as any) };
  entry.promise = api.get(path).then((result) => {
    if (!valid() || started !== version) throw new Error('Account data was superseded');
    if (!result.ok) throw new Error(result.error || 'Information could not be loaded');
    return select(result.data);
  });
  cache.set(key, entry);
  entry.promise.catch(() => {
    if (cache.get(key) === entry) cache.delete(key);
  });
  return entry.promise;
}

export const getActivity = (force = false) =>
  request<ActivityEntry[]>('activity', '/auth/activity', (data) => (data?.activity as ActivityEntry[]) || [], force);

export const getAuthorizations = (force = false) =>
  request<AuthorizationsResponse>('authorizations', '/oauth/authorizations', (data) => (data as AuthorizationsResponse) || {}, force);
