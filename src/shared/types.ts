export type UserRole = 'employee' | 'admin';

export type IncidentPriority = 'Low' | 'Medium' | 'High';

export type IncidentSeverity = 'Low' | 'Medium' | 'High' | 'Critical';

export type IncidentCategory =
  | 'Network and Connectivity'
  | 'Hardware and Devices'
  | 'Software and Applications'
  | 'Account and Authentication'
  | 'Email and Communication'
  | 'Server and Infrastructure'
  | 'Storage and Performance'
  | 'Security-related Issues';

export type TicketStatus =
  | 'Submitted'
  | 'AI Investigating'
  | 'Runbook Selected'
  | 'Executing'
  | 'In Progress'
  | 'Verification Pending'
  | 'AI Resolved'
  | 'Resolved'
  | 'Escalated'
  | 'Awaiting Human Action'
  | 'Closed';

export type ResolutionMethod = 'AI' | 'Administrator' | null;

export interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  employeeId: string | null;
  role: UserRole;
  displayRole: string;
  avatarDataUrl: string | null;
}

export interface RunbookStepSpec {
  stepNumber: number;
  title: string;
  commandSummary: string;
  expectedOutcome: string;
}

export interface RunbookDefinition {
  code: string;
  name: string;
  category: IncidentCategory;
  purpose: string;
  riskLevel: 'Low' | 'Medium' | 'High';
  requiredPermissions: string;
  autonomousAllowed: boolean;
  steps: RunbookStepSpec[];
}

export interface StatusHistoryEntry {
  id: number;
  status: TicketStatus;
  note: string;
  actor: string;
  createdAt: string;
}

export interface ExecutionLogEntry {
  id: number;
  stepIndex: number;
  stepName: string;
  commandSummary: string;
  status: 'Succeeded' | 'Failed' | 'Skipped';
  output: string;
  executedAt: string;
}

export interface VerificationRecord {
  id: number;
  expectedOutcome: string;
  actualResult: string;
  evidence: string;
  passed: boolean;
  verifiedAt: string;
}

export interface AIInvestigationRecord {
  id: number;
  subcategory: string | null;
  detectedCause: string;
  runbookRationale: string;
  confidenceScore: number;
  riskAssessment: string;
  recommendedNextStep: string;
  troubleshootingSteps: string[];
  whyNotResolved: string | null;
  humanActionRequired: string | null;
  modelUsed: string;
  createdAt: string;
}

export interface EscalationRecord {
  id: number;
  reason: string;
  attemptedActions: string[];
  recommendedNextStep: string;
  status: 'Open' | 'In Review' | 'Resolved';
  assignedToName: string | null;
  resolvedByName: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface IncidentSummary {
  id: number;
  ticketCode: string;
  reporterId: number;
  reporterName: string;
  reporterEmail: string;
  reporterEmployeeId: string | null;
  title: string;
  description: string;
  priority: IncidentPriority;
  impact: string | null;
  attachmentName: string | null;
  attachmentType: string | null;
  category: IncidentCategory | null;
  subcategory: string | null;
  severity: IncidentSeverity | null;
  assignedRunbookCode: string | null;
  assignedRunbookName: string | null;
  status: TicketStatus;
  resolutionMethod: ResolutionMethod;
  aiSummary: string | null;
  resolutionSummary: string | null;
  escalationReason: string | null;
  actionsAttempted: string[];
  actionsExecuted: string[];
  assignedAdminId: number | null;
  assignedAdminName: string | null;
  adminNotes: string | null;
  demoSimulated: boolean;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
}

export interface IncidentDetail extends IncidentSummary {
  runbook: RunbookDefinition | null;
  investigation: AIInvestigationRecord | null;
  executionLogs: ExecutionLogEntry[];
  verification: VerificationRecord | null;
  escalation: EscalationRecord | null;
  history: StatusHistoryEntry[];
}

export interface NotificationItem {
  id: number;
  incidentId: number | null;
  ticketCode: string | null;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface TrendPoint {
  date: string;
  label: string;
  total: number;
  resolved: number;
  escalated: number;
}

export interface CategoryBreakdown {
  category: string;
  count: number;
  aiResolved: number;
  adminResolved: number;
  resolved: number;
  awaitingAdmin: number;
  investigating: number;
  escalated: number;
}

export interface RecentActivityItem {
  id: number;
  incidentId: number;
  ticketCode: string;
  title: string;
  category: string | null;
  status: TicketStatus;
  activityLabel: string;
  note: string;
  actor: string;
  createdAt: string;
}

export interface AnalyticsOverview {
  totalIncidents: number;
  openIncidents: number;
  aiResolvedIncidents: number;
  adminResolvedIncidents: number;
  escalatedIncidents: number;
  awaitingHumanAction: number;
  investigatingCount: number;
  avgResolutionMinutes: number | null;
  aiResolutionRate: number;
  byCategory: CategoryBreakdown[];
  byPriority: Array<{ priority: IncidentPriority; count: number }>;
  trends: TrendPoint[];
  recentActivities: RecentActivityItem[];
}
