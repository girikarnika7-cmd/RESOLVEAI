import type {
  AnalyticsOverview,
  AuthUser,
  IncidentDetail,
  IncidentPriority,
  IncidentSummary,
  NotificationItem,
  RunbookDefinition,
} from '../shared/types';

// In-memory session token (never stored in localStorage/sessionStorage)
let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const res = await fetch(url, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export const api = {
  login: (email: string, password: string) =>
    request<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  signup: (payload: {
    fullName: string;
    email: string;
    employeeId?: string;
    password: string;
  }) =>
    request<{ token: string; user: AuthUser }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getProfile: () => request<{ user: AuthUser }>('/api/users/profile'),

  updateProfile: (payload: {
    fullName: string;
    email: string;
    displayRole: string;
    employeeId?: string | null;
    avatarDataUrl?: string | null;
  }) =>
    request<{ user: AuthUser; message: string }>('/api/users/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ success: boolean; message: string }>('/api/users/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  listIncidents: (filters?: {
    status?: string;
    category?: string;
    priority?: string;
    scope?: string;
    q?: string;
  }) => {
    const params = new URLSearchParams();
    if (filters?.status) params.set('status', filters.status);
    if (filters?.category) params.set('category', filters.category);
    if (filters?.priority) params.set('priority', filters.priority);
    if (filters?.scope) params.set('scope', filters.scope);
    if (filters?.q) params.set('q', filters.q);
    const qs = params.toString();
    return request<{ incidents: IncidentSummary[] }>(
      `/api/incidents${qs ? `?${qs}` : ''}`
    );
  },

  createIncident: (payload: {
    title: string;
    description: string;
    priority: IncidentPriority;
    impact?: string;
    attachmentName?: string;
    attachmentType?: string;
  }) =>
    request<{ incident: IncidentSummary }>('/api/incidents', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getIncident: (id: number) =>
    request<{ incident: IncidentDetail }>(`/api/incidents/${id}`),

  getAnalytics: (days: 7 | 30 | 90 = 30) =>
    request<AnalyticsOverview>(`/api/analytics/overview?days=${days}`),

  getAIInvestigations: () =>
    request<{
      investigations: Array<{
        incidentId: number;
        ticketCode: string;
        title: string;
        description: string;
        reporterName: string;
        reporterEmail: string;
        status: string;
        resolutionMethod: string | null;
        category: string;
        subcategory: string | null;
        runbookCode: string | null;
        runbookName: string | null;
        aiSummary: string | null;
        resolutionSummary: string | null;
        escalationReason: string | null;
        detectedCause: string | null;
        runbookRationale: string | null;
        riskAssessment: string | null;
        recommendedNextStep: string | null;
        troubleshootingSteps: string[];
        whyNotResolved: string | null;
        humanActionRequired: string | null;
        actionsAttempted: string[];
        actionsExecuted: string[];
        verification: {
          expectedOutcome: string;
          actualResult: string;
          evidence: string;
          passed: boolean;
        } | null;
        executionLogs: Array<{
          stepIndex: number;
          stepName: string;
          commandSummary: string;
          status: string;
          output: string;
          executedAt: string;
        }>;
        createdAt: string;
        resolvedAt: string | null;
      }>;
    }>('/api/ai/investigations'),

  getRunbooks: () => request<{ runbooks: RunbookDefinition[] }>('/api/runbooks'),

  getEscalations: () =>
    request<{
      escalations: Array<{
        escalationId: number;
        incidentId: number;
        ticketCode: string;
        title: string;
        category: string;
        priority: IncidentPriority;
        severity: string;
        ticketStatus: string;
        escalationStatus: string;
        reason: string;
        aiSummary: string;
        attemptedActions: string[];
        recommendedNextStep: string;
        runbookCode: string | null;
        runbookName: string | null;
        reporterName: string;
        assignedToName: string | null;
        adminNotes: string;
        createdAt: string;
      }>;
    }>('/api/escalations'),

  updateEscalation: (
    incidentId: number,
    payload: {
      action: 'assign_self' | 'add_note' | 'resolve';
      adminNotes?: string;
      resolutionSummary?: string;
      verificationEvidence?: string;
    }
  ) =>
    request<{ success: boolean }>(`/api/escalations/${incidentId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getNotifications: () =>
    request<{ notifications: NotificationItem[] }>('/api/notifications'),

  markNotificationRead: (id: number) =>
    request<{ success: boolean }>(`/api/notifications/${id}/read`, {
      method: 'POST',
    }),

  markAllNotificationsRead: () =>
    request<{ success: boolean }>('/api/notifications/read-all', {
      method: 'POST',
    }),
};
