import type {
  IncidentCategory,
  IncidentPriority,
  IncidentSeverity,
  IncidentSummary,
  RunbookDefinition,
  TicketStatus,
  TrendPoint,
} from './types';

export const INCIDENT_CATEGORIES: readonly IncidentCategory[] = [
  'Network and Connectivity',
  'Hardware and Devices',
  'Software and Applications',
  'Account and Authentication',
  'Email and Communication',
  'Server and Infrastructure',
  'Storage and Performance',
  'Security-related Issues',
] as const;

export const CATEGORY_SUBCATEGORIES: Record<IncidentCategory, readonly string[]> = {
  'Network and Connectivity': [
    'Office Wi-Fi',
    'Corporate VPN',
    'DNS & Routing',
    'Wired Ethernet',
  ],
  'Hardware and Devices': [
    'Laptop & Physical Repair',
    'Printer and Peripheral',
    'Display & Docking',
    'Thermals & Power',
  ],
  'Software and Applications': [
    'Application Crash',
    'Operating System',
    'Configuration & Updates',
    'Productivity Tools',
  ],
  'Account and Authentication': [
    'Password & Login',
    'Account Lockout',
    'Access and Permissions',
    'MFA & SSO',
  ],
  'Email and Communication': [
    'Email Sync & Client',
    'Calendar & Invites',
    'Collaboration Messaging',
  ],
  'Server and Infrastructure': [
    'Production Server',
    'Database & Storage Array',
    'Cluster & Network Gateway',
  ],
  'Storage and Performance': [
    'Slow System Performance',
    'Disk Space & Temp Cache',
    'Memory & CPU Usage',
  ],
  'Security-related Issues': [
    'Suspicious Login',
    'Phishing & OAuth',
    'Unauthorized Access',
    'Malware & Endpoint Alert',
  ],
};

export const TICKET_STATUSES: readonly TicketStatus[] = [
  'Submitted',
  'AI Investigating',
  'Runbook Selected',
  'Executing',
  'In Progress',
  'Verification Pending',
  'AI Resolved',
  'Resolved',
  'Escalated',
  'Awaiting Human Action',
  'Closed',
] as const;

export const RUNBOOK_CATALOG: readonly RunbookDefinition[] = [
  {
    code: 'RB-NET-01',
    name: 'Wireless Interface & DHCP Reset',
    category: 'Network and Connectivity',
    purpose:
      'Restores office Wi-Fi connectivity by renewing DHCP leases, flushing stale ARP/DNS entries, and verifying corporate SSID gateway reachability.',
    riskLevel: 'Low',
    requiredPermissions: 'Standard Endpoint Network Operator',
    autonomousAllowed: true,
    steps: [
      {
        stepNumber: 1,
        title: 'Inspect Wireless Interface & Signal Telemetry',
        commandSummary: 'netdiag --check-wlan --gateway-probe',
        expectedOutcome: 'Adapter state and SSID association telemetry collected.',
      },
      {
        stepNumber: 2,
        title: 'Flush DNS Cache & Renew DHCP Lease',
        commandSummary: 'netcfg --flush-dns --renew-dhcp',
        expectedOutcome: 'Valid corporate IPv4 lease and DNS resolver assigned.',
      },
      {
        stepNumber: 3,
        title: 'Verify Internal Gateway & Portal Reachability',
        commandSummary: 'netprobe --verify-corp-gateway --latency-ms',
        expectedOutcome: 'Zero packet loss and latency under 25 ms.',
      },
    ],
  },
  {
    code: 'RB-NET-02',
    name: 'VPN Tunnel & DNS Resolver Refresh',
    category: 'Network and Connectivity',
    purpose:
      'Re-initializes corporate VPN split-tunnel routes and validates internal DNS resolution.',
    riskLevel: 'Low',
    requiredPermissions: 'VPN Client Service Controller',
    autonomousAllowed: true,
    steps: [
      {
        stepNumber: 1,
        title: 'Check VPN Concentrator Handshake State',
        commandSummary: 'vpnd --status --check-routes',
        expectedOutcome: 'Stale tunnel session identified cleanly.',
      },
      {
        stepNumber: 2,
        title: 'Reset Tunnel Interface & Re-bind Split DNS',
        commandSummary: 'vpnd --reconnect --refresh-dns',
        expectedOutcome: 'Authenticated tunnel established with active routing table.',
      },
      {
        stepNumber: 3,
        title: 'Probe Internal Intranet Endpoint',
        commandSummary: 'dnsprobe --resolve intranet.corp.local',
        expectedOutcome: 'Internal DNS resolves and TLS handshake succeeds.',
      },
    ],
  },
  {
    code: 'RB-PRT-01',
    name: 'Print Spooler & Queue Recovery',
    category: 'Hardware and Devices',
    purpose:
      'Clears stuck print jobs from the local spooler and restarts the print service safely.',
    riskLevel: 'Low',
    requiredPermissions: 'Print Queue Service Operator',
    autonomousAllowed: true,
    steps: [
      {
        stepNumber: 1,
        title: 'Inspect Local Print Spooler Queue',
        commandSummary: 'spoolctl --list-stalled-jobs',
        expectedOutcome: 'Corrupted or stalled spool entries detected.',
      },
      {
        stepNumber: 2,
        title: 'Purge Stalled Queue & Restart Spooler Service',
        commandSummary: 'spoolctl --purge-stalled --restart-service',
        expectedOutcome: 'Spooler service active with clean queue.',
      },
      {
        stepNumber: 3,
        title: 'Confirm Device Online Heartbeat',
        commandSummary: 'ipp-probe --verify-ready',
        expectedOutcome: 'Printer responds ready for jobs.',
      },
    ],
  },
  {
    code: 'RB-HW-ESC',
    name: 'Physical Hardware Diagnostic & Escalation',
    category: 'Hardware and Devices',
    purpose:
      'Runs non-destructive hardware telemetry diagnostics and escalates physical component faults for technician replacement or repair.',
    riskLevel: 'Medium',
    requiredPermissions: 'Hardware Telemetry Read-Only',
    autonomousAllowed: false,
    steps: [
      {
        stepNumber: 1,
        title: 'Collect SMART, Thermal, and Power Health Counters',
        commandSummary: 'hwdiag --read-smart --read-sensors',
        expectedOutcome: 'Hardware fault indicators captured for IT technician.',
      },
      {
        stepNumber: 2,
        title: 'Package Diagnostic Bundle for Hardware Desk',
        commandSummary: 'hwdiag --export-escalation-bundle',
        expectedOutcome: 'Escalation packet attached for manual dispatch.',
      },
    ],
  },
  {
    code: 'RB-APP-01',
    name: 'Approved Application Service Restart',
    category: 'Software and Applications',
    purpose:
      'Safely restarts unresponsive productivity or collaboration services and clears transient lock files.',
    riskLevel: 'Low',
    requiredPermissions: 'Application Service Manager',
    autonomousAllowed: true,
    steps: [
      {
        stepNumber: 1,
        title: 'Verify Process Lock & Crash Dump Signature',
        commandSummary: 'svcctl --inspect-hung-process',
        expectedOutcome: 'Stale lock file or deadlocked worker confirmed.',
      },
      {
        stepNumber: 2,
        title: 'Clear Transient Cache & Restart Approved Service',
        commandSummary: 'svcctl --clear-lock --restart-safe',
        expectedOutcome: 'Service restarted cleanly with healthy PID.',
      },
      {
        stepNumber: 3,
        title: 'Confirm Application Health Probe',
        commandSummary: 'svcctl --health-check',
        expectedOutcome: 'Application responds HTTP 200 / IPC ready.',
      },
    ],
  },
  {
    code: 'RB-ACC-01',
    name: 'Authorized Directory Lockout Recovery',
    category: 'Account and Authentication',
    purpose:
      'Unlocks locked directory accounts caused by benign credential sync delays after verifying trusted corporate IP origin.',
    riskLevel: 'Low',
    requiredPermissions: 'Identity Directory Self-Service Operator',
    autonomousAllowed: true,
    steps: [
      {
        stepNumber: 1,
        title: 'Audit Recent Sign-In Failure Origin',
        commandSummary: 'iam-audit --check-lockout-source --safe-ip',
        expectedOutcome: 'Confirmed trusted corporate workstation origin (zero anomaly).',
      },
      {
        stepNumber: 2,
        title: 'Unlock Directory Account & Refresh SSO Token Cache',
        commandSummary: 'iamctl --unlock-account --sync-kerberos',
        expectedOutcome: 'Directory lock flag cleared and SSO cache refreshed.',
      },
      {
        stepNumber: 3,
        title: 'Verify Authentication Token Issuance',
        commandSummary: 'iam-probe --verify-auth-ready',
        expectedOutcome: 'Identity provider confirms active sign-in readiness.',
      },
    ],
  },
  {
    code: 'RB-EML-01',
    name: 'Mail Client Profile & Sync Reset',
    category: 'Email and Communication',
    purpose:
      'Re-indexes stuck mail sync queues and refreshes OAuth mail client tokens.',
    riskLevel: 'Low',
    requiredPermissions: 'Messaging Sync Operator',
    autonomousAllowed: true,
    steps: [
      {
        stepNumber: 1,
        title: 'Inspect Mail Queue & Token Expiry State',
        commandSummary: 'mailctl --check-sync-state',
        expectedOutcome: 'Expired OAuth refresh token or stalled OST queue identified.',
      },
      {
        stepNumber: 2,
        title: 'Refresh Mail Token & Re-sync Inbox Folder Tree',
        commandSummary: 'mailctl --refresh-token --resync-folders',
        expectedOutcome: 'Mailbox sync queue drained and delta sync active.',
      },
      {
        stepNumber: 3,
        title: 'Verify Send/Receive Heartbeat',
        commandSummary: 'mailctl --probe-imap-smtp',
        expectedOutcome: 'Authenticated mail transport verified.',
      },
    ],
  },
  {
    code: 'RB-STR-01',
    name: 'Approved Temp & Cache Storage Cleanup',
    category: 'Storage and Performance',
    purpose:
      'Reclaims disk space and reduces memory/background cache pressure safely by purging approved temporary caches and rotated logs.',
    riskLevel: 'Low',
    requiredPermissions: 'Endpoint Storage Hygiene Operator',
    autonomousAllowed: true,
    steps: [
      {
        stepNumber: 1,
        title: 'Measure Disk Utilization & Resource Cache Footprint',
        commandSummary: 'diskctl --scan-approved-caches --check-load',
        expectedOutcome: 'Reclaimable temp/log cache volume quantified.',
      },
      {
        stepNumber: 2,
        title: 'Purge Approved Temp Directories & Rotate Logs',
        commandSummary: 'diskctl --purge-safe-temp --rotate-logs',
        expectedOutcome: 'Safe cleanup completed without touching user files.',
      },
      {
        stepNumber: 3,
        title: 'Verify Free Disk Headroom & System Responsiveness',
        commandSummary: 'diskctl --verify-free-space --min-pct 15',
        expectedOutcome: 'Available storage and cache responsiveness restored.',
      },
    ],
  },
  {
    code: 'RB-INF-ESC',
    name: 'Core Infrastructure Diagnostic & Escalation',
    category: 'Server and Infrastructure',
    purpose:
      'Captures read-only cluster and database telemetry and escalates high-impact infrastructure faults to senior administrators.',
    riskLevel: 'High',
    requiredPermissions: 'Infrastructure Telemetry Read-Only (Escalation Required)',
    autonomousAllowed: false,
    steps: [
      {
        stepNumber: 1,
        title: 'Collect Cluster Health & Replication Lag Snapshot',
        commandSummary: 'infradiag --snapshot-cluster --read-only',
        expectedOutcome: 'Node health and error logs captured without mutating state.',
      },
      {
        stepNumber: 2,
        title: 'Escalate to Infrastructure On-Call Administrator',
        commandSummary: 'ticketctl --escalate --priority-high',
        expectedOutcome: 'Escalated with diagnostic evidence and recommended action.',
      },
    ],
  },
  {
    code: 'RB-SEC-ESC',
    name: 'Security & Identity Authorization Escalation',
    category: 'Security-related Issues',
    purpose:
      'Preserves forensic indicators and routes security alerts or identity/privilege-sensitive requests to IT Administrators.',
    riskLevel: 'High',
    requiredPermissions: 'Read-Only Forensic & Policy Audit (Human Authorization Required)',
    autonomousAllowed: false,
    steps: [
      {
        stepNumber: 1,
        title: 'Preserve Audit Trail & Session Metadata',
        commandSummary: 'secdiag --capture-immutable-audit',
        expectedOutcome: 'Evidence and identity policy context preserved for administrator review.',
      },
      {
        stepNumber: 2,
        title: 'Route to Administrator Authorization Queue',
        commandSummary: 'secctl --escalate-admin --require-human-verification',
        expectedOutcome: 'Routed to Administrator Escalations queue with recommended action.',
      },
    ],
  },
];

export function getRunbookByCode(code: string | null | undefined): RunbookDefinition | null {
  if (!code) return null;
  return RUNBOOK_CATALOG.find((r) => r.code === code) ?? null;
}

export function isValidCategory(value: string): value is IncidentCategory {
  return (INCIDENT_CATEGORIES as readonly string[]).includes(value);
}

export function validateCategoryAndSubcategory(
  rawCategory: string | null | undefined,
  rawSubcategory: string | null | undefined
): { category: IncidentCategory; subcategory: string; valid: boolean } {
  if (!rawCategory || !isValidCategory(rawCategory)) {
    return {
      category: 'Software and Applications',
      subcategory: 'Configuration & Updates',
      valid: false,
    };
  }
  const allowedSubs = CATEGORY_SUBCATEGORIES[rawCategory];
  const matchedSub = allowedSubs.find(
    (s) => s.toLowerCase() === (rawSubcategory ?? '').trim().toLowerCase()
  );
  return {
    category: rawCategory,
    subcategory: matchedSub ?? allowedSubs[0],
    valid: true,
  };
}

const HIGH_RISK_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /ransomware|breach|phishing|unauthorized|malware|compromised|intrusion/i,
    reason: 'Potential security threat requires authorized SOC/IT Administrator review.',
  },
  {
    pattern: /firewall|root access|admin privilege|elevation|grant access|permission/i,
    reason: 'Access, privilege, or firewall modifications require administrator authorization.',
  },
  {
    pattern: /forgot.*password|reset.*password|password.*reset|forgot my.*password|change.*password/i,
    reason: 'Password reset and identity verification require an authorized administrator or identity integration.',
  },
  {
    pattern: /not booting|won't boot|cannot boot|blue screen|bsod|kernel panic|bios/i,
    reason: 'Operating system boot failure requires technician or administrator intervention.',
  },
  {
    pattern: /hardware-level|physical repair|hardware repair|motherboard|broken screen|liquid spill|hardware failure|fan controller|overheating|raid/i,
    reason: 'Physical hardware inspection or repair cannot be performed autonomously by AI.',
  },
  {
    pattern: /production database|production server|outage|delete production|data loss/i,
    reason: 'Core production infrastructure changes require administrator oversight.',
  },
];

export function detectHighRiskEscalationTrigger(text: string): string | null {
  for (const item of HIGH_RISK_PATTERNS) {
    if (item.pattern.test(text)) {
      return item.reason;
    }
  }
  return null;
}

export function assessSeverity(
  priority: IncidentPriority,
  impact: string | null | undefined,
  category: IncidentCategory,
  combinedText: string
): IncidentSeverity {
  const lower = `${combinedText} ${impact ?? ''}`.toLowerCase();
  if (
    category === 'Security-related Issues' ||
    lower.includes('outage') ||
    lower.includes('company-wide') ||
    lower.includes('all users') ||
    lower.includes('breach') ||
    lower.includes('not booting') ||
    lower.includes('hardware-level') ||
    lower.includes('production down')
  ) {
    return 'Critical';
  }
  if (
    priority === 'High' ||
    lower.includes('blocked') ||
    lower.includes('cannot work') ||
    lower.includes('urgent')
  ) {
    return 'High';
  }
  if (priority === 'Medium') {
    return 'Medium';
  }
  return 'Low';
}

export function fallbackClassifyIncident(
  title: string,
  description: string
): {
  category: IncidentCategory;
  subcategory: string;
  runbookCode: string;
  detectedCause: string;
  runbookRationale: string;
} {
  const text = `${title} ${description}`.toLowerCase();

  if (/phish|malware|breach|suspicious|unauthorized|ransom|security|virus/.test(text)) {
    return {
      category: 'Security-related Issues',
      subcategory: /phish|oauth/.test(text) ? 'Phishing & OAuth' : 'Suspicious Login',
      runbookCode: 'RB-SEC-ESC',
      detectedCause: 'Potential security anomaly or unauthorized activity indicator detected.',
      runbookRationale: 'Security policy mandates read-only evidence capture and immediate escalation.',
    };
  }
  if (/wifi|wi-fi|network|dns|ethernet|internet|connectivity/.test(text)) {
    const isVpn = /vpn|tunnel|remote/.test(text);
    return {
      category: 'Network and Connectivity',
      subcategory: isVpn ? 'Corporate VPN' : 'Office Wi-Fi',
      runbookCode: isVpn ? 'RB-NET-02' : 'RB-NET-01',
      detectedCause: isVpn
        ? 'Corporate VPN split-tunnel route or resolver stale state.'
        : 'Wireless interface DHCP lease or local DNS cache stall.',
      runbookRationale: isVpn
        ? 'Selected RB-NET-02 to refresh VPN tunnel and split DNS safely.'
        : 'Selected RB-NET-01 to flush DNS, renew DHCP lease, and probe gateway.',
    };
  }
  if (/vpn/.test(text)) {
    return {
      category: 'Network and Connectivity',
      subcategory: 'Corporate VPN',
      runbookCode: 'RB-NET-02',
      detectedCause: 'Corporate VPN session negotiation or route table failure.',
      runbookRationale: 'Selected RB-NET-02 to re-bind VPN tunnel and verify internal DNS.',
    };
  }
  if (/printer|spooler|print/.test(text)) {
    return {
      category: 'Hardware and Devices',
      subcategory: 'Printer and Peripheral',
      runbookCode: 'RB-PRT-01',
      detectedCause: 'Stalled print job blocking the local spooler service.',
      runbookRationale: 'Selected RB-PRT-01 to purge stalled jobs and restart print spooler.',
    };
  }
  if (/not booting|won't boot|cannot boot|blue screen|bsod/.test(text)) {
    return {
      category: 'Software and Applications',
      subcategory: 'Operating System',
      runbookCode: 'RB-HW-ESC',
      detectedCause: 'Operating system boot sequence failure requiring physical recovery.',
      runbookRationale: 'OS boot failures require technician recovery and cannot be fixed via remote script.',
    };
  }
  if (/laptop|battery|screen|keyboard|hardware|dock|usb|overheating|repair/.test(text)) {
    return {
      category: 'Hardware and Devices',
      subcategory: 'Laptop & Physical Repair',
      runbookCode: 'RB-HW-ESC',
      detectedCause: 'Physical peripheral or workstation hardware fault requiring technician inspection.',
      runbookRationale: 'Selected RB-HW-ESC to capture hardware telemetry and escalate.',
    };
  }
  if (/email|outlook|mail|calendar|teams|slack|sync/.test(text)) {
    return {
      category: 'Email and Communication',
      subcategory: 'Email Sync & Client',
      runbookCode: 'RB-EML-01',
      detectedCause: 'Expired OAuth mail token or stalled local sync cache.',
      runbookRationale: 'Selected RB-EML-01 to refresh mail credentials and resync inbox.',
    };
  }
  if (/password|locked|lockout|sso|login|account|mfa|2fa|auth|permission|access/.test(text)) {
    const needsAdmin = /forgot|reset|admin|privilege|role|permission|access/.test(text);
    return {
      category: 'Account and Authentication',
      subcategory: /permission|access/.test(text)
        ? 'Access and Permissions'
        : /password/.test(text)
        ? 'Password & Login'
        : 'Account Lockout',
      runbookCode: needsAdmin ? 'RB-SEC-ESC' : 'RB-ACC-01',
      detectedCause: needsAdmin
        ? 'Credential reset or privilege verification requiring administrator authorization.'
        : 'Benign directory account lockout from cached credential mismatch.',
      runbookRationale: needsAdmin
        ? 'Identity resets and access changes require human authorization.'
        : 'Selected RB-ACC-01 to audit lockout origin and unlock account.',
    };
  }
  if (/disk|storage|full|slow|cpu|memory|cache|space/.test(text)) {
    return {
      category: 'Storage and Performance',
      subcategory: /slow/.test(text) ? 'Slow System Performance' : 'Disk Space & Temp Cache',
      runbookCode: 'RB-STR-01',
      detectedCause: 'Accumulated temporary files and rotated logs degrading performance or disk headroom.',
      runbookRationale: 'Selected RB-STR-01 to purge approved temporary caches safely.',
    };
  }
  if (/server|database|cluster|nginx|kubernetes|prod|vm|node|raid/.test(text)) {
    return {
      category: 'Server and Infrastructure',
      subcategory: 'Production Server',
      runbookCode: 'RB-INF-ESC',
      detectedCause: 'Core server or production infrastructure anomaly requiring admin oversight.',
      runbookRationale: 'Selected RB-INF-ESC to snapshot cluster telemetry and escalate.',
    };
  }

  return {
    category: 'Software and Applications',
    subcategory: 'Application Crash',
    runbookCode: 'RB-APP-01',
    detectedCause: 'Application process deadlock or stale runtime lock file.',
    runbookRationale: 'Selected RB-APP-01 to clear transient lock and restart approved service.',
  };
}

export function canTransitionStatus(from: TicketStatus, to: TicketStatus): boolean {
  const allowed: Record<TicketStatus, TicketStatus[]> = {
    Submitted: ['AI Investigating', 'Escalated', 'Awaiting Human Action'],
    'AI Investigating': ['Runbook Selected', 'In Progress', 'Escalated', 'Awaiting Human Action'],
    'Runbook Selected': ['Executing', 'In Progress', 'Escalated', 'Awaiting Human Action'],
    Executing: ['In Progress', 'Verification Pending', 'Escalated', 'Awaiting Human Action'],
    'In Progress': ['Verification Pending', 'AI Resolved', 'Escalated', 'Awaiting Human Action'],
    'Verification Pending': ['AI Resolved', 'Resolved', 'Escalated', 'Awaiting Human Action'],
    'AI Resolved': ['Closed'],
    Resolved: ['Closed'],
    Escalated: ['Awaiting Human Action', 'Resolved'],
    'Awaiting Human Action': ['Resolved', 'Closed'],
    Closed: [],
  };
  return allowed[from]?.includes(to) ?? false;
}

export function isResolvedByAI(inc: Pick<IncidentSummary, 'status' | 'resolutionMethod' | 'escalationReason'>): boolean {
  if (inc.resolutionMethod === 'AI') {
    return inc.status === 'AI Resolved' || inc.status === 'Resolved' || inc.status === 'Closed';
  }
  if (inc.resolutionMethod === 'Administrator') return false;
  return (inc.status === 'AI Resolved' || inc.status === 'Resolved' || inc.status === 'Closed') && !inc.escalationReason;
}

export function isResolvedByAdmin(inc: Pick<IncidentSummary, 'status' | 'resolutionMethod' | 'escalationReason'>): boolean {
  if (inc.resolutionMethod === 'Administrator') {
    return inc.status === 'Resolved' || inc.status === 'Closed';
  }
  if (inc.resolutionMethod === 'AI') return false;
  return (inc.status === 'Resolved' || inc.status === 'Closed') && Boolean(inc.escalationReason);
}

export function buildTrendSeries(incidents: IncidentSummary[], days: number): TrendPoint[] {
  const safeDays = Math.max(1, Math.min(90, days));
  const now = new Date();
  const points: TrendPoint[] = [];
  const byDate = new Map<string, { total: number; resolved: number; escalated: number }>();

  for (let i = safeDays - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setUTCDate(now.getUTCDate() - i);
    const iso = d.toISOString().slice(0, 10);
    byDate.set(iso, { total: 0, resolved: 0, escalated: 0 });
  }

  for (const inc of incidents) {
    const iso = inc.createdAt.slice(0, 10);
    const bucket = byDate.get(iso);
    if (!bucket) continue;
    bucket.total += 1;
    if (isResolvedByAI(inc)) {
      bucket.resolved += 1;
    }
    if (
      inc.status === 'Escalated' ||
      inc.status === 'Awaiting Human Action' ||
      Boolean(inc.escalationReason)
    ) {
      bucket.escalated += 1;
    }
  }

  for (const [date, counts] of byDate.entries()) {
    const parsed = new Date(`${date}T00:00:00Z`);
    const label = parsed.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
    points.push({
      date,
      label,
      total: counts.total,
      resolved: counts.resolved,
      escalated: counts.escalated,
    });
  }

  return points;
}
