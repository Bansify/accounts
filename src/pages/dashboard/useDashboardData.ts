import { useCallback, useRef, useState } from 'react';
import type { UserProfile } from '../../lib/accounts.ts';
import { api } from '../../lib/api.ts';
import type { SessionRowLike } from '../../lib/displayData.ts';
import { getActivity, getAuthorizations, resetMeStore } from '../../lib/store.ts';
import type { ActivityEntry, AuthorizationsResponse } from '../../lib/store.ts';
import { beginView, invalidateViews } from '../../lib/viewContext.ts';
import type { SecurityOverviewState } from './SecurityTab.tsx';
import type { ParentSectionId } from './shellConfig.ts';

const DEFAULT_OVERVIEW: SecurityOverviewState = {
  loading: true,
  googleText: 'Open to check connected Google account',
  recoverySummary: '',
  hasPartialFailure: false,
};

export function useDashboardData() {
  const [activity, setActivity] = useState<ActivityEntry[] | null>(null);
  const [activityError, setActivityError] = useState(false);

  const [sessions, setSessions] = useState<SessionRowLike[] | null>(null);
  const [sessionsError, setSessionsError] = useState(false);
  const [sessionsLoading, setSessionsLoading] = useState(false);

  const [authData, setAuthData] = useState<AuthorizationsResponse | null>(null);
  const [authError, setAuthError] = useState(false);

  const [appsSummaryCount, setAppsSummaryCount] = useState<number | null>(null);
  const [appsSummaryError, setAppsSummaryError] = useState(false);

  const [securityOverview, setSecurityOverview] =
    useState<SecurityOverviewState>(DEFAULT_OVERVIEW);

  const latestUserRef = useRef<UserProfile | null>(null);

  const resetAllSectionData = useCallback(() => {
    invalidateViews();
    resetMeStore();
    setActivity(null);
    setActivityError(false);
    setSessions(null);
    setSessionsError(false);
    setSessionsLoading(false);
    setAuthData(null);
    setAuthError(false);
    setAppsSummaryCount(null);
    setAppsSummaryError(false);
    setSecurityOverview(DEFAULT_OVERVIEW);
  }, []);

  const fetchActivityData = useCallback(async (force = false) => {
    const current = beginView('activity');
    if (force) resetMeStore();
    setActivityError(false);
    try {
      const rows = await getActivity(force);
      if (!current()) return;
      setActivity(rows);
    } catch {
      if (current()) setActivityError(true);
    }
  }, []);

  const fetchSessionsData = useCallback(async () => {
    const current = beginView('sessions');
    setSessionsLoading(true);
    setSessionsError(false);
    try {
      const result = await api.get<{ sessions?: SessionRowLike[] }>('/auth/sessions');
      if (!current()) return;
      if (!result.ok) throw new Error('Session request failed');
      setSessions(result.data?.sessions || []);
    } catch {
      if (current()) setSessionsError(true);
    } finally {
      if (current()) setSessionsLoading(false);
    }
  }, []);

  const fetchAuthorizationsData = useCallback(async (force = false) => {
    const current = beginView('authorizations');
    if (force) resetMeStore();
    setAuthError(false);
    setAppsSummaryError(false);
    try {
      const data = await getAuthorizations(force);
      if (!current()) return;
      setAuthData(data);
      const count = (data.connected || []).filter((row) => !row.core).length;
      setAppsSummaryCount(count);
    } catch {
      if (current()) {
        setAuthError(true);
        setAppsSummaryError(true);
      }
    }
  }, []);

  const fetchSecurityOverview = useCallback(async (user: UserProfile) => {
    const current = beginView('security-overview');
    const [google, provider] = await Promise.all([
      api.get<{ user_id?: string; links?: unknown[] }>('/auth/google/links'),
      api.get<{ enabled?: boolean }>('/auth/google/config'),
    ]);
    if (!current()) return;

    const googleOwned = google.ok && google.data?.user_id === user.id;
    const count = Array.isArray(google.data?.links) ? google.data.links.length : 0;
    const googleText = googleOwned
      ? (count > 0 ? 'Connected' : 'Not connected') +
        (provider.ok && provider.data?.enabled === false
          ? ' · Unavailable on this site'
          : !provider.ok
            ? ' · Provider status unknown'
            : '')
      : 'Status unavailable · Open to retry';

    const recoverySummary =
      user.recovery_email_verified === true
        ? 'Current recovery address verified'
        : user.recovery_email
          ? 'Current recovery address verification not confirmed'
          : 'No recovery email added';

    setSecurityOverview({
      loading: false,
      googleText,
      recoverySummary,
      hasPartialFailure: !googleOwned || !provider.ok,
    });
  }, []);

  const loadSectionData = useCallback(
    async (section: ParentSectionId, user: UserProfile, force = false) => {
      latestUserRef.current = user;
      if (section === 'home') {
        await fetchActivityData(force);
      } else if (section === 'security') {
        await Promise.all([
          fetchSessionsData(),
          fetchActivityData(force),
          fetchAuthorizationsData(force),
          fetchSecurityOverview(user),
        ]);
      } else if (section === 'data') {
        await fetchActivityData(force);
      } else if (section === 'apps' || section === 'people') {
        await fetchAuthorizationsData(force);
      }
    },
    [
      fetchActivityData,
      fetchAuthorizationsData,
      fetchSecurityOverview,
      fetchSessionsData,
    ],
  );

  return {
    activity,
    activityError,
    sessions,
    sessionsError,
    sessionsLoading,
    authData,
    authError,
    appsSummaryCount,
    appsSummaryError,
    securityOverview,
    resetAllSectionData,
    fetchActivityData,
    fetchSessionsData,
    fetchAuthorizationsData,
    fetchSecurityOverview,
    loadSectionData,
  };
}
