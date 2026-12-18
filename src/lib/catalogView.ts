/** Deduplicate by immutable app ID; catalog membership is not an OAuth grant or availability check. */
import { BANSIFY_SERVICES, BANSIFY_PRODUCTS, isCoreApp } from './apps.ts';

export interface AppGrant {
  id?: string;
  app_id: string;
  name?: string;
  icon?: string;
  core?: boolean;
  scopes?: string[];
  granted_at?: string;
  last_used_at?: string;
}

export interface CatalogAppEntry {
  id: string;
  name: string;
  url?: string;
  homepage?: string;
  icon?: string;
  description?: string;
  publisher?: string;
  core?: boolean;
  grant?: AppGrant;
}

export type AppCatalogView = CatalogAppEntry;

export function buildAppGroups(data: { apps?: CatalogAppEntry[]; connected?: AppGrant[] }) {
  const catalog = new Map<string, CatalogAppEntry>(
    [...BANSIFY_SERVICES, ...BANSIFY_PRODUCTS].map((app) => [app.id, { ...app }]),
  );
  for (const app of data.apps || []) {
    const previous = catalog.get(app.id) || ({} as Partial<CatalogAppEntry>);
    catalog.set(app.id, {
      ...previous,
      ...app,
      url: app.homepage || app.url || previous.url,
      core: app.core || isCoreApp(app.id),
    });
  }
  const grants = new Map<string, AppGrant>((data.connected || []).map((grant) => [grant.app_id, grant]));
  for (const grant of grants.values()) {
    if (!catalog.has(grant.app_id)) {
      catalog.set(grant.app_id, { id: grant.app_id, name: grant.name || grant.app_id, icon: grant.icon });
    }
  }
  const included: CatalogAppEntry[] = [];
  const connected: (CatalogAppEntry & { grant: AppGrant })[] = [];
  const available: CatalogAppEntry[] = [];
  for (const app of catalog.values()) {
    if (isCoreApp(app.id) || app.core || grants.get(app.id)?.core) included.push(app);
    else if (grants.has(app.id)) connected.push({ ...app, grant: grants.get(app.id)! });
    else available.push(app);
  }
  return { included, connected, available };
}

export function safeAppUrl(value: string | null | undefined): string {
  if (!value) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}
