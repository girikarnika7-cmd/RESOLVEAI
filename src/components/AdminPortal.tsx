import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  ChevronDown,
  ChevronUp,
  Cpu,
  LayoutDashboard,
  ListFilter,
  MoreVertical,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  AnalyticsOverview,
  AuthUser,
  IncidentSummary,
  NotificationItem,
} from '../shared/types';
import {
  INCIDENT_CATEGORIES,
  isResolvedByAI,
} from '../shared/triageRules';
import { PortalShell, type BottomNavItem } from './PortalShell';
import { IncidentDetailView } from './IncidentDetailView';
import { ProfileView } from './ProfileView';
import { PriorityLabel, StatusIndicator, formatDateTime, formatShortDate } from './StatusBadge';
import { TrendLineChart } from './TrendLineChart';

type AdminTab = 'dashboard' | 'incidents' | 'investigations' | 'escalations' | 'analytics';
type AdminScreen =
  | { kind: 'tab'; tab: AdminTab }
  | { kind: 'profile' }
  | {
      kind: 'detail';
      incidentId: number;
      defaultOpenSection?: 'runbook' | 'execution' | 'verification' | null;
    };

interface AdminPortalProps {
  user: AuthUser;
  onUserUpdated: (user: AuthUser) => void;
  onLogout: () => void;
}

export function AdminPortal({ user, onUserUpdated, onLogout }: AdminPortalProps) {
  const [history, setHistory] = useState<AdminScreen[]>([
    { kind: 'tab', tab: 'dashboard' },
  ]);
  const currentScreen = history[history.length - 1];

  const [incidents, setIncidents] = useState<IncidentSummary[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsOverview | null>(null);
  const [trendDays, setTrendDays] = useState<7 | 30 | 90>(30);
  const [investigations, setInvestigations] = useState<
    Awaited<ReturnType<typeof api.getAIInvestigations>>['investigations']
  >([]);
  const [escalations, setEscalations] = useState<
    Awaited<ReturnType<typeof api.getEscalations>>['escalations']
  >([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Incident Management Filters
  const [catFilter, setCatFilter] = useState('All');
  const [prioFilter, setPrioFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'ai_resolved' | 'escalated'>('all');
  const [dateFilter, setDateFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Expandable investigation IDs & section filter
  const [expandedInvIds, setExpandedInvIds] = useState<Record<number, boolean>>({});
  const [invSectionFilter, setInvSectionFilter] = useState<'all' | 'ai_resolved' | 'awaiting_human'>('all');
  // Three-dot menu open incidentId
  const [openMenuId, setOpenMenuId] = useState<number | null>(null);

  const loadData = async (daysOverride = trendDays) => {
    try {
      const [incRes, anaRes, invRes, escRes, notifRes] = await Promise.all([
        api.listIncidents(),
        api.getAnalytics(daysOverride),
        api.getAIInvestigations(),
        api.getEscalations(),
        api.getNotifications(),
      ]);
      setIncidents(incRes.incidents);
      setAnalytics(anaRes);
      setInvestigations(invRes.investigations);
      setEscalations(escRes.escalations);
      setNotifications(notifRes.notifications);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load admin portal data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData(trendDays);
    const timer = window.setInterval(() => {
      void loadData(trendDays);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [trendDays]);

  const pushScreen = (screen: AdminScreen) => {
    setOpenMenuId(null);
    setHistory((prev) => [...prev, screen]);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleBack = () => {
    setOpenMenuId(null);
    setHistory((prev) => {
      if (prev.length > 1) return prev.slice(0, -1);
      return [{ kind: 'tab', tab: 'dashboard' }];
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const navigateWithFilters = (opts: {
    category?: string;
    priority?: string;
    status?: string;
    scope?: 'all' | 'ai_resolved' | 'escalated';
    tab?: AdminTab;
  }) => {
    setCatFilter(opts.category ?? 'All');
    setPrioFilter(opts.priority ?? 'All');
    setStatusFilter(opts.status ?? 'All');
    setScopeFilter(opts.scope ?? 'all');
    setDateFilter('');
    setSearchQuery('');
    pushScreen({ kind: 'tab', tab: opts.tab ?? 'incidents' });
  };

  const navItems: BottomNavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'incidents', label: 'Incidents', icon: <ListFilter className="w-4 h-4" /> },
    {
      id: 'investigations',
      label: 'AI Investigation',
      shortLabel: 'AI Triage',
      icon: <Cpu className="w-4 h-4" />,
    },
    {
      id: 'escalations',
      label: 'Escalations',
      icon: <AlertTriangle className="w-4 h-4" />,
      badgeCount: escalations.length,
    },
    { id: 'analytics', label: 'Analytics', icon: <BarChart3 className="w-4 h-4" /> },
  ];

  const activeNavId =
    currentScreen.kind === 'tab'
      ? currentScreen.tab
      : currentScreen.kind === 'detail'
      ? 'incidents'
      : 'dashboard';

  const pageTitle =
    currentScreen.kind === 'profile'
      ? 'Administrator Profile'
      : currentScreen.kind === 'detail'
      ? 'Incident Inspection'
      : currentScreen.tab === 'dashboard'
      ? 'Operations Dashboard'
      : currentScreen.tab === 'incidents'
      ? 'Incident Management'
      : currentScreen.tab === 'investigations'
      ? 'AI Investigation'
      : currentScreen.tab === 'escalations'
      ? 'Escalations'
      : 'Analytics & Reports';

  // Filtered incidents for Incident Management
  const filteredIncidents = incidents.filter((inc) => {
    if (catFilter !== 'All' && inc.category !== catFilter) return false;
    if (prioFilter !== 'All' && inc.priority !== prioFilter) return false;
    if (statusFilter === 'Open') {
      if (['AI Resolved', 'Resolved', 'Closed'].includes(inc.status)) return false;
    } else if (statusFilter === 'EscalatedGroup') {
      if (!['Escalated', 'Awaiting Human Action'].includes(inc.status)) return false;
    } else if (statusFilter !== 'All' && inc.status !== statusFilter) {
      return false;
    }
    if (scopeFilter === 'ai_resolved') {
      if (!isResolvedByAI(inc)) return false;
    } else if (scopeFilter === 'escalated') {
      if (!['Escalated', 'Awaiting Human Action'].includes(inc.status)) return false;
    }
    if (dateFilter && !inc.createdAt.startsWith(dateFilter)) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        inc.ticketCode.toLowerCase().includes(q) ||
        inc.title.toLowerCase().includes(q) ||
        inc.description.toLowerCase().includes(q) ||
        inc.reporterName.toLowerCase().includes(q) ||
        inc.reporterEmail.toLowerCase().includes(q) ||
        (inc.subcategory ?? '').toLowerCase().includes(q) ||
        (inc.assignedRunbookCode ?? '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const exportCsv = () => {
    const header = [
      'Incident ID',
      'Title',
      'Category',
      'Subcategory',
      'Priority',
      'Severity',
      'Runbook',
      'Status',
      'Resolution Method',
      'Created At',
      'Resolved At',
    ];
    const rows = incidents.map((i) => [
      i.ticketCode,
      `"${i.title.replace(/"/g, '""')}"`,
      `"${i.category ?? ''}"`,
      `"${i.subcategory ?? ''}"`,
      i.priority,
      i.severity ?? '',
      i.assignedRunbookCode ?? '',
      i.status,
      i.resolutionMethod ?? '',
      i.createdAt,
      i.resolvedAt ?? '',
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `resolvecore-analytics-${trendDays}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const recentAiResolved = incidents
    .filter((i) => isResolvedByAI(i))
    .slice(0, 4);

  const aiResolvedInvestigations = investigations.filter(
    (i) =>
      i.status === 'AI Resolved' ||
      i.resolutionMethod === 'AI' ||
      ((i.status === 'Resolved' || i.status === 'Closed') && !i.escalationReason)
  );
  const awaitingHumanInvestigations = investigations.filter((i) =>
    ['Escalated', 'Awaiting Human Action'].includes(i.status)
  );

  // Group Section A by Category -> Subcategory
  const groupedAiResolved = aiResolvedInvestigations.reduce<
    Record<string, Record<string, typeof investigations>>
  >((acc, inv) => {
    const cat = inv.category || 'Uncategorized';
    const sub = inv.subcategory || 'General';
    if (!acc[cat]) acc[cat] = {};
    if (!acc[cat][sub]) acc[cat][sub] = [];
    acc[cat][sub].push(inv);
    return acc;
  }, {});

  // Group Section B by Category
  const groupedAwaitingHuman = awaitingHumanInvestigations.reduce<
    Record<string, typeof investigations>
  >((acc, inv) => {
    const cat = inv.category || 'Uncategorized';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(inv);
    return acc;
  }, {});

  const totalInvestigated = investigations.filter(
    (i) => i.detectedCause || i.aiSummary
  ).length;
  const aiResolvedCount = aiResolvedInvestigations.length;
  const currentlyInvestigating = investigations.filter((i) =>
    [
      'Submitted',
      'AI Investigating',
      'Runbook Selected',
      'Executing',
      'In Progress',
      'Verification Pending',
    ].includes(i.status)
  ).length;
  const escalatedInvCount = awaitingHumanInvestigations.length;

  return (
    <PortalShell
      user={user}
      pageTitle={pageTitle}
      onBack={handleBack}
      navItems={navItems}
      activeNavId={activeNavId}
      onSelectNav={(id) => pushScreen({ kind: 'tab', tab: id as AdminTab })}
      onOpenProfile={() => pushScreen({ kind: 'profile' })}
      notifications={notifications}
      onNotificationClick={async (item) => {
        await api.markNotificationRead(item.id).catch(() => {});
        await loadData();
        if (item.incidentId) {
          pushScreen({ kind: 'detail', incidentId: item.incidentId });
        }
      }}
      onMarkAllRead={async () => {
        await api.markAllNotificationsRead();
        await loadData();
      }}
    >
      {loadError && (
        <div className="mb-5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
          {loadError}
        </div>
      )}

      {/* PROFILE */}
      {currentScreen.kind === 'profile' && (
        <ProfileView
          user={user}
          onUserUpdated={onUserUpdated}
          onLogout={onLogout}
        />
      )}

      {/* DETAIL VIEW */}
      {currentScreen.kind === 'detail' && (
        <IncidentDetailView
          incidentId={currentScreen.incidentId}
          userRole="admin"
          defaultOpenSection={currentScreen.defaultOpenSection ?? null}
          onUpdated={() => loadData(trendDays)}
        />
      )}

      {/* ADMIN DASHBOARD */}
      {currentScreen.kind === 'tab' && currentScreen.tab === 'dashboard' && (
        <div className="space-y-6">
          {/* 5 Compact Clickable Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            <button
              type="button"
              onClick={() => navigateWithFilters({})}
              className="text-left rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] hover:bg-[#E8F2F0]/45 p-4 transition-colors cursor-pointer"
            >
              <p className="text-xs font-medium text-[#68747C]">Total Incidents</p>
              <p className="text-2xl font-semibold text-[#27323A] mt-1.5 tabular-nums">
                {loading ? '—' : analytics?.totalIncidents ?? 0}
              </p>
              <p className="text-[11px] text-[#167C72] mt-1">All recorded tickets</p>
            </button>

            <button
              type="button"
              onClick={() => navigateWithFilters({ status: 'Open' })}
              className="text-left rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] hover:bg-[#E8F2F0]/45 p-4 transition-colors cursor-pointer"
            >
              <p className="text-xs font-medium text-[#68747C]">Open Incidents</p>
              <p className="text-2xl font-semibold text-[#27323A] mt-1.5 tabular-nums">
                {loading ? '—' : analytics?.openIncidents ?? 0}
              </p>
              <p className="text-[11px] text-[#68747C] mt-1">Active lifecycle</p>
            </button>

            <button
              type="button"
              onClick={() => navigateWithFilters({ scope: 'ai_resolved' })}
              className="text-left rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] hover:bg-[#E8F2F0]/45 p-4 transition-colors cursor-pointer"
            >
              <p className="text-xs font-medium text-[#68747C]">AI Resolved</p>
              <p className="text-2xl font-semibold text-[#167C72] mt-1.5 tabular-nums">
                {loading ? '—' : analytics?.aiResolvedIncidents ?? 0}
              </p>
              <p className="text-[11px] text-[#68747C] mt-1">No approval needed</p>
            </button>

            <button
              type="button"
              onClick={() =>
                navigateWithFilters({ status: 'EscalatedGroup', tab: 'escalations' })
              }
              className="text-left rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] hover:bg-[#E8F2F0]/45 p-4 transition-colors cursor-pointer"
            >
              <p className="text-xs font-medium text-[#68747C]">Escalated Incidents</p>
              <p className="text-2xl font-semibold text-[#B45309] mt-1.5 tabular-nums">
                {loading ? '—' : analytics?.escalatedIncidents ?? 0}
              </p>
              <p className="text-[11px] text-[#68747C] mt-1">Requires admin</p>
            </button>

            <button
              type="button"
              onClick={() =>
                navigateWithFilters({ status: 'Awaiting Human Action', tab: 'escalations' })
              }
              className="text-left rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] hover:bg-[#E8F2F0]/45 p-4 transition-colors cursor-pointer col-span-2 sm:col-span-1"
            >
              <p className="text-xs font-medium text-[#68747C]">
                Awaiting Human Action
              </p>
              <p className="text-2xl font-semibold text-[#B91C1C] mt-1.5 tabular-nums">
                {loading ? '—' : analytics?.awaitingHumanAction ?? 0}
              </p>
              <p className="text-[11px] text-[#B91C1C] mt-1">Open Escalations queue</p>
            </button>
          </div>

          {/* Trend Graph with 7 / 30 / 90 days */}
          <section className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-semibold text-[#27323A]">
                  Incident Volume &amp; AI Resolution Trend
                </h2>
                <p className="text-xs text-[#68747C]">
                  Live operational incident telemetry
                </p>
              </div>
              <div className="inline-flex items-center gap-1 rounded-lg border border-[#DDE2E0] bg-[#F4F5F3] p-1">
                {([7, 30, 90] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setTrendDays(d)}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      trendDays === d
                        ? 'bg-[#FFFFFF] text-[#167C72] shadow-xs'
                        : 'text-[#68747C] hover:text-[#27323A]'
                    }`}
                  >
                    Last {d} Days
                  </button>
                ))}
              </div>
            </div>
            <TrendLineChart data={analytics?.trends ?? []} showEscalated />
          </section>

          {/* Clickable Category & Priority Overviews */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <section className="lg:col-span-2 rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-semibold text-[#27323A]">
                  Incident Category Overview
                </h3>
                <span className="text-xs text-[#68747C]">
                  Click a category to filter
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(analytics?.byCategory ?? []).map((cat) => (
                  <button
                    key={cat.category}
                    type="button"
                    onClick={() => navigateWithFilters({ category: cat.category })}
                    className="text-left rounded-lg border border-[#DDE2E0] bg-[#F4F5F3]/50 hover:bg-[#E8F2F0] px-3.5 py-2.5 transition-colors space-y-1 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#27323A] truncate">
                        {cat.category}
                      </span>
                      <span className="text-xs font-semibold text-[#167C72] tabular-nums shrink-0">
                        {cat.count} total
                      </span>
                    </div>
                    <p className="text-[11px] text-[#68747C] tabular-nums">
                      AI Resolved: {cat.aiResolved} · Awaiting Admin: {cat.awaitingAdmin} · Investigating: {cat.investigating} · Resolved: {cat.resolved}
                    </p>
                  </button>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-semibold text-[#27323A]">
                  Priority Overview
                </h3>
              </div>
              <div className="space-y-2.5">
                {(analytics?.byPriority ?? []).map((pr) => (
                  <button
                    key={pr.priority}
                    type="button"
                    onClick={() => navigateWithFilters({ priority: pr.priority })}
                    className="w-full text-left rounded-lg border border-[#DDE2E0] bg-[#F4F5F3]/50 hover:bg-[#E8F2F0] px-4 py-3 transition-colors flex items-center justify-between cursor-pointer"
                  >
                    <PriorityLabel priority={pr.priority} />
                    <span className="text-sm font-semibold text-[#27323A] tabular-nums">
                      {pr.count}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          </div>

          {/* Recent Incident Activity & Recent AI Resolution Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-semibold text-[#27323A]">
                  Recent Incident Activity
                </h3>
                <button
                  type="button"
                  onClick={() => navigateWithFilters({})}
                  className="text-xs font-medium text-[#167C72] hover:text-[#12665E] cursor-pointer"
                >
                  View All
                </button>
              </div>
              <div className="divide-y divide-[#DDE2E0]">
                {(analytics?.recentActivities ?? []).length === 0 ? (
                  <p className="py-8 text-center text-sm text-[#68747C]">
                    No incident events recorded yet.
                  </p>
                ) : (
                  (analytics?.recentActivities ?? []).map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() =>
                        pushScreen({ kind: 'detail', incidentId: act.incidentId })
                      }
                      className="w-full text-left py-3 px-2 -mx-2 rounded-lg hover:bg-[#E8F2F0]/55 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#167C72]">
                          {act.activityLabel}
                        </p>
                        <p className="text-sm font-medium text-[#27323A] truncate mt-0.5">
                          {act.title}
                        </p>
                        <p className="text-xs text-[#68747C] mt-0.5 truncate">
                          <span className="font-mono">{act.ticketCode}</span>
                          <span className="mx-1.5">·</span>
                          <span>{act.category || 'Classifying'}</span>
                          <span className="mx-1.5">·</span>
                          <span>{act.actor}</span>
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <StatusIndicator status={act.status} />
                        <p className="text-[11px] text-[#68747C] mt-0.5 tabular-nums">
                          {formatDateTime(act.createdAt)}
                        </p>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </section>

            <section className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-semibold text-[#27323A]">
                  Recent AI Resolution Activity
                </h3>
                <button
                  type="button"
                  onClick={() => navigateWithFilters({ scope: 'ai_resolved' })}
                  className="text-xs font-medium text-[#167C72] hover:text-[#12665E] cursor-pointer"
                >
                  View All
                </button>
              </div>
              {recentAiResolved.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#68747C]">
                  No autonomous AI resolutions recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-[#DDE2E0]">
                  {recentAiResolved.map((inc) => (
                    <button
                      key={inc.id}
                      type="button"
                      onClick={() => pushScreen({ kind: 'detail', incidentId: inc.id })}
                      className="w-full text-left py-3 px-2 -mx-2 rounded-lg hover:bg-[#E8F2F0]/55 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-semibold text-[#167C72]">
                          {inc.ticketCode} · {inc.assignedRunbookCode}
                        </span>
                        <span className="text-[#68747C]">
                          {formatShortDate(inc.resolvedAt || inc.updatedAt)}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-[#27323A] mt-0.5 truncate">
                        {inc.title}
                      </p>
                      {inc.resolutionSummary && (
                        <p className="text-xs text-[#68747C] mt-1 line-clamp-2">
                          {inc.resolutionSummary}
                        </p>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ADMINISTRATOR — INCIDENT MANAGEMENT */}
      {currentScreen.kind === 'tab' && currentScreen.tab === 'incidents' && (
        <div className="space-y-5">
          {/* Working Filter Bar */}
          <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div className="relative lg:col-span-2">
                <Search className="w-4 h-4 text-[#68747C] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ID, title, reporter, runbook..."
                  className="w-full rounded-lg border border-[#DDE2E0] pl-9 pr-3 py-2 text-xs text-[#27323A] focus:outline-none focus:border-[#167C72]"
                />
              </div>

              <select
                aria-label="Filter by category"
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                className="rounded-lg border border-[#DDE2E0] bg-[#FFFFFF] px-2.5 py-2 text-xs text-[#27323A] focus:outline-none focus:border-[#167C72]"
              >
                <option value="All">All Categories</option>
                {INCIDENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by priority"
                value={prioFilter}
                onChange={(e) => setPrioFilter(e.target.value)}
                className="rounded-lg border border-[#DDE2E0] bg-[#FFFFFF] px-2.5 py-2 text-xs text-[#27323A] focus:outline-none focus:border-[#167C72]"
              >
                <option value="All">All Priorities</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>

              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-[#DDE2E0] bg-[#FFFFFF] px-2.5 py-2 text-xs text-[#27323A] focus:outline-none focus:border-[#167C72]"
              >
                <option value="All">All Statuses</option>
                <option value="Open">Open</option>
                <option value="Submitted">Submitted</option>
                <option value="AI Investigating">AI Investigating</option>
                <option value="In Progress">In Progress</option>
                <option value="AI Resolved">AI Resolved</option>
                <option value="Resolved">Resolved</option>
                <option value="Escalated">Escalated</option>
                <option value="Awaiting Human Action">Awaiting Human Action</option>
              </select>

              <input
                type="date"
                aria-label="Filter by date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="rounded-lg border border-[#DDE2E0] bg-[#FFFFFF] px-2.5 py-2 text-xs text-[#27323A] focus:outline-none focus:border-[#167C72]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'all', label: 'All Tickets' },
                  { id: 'ai_resolved', label: 'AI Resolved' },
                  { id: 'escalated', label: 'Escalated' },
                ].map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() =>
                      setScopeFilter(s.id as 'all' | 'ai_resolved' | 'escalated')
                    }
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      scopeFilter === s.id
                        ? 'bg-[#167C72] text-white'
                        : 'bg-[#F4F5F3] text-[#68747C] hover:text-[#27323A]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  setCatFilter('All');
                  setPrioFilter('All');
                  setStatusFilter('All');
                  setScopeFilter('all');
                  setDateFilter('');
                  setSearchQuery('');
                }}
                className="text-xs font-medium text-[#167C72] hover:underline cursor-pointer"
              >
                Clear Filters
              </button>
            </div>
          </div>

          {/* Desktop Table */}
          <div className="hidden lg:block rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] overflow-x-auto">
            {filteredIncidents.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#68747C]">
                No incidents match the selected filters.
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#DDE2E0] bg-[#F4F5F3]/70 text-xs font-medium text-[#68747C]">
                    <th className="py-3 px-3.5">Incident ID</th>
                    <th className="py-3 px-3.5">Employee</th>
                    <th className="py-3 px-3.5">Problem Description</th>
                    <th className="py-3 px-3.5">Category &amp; Subcategory</th>
                    <th className="py-3 px-3.5">AI Result &amp; Actions</th>
                    <th className="py-3 px-3.5">Status</th>
                    <th className="py-3 px-3.5">Escalation Reason</th>
                    <th className="py-3 px-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDE2E0] text-sm">
                  {filteredIncidents.map((inc) => (
                    <tr key={inc.id} className="hover:bg-[#E8F2F0]/55 transition-colors align-top">
                      <td className="py-3 px-3.5 font-mono text-xs font-semibold text-[#27323A] tabular-nums whitespace-nowrap">
                        <div>{inc.ticketCode}</div>
                        <div className="text-[11px] font-normal text-[#68747C] mt-0.5">
                          {formatShortDate(inc.createdAt)}
                        </div>
                      </td>
                      <td className="py-3 px-3.5 text-xs whitespace-nowrap">
                        <p className="font-medium text-[#27323A]">{inc.reporterName}</p>
                        <p className="text-[#68747C] text-[11px]">{inc.reporterEmail}</p>
                      </td>
                      <td className="py-3 px-3.5 max-w-[240px]">
                        <p className="text-xs font-semibold text-[#27323A] truncate">
                          {inc.title}
                        </p>
                        <p className="text-[11px] text-[#68747C] line-clamp-2 mt-0.5">
                          {inc.description}
                        </p>
                      </td>
                      <td className="py-3 px-3.5 text-xs">
                        {inc.category ? (
                          <div>
                            <button
                              type="button"
                              onClick={() => setCatFilter(inc.category!)}
                              className="text-left font-medium text-[#27323A] hover:text-[#167C72] hover:underline cursor-pointer"
                            >
                              {inc.category}
                            </button>
                            {inc.subcategory && (
                              <p className="text-[11px] text-[#167C72]">
                                {inc.subcategory}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-[#68747C]">Classifying...</span>
                        )}
                      </td>
                      <td className="py-3 px-3.5 text-xs max-w-[230px]">
                        <p className="text-[#27323A] line-clamp-2">
                          {inc.aiSummary || inc.resolutionSummary || 'Investigating...'}
                        </p>
                        {inc.actionsExecuted.length > 0 ? (
                          <p className="text-[11px] text-[#167C72] mt-0.5 truncate">
                            {inc.actionsExecuted.length} action(s) performed
                          </p>
                        ) : inc.assignedRunbookCode ? (
                          <p className="font-mono text-[11px] text-[#68747C] mt-0.5">
                            {inc.assignedRunbookCode}
                          </p>
                        ) : null}
                      </td>
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setStatusFilter(inc.status)}
                          className="cursor-pointer hover:underline"
                        >
                          <StatusIndicator status={inc.status} />
                        </button>
                        <div className="mt-1">
                          <PriorityLabel priority={inc.priority} />
                        </div>
                      </td>
                      <td className="py-3 px-3.5 text-xs text-[#68747C] max-w-[200px]">
                        {inc.escalationReason ? (
                          <span className="text-[#991B1B] line-clamp-2">
                            {inc.escalationReason}
                          </span>
                        ) : (
                          <span>—</span>
                        )}
                      </td>
                      <td className="py-3 px-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            pushScreen({ kind: 'detail', incidentId: inc.id })
                          }
                          className="text-xs font-medium text-[#167C72] hover:text-[#12665E] cursor-pointer"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Mobile/Tablet Cards */}
          <div className="lg:hidden space-y-3">
            {filteredIncidents.map((inc) => (
              <button
                key={inc.id}
                type="button"
                onClick={() => pushScreen({ kind: 'detail', incidentId: inc.id })}
                className="w-full text-left rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-4 space-y-2 hover:bg-[#E8F2F0]/40 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[#27323A]">
                    {inc.ticketCode} · {inc.reporterName}
                  </span>
                  <StatusIndicator status={inc.status} />
                </div>
                <p className="text-sm font-medium text-[#27323A]">{inc.title}</p>
                <p className="text-xs text-[#68747C] line-clamp-2">{inc.description}</p>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#68747C]">
                  <span>
                    {inc.category || 'Classifying'}
                    {inc.subcategory ? ` / ${inc.subcategory}` : ''}
                  </span>
                  <span>·</span>
                  <PriorityLabel priority={inc.priority} />
                </div>
                {inc.escalationReason && (
                  <p className="text-[11px] text-[#991B1B] line-clamp-2">
                    Escalation: {inc.escalationReason}
                  </p>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ADMINISTRATOR — AI INVESTIGATION */}
      {currentScreen.kind === 'tab' && currentScreen.tab === 'investigations' && (
        <div className="space-y-6">
          {/* Top 4 AI Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-4">
              <p className="text-xs text-[#68747C]">Total Investigated by AI</p>
              <p className="text-2xl font-semibold text-[#27323A] mt-1 tabular-nums">
                {totalInvestigated}
              </p>
            </div>
            <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-4">
              <p className="text-xs text-[#68747C]">Successfully Resolved by AI</p>
              <p className="text-2xl font-semibold text-[#167C72] mt-1 tabular-nums">
                {aiResolvedCount}
              </p>
            </div>
            <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-4">
              <p className="text-xs text-[#68747C]">Currently Investigating</p>
              <p className="text-2xl font-semibold text-[#B45309] mt-1 tabular-nums">
                {currentlyInvestigating}
              </p>
            </div>
            <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-4">
              <p className="text-xs text-[#68747C]">Escalated to Administrators</p>
              <p className="text-2xl font-semibold text-[#B91C1C] mt-1 tabular-nums">
                {escalatedInvCount}
              </p>
            </div>
          </div>

          {/* Section Filter Tabs */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-1.5">
            {[
              { id: 'all', label: `All Investigations (${investigations.length})` },
              {
                id: 'ai_resolved',
                label: `Successfully Resolved by AI (${aiResolvedInvestigations.length})`,
              },
              {
                id: 'awaiting_human',
                label: `Not Resolved by AI – Awaiting Human Action (${awaitingHumanInvestigations.length})`,
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() =>
                  setInvSectionFilter(
                    tab.id as 'all' | 'ai_resolved' | 'awaiting_human'
                  )
                }
                className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  invSectionFilter === tab.id
                    ? 'bg-[#167C72] text-white'
                    : 'text-[#68747C] hover:text-[#27323A] hover:bg-[#F4F5F3]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* SECTION A: SUCCESSFULLY RESOLVED BY AI (GROUPED BY CATEGORY -> SUBCATEGORY) */}
          {(invSectionFilter === 'all' || invSectionFilter === 'ai_resolved') && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#27323A]">
                  Section A: Successfully Resolved by AI
                </h2>
                <span className="text-xs font-medium text-[#167C72] tabular-nums">
                  {aiResolvedInvestigations.length} incident(s)
                </span>
              </div>

              {aiResolvedInvestigations.length === 0 ? (
                <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-8 text-center text-sm text-[#68747C]">
                  No incidents resolved automatically by AI yet.
                </div>
              ) : (
                Object.entries(groupedAiResolved).map(([category, subMap]) => (
                  <div
                    key={category}
                    className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-5 space-y-4"
                  >
                    <h3 className="text-sm font-semibold text-[#27323A] pb-2 border-b border-[#DDE2E0]">
                      {category}
                    </h3>

                    {Object.entries(subMap).map(([subcategory, items]) => (
                      <div key={subcategory} className="space-y-3">
                        <p className="text-xs font-semibold text-[#167C72]">
                          Subcategory: {subcategory} ({items.length})
                        </p>

                        <div className="space-y-3">
                          {items.map((inv) => {
                            const expanded = Boolean(expandedInvIds[inv.incidentId]);
                            const steps =
                              inv.troubleshootingSteps.length > 0
                                ? inv.troubleshootingSteps
                                : inv.executionLogs.map(
                                    (l) => `${l.stepName} — ${l.output}`
                                  );
                            return (
                              <div
                                key={inv.incidentId}
                                className="rounded-lg border border-[#DDE2E0] bg-[#F4F5F3]/55 p-4 space-y-2.5 text-xs"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-mono font-semibold text-[#27323A]">
                                      {inv.ticketCode}
                                    </span>
                                    <span>·</span>
                                    <span className="font-medium text-[#27323A]">
                                      {inv.reporterName}
                                    </span>
                                    <span>·</span>
                                    <span className="text-[#68747C]">
                                      {inv.category}
                                    </span>
                                  </div>
                                  <StatusIndicator status={inv.status} />
                                </div>

                                <p className="text-sm font-semibold text-[#27323A]">
                                  {inv.title}
                                </p>
                                <p className="text-[#68747C] leading-relaxed">
                                  <span className="font-medium text-[#27323A]">
                                    Problem Description:
                                  </span>{' '}
                                  {inv.description}
                                </p>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                                  <div>
                                    <p className="font-medium text-[#27323A]">
                                      AI Investigation Summary
                                    </p>
                                    <p className="text-[#68747C] mt-0.5 leading-relaxed">
                                      {inv.aiSummary || 'Completed automated diagnostics.'}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="font-medium text-[#27323A]">
                                      Root Cause
                                    </p>
                                    <p className="text-[#68747C] mt-0.5 leading-relaxed">
                                      {inv.detectedCause || 'Transient state identified.'}
                                    </p>
                                  </div>
                                </div>

                                {steps.length > 0 && (
                                  <div>
                                    <p className="font-medium text-[#27323A] mb-1">
                                      Resolution Steps
                                    </p>
                                    <ol className="list-decimal list-inside space-y-0.5 text-[#68747C]">
                                      {steps.map((s, idx) => (
                                        <li key={idx}>{s}</li>
                                      ))}
                                    </ol>
                                  </div>
                                )}

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                                  <div>
                                    <p className="font-medium text-[#27323A]">
                                      Verification Result
                                    </p>
                                    <p className="text-[#15803D] mt-0.5">
                                      {inv.verification
                                        ? `${inv.verification.actualResult} (${inv.verification.evidence})`
                                        : 'Verified automatically'}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="font-medium text-[#27323A]">
                                      Resolution Date
                                    </p>
                                    <p className="text-[#68747C] mt-0.5 tabular-nums">
                                      {inv.resolvedAt
                                        ? formatDateTime(inv.resolvedAt)
                                        : formatDateTime(inv.createdAt)}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#DDE2E0]">
                                  <button
                                    type="button"
                                    aria-expanded={expanded}
                                    onClick={() =>
                                      setExpandedInvIds((prev) => ({
                                        ...prev,
                                        [inv.incidentId]: !prev[inv.incidentId],
                                      }))
                                    }
                                    className="inline-flex items-center gap-1 font-medium text-[#167C72] hover:underline cursor-pointer"
                                  >
                                    <span>Execution Telemetry</span>
                                    {expanded ? (
                                      <ChevronUp className="w-3.5 h-3.5" />
                                    ) : (
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      pushScreen({
                                        kind: 'detail',
                                        incidentId: inv.incidentId,
                                      })
                                    }
                                    className="font-medium text-[#27323A] hover:text-[#167C72] cursor-pointer"
                                  >
                                    Open Full Ticket
                                  </button>
                                </div>

                                {expanded && inv.executionLogs.length > 0 && (
                                  <div className="pt-2 space-y-1.5">
                                    {inv.executionLogs.map((l) => (
                                      <div
                                        key={l.stepIndex}
                                        className="rounded border border-[#DDE2E0] bg-[#FFFFFF] px-3 py-1.5 flex items-center justify-between gap-2"
                                      >
                                        <span className="text-[#27323A]">
                                          {l.stepIndex}. {l.stepName} —{' '}
                                          <span className="text-[#68747C]">{l.output}</span>
                                        </span>
                                        <span className="text-[#15803D] font-medium shrink-0">
                                          {l.status}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                ))
              )}
            </section>
          )}

          {/* SECTION B: NOT RESOLVED BY AI – AWAITING HUMAN ACTION (GROUPED BY CATEGORY) */}
          {(invSectionFilter === 'all' || invSectionFilter === 'awaiting_human') && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#27323A]">
                  Section B: Not Resolved by AI – Awaiting Human Action
                </h2>
                <span className="text-xs font-medium text-[#B91C1C] tabular-nums">
                  {awaitingHumanInvestigations.length} awaiting admin
                </span>
              </div>

              {awaitingHumanInvestigations.length === 0 ? (
                <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-8 text-center text-sm text-[#68747C]">
                  No unresolved incidents awaiting human action.
                </div>
              ) : (
                Object.entries(groupedAwaitingHuman).map(([category, items]) => (
                  <div
                    key={category}
                    className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between pb-2 border-b border-[#DDE2E0]">
                      <h3 className="text-sm font-semibold text-[#27323A]">
                        {category}
                      </h3>
                      <span className="text-xs font-medium text-[#B91C1C] tabular-nums">
                        {items.length} incident(s)
                      </span>
                    </div>

                    <div className="space-y-3">
                      {items.map((inv) => (
                        <div
                          key={inv.incidentId}
                          className="rounded-lg border border-[#FECACA]/80 bg-[#FEF2F2]/40 p-4 space-y-2.5 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-semibold text-[#27323A]">
                                {inv.ticketCode}
                              </span>
                              <span>·</span>
                              <span className="font-medium text-[#27323A]">
                                {inv.reporterName}
                              </span>
                              <span>·</span>
                              <span className="text-[#167C72] font-medium">
                                {inv.category}
                                {inv.subcategory ? ` / ${inv.subcategory}` : ''}
                              </span>
                            </div>
                            <StatusIndicator status={inv.status} />
                          </div>

                          <p className="text-sm font-semibold text-[#27323A]">
                            {inv.title}
                          </p>
                          <p className="text-[#68747C] leading-relaxed">
                            <span className="font-medium text-[#27323A]">
                              Problem Description:
                            </span>{' '}
                            {inv.description}
                          </p>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                            <div>
                              <p className="font-medium text-[#27323A]">
                                AI Investigation Performed
                              </p>
                              <p className="text-[#68747C] mt-0.5 leading-relaxed">
                                {inv.aiSummary ||
                                  inv.detectedCause ||
                                  'Diagnostics captured prior to escalation.'}
                              </p>
                            </div>
                            <div>
                              <p className="font-medium text-[#991B1B]">
                                Reason AI Could Not Resolve
                              </p>
                              <p className="text-[#7F1D1D] mt-0.5 leading-relaxed">
                                {inv.whyNotResolved ||
                                  inv.escalationReason ||
                                  'Requires administrator intervention.'}
                              </p>
                            </div>
                            <div>
                              <p className="font-medium text-[#27323A]">
                                Recommended Admin Action
                              </p>
                              <p className="text-[#68747C] mt-0.5 leading-relaxed">
                                {inv.humanActionRequired ||
                                  inv.recommendedNextStep ||
                                  'Review ticket details and resolve manually.'}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#DDE2E0]">
                            <span className="text-[#68747C] tabular-nums">
                              Submitted {formatDateTime(inv.createdAt)}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                pushScreen({
                                  kind: 'detail',
                                  incidentId: inv.incidentId,
                                })
                              }
                              className="rounded-lg bg-[#167C72] hover:bg-[#12665E] text-white text-xs font-medium px-3.5 py-1.5 transition-colors cursor-pointer"
                            >
                              Open &amp; Handle Incident
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </section>
          )}

          {/* AI Capabilities Section */}
          <section className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-6">
            <div className="flex items-center gap-2 mb-4">
              <ShieldCheck className="w-4 h-4 text-[#167C72]" />
              <h2 className="text-base font-semibold text-[#27323A]">
                AI Agent Operational Boundaries
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="rounded-lg border border-[#DDE2E0] bg-[#F4F5F3]/60 p-4 space-y-1.5">
                <h3 className="font-semibold text-[#167C72]">Autonomous Resolution</h3>
                <p className="text-[#68747C] leading-relaxed">
                  Office Wi-Fi/DHCP resets, VPN DNS refresh, stalled print queues,
                  approved app service restarts, mail sync refresh, benign directory
                  unlocks, and approved temp cache cleanup.
                </p>
              </div>
              <div className="rounded-lg border border-[#DDE2E0] bg-[#F4F5F3]/60 p-4 space-y-1.5">
                <h3 className="font-semibold text-[#B45309]">
                  Restricted Operations Requiring Authorization
                </h3>
                <p className="text-[#68747C] leading-relaxed">
                  Privilege or role changes, firewall modifications, MFA resets,
                  production service restarts, and bulk directory updates.
                </p>
              </div>
              <div className="rounded-lg border border-[#DDE2E0] bg-[#F4F5F3]/60 p-4 space-y-1.5">
                <h3 className="font-semibold text-[#B91C1C]">
                  Issues Requiring Administrator Intervention
                </h3>
                <p className="text-[#68747C] leading-relaxed">
                  Security incidents, suspected phishing or unauthorized access,
                  physical hardware/RAID/thermal failures, and unverified runbook
                  outcomes.
                </p>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ADMINISTRATOR — ESCALATIONS */}
      {currentScreen.kind === 'tab' && currentScreen.tab === 'escalations' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-[#27323A]">
                Escalated Incidents Queue
              </h2>
              <p className="text-xs text-[#68747C] mt-0.5">
                Only incidents AI could not resolve independently or safely execute.
                Verified AI resolutions bypass this queue automatically.
              </p>
            </div>
          </div>

          {escalations.length === 0 ? (
            <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-10 text-center space-y-2">
              <ShieldCheck className="w-8 h-8 text-[#167C72] mx-auto" />
              <p className="text-sm font-medium text-[#27323A]">
                No escalated incidents awaiting human action
              </p>
              <p className="text-xs text-[#68747C]">
                All current incidents have been handled cleanly.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {escalations.map((esc) => (
                <div
                  key={esc.escalationId}
                  className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#68747C]">
                        <span className="font-mono font-semibold text-[#27323A]">
                          {esc.ticketCode}
                        </span>
                        <span>·</span>
                        <span>{esc.category}</span>
                        <span>·</span>
                        <PriorityLabel priority={esc.priority} />
                        <span>·</span>
                        <span>{formatDateTime(esc.createdAt)}</span>
                      </div>
                      <h3 className="text-base font-semibold text-[#27323A]">
                        {esc.title}
                      </h3>
                    </div>

                    {/* Three-Dot Action Menu */}
                    <div className="flex items-center gap-2 shrink-0 relative">
                      <StatusIndicator status={esc.ticketStatus} />
                      <button
                        type="button"
                        aria-label={`Actions menu for ${esc.ticketCode}`}
                        onClick={() =>
                          setOpenMenuId((cur) =>
                            cur === esc.incidentId ? null : esc.incidentId
                          )
                        }
                        className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#DDE2E0] hover:bg-[#E8F2F0] text-[#27323A] cursor-pointer"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>

                      {openMenuId === esc.incidentId && (
                        <div
                          role="menu"
                          className="absolute right-0 top-10 w-48 rounded-lg border border-[#DDE2E0] bg-[#FFFFFF] shadow-lg z-20 py-1 text-xs"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() =>
                              pushScreen({
                                kind: 'detail',
                                incidentId: esc.incidentId,
                                defaultOpenSection: 'runbook',
                              })
                            }
                            className="w-full text-left px-3.5 py-2 hover:bg-[#E8F2F0] text-[#27323A] cursor-pointer"
                          >
                            View Runbook
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() =>
                              pushScreen({
                                kind: 'detail',
                                incidentId: esc.incidentId,
                                defaultOpenSection: 'execution',
                              })
                            }
                            className="w-full text-left px-3.5 py-2 hover:bg-[#E8F2F0] text-[#27323A] cursor-pointer"
                          >
                            Execution Monitor
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() =>
                              pushScreen({
                                kind: 'detail',
                                incidentId: esc.incidentId,
                                defaultOpenSection: 'verification',
                              })
                            }
                            className="w-full text-left px-3.5 py-2 hover:bg-[#E8F2F0] text-[#27323A] cursor-pointer"
                          >
                            Verification Details
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3">
                      <p className="font-semibold text-[#991B1B]">
                        Reason for Escalation
                      </p>
                      <p className="text-[#7F1D1D] mt-1 leading-relaxed">{esc.reason}</p>
                    </div>
                    <div className="rounded-lg border border-[#DDE2E0] bg-[#F4F5F3]/70 p-3">
                      <p className="font-semibold text-[#27323A]">
                        Recommended Next Action
                      </p>
                      <p className="text-[#68747C] mt-1 leading-relaxed">
                        {esc.recommendedNextStep}
                      </p>
                    </div>
                  </div>

                  <div className="text-xs text-[#68747C] space-y-1">
                    <p>
                      <span className="font-medium text-[#27323A]">
                        AI Investigation Summary:
                      </span>{' '}
                      {esc.aiSummary}
                    </p>
                    <p>
                      <span className="font-medium text-[#27323A]">
                        Actions Already Attempted:
                      </span>{' '}
                      {esc.attemptedActions.join(' -> ')}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#DDE2E0]">
                    <span className="text-xs text-[#68747C]">
                      Reporter: {esc.reporterName}
                      {esc.assignedToName ? ` · Assigned to: ${esc.assignedToName}` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        pushScreen({ kind: 'detail', incidentId: esc.incidentId })
                      }
                      className="rounded-lg bg-[#167C72] hover:bg-[#12665E] text-white text-xs font-medium px-4 py-2 transition-colors cursor-pointer"
                    >
                      Open &amp; Resolve Incident
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ADMINISTRATOR — ANALYTICS & REPORTS */}
      {currentScreen.kind === 'tab' && currentScreen.tab === 'analytics' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-[#27323A]">
                IT Operations Analytics &amp; Reports
              </h2>
              <p className="text-xs text-[#68747C] mt-0.5">
                Metrics computed directly from persisted incident records.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="inline-flex items-center gap-1 rounded-lg border border-[#DDE2E0] bg-[#FFFFFF] p-1">
                {([7, 30, 90] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setTrendDays(d)}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      trendDays === d
                        ? 'bg-[#167C72] text-white'
                        : 'text-[#68747C] hover:text-[#27323A]'
                    }`}
                  >
                    {d}d
                  </button>
                ))}
              </div>
              {incidents.length > 0 && (
                <button
                  type="button"
                  onClick={exportCsv}
                  className="rounded-lg border border-[#DDE2E0] bg-[#FFFFFF] hover:bg-[#E8F2F0] text-xs font-medium text-[#27323A] px-3.5 py-2 transition-colors cursor-pointer"
                >
                  Export Report CSV
                </button>
              )}
            </div>
          </div>

          {!analytics || analytics.totalIncidents === 0 ? (
            <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-10 text-center text-sm text-[#68747C]">
              Insufficient incident data to compute analytics. Submit incidents to
              populate operational metrics.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-4">
                  <p className="text-xs text-[#68747C]">Total Incidents</p>
                  <p className="text-2xl font-semibold text-[#27323A] mt-1 tabular-nums">
                    {analytics.totalIncidents}
                  </p>
                </div>
                <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-4">
                  <p className="text-xs text-[#68747C]">AI-Resolved</p>
                  <p className="text-2xl font-semibold text-[#167C72] mt-1 tabular-nums">
                    {analytics.aiResolvedIncidents}
                  </p>
                </div>
                <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-4">
                  <p className="text-xs text-[#68747C]">Escalated</p>
                  <p className="text-2xl font-semibold text-[#B91C1C] mt-1 tabular-nums">
                    {analytics.escalatedIncidents}
                  </p>
                </div>
                <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-4">
                  <p className="text-xs text-[#68747C]">Avg Resolution Time</p>
                  <p className="text-2xl font-semibold text-[#27323A] mt-1 tabular-nums">
                    {analytics.avgResolutionMinutes !== null
                      ? `${analytics.avgResolutionMinutes} min`
                      : '—'}
                  </p>
                </div>
                <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-4 col-span-2 lg:col-span-1">
                  <p className="text-xs text-[#68747C]">AI Resolution Rate</p>
                  <p className="text-2xl font-semibold text-[#167C72] mt-1 tabular-nums">
                    {analytics.aiResolutionRate}%
                  </p>
                </div>
              </div>

              <section className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-5">
                <h3 className="text-base font-semibold text-[#27323A] mb-3">
                  Incident &amp; AI Resolution Trends ({trendDays} Days)
                </h3>
                <TrendLineChart data={analytics.trends} showEscalated />
              </section>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-5">
                  <h3 className="text-base font-semibold text-[#27323A] mb-4">
                    Incidents by Category
                  </h3>
                  <div className="space-y-3">
                    {analytics.byCategory.map((c) => {
                      const pct =
                        analytics.totalIncidents > 0
                          ? Math.round((c.count / analytics.totalIncidents) * 100)
                          : 0;
                      return (
                        <div key={c.category} className="space-y-1 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-medium text-[#27323A]">
                              {c.category}
                            </span>
                            <span className="text-[#68747C] tabular-nums">
                              {c.count} ({c.aiResolved} AI resolved · {c.adminResolved} admin resolved · {c.escalated} escalated)
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-[#F4F5F3] overflow-hidden">
                            <div
                              className="h-full bg-[#167C72]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-5">
                  <h3 className="text-base font-semibold text-[#27323A] mb-4">
                    Incidents by Priority
                  </h3>
                  <div className="space-y-3">
                    {analytics.byPriority.map((p) => {
                      const pct =
                        analytics.totalIncidents > 0
                          ? Math.round((p.count / analytics.totalIncidents) * 100)
                          : 0;
                      const barColor =
                        p.priority === 'High'
                          ? '#B91C1C'
                          : p.priority === 'Medium'
                          ? '#D97706'
                          : '#68747C';
                      return (
                        <div key={p.priority} className="space-y-1 text-xs">
                          <div className="flex items-center justify-between">
                            <PriorityLabel priority={p.priority} />
                            <span className="text-[#27323A] font-medium tabular-nums">
                              {p.count} ({pct}%)
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-[#F4F5F3] overflow-hidden">
                            <div
                              className="h-full"
                              style={{ width: `${pct}%`, backgroundColor: barColor }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            </>
          )}
        </div>
      )}
    </PortalShell>
  );
}
