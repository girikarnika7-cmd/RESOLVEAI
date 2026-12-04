import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Cpu,
  FilePlus2,
  LayoutDashboard,
  ListChecks,
  Loader2,
  Paperclip,
  Plus,
  Search,
  ShieldCheck,
  User,
} from 'lucide-react';
import { api } from '../lib/api';
import { isResolvedByAI, isResolvedByAdmin } from '../shared/triageRules';
import type {
  AnalyticsOverview,
  AuthUser,
  IncidentPriority,
  IncidentSummary,
  NotificationItem,
} from '../shared/types';
import { PortalShell, type BottomNavItem } from './PortalShell';
import { IncidentDetailView } from './IncidentDetailView';
import { ProfileView } from './ProfileView';
import {
  PriorityLabel,
  StatusIndicator,
  formatDateTime,
  formatShortDate,
} from './StatusBadge';
import { TrendLineChart } from './TrendLineChart';

type EmployeeTab = 'dashboard' | 'incidents' | 'reports' | 'profile';
type EmployeeScreen =
  | { kind: 'tab'; tab: EmployeeTab }
  | { kind: 'report' }
  | { kind: 'detail'; incidentId: number };

interface EmployeePortalProps {
  user: AuthUser;
  onUserUpdated: (user: AuthUser) => void;
  onLogout: () => void;
}

export function EmployeePortal({
  user,
  onUserUpdated,
  onLogout,
}: EmployeePortalProps) {
  const [history, setHistory] = useState<EmployeeScreen[]>([
    { kind: 'tab', tab: 'dashboard' },
  ]);
  const currentScreen = history[history.length - 1];

  const [incidents, setIncidents] = useState<IncidentSummary[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsOverview | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // My Incidents filter state
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Incident Reports section tab
  const [reportTab, setReportTab] = useState<'ai' | 'admin'>('ai');

  // Report Incident form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<IncidentPriority>('Medium');
  const [impact, setImpact] = useState('');
  const [attachmentName, setAttachmentName] = useState<string | null>(null);
  const [attachmentType, setAttachmentType] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedTicket, setSubmittedTicket] = useState<IncidentSummary | null>(null);

  const loadData = async () => {
    try {
      const [incRes, anaRes, notifRes] = await Promise.all([
        api.listIncidents(),
        api.getAnalytics(30),
        api.getNotifications(),
      ]);
      setIncidents(incRes.incidents);
      setAnalytics(anaRes);
      setNotifications(notifRes.notifications);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load portal data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    const timer = window.setInterval(() => {
      void loadData();
    }, 3500);
    return () => window.clearInterval(timer);
  }, []);

  const pushScreen = (screen: EmployeeScreen) => {
    setHistory((prev) => [...prev, screen]);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleBack = () => {
    setHistory((prev) => {
      if (prev.length > 1) return prev.slice(0, -1);
      return [{ kind: 'tab', tab: 'dashboard' }];
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const openFilteredIncidents = (filterValue: string) => {
    setStatusFilter(filterValue);
    pushScreen({ kind: 'tab', tab: 'incidents' });
  };

  const handleAttachment = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAttachmentName(file.name);
    setAttachmentType(file.type || 'document');
  };

  const handleReportSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (title.trim().length < 3) {
      setSubmitError('Please enter a clear incident title.');
      return;
    }
    if (description.trim().length < 10) {
      setSubmitError('Please provide a detailed description (at least 10 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.createIncident({
        title: title.trim(),
        description: description.trim(),
        priority,
        impact: impact.trim() || undefined,
        attachmentName: attachmentName || undefined,
        attachmentType: attachmentType || undefined,
      });
      setSubmittedTicket(res.incident);
      setTitle('');
      setDescription('');
      setPriority('Medium');
      setImpact('');
      setAttachmentName(null);
      setAttachmentType(null);
      await loadData();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to submit incident.');
    } finally {
      setSubmitting(false);
    }
  };

  const navItems: BottomNavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'incidents', label: 'My Incidents', icon: <ListChecks className="w-4 h-4" /> },
    { id: 'reports', label: 'Reports', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'profile', label: 'Profile', icon: <User className="w-4 h-4" /> },
  ];

  const activeNavId =
    currentScreen.kind === 'tab'
      ? currentScreen.tab
      : currentScreen.kind === 'report' || currentScreen.kind === 'detail'
      ? 'incidents'
      : 'dashboard';

  const pageTitle =
    currentScreen.kind === 'report'
      ? 'Report Incident'
      : currentScreen.kind === 'detail'
      ? 'Incident Details'
      : currentScreen.tab === 'dashboard'
      ? 'Employee Dashboard'
      : currentScreen.tab === 'incidents'
      ? 'My Incidents'
      : currentScreen.tab === 'reports'
      ? 'Incident Reports'
      : 'My Profile';

  // Counts directly from backend records
  const totalCount = incidents.length;
  const submittedProcessingCount = incidents.filter((i) =>
    [
      'Submitted',
      'AI Investigating',
      'Runbook Selected',
      'Executing',
      'In Progress',
      'Verification Pending',
    ].includes(i.status)
  ).length;
  const resolvedCount = incidents.filter((i) =>
    ['AI Resolved', 'Resolved', 'Closed'].includes(i.status)
  ).length;
  const escalatedCount = incidents.filter((i) =>
    ['Escalated', 'Awaiting Human Action'].includes(i.status)
  ).length;

  const filteredIncidents = incidents.filter((inc) => {
    if (statusFilter === 'SubmittedGroup') {
      if (
        ![
          'Submitted',
          'AI Investigating',
          'Runbook Selected',
          'Executing',
          'In Progress',
          'Verification Pending',
        ].includes(inc.status)
      ) {
        return false;
      }
    } else if (statusFilter === 'EscalatedGroup') {
      if (!['Escalated', 'Awaiting Human Action'].includes(inc.status)) return false;
    } else if (statusFilter === 'InProgressGroup') {
      if (
        !['Runbook Selected', 'Executing', 'In Progress', 'Verification Pending'].includes(
          inc.status
        )
      ) {
        return false;
      }
    } else if (statusFilter === 'ResolvedGroup') {
      if (!['AI Resolved', 'Resolved', 'Closed'].includes(inc.status)) return false;
    } else if (statusFilter !== 'All' && inc.status !== statusFilter) {
      return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        inc.ticketCode.toLowerCase().includes(q) ||
        inc.title.toLowerCase().includes(q) ||
        (inc.category ?? '').toLowerCase().includes(q) ||
        (inc.subcategory ?? '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const recentIncidents = incidents.slice(0, 5);
  const recentResolved = incidents
    .filter((i) => ['AI Resolved', 'Resolved', 'Closed'].includes(i.status))
    .slice(0, 4);

  const aiResolvedReports = incidents.filter((i) => isResolvedByAI(i));
  const adminResolvedReports = incidents.filter((i) => isResolvedByAdmin(i));

  // Group AI-resolved reports by category
  const aiReportsByCategory = aiResolvedReports.reduce<Record<string, IncidentSummary[]>>(
    (acc, inc) => {
      const cat = inc.category || 'Uncategorized';
      if (!acc[cat]) acc[cat] = [];
      acc[cat].push(inc);
      return acc;
    },
    {}
  );

  const exportCsv = () => {
    const header = [
      'Incident ID',
      'Title',
      'Category',
      'Subcategory',
      'Priority',
      'Status',
      'Resolution Method',
      'Submitted',
      'Resolved',
    ];
    const rows = incidents.map((i) => [
      i.ticketCode,
      `"${i.title.replace(/"/g, '""')}"`,
      `"${i.category ?? 'Classifying'}"`,
      `"${i.subcategory ?? ''}"`,
      i.priority,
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
    a.download = `my-incidents-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <PortalShell
      user={user}
      pageTitle={pageTitle}
      onBack={handleBack}
      navItems={navItems}
      activeNavId={activeNavId}
      onSelectNav={(tabId) => {
        setSubmittedTicket(null);
        pushScreen({ kind: 'tab', tab: tabId as EmployeeTab });
      }}
      onOpenProfile={() => pushScreen({ kind: 'tab', tab: 'profile' })}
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

      {/* DETAIL SCREEN */}
      {currentScreen.kind === 'detail' && (
        <IncidentDetailView
          incidentId={currentScreen.incidentId}
          userRole="employee"
          onUpdated={loadData}
        />
      )}

      {/* REPORT INCIDENT SCREEN */}
      {currentScreen.kind === 'report' && (
        <div className="max-w-2xl mx-auto">
          {submittedTicket ? (
            <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-6 sm:p-8 space-y-5">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-[#167C72] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-lg font-semibold text-[#27323A]">
                    Your incident has been submitted successfully. Our AI agent is
                    investigating the issue.
                  </h2>
                  <p className="text-sm text-[#68747C] mt-1">
                    No manual category or runbook selection is needed. You can watch
                    live progress or track this ticket in My Incidents.
                  </p>
                </div>
              </div>

              <dl className="rounded-lg border border-[#DDE2E0] bg-[#F4F5F3]/70 p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-xs text-[#68747C]">Incident ID</dt>
                  <dd className="font-mono font-semibold text-[#27323A] mt-0.5">
                    {submittedTicket.ticketCode}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#68747C]">Submission Time</dt>
                  <dd className="text-[#27323A] mt-0.5">
                    {formatDateTime(submittedTicket.createdAt)}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-[#68747C]">Incident Title</dt>
                  <dd className="font-medium text-[#27323A] mt-0.5">
                    {submittedTicket.title}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#68747C]">Current Ticket Status</dt>
                  <dd className="mt-1">
                    <StatusIndicator status={submittedTicket.status} />
                  </dd>
                </div>
              </dl>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const id = submittedTicket.id;
                    setSubmittedTicket(null);
                    pushScreen({ kind: 'detail', incidentId: id });
                  }}
                  className="rounded-lg bg-[#167C72] hover:bg-[#12665E] text-white text-sm font-medium px-4 py-2.5 transition-colors cursor-pointer"
                >
                  Track Live AI Investigation
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedTicket(null);
                    setStatusFilter('All');
                    pushScreen({ kind: 'tab', tab: 'incidents' });
                  }}
                  className="rounded-lg border border-[#DDE2E0] bg-[#FFFFFF] hover:bg-[#E8F2F0] text-[#27323A] text-sm font-medium px-4 py-2.5 transition-colors cursor-pointer"
                >
                  Go to My Incidents
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-6 sm:p-8">
              <div className="mb-6">
                <h2 className="text-xl font-semibold text-[#27323A]">
                  Report an IT Incident
                </h2>
                <p className="text-sm text-[#68747C] mt-1">
                  Describe the issue in plain language. Our AI agent will
                  automatically classify, investigate, and resolve it where
                  authorized.
                </p>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="mb-5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[#991B1B]"
                >
                  {submitError}
                </div>
              )}

              <form onSubmit={handleReportSubmit} className="space-y-5">
                <div>
                  <label
                    htmlFor="inc-title"
                    className="block text-sm font-medium text-[#27323A] mb-1.5"
                  >
                    Incident Title <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="inc-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Unable to connect to office Wi-Fi"
                    className="w-full rounded-lg border border-[#DDE2E0] px-3.5 py-2.5 text-sm text-[#27323A] focus:outline-none focus:border-[#167C72]"
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="inc-desc"
                    className="block text-sm font-medium text-[#27323A] mb-1.5"
                  >
                    Detailed Problem Description <span className="text-[#B91C1C]">*</span>
                  </label>
                  <textarea
                    id="inc-desc"
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe what happened, any error message shown, and when it started..."
                    className="w-full rounded-lg border border-[#DDE2E0] px-3.5 py-2.5 text-sm text-[#27323A] focus:outline-none focus:border-[#167C72]"
                    required
                  />
                </div>

                <div>
                  <span className="block text-sm font-medium text-[#27323A] mb-1.5">
                    Priority <span className="text-[#B91C1C]">*</span>
                  </span>
                  <div className="grid grid-cols-3 gap-2.5">
                    {(['Low', 'Medium', 'High'] as IncidentPriority[]).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPriority(p)}
                        className={`rounded-lg border py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                          priority === p
                            ? 'border-[#167C72] bg-[#E8F2F0] text-[#167C72]'
                            : 'border-[#DDE2E0] bg-[#FFFFFF] text-[#27323A] hover:bg-[#F4F5F3]'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="inc-impact"
                    className="block text-sm font-medium text-[#27323A] mb-1.5"
                  >
                    Impact <span className="text-[#68747C] font-normal">(optional)</span>
                  </label>
                  <input
                    id="inc-impact"
                    type="text"
                    value={impact}
                    onChange={(e) => setImpact(e.target.value)}
                    placeholder="How does this affect your work?"
                    className="w-full rounded-lg border border-[#DDE2E0] px-3.5 py-2.5 text-sm text-[#27323A] focus:outline-none focus:border-[#167C72]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="inc-attachment"
                    className="block text-sm font-medium text-[#27323A] mb-1.5"
                  >
                    Attachment{' '}
                    <span className="text-[#68747C] font-normal">
                      (optional — screenshots, log files, documents)
                    </span>
                  </label>
                  <label
                    htmlFor="inc-attachment"
                    className="flex items-center justify-between rounded-lg border border-dashed border-[#DDE2E0] bg-[#F4F5F3]/50 hover:bg-[#E8F2F0]/40 px-4 py-3 text-sm text-[#68747C] cursor-pointer transition-colors"
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <Paperclip className="w-4 h-4 text-[#167C72] shrink-0" />
                      <span className="truncate">
                        {attachmentName ? attachmentName : 'Choose a file to attach'}
                      </span>
                    </span>
                    <span className="text-xs font-medium text-[#167C72] shrink-0 ml-2">
                      Browse
                    </span>
                  </label>
                  <input
                    id="inc-attachment"
                    type="file"
                    accept="image/*,.log,.txt,.pdf,.doc,.docx"
                    onChange={handleAttachment}
                    className="sr-only"
                  />
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={handleBack}
                    className="rounded-lg border border-[#DDE2E0] bg-[#FFFFFF] hover:bg-[#F4F5F3] text-[#27323A] text-sm font-medium px-5 py-2.5 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#167C72] hover:bg-[#12665E] disabled:opacity-60 text-white text-sm font-medium px-5 py-2.5 transition-colors cursor-pointer"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Submit Incident</span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* EMPLOYEE DASHBOARD */}
      {currentScreen.kind === 'tab' && currentScreen.tab === 'dashboard' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold text-[#27323A] tracking-tight">
                Welcome back, {user.fullName}
              </h2>
              <p className="text-sm text-[#68747C] mt-0.5">
                Report an issue or check automated resolution progress.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSubmittedTicket(null);
                pushScreen({ kind: 'report' });
              }}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#167C72] hover:bg-[#12665E] text-white text-sm font-medium px-4 py-2.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Report Incident</span>
            </button>
          </div>

          {/* 4 Compact Clickable Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <button
              type="button"
              onClick={() => openFilteredIncidents('All')}
              className="text-left rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] hover:bg-[#E8F2F0]/45 p-4 transition-colors cursor-pointer"
            >
              <p className="text-xs font-medium text-[#68747C]">Total Incidents</p>
              <p className="text-2xl font-semibold text-[#27323A] mt-1.5 tabular-nums">
                {loading ? '—' : totalCount}
              </p>
              <p className="text-[11px] text-[#167C72] mt-1">View all incidents</p>
            </button>

            <button
              type="button"
              onClick={() => openFilteredIncidents('SubmittedGroup')}
              className="text-left rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] hover:bg-[#E8F2F0]/45 p-4 transition-colors cursor-pointer"
            >
              <p className="text-xs font-medium text-[#68747C]">Submitted Incidents</p>
              <p className="text-2xl font-semibold text-[#27323A] mt-1.5 tabular-nums">
                {loading ? '—' : submittedProcessingCount}
              </p>
              <p className="text-[11px] text-[#68747C] mt-1">
                Submitted &amp; processing
              </p>
            </button>

            <button
              type="button"
              onClick={() => openFilteredIncidents('ResolvedGroup')}
              className="text-left rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] hover:bg-[#E8F2F0]/45 p-4 transition-colors cursor-pointer"
            >
              <p className="text-xs font-medium text-[#68747C]">Resolved Incidents</p>
              <p className="text-2xl font-semibold text-[#15803D] mt-1.5 tabular-nums">
                {loading ? '—' : resolvedCount}
              </p>
              <p className="text-[11px] text-[#68747C] mt-1">
                AI &amp; Admin resolved
              </p>
            </button>

            <button
              type="button"
              onClick={() => openFilteredIncidents('EscalatedGroup')}
              className="text-left rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] hover:bg-[#E8F2F0]/45 p-4 transition-colors cursor-pointer"
            >
              <p className="text-xs font-medium text-[#68747C]">Escalated Incidents</p>
              <p className="text-2xl font-semibold text-[#B91C1C] mt-1.5 tabular-nums">
                {loading ? '—' : escalatedCount}
              </p>
              <p className="text-[11px] text-[#68747C] mt-1">
                Awaiting human action
              </p>
            </button>
          </div>

          {/* Incident Trend Graph */}
          <section className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-semibold text-[#27323A]">
                My Incident Activity (Last 30 Days)
              </h3>
            </div>
            <TrendLineChart data={analytics?.trends ?? []} showEscalated />
          </section>

          {/* Recent Activity + Recent Resolutions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-semibold text-[#27323A]">
                  Recent Incident Activity
                </h3>
                <button
                  type="button"
                  onClick={() => openFilteredIncidents('All')}
                  className="text-xs font-medium text-[#167C72] hover:text-[#12665E] cursor-pointer"
                >
                  View All
                </button>
              </div>
              {recentIncidents.length === 0 ? (
                <div className="py-8 text-center text-sm text-[#68747C]">
                  <p>No incidents reported yet.</p>
                </div>
              ) : (
                <div className="divide-y divide-[#DDE2E0]">
                  {recentIncidents.map((inc) => (
                    <button
                      key={inc.id}
                      type="button"
                      onClick={() => pushScreen({ kind: 'detail', incidentId: inc.id })}
                      className="w-full text-left py-3 px-2 -mx-2 rounded-lg hover:bg-[#E8F2F0]/60 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#27323A] truncate">
                          {inc.title}
                        </p>
                        <p className="text-xs text-[#68747C] mt-0.5 tabular-nums">
                          <span className="font-mono">{inc.ticketCode}</span>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span>{formatShortDate(inc.createdAt)}</span>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <PriorityLabel priority={inc.priority} />
                        </p>
                      </div>
                      <div className="shrink-0">
                        <StatusIndicator status={inc.status} />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-semibold text-[#27323A]">
                  Recent Resolution Activity
                </h3>
                <button
                  type="button"
                  onClick={() => openFilteredIncidents('ResolvedGroup')}
                  className="text-xs font-medium text-[#167C72] hover:text-[#12665E] cursor-pointer"
                >
                  View All
                </button>
              </div>
              {recentResolved.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#68747C]">
                  No resolved incidents yet.
                </p>
              ) : (
                <div className="divide-y divide-[#DDE2E0]">
                  {recentResolved.map((inc) => (
                    <button
                      key={inc.id}
                      type="button"
                      onClick={() => pushScreen({ kind: 'detail', incidentId: inc.id })}
                      className="w-full text-left py-3 px-2 -mx-2 rounded-lg hover:bg-[#E8F2F0]/60 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-[#167C72]">
                          {inc.ticketCode}
                          {isResolvedByAI(inc) ? ' · AI Resolved' : ' · Admin Resolved'}
                        </span>
                        <span className="text-xs text-[#68747C]">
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

      {/* EMPLOYEE MY INCIDENTS */}
      {currentScreen.kind === 'tab' && currentScreen.tab === 'incidents' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-[#68747C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by ID, title, category..."
                className="w-full rounded-lg border border-[#DDE2E0] bg-[#FFFFFF] pl-9 pr-3 py-2 text-sm text-[#27323A] focus:outline-none focus:border-[#167C72]"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setSubmittedTicket(null);
                pushScreen({ kind: 'report' });
              }}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#167C72] hover:bg-[#12665E] text-white text-sm font-medium px-4 py-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>Report Incident</span>
            </button>
          </div>

          {/* Simple Filters */}
          <div className="flex flex-wrap items-center gap-1.5 bg-[#FFFFFF] border border-[#DDE2E0] rounded-xl p-1.5">
            {[
              { id: 'All', label: 'All' },
              { id: 'Submitted', label: 'Submitted' },
              { id: 'AI Investigating', label: 'AI Investigating' },
              { id: 'InProgressGroup', label: 'In Progress' },
              { id: 'AI Resolved', label: 'AI Resolved' },
              { id: 'Resolved', label: 'Admin Resolved' },
              { id: 'EscalatedGroup', label: 'Awaiting Human Action' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === f.id
                    ? 'bg-[#167C72] text-white'
                    : 'text-[#68747C] hover:text-[#27323A] hover:bg-[#F4F5F3]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] overflow-hidden">
            {filteredIncidents.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm text-[#68747C]">
                  No incidents match the current filter.
                </p>
                <button
                  type="button"
                  onClick={() => setStatusFilter('All')}
                  className="text-xs font-medium text-[#167C72] hover:underline cursor-pointer"
                >
                  Reset filters
                </button>
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#DDE2E0] bg-[#F4F5F3]/70 text-xs font-medium text-[#68747C]">
                    <th className="py-3 px-4">Incident ID</th>
                    <th className="py-3 px-4">Incident Title</th>
                    <th className="py-3 px-4">Category (AI)</th>
                    <th className="py-3 px-4">Priority</th>
                    <th className="py-3 px-4">Date Submitted</th>
                    <th className="py-3 px-4">Ticket Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDE2E0] text-sm">
                  {filteredIncidents.map((inc) => (
                    <tr
                      key={inc.id}
                      className="hover:bg-[#E8F2F0]/55 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#27323A] tabular-nums whitespace-nowrap">
                        {inc.ticketCode}
                      </td>
                      <td className="py-3 px-4 font-medium text-[#27323A] max-w-xs truncate">
                        {inc.title}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#68747C]">
                        <p className="whitespace-nowrap">
                          {inc.category || 'Classifying...'}
                        </p>
                        {inc.subcategory && (
                          <p className="text-[11px] text-[#167C72]">
                            {inc.subcategory}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <PriorityLabel priority={inc.priority} />
                      </td>
                      <td className="py-3 px-4 text-xs text-[#68747C] tabular-nums whitespace-nowrap">
                        {formatShortDate(inc.createdAt)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusIndicator status={inc.status} />
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            pushScreen({ kind: 'detail', incidentId: inc.id })
                          }
                          className="text-xs font-medium text-[#167C72] hover:text-[#12665E] cursor-pointer"
                        >
                          View Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {filteredIncidents.length === 0 ? (
              <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-6 text-center text-sm text-[#68747C]">
                No incidents match the current filter.
              </div>
            ) : (
              filteredIncidents.map((inc) => (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => pushScreen({ kind: 'detail', incidentId: inc.id })}
                  className="w-full text-left rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-4 space-y-2 hover:bg-[#E8F2F0]/40 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#27323A]">
                      {inc.ticketCode}
                    </span>
                    <StatusIndicator status={inc.status} />
                  </div>
                  <p className="text-sm font-medium text-[#27323A]">{inc.title}</p>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#68747C]">
                    <span>
                      {inc.category || 'Classifying...'}
                      {inc.subcategory ? ` / ${inc.subcategory}` : ''}
                    </span>
                    <span aria-hidden="true">·</span>
                    <PriorityLabel priority={inc.priority} />
                    <span aria-hidden="true">·</span>
                    <span>{formatShortDate(inc.createdAt)}</span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* EMPLOYEE REPORTS — SEPARATE SECTIONS FOR AI RESOLVED & ADMINISTRATOR RESOLVED */}
      {currentScreen.kind === 'tab' && currentScreen.tab === 'reports' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-[#27323A]">
                My Incident Reports
              </h2>
              <p className="text-xs text-[#68747C] mt-0.5">
                Separated records for incidents resolved automatically by AI and
                incidents resolved manually by IT Administrators.
              </p>
            </div>
            {incidents.length > 0 && (
              <button
                type="button"
                onClick={exportCsv}
                className="rounded-lg border border-[#DDE2E0] bg-[#FFFFFF] hover:bg-[#E8F2F0] text-xs font-medium text-[#27323A] px-3.5 py-2 transition-colors cursor-pointer"
              >
                Export CSV
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-4">
              <p className="text-xs text-[#68747C]">Total Reported</p>
              <p className="text-2xl font-semibold text-[#27323A] mt-1 tabular-nums">
                {analytics?.totalIncidents ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-4">
              <p className="text-xs text-[#68747C]">Resolved by AI</p>
              <p className="text-2xl font-semibold text-[#167C72] mt-1 tabular-nums">
                {aiResolvedReports.length}
              </p>
            </div>
            <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-4">
              <p className="text-xs text-[#68747C]">Resolved by Administrator</p>
              <p className="text-2xl font-semibold text-[#27323A] mt-1 tabular-nums">
                {adminResolvedReports.length}
              </p>
            </div>
          </div>

          {/* Two Separate Report Section Tabs */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-1.5">
            <button
              type="button"
              onClick={() => setReportTab('ai')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                reportTab === 'ai'
                  ? 'bg-[#167C72] text-white'
                  : 'text-[#68747C] hover:text-[#27323A] hover:bg-[#F4F5F3]'
              }`}
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>Resolved by AI ({aiResolvedReports.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setReportTab('admin')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                reportTab === 'admin'
                  ? 'bg-[#293238] text-white'
                  : 'text-[#68747C] hover:text-[#27323A] hover:bg-[#F4F5F3]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Resolved by Administrator ({adminResolvedReports.length})</span>
            </button>
          </div>

          {/* SECTION 1: RESOLVED BY AI (GROUPED BY CATEGORY) */}
          {reportTab === 'ai' && (
            <div className="space-y-5">
              {aiResolvedReports.length === 0 ? (
                <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-10 text-center text-sm text-[#68747C]">
                  No incidents have been resolved automatically by AI yet.
                </div>
              ) : (
                Object.entries(aiReportsByCategory).map(([category, items]) => (
                  <section
                    key={category}
                    className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#DDE2E0]">
                      <h3 className="text-base font-semibold text-[#27323A]">
                        {category}
                      </h3>
                      <span className="text-xs font-medium text-[#167C72] tabular-nums">
                        {items.length} AI resolved
                      </span>
                    </div>

                    <div className="space-y-3">
                      {items.map((inc) => (
                        <div
                          key={inc.id}
                          className="rounded-lg border border-[#DDE2E0] bg-[#F4F5F3]/55 p-4 space-y-2.5 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-semibold text-[#27323A]">
                                {inc.ticketCode}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-[#167C72]">
                                {inc.category}
                                {inc.subcategory ? ` / ${inc.subcategory}` : ''}
                              </span>
                            </div>
                            <StatusIndicator status={inc.status} />
                          </div>

                          <p className="text-sm font-semibold text-[#27323A]">
                            {inc.title}
                          </p>
                          <p className="text-[#68747C] leading-relaxed">
                            <span className="font-medium text-[#27323A]">
                              Problem Description:
                            </span>{' '}
                            {inc.description}
                          </p>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                            <div>
                              <p className="font-medium text-[#27323A]">
                                AI Investigation Summary
                              </p>
                              <p className="text-[#68747C] mt-0.5 leading-relaxed">
                                {inc.aiSummary || 'Completed automated diagnostics.'}
                              </p>
                            </div>
                            <div>
                              <p className="font-medium text-[#27323A]">
                                Resolution Performed
                              </p>
                              <p className="text-[#68747C] mt-0.5 leading-relaxed">
                                {inc.resolutionSummary ||
                                  (inc.actionsExecuted.length > 0
                                    ? inc.actionsExecuted.join(' -> ')
                                    : 'Verified automated remediation.')}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#DDE2E0] text-[#68747C]">
                            <div className="flex flex-wrap gap-4 tabular-nums">
                              <span>
                                Submitted: {formatDateTime(inc.createdAt)}
                              </span>
                              <span>
                                Resolved:{' '}
                                {formatDateTime(inc.resolvedAt || inc.updatedAt)}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                pushScreen({ kind: 'detail', incidentId: inc.id })
                              }
                              className="font-medium text-[#167C72] hover:underline cursor-pointer"
                            >
                              View Full Details
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                ))
              )}
            </div>
          )}

          {/* SECTION 2: RESOLVED BY ADMINISTRATOR */}
          {reportTab === 'admin' && (
            <div className="space-y-4">
              {adminResolvedReports.length === 0 ? (
                <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-10 text-center text-sm text-[#68747C]">
                  No escalated incidents have been resolved by an administrator yet.
                </div>
              ) : (
                adminResolvedReports.map((inc) => (
                  <section
                    key={inc.id}
                    className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-5 space-y-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-[#27323A]">
                          {inc.ticketCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-[#167C72]">
                          {inc.category || 'Uncategorized'}
                          {inc.subcategory ? ` / ${inc.subcategory}` : ''}
                        </span>
                      </div>
                      <StatusIndicator status={inc.status} />
                    </div>

                    <h3 className="text-sm font-semibold text-[#27323A]">{inc.title}</h3>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-lg border border-[#DDE2E0] bg-[#F4F5F3]/60 p-3">
                      <div>
                        <p className="text-[#68747C]">Employee Details</p>
                        <p className="font-medium text-[#27323A] mt-0.5">
                          {inc.reporterName} ({inc.reporterEmail})
                          {inc.reporterEmployeeId ? ` · ${inc.reporterEmployeeId}` : ''}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#68747C]">Administrator Name</p>
                        <p className="font-medium text-[#27323A] mt-0.5">
                          {inc.assignedAdminName || 'IT Administrator'}
                        </p>
                      </div>
                    </div>

                    <p className="text-[#68747C] leading-relaxed">
                      <span className="font-medium text-[#27323A]">
                        Problem Description:
                      </span>{' '}
                      {inc.description}
                    </p>

                    {inc.escalationReason && (
                      <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2]/70 p-3">
                        <p className="font-semibold text-[#991B1B]">
                          Escalation Reason
                        </p>
                        <p className="text-[#7F1D1D] mt-0.5 leading-relaxed">
                          {inc.escalationReason}
                        </p>
                      </div>
                    )}

                    <div className="rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] p-3">
                      <p className="font-semibold text-[#166534]">Admin Resolution</p>
                      <p className="text-[#14532D] mt-0.5 leading-relaxed">
                        {inc.resolutionSummary ||
                          'Verified and resolved by IT Administrator.'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#DDE2E0] text-[#68747C]">
                      <span className="tabular-nums">
                        Date Resolved:{' '}
                        {formatDateTime(inc.resolvedAt || inc.updatedAt)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          pushScreen({ kind: 'detail', incidentId: inc.id })
                        }
                        className="font-medium text-[#167C72] hover:underline cursor-pointer"
                      >
                        View Full Details
                      </button>
                    </div>
                  </section>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* EMPLOYEE PROFILE */}
      {currentScreen.kind === 'tab' && currentScreen.tab === 'profile' && (
        <ProfileView
          user={user}
          onUserUpdated={onUserUpdated}
          onLogout={onLogout}
        />
      )}
    </PortalShell>
  );
}
