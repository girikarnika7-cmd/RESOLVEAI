import { getDb } from './db.ts';
import { hashPassword } from './auth.ts';
import {
  CATEGORY_SUBCATEGORIES,
  INCIDENT_CATEGORIES,
  RUNBOOK_CATALOG,
  fallbackClassifyIncident,
} from '../src/shared/triageRules.ts';

const CATEGORY_DESCRIPTIONS: Record<string, string> = {
  'Network and Connectivity':
    'Office Wi-Fi, corporate VPN, DNS resolution, and wired Ethernet access.',
  'Hardware and Devices':
    'Laptops, monitors, docking stations, printers, and workstation peripherals.',
  'Software and Applications':
    'Enterprise desktop applications, operating system issues, and collaboration tools.',
  'Account and Authentication':
    'SSO, directory lockouts, passwords, MFA tokens, and access permissions.',
  'Email and Communication':
    'Corporate email sync, calendar clients, and messaging integrations.',
  'Server and Infrastructure':
    'Production servers, clusters, databases, and core network gateways.',
  'Storage and Performance':
    'Workstation disk usage, slow system performance, temporary caches, memory, and CPU.',
  'Security-related Issues':
    'Phishing reports, anomalous sign-ins, malware alerts, and access policy events.',
};

function daysAgoIso(days: number, hourOffset = 10): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  d.setUTCHours(hourOffset, 15, 0, 0);
  return d.toISOString();
}

function addMinutesIso(iso: string, minutes: number): string {
  const d = new Date(iso);
  d.setUTCMinutes(d.getUTCMinutes() + minutes);
  return d.toISOString();
}

export function ensureSeeded(): void {
  const db = getDb();

  // Ensure roles exist
  db.prepare(`INSERT OR IGNORE INTO roles (name) VALUES ('employee')`).run();
  db.prepare(`INSERT OR IGNORE INTO roles (name) VALUES ('admin')`).run();

  // Ensure categories exist
  const catStmt = db.prepare(
    `INSERT OR IGNORE INTO incident_categories (name, description) VALUES (?, ?)`
  );
  for (const cat of INCIDENT_CATEGORIES) {
    catStmt.run(cat, CATEGORY_DESCRIPTIONS[cat] ?? cat);
  }

  // Ensure runbooks exist
  const rbStmt = db.prepare(
    `INSERT OR IGNORE INTO runbooks (code, name, category_id, purpose, risk_level, required_permissions, autonomous_allowed, steps_json)
     VALUES (?, ?, (SELECT id FROM incident_categories WHERE name = ?), ?, ?, ?, ?, ?)`
  );
  for (const rb of RUNBOOK_CATALOG) {
    rbStmt.run(
      rb.code,
      rb.name,
      rb.category,
      rb.purpose,
      rb.riskLevel,
      rb.requiredPermissions,
      rb.autonomousAllowed ? 1 : 0,
      JSON.stringify(rb.steps)
    );
  }

  const empRoleId = (
    db.prepare(`SELECT id FROM roles WHERE name = 'employee'`).get() as { id: number }
  ).id;
  const admRoleId = (
    db.prepare(`SELECT id FROM roles WHERE name = 'admin'`).get() as { id: number }
  ).id;

  // Ensure standard demo accounts requested for manual sign-in always exist & have working credentials
  const demoEmpEmail = 'employee@resolvecore.demo';
  const demoEmpPass = 'Employee@123';
  const demoAdminEmail = 'admin@resolvecore.demo';
  const demoAdminPass = 'Admin@123';

  const existingDemoEmp = db
    .prepare(`SELECT id FROM users WHERE LOWER(email) = ?`)
    .get(demoEmpEmail) as { id: number } | undefined;
  if (!existingDemoEmp) {
    db.prepare(
      `INSERT INTO users (full_name, email, employee_id, display_role, password_hash, role_id, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, 1)`
    ).run(
      'Demo Employee',
      demoEmpEmail,
      'EMP-2001',
      'Software Engineer',
      hashPassword(demoEmpPass),
      empRoleId
    );
  }

  const existingDemoAdmin = db
    .prepare(`SELECT id FROM users WHERE LOWER(email) = ?`)
    .get(demoAdminEmail) as { id: number } | undefined;
  if (!existingDemoAdmin) {
    db.prepare(
      `INSERT INTO users (full_name, email, employee_id, display_role, password_hash, role_id, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, 1)`
    ).run(
      'Demo Administrator',
      demoAdminEmail,
      'ADM-1001',
      'Senior IT Administrator',
      hashPassword(demoAdminPass),
      admRoleId
    );
  }

  // Ensure secondary sample users exist when DB is fresh
  const userCount = (
    db.prepare(`SELECT COUNT(*) AS c FROM users`).get() as { c: number }
  ).c;
  if (userCount <= 2) {
    const empPass = process.env.DEMO_EMPLOYEE_PASSWORD || demoEmpPass;
    const admPass = process.env.DEMO_ADMIN_PASSWORD || demoAdminPass;

    db.prepare(
      `INSERT OR IGNORE INTO users (full_name, email, employee_id, display_role, password_hash, role_id, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, 1)`
    ).run('Alex Chen', 'alex.chen@resolvecore.io', 'EMP-2041', 'Product Specialist', hashPassword(empPass), empRoleId);

    db.prepare(
      `INSERT OR IGNORE INTO users (full_name, email, employee_id, display_role, password_hash, role_id, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, 1)`
    ).run('Priya Nair', 'priya.nair@resolvecore.io', 'EMP-2088', 'Operations Analyst', hashPassword(empPass), empRoleId);

    db.prepare(
      `INSERT OR IGNORE INTO users (full_name, email, employee_id, display_role, password_hash, role_id, is_demo)
       VALUES (?, ?, ?, ?, ?, ?, 1)`
    ).run('Morgan Hayes', 'morgan.hayes@resolvecore.io', 'ADM-1004', 'IT Operations Lead', hashPassword(admPass), admRoleId);
  }

  const demoEmp = db
    .prepare(`SELECT id FROM users WHERE LOWER(email) = ?`)
    .get(demoEmpEmail) as { id: number };
  const demoAdm = db
    .prepare(`SELECT id FROM users WHERE LOWER(email) = ?`)
    .get(demoAdminEmail) as { id: number };

  // Seed historical incidents if empty OR if demo employee has no incidents yet
  const incCount = (
    db.prepare(`SELECT COUNT(*) AS c FROM incidents`).get() as { c: number }
  ).c;

  if (incCount === 0) {
    const seeds = [
      {
        code: 'INC-1001',
        reporterId: demoEmp.id,
        title: 'Unable to connect to office Wi-Fi on 4th floor',
        description:
          'Laptop fails to obtain an IP address on Corp-Secure SSID after waking from sleep.',
        priority: 'High',
        impact: 'Unable to access internal code repositories and video standup.',
        category: 'Network and Connectivity',
        subcategory: 'Office Wi-Fi',
        severity: 'High',
        runbookCode: 'RB-NET-01',
        status: 'AI Resolved',
        resolutionMethod: 'AI',
        daysAgo: 10,
        aiSummary:
          'AI identified a wireless DHCP lease stall, flushed DNS/ARP caches, renewed the lease, and verified gateway connectivity.',
        resolutionSummary:
          'Wireless interface reset and DHCP lease renewed successfully. Corporate gateway latency verified at 11 ms with 0% packet loss.',
        escalationReason: null,
        detectedCause:
          'Stale DHCP lease and cached wireless BSSID state following sleep transition.',
        rationale:
          'Selected RB-NET-01 because symptom matches routine client-side wireless lease failure.',
        expectedOutcome:
          'Valid corporate IPv4 lease assigned and gateway ping succeeds under 25 ms.',
        actualResult:
          'Obtained 10.24.18.142/22 via DHCP; corp gateway responded in 11 ms.',
        evidence: 'Interface wlan0 UP; DNS lookup corp.internal -> 10.24.0.10 (4 ms).',
      },
      {
        code: 'INC-1002',
        reporterId: demoEmp.id,
        title: 'VPN drops internal DNS resolution while remote',
        description:
          'Connected to corporate VPN but internal Jira and Git endpoints fail with NXDOMAIN.',
        priority: 'High',
        impact: 'Cannot review pull requests from home network.',
        category: 'Network and Connectivity',
        subcategory: 'Corporate VPN',
        severity: 'High',
        runbookCode: 'RB-NET-02',
        status: 'AI Resolved',
        resolutionMethod: 'AI',
        daysAgo: 8,
        aiSummary:
          'AI detected split-DNS resolver mismatch, refreshed the VPN tunnel interface, and verified internal FQDN resolution.',
        resolutionSummary:
          'VPN split-tunnel routes and corporate DNS suffix re-bound automatically; intranet endpoints verified reachable.',
        escalationReason: null,
        detectedCause:
          'Local ISP DNS resolver overriding corporate split-tunnel DNS configuration.',
        rationale:
          'RB-NET-02 safely resets VPN resolver priority without affecting workstation sessions.',
        expectedOutcome: 'Internal DNS resolves intranet.corp.local cleanly.',
        actualResult: 'intranet.corp.local resolved to 10.20.4.15 over tun0.',
        evidence: 'TLS 1.3 handshake verified against internal portal.',
      },
      {
        code: 'INC-1003',
        reporterId: demoEmp.id,
        title: 'Third floor laser printer queue stuck on pending job',
        description:
          'All print jobs to LaserJet-3F stay in spooling state and block subsequent documents.',
        priority: 'Low',
        impact: 'Minor delay printing signed vendor forms.',
        category: 'Hardware and Devices',
        subcategory: 'Printer and Peripheral',
        severity: 'Low',
        runbookCode: 'RB-PRT-01',
        status: 'AI Resolved',
        resolutionMethod: 'AI',
        daysAgo: 6,
        aiSummary:
          'AI detected a stalled spool entry, purged the corrupted job, restarted the print spooler, and confirmed ready status.',
        resolutionSummary:
          'Cleared 1 stalled job from LaserJet-3F spooler and restarted print service; printer online.',
        escalationReason: null,
        detectedCause: 'Malformed PDF spool job blocking downstream queue processing.',
        rationale: 'RB-PRT-01 is a low-risk approved queue recovery procedure.',
        expectedOutcome: 'Print spooler active and IPP device status reports Idle/Ready.',
        actualResult: 'Spooler restarted; IPP probe returned ipp-status: idle.',
        evidence: 'Queue length: 0 jobs; device heartbeat OK.',
      },
      {
        code: 'INC-1004',
        reporterId: demoEmp.id,
        title: 'Workstation disk usage at 97% slowing down local builds',
        description:
          'Root volume nearly full with stale container logs and temporary build caches.',
        priority: 'Medium',
        impact: 'Local development containers run slowly.',
        category: 'Storage and Performance',
        subcategory: 'Disk Space & Temp Cache',
        severity: 'Medium',
        runbookCode: 'RB-STR-01',
        status: 'AI Resolved',
        resolutionMethod: 'AI',
        daysAgo: 5,
        aiSummary:
          'AI purged approved temporary directories and rotated application logs, reclaiming 28.4 GB of space.',
        resolutionSummary:
          'Approved temporary cache cleanup reclaimed 28.4 GB; free disk space restored to 26%.',
        escalationReason: null,
        detectedCause: 'Unrotated container logs and stale build temp directories.',
        rationale:
          'RB-STR-01 cleans only approved temp paths without touching user documents.',
        expectedOutcome: 'Free disk headroom exceeds 15% threshold.',
        actualResult: 'Free storage increased from 3% to 26% (28.4 GB reclaimed).',
        evidence: 'df -h verified 64.2 GB available on /.',
      },
      {
        code: 'INC-1005',
        reporterId: demoEmp.id,
        title: 'Suspicious OAuth consent prompt from unknown external app',
        description:
          'Received an unexpected prompt requesting read access to corporate mailbox from an unverified domain.',
        priority: 'High',
        impact: 'Potential phishing or credential compromise attempt.',
        category: 'Security-related Issues',
        subcategory: 'Phishing & OAuth',
        severity: 'Critical',
        runbookCode: 'RB-SEC-ESC',
        status: 'Awaiting Human Action',
        resolutionMethod: null,
        daysAgo: 4,
        aiSummary:
          'AI captured immutable audit evidence and immediately escalated this security event to IT Administrators.',
        resolutionSummary: null,
        escalationReason:
          'Security policy requires human SOC administrator review for potential phishing or unauthorized OAuth apps.',
        detectedCause:
          'Unverified third-party OAuth application solicitation matching phishing indicators.',
        rationale:
          'RB-SEC-ESC prohibits automated remediation on active security incidents and preserves forensic metadata.',
        expectedOutcome:
          'Forensic audit snapshot captured and assigned to Security Administrator.',
        actualResult:
          'Audit trail preserved; awaiting administrator review and domain block confirmation.',
        evidence: 'Captured appId & sender headers in read-only audit bundle.',
      },
      {
        code: 'INC-1006',
        reporterId: demoEmp.id,
        title: 'Outlook desktop client stopped syncing new emails since morning',
        description:
          'Inbox shows last updated 6 hours ago despite active internet connection.',
        priority: 'Medium',
        impact: 'Missing client updates and calendar invites.',
        category: 'Email and Communication',
        subcategory: 'Email Sync & Client',
        severity: 'Medium',
        runbookCode: 'RB-EML-01',
        status: 'AI Resolved',
        resolutionMethod: 'AI',
        daysAgo: 3,
        aiSummary:
          'AI refreshed the expired OAuth mail sync token and triggered delta folder synchronization.',
        resolutionSummary:
          'Mail client OAuth refresh token renewed and 42 pending messages synchronized cleanly.',
        escalationReason: null,
        detectedCause:
          'Stale OAuth refresh token after password rotation policy sync.',
        rationale:
          'RB-EML-01 safely refreshes messaging tokens and re-triggers folder sync.',
        expectedOutcome: 'IMAP/SMTP transport authenticated and delta sync current.',
        actualResult: 'Synced 42 new messages; last-sync delta 0 seconds.',
        evidence: 'Mailbox sync probe returned HTTP 200.',
      },
      {
        code: 'INC-1007',
        reporterId: demoEmp.id,
        title: 'Laptop USB-C display port flickering and hardware thermal alert',
        description:
          'External monitor disconnects repeatedly and BIOS logged a fan controller fault.',
        priority: 'Medium',
        impact: 'Unable to use dual-monitor setup; laptop running hot.',
        category: 'Hardware and Devices',
        subcategory: 'Thermals & Power',
        severity: 'High',
        runbookCode: 'RB-HW-ESC',
        status: 'Resolved',
        resolutionMethod: 'Administrator',
        daysAgo: 2,
        aiSummary:
          'AI collected SMART and thermal sensor telemetry and escalated the physical hardware fault to IT support.',
        resolutionSummary:
          'IT Administrator replaced the faulty thermal fan module and verified USB-C display stability on docking station.',
        escalationReason:
          'Physical cooling fan controller fault and port hardware degradation require technician inspection or swap.',
        detectedCause:
          'Hardware fan RPM sensor fault causing thermal throttling and USB-C controller drops.',
        rationale:
          'RB-HW-ESC performs non-destructive diagnostics and escalates physical repairs.',
        expectedOutcome: 'Hardware diagnostic bundle exported for technician dispatch.',
        actualResult:
          'Admin replaced cooling module and verified steady 52C load under dual display.',
        evidence: 'Hardware swap verified by Demo Administrator.',
      },
      {
        code: 'INC-1008',
        reporterId: demoEmp.id,
        title: 'Production build cache server showing degraded RAID controller warning',
        description:
          'Internal artifact cache node logged degraded RAID-5 array state on bay 2.',
        priority: 'High',
        impact: 'Risk of CI/CD cache degradation across engineering teams.',
        category: 'Server and Infrastructure',
        subcategory: 'Database & Storage Array',
        severity: 'Critical',
        runbookCode: 'RB-INF-ESC',
        status: 'Awaiting Human Action',
        resolutionMethod: null,
        daysAgo: 1,
        aiSummary:
          'AI snapshotted cluster replication health and escalated the degraded storage array to Infrastructure Admins.',
        resolutionSummary: null,
        escalationReason:
          'Physical server RAID array degradation requires authorized administrator drive replacement and rebuild oversight.',
        detectedCause: 'Disk bay 2 predictive SMART failure on build-cache-02.',
        rationale:
          'RB-INF-ESC enforces read-only telemetry capture for core infrastructure hardware events.',
        expectedOutcome: 'Cluster health snapshot captured and escalation created.',
        actualResult:
          'Read-only cluster snapshot attached; awaiting administrator action.',
        evidence: 'megacli bay2 Media Error Count: 148; mirror healthy.',
      },
    ];

    for (const s of seeds) {
      const createdAt = daysAgoIso(s.daysAgo, 9);
      const resolvedAt =
        s.status === 'AI Resolved' || s.status === 'Resolved'
          ? addMinutesIso(createdAt, 4)
          : null;
      const updatedAt = resolvedAt ?? addMinutesIso(createdAt, 2);
      const catRow = db
        .prepare(`SELECT id FROM incident_categories WHERE name = ?`)
        .get(s.category) as { id: number };
      const rbRow = db
        .prepare(`SELECT id FROM runbooks WHERE code = ?`)
        .get(s.runbookCode) as { id: number };
      const rbSpec = RUNBOOK_CATALOG.find((r) => r.code === s.runbookCode)!;
      const stepTitles = rbSpec.steps.map((st) => st.title);

      const res = db
        .prepare(
          `INSERT INTO incidents (
            ticket_code, reporter_id, title, description, priority, impact,
            category_id, subcategory, severity, assigned_runbook_id, status, resolution_method,
            ai_summary, resolution_summary, escalation_reason,
            actions_attempted_json, actions_executed_json,
            assigned_admin_id, demo_simulated, created_at, updated_at, resolved_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
        )
        .run(
          s.code,
          s.reporterId,
          s.title,
          s.description,
          s.priority,
          s.impact,
          catRow.id,
          s.subcategory,
          s.severity,
          rbRow.id,
          s.status,
          s.resolutionMethod,
          s.aiSummary,
          s.resolutionSummary,
          s.escalationReason,
          JSON.stringify(stepTitles),
          JSON.stringify(stepTitles),
          s.escalationReason ? demoAdm.id : null,
          createdAt,
          updatedAt,
          resolvedAt
        );

      const incidentId = Number(res.lastInsertRowid);

      const histStmt = db.prepare(
        `INSERT INTO ticket_status_history (incident_id, status, note, actor, created_at) VALUES (?, ?, ?, ?, ?)`
      );
      histStmt.run(
        incidentId,
        'Submitted',
        'New incident submitted.',
        'Demo Employee',
        createdAt
      );
      histStmt.run(
        incidentId,
        'AI Investigating',
        'AI investigation started.',
        'ResolveCore AI Agent',
        addMinutesIso(createdAt, 0.5)
      );
      histStmt.run(
        incidentId,
        'In Progress',
        `Selected ${s.runbookCode} (${s.subcategory}) and running safe diagnostic checks.`,
        'ResolveCore AI Agent',
        addMinutesIso(createdAt, 1)
      );

      if (s.status === 'AI Resolved') {
        histStmt.run(
          incidentId,
          'AI Resolved',
          s.resolutionSummary ?? 'AI resolution completed.',
          'ResolveCore AI Agent',
          resolvedAt!
        );
      } else if (s.status === 'Resolved') {
        histStmt.run(
          incidentId,
          'Awaiting Human Action',
          'Incident forwarded to administrator.',
          'ResolveCore AI Agent',
          addMinutesIso(createdAt, 2)
        );
        histStmt.run(
          incidentId,
          'Awaiting Human Action',
          'Administrator accepted incident.',
          'Demo Administrator',
          addMinutesIso(createdAt, 3)
        );
        histStmt.run(
          incidentId,
          'Resolved',
          s.resolutionSummary ?? 'Administrator resolved incident.',
          'Demo Administrator',
          resolvedAt!
        );
      } else {
        histStmt.run(
          incidentId,
          'Awaiting Human Action',
          'Incident forwarded to administrator.',
          'ResolveCore AI Agent',
          addMinutesIso(createdAt, 2)
        );
      }

      db.prepare(
        `INSERT INTO ai_investigations (
          incident_id, subcategory, detected_cause, runbook_rationale, confidence_score,
          risk_assessment, recommended_next_step, troubleshooting_steps_json,
          why_not_resolved, human_action_required, model_used, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        incidentId,
        s.subcategory,
        s.detectedCause,
        s.rationale,
        s.status === 'AI Resolved' ? 0.94 : 0.91,
        s.escalationReason
          ? 'Restricted / Requires Human Authorization'
          : 'Low-Risk Autonomous Execution',
        s.escalationReason
          ? 'Assign IT administrator to inspect diagnostic bundle and execute manual remediation.'
          : 'No further action required; verified resolved.',
        JSON.stringify(rbSpec.steps.map((st) => `${st.title}: ${st.expectedOutcome}`)),
        s.escalationReason,
        s.escalationReason
          ? 'Administrator verification and authorized intervention required.'
          : null,
        'gemini-4-hydrogen',
        addMinutesIso(createdAt, 1)
      );

      const logStmt = db.prepare(
        `INSERT INTO execution_logs (incident_id, step_index, step_name, command_summary, status, output, executed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      rbSpec.steps.forEach((step, idx) => {
        logStmt.run(
          incidentId,
          step.stepNumber,
          step.title,
          step.commandSummary,
          'Succeeded',
          `[Demo Environment Adapter] ${step.expectedOutcome}`,
          addMinutesIso(createdAt, 1.5 + idx * 0.4)
        );
      });

      db.prepare(
        `INSERT INTO verification_records (incident_id, expected_outcome, actual_result, evidence, passed, verified_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        incidentId,
        s.expectedOutcome,
        s.actualResult,
        s.evidence,
        s.status === 'AI Resolved' || s.status === 'Resolved' ? 1 : 0,
        updatedAt
      );

      if (s.escalationReason) {
        db.prepare(
          `INSERT INTO escalations (incident_id, reason, attempted_actions_json, recommended_next_step, status, assigned_to, resolved_by, created_at, resolved_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          incidentId,
          s.escalationReason,
          JSON.stringify(stepTitles),
          'Review diagnostic telemetry, execute authorized manual remediation, and verify before closing.',
          s.status === 'Resolved' ? 'Resolved' : 'Open',
          demoAdm.id,
          s.status === 'Resolved' ? demoAdm.id : null,
          updatedAt,
          resolvedAt
        );
      }
    }
  } else {
    // Idempotent backfill for pre-existing database rows so enhanced features work cleanly
    const existingRows = db
      .prepare(
        `SELECT i.id, i.title, i.description, i.status, i.escalation_reason, i.subcategory, i.resolution_method,
                c.name AS category_name
         FROM incidents i
         LEFT JOIN incident_categories c ON i.category_id = c.id`
      )
      .all() as Array<{
      id: number;
      title: string;
      description: string;
      status: string;
      escalation_reason: string | null;
      subcategory: string | null;
      resolution_method: string | null;
      category_name: string | null;
    }>;

    for (const row of existingRows) {
      let nextSub = row.subcategory;
      if (!nextSub) {
        if (row.category_name && CATEGORY_SUBCATEGORIES[row.category_name as keyof typeof CATEGORY_SUBCATEGORIES]) {
          nextSub = CATEGORY_SUBCATEGORIES[row.category_name as keyof typeof CATEGORY_SUBCATEGORIES][0];
        } else {
          nextSub = fallbackClassifyIncident(row.title, row.description).subcategory;
        }
      }

      let nextMethod = row.resolution_method;
      let nextStatus = row.status;

      if (row.status === 'Resolved') {
        if (row.escalation_reason) {
          nextMethod = 'Administrator';
        } else {
          nextMethod = 'AI';
          nextStatus = 'AI Resolved';
        }
      } else if (row.status === 'AI Resolved') {
        nextMethod = 'AI';
      } else if (row.status === 'Escalated') {
        nextStatus = 'Awaiting Human Action';
      }

      db.prepare(
        `UPDATE incidents
         SET subcategory = COALESCE(subcategory, ?),
             resolution_method = COALESCE(resolution_method, ?),
             status = ?
         WHERE id = ?`
      ).run(nextSub, nextMethod, nextStatus, row.id);

      db.prepare(
        `UPDATE ai_investigations
         SET subcategory = COALESCE(subcategory, ?)
         WHERE incident_id = ?`
      ).run(nextSub, row.id);
    }

    // Ensure demo employee has at least one AI Resolved + one Admin Resolved record if completely empty for them
    const demoEmpCount = (
      db
        .prepare(`SELECT COUNT(*) AS c FROM incidents WHERE reporter_id = ?`)
        .get(demoEmp.id) as { c: number }
    ).c;

    if (demoEmpCount === 0) {
      db.prepare(
        `UPDATE incidents SET reporter_id = ? WHERE reporter_id IN (SELECT id FROM users WHERE email = 'alex.chen@resolvecore.io')`
      ).run(demoEmp.id);
    }
  }
}
