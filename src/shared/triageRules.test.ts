import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assessSeverity,
  buildTrendSeries,
  canTransitionStatus,
  detectHighRiskEscalationTrigger,
  fallbackClassifyIncident,
  getRunbookByCode,
  isResolvedByAI,
  isResolvedByAdmin,
  validateCategoryAndSubcategory,
} from './triageRules';
import type { IncidentSummary } from './types';

test('fallbackClassifyIncident routes Wi-Fi issue to Network and Connectivity autonomous runbook', () => {
  const result = fallbackClassifyIncident(
    'Unable to connect to office Wi-Fi',
    'Laptop drops corporate wireless SSID every few minutes and fails DHCP.'
  );
  assert.equal(result.category, 'Network and Connectivity');
  assert.equal(result.subcategory, 'Office Wi-Fi');
  assert.equal(result.runbookCode, 'RB-NET-01');
  const rb = getRunbookByCode(result.runbookCode);
  assert.equal(rb?.autonomousAllowed, true);
});

test('detectHighRiskEscalationTrigger flags security, password reset, and physical hardware failures', () => {
  assert.ok(
    detectHighRiskEscalationTrigger('Suspicious unauthorized root access on firewall')
  );
  assert.ok(
    detectHighRiskEscalationTrigger('Production database RAID array controller failure')
  );
  assert.ok(
    detectHighRiskEscalationTrigger('I forgot my laptop password and need reset')
  );
  assert.ok(
    detectHighRiskEscalationTrigger('My laptop is not booting and requires hardware-level repair')
  );
  assert.equal(
    detectHighRiskEscalationTrigger('Unable to connect to office Wi-Fi after sleep'),
    null
  );
});

test('validateCategoryAndSubcategory rejects invalid categories and normalizes subcategories', () => {
  const ok = validateCategoryAndSubcategory('Network and Connectivity', 'office wi-fi');
  assert.equal(ok.valid, true);
  assert.equal(ok.category, 'Network and Connectivity');
  assert.equal(ok.subcategory, 'Office Wi-Fi');

  const invalid = validateCategoryAndSubcategory('Invented Category', 'Random');
  assert.equal(invalid.valid, false);
  assert.equal(invalid.category, 'Software and Applications');
});

test('assessSeverity respects security category and impact urgency', () => {
  assert.equal(
    assessSeverity('Low', 'Single workstation', 'Security-related Issues', 'Phishing email clicked'),
    'Critical'
  );
  assert.equal(
    assessSeverity('Medium', 'Team cannot work until resolved', 'Network and Connectivity', 'VPN down'),
    'High'
  );
  assert.equal(
    assessSeverity('Low', 'Minor inconvenience', 'Software and Applications', 'Tooltip glitch'),
    'Low'
  );
});

test('canTransitionStatus enforces valid incident lifecycle transitions including AI Resolved', () => {
  assert.equal(canTransitionStatus('Submitted', 'AI Investigating'), true);
  assert.equal(canTransitionStatus('Verification Pending', 'AI Resolved'), true);
  assert.equal(canTransitionStatus('Verification Pending', 'Awaiting Human Action'), true);
  assert.equal(canTransitionStatus('Awaiting Human Action', 'Resolved'), true);
  assert.equal(canTransitionStatus('AI Resolved', 'AI Investigating'), false);
});

test('buildTrendSeries and resolution helpers distinguish AI Resolved vs Admin Resolved', () => {
  const today = new Date().toISOString().slice(0, 10);
  const sample: IncidentSummary[] = [
    {
      id: 1,
      ticketCode: 'INC-1001',
      reporterId: 2,
      reporterName: 'Demo Employee',
      reporterEmail: 'employee@resolvecore.demo',
      reporterEmployeeId: 'EMP-2001',
      title: 'Wi-Fi drop',
      description: 'No internet',
      priority: 'High',
      impact: null,
      attachmentName: null,
      attachmentType: null,
      category: 'Network and Connectivity',
      subcategory: 'Office Wi-Fi',
      severity: 'High',
      assignedRunbookCode: 'RB-NET-01',
      assignedRunbookName: 'Wireless Interface & DHCP Reset',
      status: 'AI Resolved',
      resolutionMethod: 'AI',
      aiSummary: 'Resolved by AI',
      resolutionSummary: 'DHCP renewed',
      escalationReason: null,
      actionsAttempted: ['Inspect Wireless', 'Renew DHCP'],
      actionsExecuted: ['Inspect Wireless', 'Renew DHCP'],
      assignedAdminId: null,
      assignedAdminName: null,
      adminNotes: null,
      demoSimulated: true,
      createdAt: `${today}T08:00:00.000Z`,
      updatedAt: `${today}T08:02:00.000Z`,
      resolvedAt: `${today}T08:02:00.000Z`,
    },
    {
      id: 2,
      ticketCode: 'INC-1002',
      reporterId: 2,
      reporterName: 'Demo Employee',
      reporterEmail: 'employee@resolvecore.demo',
      reporterEmployeeId: 'EMP-2001',
      title: 'Laptop boot failure',
      description: 'Hardware-level repair needed',
      priority: 'High',
      impact: 'Cannot work',
      attachmentName: null,
      attachmentType: null,
      category: 'Hardware and Devices',
      subcategory: 'Laptop & Physical Repair',
      severity: 'Critical',
      assignedRunbookCode: 'RB-HW-ESC',
      assignedRunbookName: 'Physical Hardware Diagnostic & Escalation',
      status: 'Resolved',
      resolutionMethod: 'Administrator',
      aiSummary: 'Escalated',
      resolutionSummary: 'Replaced SSD and re-imaged workstation',
      escalationReason: 'Physical hardware intervention needed',
      actionsAttempted: ['Collect SMART counters'],
      actionsExecuted: ['Collect SMART counters'],
      assignedAdminId: 3,
      assignedAdminName: 'Morgan Hayes',
      adminNotes: 'Replaced drive',
      demoSimulated: true,
      createdAt: `${today}T09:00:00.000Z`,
      updatedAt: `${today}T09:01:00.000Z`,
      resolvedAt: `${today}T09:05:00.000Z`,
    },
  ];
  assert.equal(isResolvedByAI(sample[0]), true);
  assert.equal(isResolvedByAdmin(sample[0]), false);
  assert.equal(isResolvedByAI(sample[1]), false);
  assert.equal(isResolvedByAdmin(sample[1]), true);

  const series = buildTrendSeries(sample, 7);
  assert.equal(series.length, 7);
  const last = series[series.length - 1];
  assert.equal(last.total, 2);
  assert.equal(last.resolved, 1);
  assert.equal(last.escalated, 1);
});
