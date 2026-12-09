export type WorkspaceTab = 'overview' | 'rainfall' | 'drought' | 'validation';
export type AppViewMode = 'landing' | 'dashboard';

export interface ParsedAppRoute {
  mode: AppViewMode;
  tab: WorkspaceTab;
}

const VALID_TABS: readonly WorkspaceTab[] = ['overview', 'rainfall', 'drought', 'validation'];

export function isWorkspaceTab(value: string | null | undefined): value is WorkspaceTab {
  return Boolean(value && (VALID_TABS as readonly string[]).includes(value));
}

export function parseAppRoute(pathname: string, search: string): ParsedAppRoute {
  const params = new URLSearchParams(search);
  const viewParam = params.get('view');
  const autostart = params.get('autostart') === '1';
  const normalizedPath = pathname.replace(/\/+$/, '') || '/';

  if (isWorkspaceTab(viewParam)) {
    return { mode: 'dashboard', tab: viewParam };
  }

  if (autostart || normalizedPath === '/dashboard') {
    return { mode: 'dashboard', tab: 'overview' };
  }

  return { mode: 'landing', tab: 'overview' };
}

export function buildAppUrl(mode: AppViewMode, tab: WorkspaceTab = 'overview'): string {
  if (mode === 'landing') {
    return '/';
  }
  if (tab === 'overview') {
    return '/dashboard';
  }
  return `/dashboard?view=${encodeURIComponent(tab)}`;
}
