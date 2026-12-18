/** Memory-only UI ownership and render tickets. Never an authentication mechanism. */
import { parsePageAuthuser } from './authuser.ts';

let epoch = 0;
let owner: string | null = null;
let selector: string | null = null;
const revisions = new Map<string, number>();
const listeners = new Set<() => void>();

export function bindViewAccount(
  user: { id?: string } | null | undefined,
  index: string | null = parsePageAuthuser(),
): void {
  const id = user?.id || null;
  if (owner === id && String(selector) === String(index)) return;
  owner = id;
  selector = index;
  invalidateViews();
}

export function invalidateViews(): void {
  epoch++;
  revisions.clear();
  for (const listener of listeners) listener();
}

export function onViewInvalidated(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function captureView(): () => boolean {
  const version = epoch;
  const page = parsePageAuthuser();
  return () => version === epoch && page === parsePageAuthuser();
}

export function beginView(key: string): () => boolean {
  const valid = captureView();
  const revision = (revisions.get(key) || 0) + 1;
  revisions.set(key, revision);
  return () => valid() && revisions.get(key) === revision;
}

export function selectedViewUser(): string | null {
  return owner;
}
