import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { getDb, nowIso } from './server/db.ts';
import {
  createSessionToken,
  getUserById,
  hashPassword,
  requireAdmin,
  requireAuth,
  verifyPassword,
  type AuthedRequest,
} from './server/auth.ts';
import { ensureSeeded } from './server/seed.ts';
import { runAutonomousIncidentPipeline } from './server/agent.ts';
import {
  INCIDENT_CATEGORIES,
  buildTrendSeries,
  getRunbookByCode,
  isResolvedByAI,
  isResolvedByAdmin,
} from './src/shared/triageRules.ts';
import type {
  AnalyticsOverview,
  IncidentCategory,
  IncidentDetail,
  IncidentPriority,
  IncidentSummary,
  RecentActivityItem,
  ResolutionMethod,
  TicketStatus,
} from './src/shared/types.ts';

ensureSeeded();

const app = express();
app.use(express.json({ limit: '5mb' }));

function parseJsonStringArray(raw: unknown): string[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function mapIncidentRow(row: Record<string, unknown>): IncidentSummary {
  return {
    id: Number(row.id),
    ticketCode: String(row.ticket_code),
    reporterId: Number(row.reporter_id),
    reporterName: String(row.reporter_name),
    reporterEmail: String(row.reporter_email),
    reporterEmployeeId: row.reporter_employee_id ? String(row.reporter_employee_id) : null,
    title: String(row.title),
    description: String(row.description),
    priority: row.priority as IncidentPriority,
    impact: row.impact ? String(row.impact) : null,
    attachmentName: row.attachment_name ? String(row.attachment_name) : null,
    attachmentType: row.attachment_type ? String(row.attachment_type) : null,
    category: row.category_name ? (String(row.category_name) as IncidentCategory) : null,
    subcategory: row.subcategory ? String(row.subcategory) : null,
    severity: row.severity ? (String(row.severity) as IncidentSummary['severity']) : null,
    assignedRunbookCode: row.runbook_code ? String(row.runbook_code) : null,
    assignedRunbookName: row.runbook_name ? String(row.runbook_name) : null,
    status: String(row.status) as TicketStatus,
    resolutionMethod: (row.resolution_method
      ? String(row.resolution_method)
      : null) as ResolutionMethod,
    aiSummary: row.ai_summary ? String(row.ai_summary) : null,
    resolutionSummary: row.resolution_summary ? String(row.resolution_summary) : null,
    escalationReason: row.escalation_reason ? String(row.escalation_reason) : null,
    actionsAttempted: parseJsonStringArray(row.actions_attempted_json),
    actionsExecuted: parseJsonStringArray(row.actions_executed_json),
    assignedAdminId: row.assigned_admin_id ? Number(row.assigned_admin_id) : null,
    assignedAdminName: row.assigned_admin_name ? String(row.assigned_admin_name) : null,
    adminNotes: row.admin_notes ? String(row.admin_notes) : null,
    demoSimulated: Boolean(row.demo_simulated),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    resolvedAt: row.resolved_at ? String(row.resolved_at) : null,
  };
}

const BASE_INCIDENT_SELECT = `
  SELECT
    i.*,
    u.full_name AS reporter_name,
    u.email AS reporter_email,
    u.employee_id AS reporter_employee_id,
    adm.full_name AS assigned_admin_name,
    c.name AS category_name,
    rb.code AS runbook_code,
    rb.name AS runbook_name
  FROM incidents i
  JOIN users u ON i.reporter_id = u.id
  LEFT JOIN users adm ON i.assigned_admin_id = adm.id
  LEFT JOIN incident_categories c ON i.category_id = c.id
  LEFT JOIN runbooks rb ON i.assigned_runbook_id = rb.id
`;

// ========================
// AUTH ROUTES (/api/auth)
// ========================

app.post('/api/auth/login', (req, res) => {
  const email =
    typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    res.status(400).json({ error: 'Work email and password are required.' });
    return;
  }

  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.id, u.password_hash, r.name AS role
       FROM users u
       JOIN roles r ON u.role_id = r.id
       WHERE LOWER(u.email) = ?`
    )
    .get(email) as
    | {
        id: number;
        password_hash: string;
        role: 'employee' | 'admin';
      }
    | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid work email or password.' });
    return;
  }

  const user = getUserById(row.id);
  if (!user) {
    res.status(401).json({ error: 'Account unavailable.' });
    return;
  }

  const token = createSessionToken(user.id, user.role);
  res.json({ token, user });
});

app.post('/api/auth/signup', (req, res) => {
  const fullName =
    typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
  const email =
    typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const employeeId =
    typeof req.body?.employeeId === 'string' && req.body.employeeId.trim()
      ? req.body.employeeId.trim()
      : null;
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!fullName || fullName.length < 2) {
    res.status(400).json({ error: 'Full name is required.' });
    return;
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'A valid work email is required.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }

  const db = getDb();
  const existing = db
    .prepare(`SELECT id FROM users WHERE LOWER(email) = ?`)
    .get(email);
  if (existing) {
    res.status(409).json({ error: 'An account with this work email already exists.' });
    return;
  }

  const empRole = db
    .prepare(`SELECT id FROM roles WHERE name = 'employee'`)
    .get() as { id: number };

  const result = db
    .prepare(
      `INSERT INTO users (full_name, email, employee_id, display_role, password_hash, role_id, is_demo)
       VALUES (?, ?, ?, 'Employee', ?, ?, 0)`
    )
    .run(fullName, email, employeeId, hashPassword(password), empRole.id);

  const userId = Number(result.lastInsertRowid);
  const user = getUserById(userId)!;
  const token = createSessionToken(userId, 'employee');

  res.status(201).json({ token, user });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

// ========================
// PROFILE & USER ROUTES (/api/users)
// ========================

app.get('/api/users/profile', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

app.patch('/api/users/profile', requireAuth, (req: AuthedRequest, res) => {
  const fullName =
    typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
  const email =
    typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const displayRole =
    typeof req.body?.displayRole === 'string' ? req.body.displayRole.trim() : '';
  const employeeId =
    typeof req.body?.employeeId === 'string' && req.body.employeeId.trim()
      ? req.body.employeeId.trim()
      : null;
  const avatarInput = req.body?.avatarDataUrl;

  if (!fullName || fullName.length < 2) {
    res.status(400).json({ error: 'Full Name must be at least 2 characters.' });
    return;
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please provide a valid work email address.' });
    return;
  }
  if (!displayRole || displayRole.length < 2) {
    res.status(400).json({ error: 'Role title must be at least 2 characters.' });
    return;
  }

  let validatedAvatar: string | null | undefined = undefined;
  if (avatarInput === null) {
    validatedAvatar = null;
  } else if (typeof avatarInput === 'string' && avatarInput.length > 0) {
    if (avatarInput.length > 2_800_000) {
      res.status(400).json({ error: 'Profile image must be smaller than 2 MB.' });
      return;
    }
    if (
      !/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(
        avatarInput
      )
    ) {
      res.status(400).json({
        error: 'Profile picture must be a valid PNG, JPEG, WebP, or GIF image.',
      });
      return;
    }
    validatedAvatar = avatarInput;
  }

  const db = getDb();
  const duplicate = db
    .prepare(`SELECT id FROM users WHERE LOWER(email) = ? AND id != ?`)
    .get(email, req.user!.id);
  if (duplicate) {
    res.status(409).json({
      error: 'Another account is already using that work email address.',
    });
    return;
  }

  // Strictly update profile display fields only; RBAC role_id cannot be escalated
  if (validatedAvatar !== undefined) {
    db.prepare(
      `UPDATE users
       SET full_name = ?, email = ?, employee_id = ?, display_role = ?, avatar_data_url = ?
       WHERE id = ?`
    ).run(fullName, email, employeeId, displayRole, validatedAvatar, req.user!.id);
  } else {
    db.prepare(
      `UPDATE users
       SET full_name = ?, email = ?, employee_id = ?, display_role = ?
       WHERE id = ?`
    ).run(fullName, email, employeeId, displayRole, req.user!.id);
  }

  db.prepare(
    `INSERT INTO audit_logs (actor_id, actor_role, action, resource_type, resource_id, details, created_at)
     VALUES (?, ?, 'profile_updated', 'user', ?, ?, ?)`
  ).run(
    req.user!.id,
    req.user!.role,
    String(req.user!.id),
    `Updated profile (${fullName}, ${email}, ${displayRole})`,
    nowIso()
  );

  const updated = getUserById(req.user!.id);
  res.json({ user: updated, message: 'Profile updated successfully.' });
});

app.post('/api/users/change-password', requireAuth, (req: AuthedRequest, res) => {
  const currentPassword =
    typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword =
    typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (!currentPassword || newPassword.length < 8) {
    res.status(400).json({
      error: 'Current password and a new password (min 8 characters) are required.',
    });
    return;
  }

  const db = getDb();
  const row = db
    .prepare(`SELECT password_hash FROM users WHERE id = ?`)
    .get(req.user!.id) as { password_hash: string } | undefined;

  if (!row || !verifyPassword(currentPassword, row.password_hash)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }

  db.prepare(`UPDATE users SET password_hash = ? WHERE id = ?`).run(
    hashPassword(newPassword),
    req.user!.id
  );
  res.json({ success: true, message: 'Password updated successfully.' });
});

app.get('/api/users/admins', requireAuth, requireAdmin, (_req, res) => {
  const db = getDb();
  const admins = db
    .prepare(
      `SELECT u.id, u.full_name AS fullName, u.email, u.employee_id AS employeeId
       FROM users u JOIN roles r ON u.role_id = r.id
       WHERE r.name = 'admin'`
    )
    .all();
  res.json({ admins });
});

// ========================
// INCIDENTS ROUTES (/api/incidents)
// ========================

app.get('/api/incidents', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const statusFilter =
    typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const categoryFilter =
    typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const priorityFilter =
    typeof req.query.priority === 'string' ? req.query.priority.trim() : '';
  const scopeFilter =
    typeof req.query.scope === 'string' ? req.query.scope.trim() : '';
  const search =
    typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

  const whereClauses: string[] = [];
  const params: Array<string | number> = [];

  if (req.user!.role === 'employee') {
    whereClauses.push('i.reporter_id = ?');
    params.push(req.user!.id);
  }

  if (statusFilter && statusFilter !== 'All') {
    if (statusFilter === 'Open') {
      whereClauses.push(`i.status NOT IN ('AI Resolved', 'Resolved', 'Closed')`);
    } else if (statusFilter === 'SubmittedGroup') {
      whereClauses.push(
        `i.status IN ('Submitted', 'AI Investigating', 'Runbook Selected', 'Executing', 'In Progress', 'Verification Pending')`
      );
    } else if (statusFilter === 'EscalatedGroup') {
      whereClauses.push(`i.status IN ('Escalated', 'Awaiting Human Action')`);
    } else if (statusFilter === 'ResolvedGroup') {
      whereClauses.push(`i.status IN ('AI Resolved', 'Resolved', 'Closed')`);
    } else {
      whereClauses.push('i.status = ?');
      params.push(statusFilter);
    }
  }

  if (categoryFilter && categoryFilter !== 'All') {
    whereClauses.push('c.name = ?');
    params.push(categoryFilter);
  }

  if (priorityFilter && priorityFilter !== 'All') {
    whereClauses.push('i.priority = ?');
    params.push(priorityFilter);
  }

  if (scopeFilter === 'ai_resolved') {
    whereClauses.push(
      `(i.resolution_method = 'AI' OR (i.status IN ('AI Resolved', 'Resolved') AND i.escalation_reason IS NULL))`
    );
  } else if (scopeFilter === 'admin_resolved') {
    whereClauses.push(
      `(i.resolution_method = 'Administrator' AND i.status IN ('Resolved', 'Closed'))`
    );
  } else if (scopeFilter === 'escalated') {
    whereClauses.push(`i.status IN ('Escalated', 'Awaiting Human Action')`);
  }

  if (search) {
    whereClauses.push(
      `(LOWER(i.ticket_code) LIKE ? OR LOWER(i.title) LIKE ? OR LOWER(i.description) LIKE ? OR LOWER(COALESCE(i.subcategory, '')) LIKE ?)`
    );
    const pattern = `%${search}%`;
    params.push(pattern, pattern, pattern, pattern);
  }

  const sql = `
    ${BASE_INCIDENT_SELECT}
    ${whereClauses.length ? 'WHERE ' + whereClauses.join(' AND ') : ''}
    ORDER BY i.created_at DESC, i.id DESC
  `;

  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  res.json({ incidents: rows.map(mapIncidentRow) });
});

app.post('/api/incidents', requireAuth, (req: AuthedRequest, res) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const description =
    typeof req.body?.description === 'string' ? req.body.description.trim() : '';
  const priority = req.body?.priority as IncidentPriority;
  const impact =
    typeof req.body?.impact === 'string' && req.body.impact.trim()
      ? req.body.impact.trim()
      : null;
  const attachmentName =
    typeof req.body?.attachmentName === 'string' && req.body.attachmentName.trim()
      ? req.body.attachmentName.trim()
      : null;
  const attachmentType =
    typeof req.body?.attachmentType === 'string' && req.body.attachmentType.trim()
      ? req.body.attachmentType.trim()
      : null;

  if (!title || title.length < 3) {
    res.status(400).json({ error: 'Incident title must be at least 3 characters.' });
    return;
  }
  if (!description || description.length < 10) {
    res.status(400).json({
      error: 'Please provide a detailed problem description (at least 10 characters).',
    });
    return;
  }
  if (!['Low', 'Medium', 'High'].includes(priority)) {
    res.status(400).json({ error: 'Priority must be Low, Medium, or High.' });
    return;
  }

  const db = getDb();
  const maxRow = db
    .prepare(`SELECT COALESCE(MAX(id), 0) AS maxId FROM incidents`)
    .get() as { maxId: number };
  const nextSeq = 1001 + maxRow.maxId;
  const ticketCode = `INC-${nextSeq}`;
  const ts = nowIso();

  const insert = db
    .prepare(
      `INSERT INTO incidents (
        ticket_code, reporter_id, title, description, priority, impact,
        attachment_name, attachment_type, status, demo_simulated, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Submitted', 1, ?, ?)`
    )
    .run(
      ticketCode,
      req.user!.id,
      title,
      description,
      priority,
      impact,
      attachmentName,
      attachmentType,
      ts,
      ts
    );

  const incidentId = Number(insert.lastInsertRowid);

  db.prepare(
    `INSERT INTO ticket_status_history (incident_id, status, note, actor, created_at)
     VALUES (?, 'Submitted', 'New incident submitted.', ?, ?)`
  ).run(incidentId, req.user!.fullName, ts);

  db.prepare(
    `INSERT INTO notifications (user_id, target_role, incident_id, type, title, message, is_read, created_at)
     VALUES (?, 'employee', ?, 'Incident submitted', ?, ?, 0, ?)`
  ).run(
    req.user!.id,
    incidentId,
    `${ticketCode} Submitted`,
    `Your incident "${title}" was submitted and queued for AI investigation.`,
    ts
  );

  db.prepare(
    `INSERT INTO notifications (user_id, target_role, incident_id, type, title, message, is_read, created_at)
     VALUES (NULL, 'admin', ?, 'New incident received', ?, ?, 0, ?)`
  ).run(
    incidentId,
    `New Incident ${ticketCode}`,
    `${req.user!.fullName} reported "${title}" (${priority} priority).`,
    ts
  );

  // Trigger centralized autonomous AI pipeline asynchronously
  void runAutonomousIncidentPipeline(incidentId);

  const createdRow = db
    .prepare(`${BASE_INCIDENT_SELECT} WHERE i.id = ?`)
    .get(incidentId) as Record<string, unknown>;

  res.status(201).json({ incident: mapIncidentRow(createdRow) });
});

app.get('/api/incidents/:id', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid incident ID.' });
    return;
  }

  const db = getDb();
  const row = db
    .prepare(`${BASE_INCIDENT_SELECT} WHERE i.id = ?`)
    .get(id) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Incident not found.' });
    return;
  }

  const summary = mapIncidentRow(row);
  if (req.user!.role === 'employee' && summary.reporterId !== req.user!.id) {
    res.status(403).json({ error: 'You do not have permission to view this incident.' });
    return;
  }

  const invRow = db
    .prepare(`SELECT * FROM ai_investigations WHERE incident_id = ?`)
    .get(id) as Record<string, unknown> | undefined;

  const execRows = db
    .prepare(`SELECT * FROM execution_logs WHERE incident_id = ? ORDER BY step_index ASC`)
    .all(id) as Array<Record<string, unknown>>;

  const verRow = db
    .prepare(`SELECT * FROM verification_records WHERE incident_id = ?`)
    .get(id) as Record<string, unknown> | undefined;

  const escRow = db
    .prepare(
      `SELECT e.*, a.full_name AS assigned_to_name, r.full_name AS resolved_by_name
       FROM escalations e
       LEFT JOIN users a ON e.assigned_to = a.id
       LEFT JOIN users r ON e.resolved_by = r.id
       WHERE e.incident_id = ?`
    )
    .get(id) as Record<string, unknown> | undefined;

  const histRows = db
    .prepare(
      `SELECT id, status, note, actor, created_at
       FROM ticket_status_history
       WHERE incident_id = ?
       ORDER BY id ASC`
    )
    .all(id) as Array<Record<string, unknown>>;

  const detail: IncidentDetail = {
    ...summary,
    runbook: getRunbookByCode(summary.assignedRunbookCode),
    investigation: invRow
      ? {
          id: Number(invRow.id),
          subcategory: invRow.subcategory ? String(invRow.subcategory) : summary.subcategory,
          detectedCause: String(invRow.detected_cause),
          runbookRationale: String(invRow.runbook_rationale),
          confidenceScore: Number(invRow.confidence_score),
          riskAssessment: String(invRow.risk_assessment),
          recommendedNextStep: String(invRow.recommended_next_step),
          troubleshootingSteps: parseJsonStringArray(invRow.troubleshooting_steps_json),
          whyNotResolved: invRow.why_not_resolved ? String(invRow.why_not_resolved) : null,
          humanActionRequired: invRow.human_action_required
            ? String(invRow.human_action_required)
            : null,
          modelUsed: String(invRow.model_used),
          createdAt: String(invRow.created_at),
        }
      : null,
    executionLogs: execRows.map((l) => ({
      id: Number(l.id),
      stepIndex: Number(l.step_index),
      stepName: String(l.step_name),
      commandSummary: String(l.command_summary),
      status: String(l.status) as 'Succeeded' | 'Failed' | 'Skipped',
      output: String(l.output),
      executedAt: String(l.executed_at),
    })),
    verification: verRow
      ? {
          id: Number(verRow.id),
          expectedOutcome: String(verRow.expected_outcome),
          actualResult: String(verRow.actual_result),
          evidence: String(verRow.evidence),
          passed: Boolean(verRow.passed),
          verifiedAt: String(verRow.verified_at),
        }
      : null,
    escalation: escRow
      ? {
          id: Number(escRow.id),
          reason: String(escRow.reason),
          attemptedActions: parseJsonStringArray(escRow.attempted_actions_json),
          recommendedNextStep: String(escRow.recommended_next_step),
          status: String(escRow.status) as 'Open' | 'In Review' | 'Resolved',
          assignedToName: escRow.assigned_to_name
            ? String(escRow.assigned_to_name)
            : null,
          resolvedByName: escRow.resolved_by_name
            ? String(escRow.resolved_by_name)
            : null,
          createdAt: String(escRow.created_at),
          resolvedAt: escRow.resolved_at ? String(escRow.resolved_at) : null,
        }
      : null,
    history: histRows.map((h) => ({
      id: Number(h.id),
      status: String(h.status) as TicketStatus,
      note: String(h.note),
      actor: String(h.actor),
      createdAt: String(h.created_at),
    })),
  };

  res.json({ incident: detail });
});

// ========================
// AI, RUNBOOKS, EXECUTIONS, VERIFICATION, ESCALATIONS
// ========================

app.get('/api/ai/investigations', requireAuth, requireAdmin, (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT
         i.id AS incident_id,
         i.ticket_code,
         i.title,
         i.description,
         i.status,
         i.resolution_method,
         i.ai_summary,
         i.resolution_summary,
         i.escalation_reason,
         i.actions_attempted_json,
         i.actions_executed_json,
         i.created_at,
         i.resolved_at,
         u.full_name AS reporter_name,
         u.email AS reporter_email,
         c.name AS category_name,
         i.subcategory AS incident_subcategory,
         rb.code AS runbook_code,
         rb.name AS runbook_name,
         ai.subcategory AS ai_subcategory,
         ai.detected_cause,
         ai.runbook_rationale,
         ai.confidence_score,
         ai.risk_assessment,
         ai.recommended_next_step,
         ai.troubleshooting_steps_json,
         ai.why_not_resolved,
         ai.human_action_required,
         v.expected_outcome,
         v.actual_result,
         v.evidence,
         v.passed
       FROM incidents i
       JOIN users u ON i.reporter_id = u.id
       LEFT JOIN incident_categories c ON i.category_id = c.id
       LEFT JOIN runbooks rb ON i.assigned_runbook_id = rb.id
       LEFT JOIN ai_investigations ai ON ai.incident_id = i.id
       LEFT JOIN verification_records v ON v.incident_id = i.id
       ORDER BY i.created_at DESC, i.id DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const investigations = rows.map((r) => {
    const incidentId = Number(r.incident_id);
    const logs = db
      .prepare(
        `SELECT step_index AS stepIndex, step_name AS stepName, command_summary AS commandSummary, status, output, executed_at AS executedAt
         FROM execution_logs WHERE incident_id = ? ORDER BY step_index ASC`
      )
      .all(incidentId);
    return {
      incidentId,
      ticketCode: String(r.ticket_code),
      title: String(r.title),
      description: String(r.description),
      reporterName: String(r.reporter_name),
      reporterEmail: String(r.reporter_email),
      status: String(r.status),
      resolutionMethod: r.resolution_method ? String(r.resolution_method) : null,
      category: r.category_name ? String(r.category_name) : 'Pending Classification',
      subcategory: r.incident_subcategory
        ? String(r.incident_subcategory)
        : r.ai_subcategory
        ? String(r.ai_subcategory)
        : null,
      runbookCode: r.runbook_code ? String(r.runbook_code) : null,
      runbookName: r.runbook_name ? String(r.runbook_name) : null,
      aiSummary: r.ai_summary ? String(r.ai_summary) : null,
      resolutionSummary: r.resolution_summary ? String(r.resolution_summary) : null,
      escalationReason: r.escalation_reason ? String(r.escalation_reason) : null,
      detectedCause: r.detected_cause ? String(r.detected_cause) : null,
      runbookRationale: r.runbook_rationale ? String(r.runbook_rationale) : null,
      riskAssessment: r.risk_assessment ? String(r.risk_assessment) : null,
      recommendedNextStep: r.recommended_next_step ? String(r.recommended_next_step) : null,
      troubleshootingSteps: parseJsonStringArray(r.troubleshooting_steps_json),
      whyNotResolved: r.why_not_resolved ? String(r.why_not_resolved) : null,
      humanActionRequired: r.human_action_required ? String(r.human_action_required) : null,
      actionsAttempted: parseJsonStringArray(r.actions_attempted_json),
      actionsExecuted: parseJsonStringArray(r.actions_executed_json),
      verification: r.expected_outcome
        ? {
            expectedOutcome: String(r.expected_outcome),
            actualResult: String(r.actual_result),
            evidence: String(r.evidence),
            passed: Boolean(r.passed),
          }
        : null,
      executionLogs: logs,
      createdAt: String(r.created_at),
      resolvedAt: r.resolved_at ? String(r.resolved_at) : null,
    };
  });

  res.json({ investigations });
});

app.get('/api/runbooks', requireAuth, requireAdmin, (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT rb.*, c.name AS category_name
       FROM runbooks rb
       JOIN incident_categories c ON rb.category_id = c.id
       ORDER BY rb.code ASC`
    )
    .all() as Array<Record<string, unknown>>;

  res.json({
    runbooks: rows.map((r) => ({
      code: String(r.code),
      name: String(r.name),
      category: String(r.category_name),
      purpose: String(r.purpose),
      riskLevel: String(r.risk_level),
      requiredPermissions: String(r.required_permissions),
      autonomousAllowed: Boolean(r.autonomous_allowed),
      steps: JSON.parse(String(r.steps_json)),
    })),
  });
});

app.get('/api/executions/:incidentId', requireAuth, (req: AuthedRequest, res) => {
  const incidentId = Number(req.params.incidentId);
  const db = getDb();
  const inc = db
    .prepare(`SELECT reporter_id FROM incidents WHERE id = ?`)
    .get(incidentId) as { reporter_id: number } | undefined;

  if (!inc) {
    res.status(404).json({ error: 'Incident not found.' });
    return;
  }
  if (req.user!.role === 'employee' && inc.reporter_id !== req.user!.id) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  const logs = db
    .prepare(`SELECT * FROM execution_logs WHERE incident_id = ? ORDER BY step_index ASC`)
    .all(incidentId);
  const history = db
    .prepare(`SELECT * FROM ticket_status_history WHERE incident_id = ? ORDER BY id ASC`)
    .all(incidentId);

  res.json({ logs, history });
});

app.get('/api/verification/:incidentId', requireAuth, (req: AuthedRequest, res) => {
  const incidentId = Number(req.params.incidentId);
  const db = getDb();
  const inc = db
    .prepare(`SELECT reporter_id FROM incidents WHERE id = ?`)
    .get(incidentId) as { reporter_id: number } | undefined;

  if (!inc) {
    res.status(404).json({ error: 'Incident not found.' });
    return;
  }
  if (req.user!.role === 'employee' && inc.reporter_id !== req.user!.id) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  const verification = db
    .prepare(`SELECT * FROM verification_records WHERE incident_id = ?`)
    .get(incidentId);

  res.json({ verification: verification ?? null });
});

app.get('/api/escalations', requireAuth, requireAdmin, (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT
         e.id AS escalation_id,
         e.reason,
         e.attempted_actions_json,
         e.recommended_next_step,
         e.status AS escalation_status,
         e.created_at AS escalated_at,
         e.resolved_at AS escalation_resolved_at,
         i.id AS incident_id,
         i.ticket_code,
         i.title,
         i.priority,
         i.severity,
         i.status AS ticket_status,
         i.ai_summary,
         i.admin_notes,
         i.created_at,
         c.name AS category_name,
         rb.code AS runbook_code,
         rb.name AS runbook_name,
         u.full_name AS reporter_name,
         a.full_name AS assigned_to_name
       FROM escalations e
       JOIN incidents i ON e.incident_id = i.id
       JOIN users u ON i.reporter_id = u.id
       LEFT JOIN incident_categories c ON i.category_id = c.id
       LEFT JOIN runbooks rb ON i.assigned_runbook_id = rb.id
       LEFT JOIN users a ON e.assigned_to = a.id
       WHERE i.status IN ('Escalated', 'Awaiting Human Action')
       ORDER BY i.created_at DESC`
    )
    .all() as Array<Record<string, unknown>>;

  res.json({
    escalations: rows.map((r) => ({
      escalationId: Number(r.escalation_id),
      incidentId: Number(r.incident_id),
      ticketCode: String(r.ticket_code),
      title: String(r.title),
      category: r.category_name ? String(r.category_name) : 'Uncategorized',
      priority: String(r.priority),
      severity: r.severity ? String(r.severity) : 'Medium',
      ticketStatus: String(r.ticket_status),
      escalationStatus: String(r.escalation_status),
      reason: String(r.reason),
      aiSummary: r.ai_summary ? String(r.ai_summary) : '',
      attemptedActions: parseJsonStringArray(r.attempted_actions_json),
      recommendedNextStep: String(r.recommended_next_step),
      runbookCode: r.runbook_code ? String(r.runbook_code) : null,
      runbookName: r.runbook_name ? String(r.runbook_name) : null,
      reporterName: String(r.reporter_name),
      assignedToName: r.assigned_to_name ? String(r.assigned_to_name) : null,
      adminNotes: r.admin_notes ? String(r.admin_notes) : '',
      createdAt: String(r.created_at),
    })),
  });
});

app.patch('/api/escalations/:incidentId', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const incidentId = Number(req.params.incidentId);
  const action = typeof req.body?.action === 'string' ? req.body.action : '';
  const adminNotes =
    typeof req.body?.adminNotes === 'string' ? req.body.adminNotes.trim() : '';
  const resolutionSummary =
    typeof req.body?.resolutionSummary === 'string'
      ? req.body.resolutionSummary.trim()
      : '';
  const verificationEvidence =
    typeof req.body?.verificationEvidence === 'string'
      ? req.body.verificationEvidence.trim()
      : '';

  const db = getDb();
  const inc = db
    .prepare(`SELECT id, ticket_code, reporter_id, title, status FROM incidents WHERE id = ?`)
    .get(incidentId) as
    | { id: number; ticket_code: string; reporter_id: number; title: string; status: string }
    | undefined;

  if (!inc) {
    res.status(404).json({ error: 'Incident not found.' });
    return;
  }

  const ts = nowIso();

  if (action === 'assign_self') {
    db.prepare(
      `UPDATE incidents SET assigned_admin_id = ?, status = 'Awaiting Human Action', admin_notes = COALESCE(?, admin_notes), updated_at = ? WHERE id = ?`
    ).run(req.user!.id, adminNotes || null, ts, incidentId);
    db.prepare(
      `UPDATE escalations SET assigned_to = ?, status = 'In Review' WHERE incident_id = ?`
    ).run(req.user!.id, incidentId);
    db.prepare(
      `INSERT INTO ticket_status_history (incident_id, status, note, actor, created_at)
       VALUES (?, 'Awaiting Human Action', ?, ?, ?)`
    ).run(
      incidentId,
      `Administrator accepted incident for manual remediation.`,
      req.user!.fullName,
      ts
    );
    db.prepare(
      `INSERT INTO notifications (user_id, target_role, incident_id, type, title, message, is_read, created_at)
       VALUES (?, 'employee', ?, 'Administrator update', ?, ?, 0, ?)`
    ).run(
      inc.reporter_id,
      incidentId,
      `${inc.ticket_code} Accepted by IT Administrator`,
      `${req.user!.fullName} accepted and is reviewing your escalated incident "${inc.title}".`,
      ts
    );
  } else if (action === 'add_note') {
    if (!adminNotes) {
      res.status(400).json({ error: 'Administrator note cannot be empty.' });
      return;
    }
    db.prepare(`UPDATE incidents SET admin_notes = ?, updated_at = ? WHERE id = ?`).run(
      adminNotes,
      ts,
      incidentId
    );
    db.prepare(
      `INSERT INTO ticket_status_history (incident_id, status, note, actor, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(incidentId, inc.status, `Admin note: ${adminNotes}`, req.user!.fullName, ts);
  } else if (action === 'resolve') {
    if (!resolutionSummary || resolutionSummary.length < 5) {
      res.status(400).json({
        error: 'Please enter a verification & resolution summary before resolving.',
      });
      return;
    }

    db.prepare(
      `UPDATE incidents
       SET status = 'Resolved',
           resolution_method = 'Administrator',
           resolution_summary = ?,
           admin_notes = COALESCE(?, admin_notes),
           assigned_admin_id = ?,
           resolved_at = ?,
           updated_at = ?
       WHERE id = ?`
    ).run(
      resolutionSummary,
      adminNotes || null,
      req.user!.id,
      ts,
      ts,
      incidentId
    );

    db.prepare(
      `UPDATE escalations
       SET status = 'Resolved', resolved_by = ?, resolved_at = ?
       WHERE incident_id = ?`
    ).run(req.user!.id, ts, incidentId);

    db.prepare(
      `INSERT OR REPLACE INTO verification_records (
        incident_id, expected_outcome, actual_result, evidence, passed, verified_at
      ) VALUES (?, ?, ?, ?, 1, ?)`
    ).run(
      incidentId,
      'Administrator manual remediation verified.',
      resolutionSummary,
      verificationEvidence || `Verified manually by ${req.user!.fullName}.`,
      ts
    );

    db.prepare(
      `INSERT INTO ticket_status_history (incident_id, status, note, actor, created_at)
       VALUES (?, 'Resolved', ?, ?, ?)`
    ).run(
      incidentId,
      `Administrator resolved incident: ${resolutionSummary}`,
      req.user!.fullName,
      ts
    );

    db.prepare(
      `INSERT INTO notifications (user_id, target_role, incident_id, type, title, message, is_read, created_at)
       VALUES (?, 'employee', ?, 'Incident resolved', ?, ?, 0, ?)`
    ).run(
      inc.reporter_id,
      incidentId,
      `${inc.ticket_code} Resolved by IT Administrator`,
      resolutionSummary,
      ts
    );
  } else {
    res.status(400).json({ error: 'Unsupported escalation action.' });
    return;
  }

  db.prepare(
    `INSERT INTO audit_logs (actor_id, actor_role, action, resource_type, resource_id, details, created_at)
     VALUES (?, 'admin', ?, 'incident', ?, ?, ?)`
  ).run(
    req.user!.id,
    `escalation_${action}`,
    inc.ticket_code,
    adminNotes || resolutionSummary || action,
    ts
  );

  res.json({ success: true });
});

// ========================
// NOTIFICATIONS (/api/notifications)
// ========================

app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  let rows: Array<Record<string, unknown>> = [];

  if (req.user!.role === 'admin') {
    rows = db
      .prepare(
        `SELECT n.*, i.ticket_code
         FROM notifications n
         LEFT JOIN incidents i ON n.incident_id = i.id
         WHERE n.target_role = 'admin'
         ORDER BY n.created_at DESC, n.id DESC
         LIMIT 25`
      )
      .all() as Array<Record<string, unknown>>;
  } else {
    rows = db
      .prepare(
        `SELECT n.*, i.ticket_code
         FROM notifications n
         LEFT JOIN incidents i ON n.incident_id = i.id
         WHERE n.user_id = ?
         ORDER BY n.created_at DESC, n.id DESC
         LIMIT 25`
      )
      .all(req.user!.id) as Array<Record<string, unknown>>;
  }

  res.json({
    notifications: rows.map((r) => ({
      id: Number(r.id),
      incidentId: r.incident_id ? Number(r.incident_id) : null,
      ticketCode: r.ticket_code ? String(r.ticket_code) : null,
      type: String(r.type),
      title: String(r.title),
      message: String(r.message),
      isRead: Boolean(r.is_read),
      createdAt: String(r.created_at),
    })),
  });
});

app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  if (req.user!.role === 'admin') {
    db.prepare(`UPDATE notifications SET is_read = 1 WHERE target_role = 'admin'`).run();
  } else {
    db.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ?`).run(
      req.user!.id
    );
  }
  res.json({ success: true });
});

app.post('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  if (req.user!.role === 'admin') {
    db.prepare(
      `UPDATE notifications SET is_read = 1 WHERE id = ? AND target_role = 'admin'`
    ).run(id);
  } else {
    db.prepare(
      `UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`
    ).run(id, req.user!.id);
  }
  res.json({ success: true });
});

// ========================
// ANALYTICS (/api/analytics)
// ========================

function deriveActivityLabel(status: string, note: string): string {
  const lowerNote = note.toLowerCase();
  if (status === 'Submitted') return 'New incident submitted';
  if (status === 'AI Investigating') return 'AI investigation started';
  if (status === 'AI Resolved') return 'AI resolution completed';
  if (status === 'Awaiting Human Action') {
    if (lowerNote.includes('accepted')) return 'Administrator accepted incident';
    return 'Incident forwarded to administrator';
  }
  if (status === 'Resolved') return 'Administrator resolved incident';
  if (status === 'In Progress') return 'AI troubleshooting in progress';
  return status;
}

app.get('/api/analytics/overview', requireAuth, (req: AuthedRequest, res) => {
  const daysParam = Number(req.query.days);
  const days = [7, 30, 90].includes(daysParam) ? daysParam : 30;
  const db = getDb();

  const whereClause =
    req.user!.role === 'employee' ? 'WHERE i.reporter_id = ?' : '';
  const params = req.user!.role === 'employee' ? [req.user!.id] : [];

  const rows = db
    .prepare(
      `${BASE_INCIDENT_SELECT} ${whereClause} ORDER BY i.created_at DESC`
    )
    .all(...params) as Array<Record<string, unknown>>;

  const incidents = rows.map(mapIncidentRow);
  const totalIncidents = incidents.length;
  const openIncidents = incidents.filter(
    (i) => !['AI Resolved', 'Resolved', 'Closed'].includes(i.status)
  ).length;
  const aiResolvedIncidents = incidents.filter((i) => isResolvedByAI(i)).length;
  const adminResolvedIncidents = incidents.filter((i) => isResolvedByAdmin(i)).length;
  const escalatedIncidents = incidents.filter(
    (i) =>
      i.status === 'Escalated' ||
      i.status === 'Awaiting Human Action' ||
      Boolean(i.escalationReason)
  ).length;
  const awaitingHumanAction = incidents.filter(
    (i) => i.status === 'Awaiting Human Action' || i.status === 'Escalated'
  ).length;
  const investigatingCount = incidents.filter((i) =>
    [
      'Submitted',
      'AI Investigating',
      'Runbook Selected',
      'Executing',
      'In Progress',
      'Verification Pending',
    ].includes(i.status)
  ).length;

  const resolvedWithTime = incidents.filter((i) => i.resolvedAt && i.createdAt);
  let avgResolutionMinutes: number | null = null;
  if (resolvedWithTime.length > 0) {
    const totalMin = resolvedWithTime.reduce((acc, i) => {
      const diffMs =
        new Date(i.resolvedAt!).getTime() - new Date(i.createdAt).getTime();
      return acc + Math.max(1, Math.round(diffMs / 60000));
    }, 0);
    avgResolutionMinutes = Math.round(totalMin / resolvedWithTime.length);
  }

  const aiResolutionRate =
    totalIncidents > 0
      ? Math.round((aiResolvedIncidents / totalIncidents) * 100)
      : 0;

  const byCategory = INCIDENT_CATEGORIES.map((cat) => {
    const matching = incidents.filter((i) => i.category === cat);
    const aiRes = matching.filter((m) => isResolvedByAI(m)).length;
    const admRes = matching.filter((m) => isResolvedByAdmin(m)).length;
    const awaiting = matching.filter(
      (m) => m.status === 'Awaiting Human Action' || m.status === 'Escalated'
    ).length;
    const inv = matching.filter((m) =>
      [
        'Submitted',
        'AI Investigating',
        'Runbook Selected',
        'Executing',
        'In Progress',
        'Verification Pending',
      ].includes(m.status)
    ).length;

    return {
      category: cat,
      count: matching.length,
      aiResolved: aiRes,
      adminResolved: admRes,
      resolved: aiRes + admRes,
      awaitingAdmin: awaiting,
      investigating: inv,
      escalated: matching.filter(
        (m) =>
          m.status === 'Escalated' ||
          m.status === 'Awaiting Human Action' ||
          Boolean(m.escalationReason)
      ).length,
    };
  });

  const priorities: IncidentPriority[] = ['High', 'Medium', 'Low'];
  const byPriority = priorities.map((p) => ({
    priority: p,
    count: incidents.filter((i) => i.priority === p).length,
  }));

  const trends = buildTrendSeries(incidents, days);

  // Recent real activity feed from ticket_status_history
  const actSql =
    req.user!.role === 'employee'
      ? `SELECT h.id, h.incident_id, h.status, h.note, h.actor, h.created_at,
                i.ticket_code, i.title, c.name AS category_name
         FROM ticket_status_history h
         JOIN incidents i ON h.incident_id = i.id
         LEFT JOIN incident_categories c ON i.category_id = c.id
         WHERE i.reporter_id = ?
         ORDER BY h.created_at DESC, h.id DESC
         LIMIT 8`
      : `SELECT h.id, h.incident_id, h.status, h.note, h.actor, h.created_at,
                i.ticket_code, i.title, c.name AS category_name
         FROM ticket_status_history h
         JOIN incidents i ON h.incident_id = i.id
         LEFT JOIN incident_categories c ON i.category_id = c.id
         ORDER BY h.created_at DESC, h.id DESC
         LIMIT 8`;

  const actRows = (
    req.user!.role === 'employee'
      ? db.prepare(actSql).all(req.user!.id)
      : db.prepare(actSql).all()
  ) as Array<Record<string, unknown>>;

  const recentActivities: RecentActivityItem[] = actRows.map((a) => ({
    id: Number(a.id),
    incidentId: Number(a.incident_id),
    ticketCode: String(a.ticket_code),
    title: String(a.title),
    category: a.category_name ? String(a.category_name) : null,
    status: String(a.status) as TicketStatus,
    activityLabel: deriveActivityLabel(String(a.status), String(a.note)),
    note: String(a.note),
    actor: String(a.actor),
    createdAt: String(a.created_at),
  }));

  const overview: AnalyticsOverview = {
    totalIncidents,
    openIncidents,
    aiResolvedIncidents,
    adminResolvedIncidents,
    escalatedIncidents,
    awaitingHumanAction,
    investigatingCount,
    avgResolutionMinutes,
    aiResolutionRate,
    byCategory,
    byPriority,
    trends,
    recentActivities,
  };

  res.json(overview);
});

async function startServer() {
  const PORT = 3000;
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ResolveCore server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
