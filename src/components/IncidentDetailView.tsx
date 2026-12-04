import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Cpu,
  FileText,
  Loader2,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { api } from '../lib/api';
import { isResolvedByAI } from '../shared/triageRules';
import type { IncidentDetail, UserRole } from '../shared/types';
import { PriorityLabel, StatusIndicator, formatDateTime } from './StatusBadge';

interface IncidentDetailViewProps {
  incidentId: number;
  userRole: UserRole;
  defaultOpenSection?: 'runbook' | 'execution' | 'verification' | null;
  onUpdated?: () => void;
}

const ACTIVE_AI_STATUSES = new Set([
  'Submitted',
  'AI Investigating',
  'Runbook Selected',
  'Executing',
  'In Progress',
  'Verification Pending',
]);

export function IncidentDetailView({
  incidentId,
  userRole,
  defaultOpenSection = null,
  onUpdated,
}: IncidentDetailViewProps) {
  const [detail, setDetail] = useState<IncidentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // AI Investigation expanded by default so employees & admins see complete findings immediately
  const [openTech, setOpenTech] = useState<boolean>(true);
  const [openRunbook, setOpenRunbook] = useState<boolean>(
    defaultOpenSection === 'runbook'
  );
  const [openExecution, setOpenExecution] = useState<boolean>(
    defaultOpenSection === 'execution'
  );
  const [openVerification, setOpenVerification] = useState<boolean>(
    defaultOpenSection === 'verification'
  );
  const [openHistory, setOpenHistory] = useState<boolean>(false);

  // Admin escalation controls
  const [adminNote, setAdminNote] = useState('');
  const [resolutionText, setResolutionText] = useState('');
  const [evidenceText, setEvidenceText] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const fetchDetail = async () => {
    try {
      const res = await api.getIncident(incidentId);
      setDetail(res.incident);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load incident details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    void fetchDetail();
  }, [incidentId]);

  useEffect(() => {
    if (!detail || !ACTIVE_AI_STATUSES.has(detail.status)) return;
    const timer = window.setInterval(() => {
      void fetchDetail();
    }, 1200);
    return () => window.clearInterval(timer);
  }, [detail?.status, incidentId]);

  const handleAdminAction = async (
    action: 'assign_self' | 'add_note' | 'resolve'
  ) => {
    if (!detail) return;
    setActionBusy(true);
    setActionFeedback(null);
    try {
      await api.updateEscalation(detail.id, {
        action,
        adminNotes: adminNote || undefined,
        resolutionSummary: resolutionText || undefined,
        verificationEvidence: evidenceText || undefined,
      });
      if (action === 'add_note') setAdminNote('');
      if (action === 'resolve') {
        setResolutionText('');
        setEvidenceText('');
      }
      setActionFeedback(
        action === 'assign_self'
          ? 'Incident accepted and assigned to you for manual resolution.'
          : action === 'add_note'
          ? 'Administrator note recorded.'
          : 'Incident verified and marked Resolved.'
      );
      await fetchDetail();
      onUpdated?.();
    } catch (err) {
      setActionFeedback(
        err instanceof Error ? err.message : 'Failed to update escalation.'
      );
    } finally {
      setActionBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-8 flex items-center justify-center gap-2 text-sm text-[#68747C]">
        <Loader2 className="w-4 h-4 animate-spin text-[#167C72]" />
        <span>Loading incident details...</span>
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-6 text-sm text-[#991B1B]">
        {error || 'Incident unavailable.'}
      </div>
    );
  }

  const isProcessing = ACTIVE_AI_STATUSES.has(detail.status);
  const isEscalated =
    detail.status === 'Escalated' || detail.status === 'Awaiting Human Action';
  const isResolved =
    detail.status === 'AI Resolved' ||
    detail.status === 'Resolved' ||
    detail.status === 'Closed';
  const resolvedByAi = isResolvedByAI(detail);

  const displayedSubcategory =
    detail.subcategory || detail.investigation?.subcategory || null;
  const actionsPerformed =
    detail.actionsExecuted.length > 0
      ? detail.actionsExecuted
      : detail.executionLogs.map((l) => `${l.stepName}: ${l.output}`);
  const troubleshootingSteps =
    detail.investigation?.troubleshootingSteps &&
    detail.investigation.troubleshootingSteps.length > 0
      ? detail.investigation.troubleshootingSteps
      : detail.runbook?.steps.map((s) => `${s.title} — ${s.expectedOutcome}`) ?? [];

  return (
    <div className="space-y-5">
      {/* Primary Overview Card */}
      <section className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-[#DDE2E0]">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#68747C]">
              <span className="font-mono font-semibold text-[#27323A]">
                {detail.ticketCode}
              </span>
              <span aria-hidden="true">·</span>
              <span>Submitted {formatDateTime(detail.createdAt)}</span>
              {detail.category && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#167C72] font-medium">
                    {detail.category}
                    {displayedSubcategory ? ` / ${displayedSubcategory}` : ''}
                  </span>
                </>
              )}
            </div>
            <h2 className="text-xl font-semibold text-[#27323A] tracking-tight">
              {detail.title}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-4 shrink-0">
            <div className="text-xs text-[#68747C]">
              Priority: <PriorityLabel priority={detail.priority} />
            </div>
            {userRole === 'admin' && detail.severity && (
              <div className="text-xs text-[#68747C]">
                Severity: <PriorityLabel priority={detail.severity} />
              </div>
            )}
            <StatusIndicator status={detail.status} />
          </div>
        </div>

        {/* Live AI Progress Banner when actively investigating */}
        {isProcessing && (
          <div className="mt-5 rounded-lg border border-[#DDE2E0] bg-[#E8F2F0] px-4 py-3 flex items-center gap-3 text-sm text-[#27323A]">
            <Loader2 className="w-4 h-4 animate-spin text-[#167C72] shrink-0" />
            <div>
              <p className="font-medium">
                Autonomous AI Agent active — Current stage: {detail.status}
              </p>
              <p className="text-xs text-[#68747C] mt-0.5">
                Classifying issue, generating troubleshooting steps, executing
                authorized diagnostics, and verifying outcome.
              </p>
            </div>
          </div>
        )}

        {/* Problem Description & Impact */}
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <div>
              <h3 className="text-xs font-medium text-[#68747C] uppercase tracking-wide mb-1.5">
                Problem Description
              </h3>
              <p className="text-sm text-[#27323A] leading-relaxed whitespace-pre-wrap">
                {detail.description}
              </p>
            </div>
            {detail.impact && (
              <div>
                <h3 className="text-xs font-medium text-[#68747C] uppercase tracking-wide mb-1">
                  Operational Impact
                </h3>
                <p className="text-sm text-[#27323A]">{detail.impact}</p>
              </div>
            )}
          </div>

          <dl className="space-y-3 text-sm border-t lg:border-t-0 lg:border-l border-[#DDE2E0] pt-4 lg:pt-0 lg:pl-6">
            <div>
              <dt className="text-xs text-[#68747C]">Reporter</dt>
              <dd className="font-medium text-[#27323A] mt-0.5">
                {detail.reporterName}
                {detail.reporterEmployeeId ? ` (${detail.reporterEmployeeId})` : ''}
              </dd>
              <dd className="text-xs text-[#68747C]">{detail.reporterEmail}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#68747C]">AI-Assigned Category &amp; Subcategory</dt>
              <dd className="font-medium text-[#27323A] mt-0.5">
                {detail.category || 'Classifying...'}
              </dd>
              {displayedSubcategory && (
                <dd className="text-xs text-[#167C72] mt-0.5">{displayedSubcategory}</dd>
              )}
            </div>
            {detail.attachmentName && (
              <div>
                <dt className="text-xs text-[#68747C]">Attachment</dt>
                <dd className="inline-flex items-center gap-1.5 text-xs font-medium text-[#167C72] mt-0.5">
                  <FileText className="w-3.5 h-3.5" />
                  <span>{detail.attachmentName}</span>
                </dd>
              </div>
            )}
            {detail.resolvedAt && (
              <div>
                <dt className="text-xs text-[#68747C]">Resolved At</dt>
                <dd className="text-xs font-medium text-[#27323A] mt-0.5">
                  {formatDateTime(detail.resolvedAt)}
                </dd>
              </div>
            )}
          </dl>
        </div>

        {/* Resolution Summary (if resolved) */}
        {isResolved && detail.resolutionSummary && (
          <div className="mt-6 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] p-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-[#166534]">
                  {resolvedByAi
                    ? 'Resolved Automatically by AI'
                    : `Resolved by IT Administrator${
                        detail.assignedAdminName ? ` (${detail.assignedAdminName})` : ''
                      }`}
                </h3>
                <p className="text-sm text-[#14532D] leading-relaxed">
                  {detail.resolutionSummary}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Escalation Explanation (if escalated) */}
        {isEscalated && (
          <div className="mt-6 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold text-[#991B1B]">
                  Escalated to IT Administrators — Awaiting Human Action
                </h3>
                <p className="text-sm text-[#7F1D1D] leading-relaxed">
                  {detail.investigation?.whyNotResolved ||
                    detail.escalationReason ||
                    'This incident requires administrator authorization or manual hardware/system intervention.'}
                </p>
                {(detail.investigation?.humanActionRequired ||
                  detail.escalation?.recommendedNextStep) && (
                  <p className="text-xs text-[#991B1B]">
                    Required administrator action:{' '}
                    {detail.investigation?.humanActionRequired ||
                      detail.escalation?.recommendedNextStep}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Administrator Remediation Controls (Only for Admins on Escalated tickets) */}
      {userRole === 'admin' && isEscalated && (
        <section className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-[#27323A]">
                Administrator Escalation Handling
              </h3>
              <p className="text-xs text-[#68747C] mt-0.5">
                Ticket ID {detail.ticketCode} remains unchanged across escalation and
                manual verification.
              </p>
            </div>
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => handleAdminAction('assign_self')}
              className="rounded-lg border border-[#DDE2E0] bg-[#F4F5F3] hover:bg-[#E8F2F0] text-xs font-medium text-[#27323A] px-3.5 py-2 transition-colors cursor-pointer"
            >
              {detail.escalation?.assignedToName
                ? `Assigned: ${detail.escalation.assignedToName}`
                : 'Accept & Assign to Me'}
            </button>
          </div>

          {actionFeedback && (
            <div className="rounded-lg border border-[#DDE2E0] bg-[#E8F2F0] px-3.5 py-2 text-xs text-[#27323A]">
              {actionFeedback}
            </div>
          )}

          {detail.adminNotes && (
            <div className="rounded-lg border border-[#DDE2E0] bg-[#F4F5F3] px-3.5 py-2.5 text-xs text-[#27323A]">
              <span className="font-semibold">Latest Admin Note:</span>{' '}
              {detail.adminNotes}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            <div className="space-y-2">
              <label
                htmlFor="admin-note-input"
                className="block text-xs font-medium text-[#27323A]"
              >
                Add Administrator Note
              </label>
              <textarea
                id="admin-note-input"
                rows={2}
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder="Document manual diagnostics, hardware swap order, or security findings..."
                className="w-full rounded-lg border border-[#DDE2E0] px-3 py-2 text-sm text-[#27323A] focus:outline-none focus:border-[#167C72]"
              />
              <button
                type="button"
                disabled={actionBusy || !adminNote.trim()}
                onClick={() => handleAdminAction('add_note')}
                className="rounded-lg border border-[#DDE2E0] bg-[#FFFFFF] hover:bg-[#E8F2F0] disabled:opacity-50 text-xs font-medium text-[#27323A] px-3.5 py-2 transition-colors cursor-pointer"
              >
                Save Note
              </button>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="admin-resolve-input"
                className="block text-xs font-medium text-[#27323A]"
              >
                Verify &amp; Resolve Incident
              </label>
              <textarea
                id="admin-resolve-input"
                rows={2}
                value={resolutionText}
                onChange={(e) => setResolutionText(e.target.value)}
                placeholder="Describe verified remediation completed..."
                className="w-full rounded-lg border border-[#DDE2E0] px-3 py-2 text-sm text-[#27323A] focus:outline-none focus:border-[#167C72]"
              />
              <input
                type="text"
                value={evidenceText}
                onChange={(e) => setEvidenceText(e.target.value)}
                placeholder="Verification evidence (optional)"
                className="w-full rounded-lg border border-[#DDE2E0] px-3 py-1.5 text-xs text-[#27323A] focus:outline-none focus:border-[#167C72]"
              />
              <button
                type="button"
                disabled={actionBusy || resolutionText.trim().length < 5}
                onClick={() => handleAdminAction('resolve')}
                className="rounded-lg bg-[#167C72] hover:bg-[#12665E] disabled:opacity-50 text-white text-xs font-medium px-4 py-2 transition-colors cursor-pointer"
              >
                Mark Resolved After Verification
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Expandable Technical Details */}
      <div className="space-y-3">
        {/* 1. Complete AI Investigation */}
        <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] overflow-hidden">
          <button
            type="button"
            aria-expanded={openTech}
            onClick={() => setOpenTech((v) => !v)}
            className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-[#F4F5F3]/60 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#27323A]">
              <Cpu className="w-4 h-4 text-[#167C72]" />
              <span>AI Investigation &amp; Root Cause Analysis</span>
            </span>
            {openTech ? (
              <ChevronUp className="w-4 h-4 text-[#68747C]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#68747C]" />
            )}
          </button>
          {openTech && (
            <div className="px-5 pb-5 pt-3 border-t border-[#DDE2E0] text-sm space-y-4">
              {detail.investigation || detail.aiSummary ? (
                <>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-lg border border-[#DDE2E0] bg-[#F4F5F3]/60 p-3.5 text-xs">
                    <div>
                      <dt className="text-[#68747C]">Incident ID</dt>
                      <dd className="font-mono font-semibold text-[#27323A] mt-0.5">
                        {detail.ticketCode}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#68747C]">Category</dt>
                      <dd className="font-medium text-[#27323A] mt-0.5">
                        {detail.category || 'Pending'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#68747C]">Subcategory</dt>
                      <dd className="font-medium text-[#167C72] mt-0.5">
                        {displayedSubcategory || 'Pending'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#68747C]">Final Resolution Status</dt>
                      <dd className="mt-0.5">
                        <StatusIndicator status={detail.status} />
                      </dd>
                    </div>
                  </dl>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div>
                      <p className="text-[#68747C] font-medium">Problem Description</p>
                      <p className="text-[#27323A] mt-1 leading-relaxed">
                        {detail.description}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#68747C] font-medium">
                        AI Investigation Summary
                      </p>
                      <p className="text-[#27323A] mt-1 leading-relaxed">
                        {detail.aiSummary || detail.investigation?.runbookRationale}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#68747C] font-medium">Identified Cause</p>
                      <p className="text-[#27323A] mt-1 leading-relaxed">
                        {detail.investigation?.detectedCause || 'Analysis in progress.'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#68747C] font-medium">
                        Verification Result
                      </p>
                      <p className="text-[#27323A] mt-1 leading-relaxed">
                        {detail.verification
                          ? `${detail.verification.passed ? 'Passed' : 'Escalated'} — ${
                              detail.verification.actualResult
                            }`
                          : 'Verification pending.'}
                      </p>
                    </div>
                  </div>

                  {troubleshootingSteps.length > 0 && (
                    <div className="text-xs">
                      <p className="text-[#68747C] font-medium mb-1.5">
                        Troubleshooting Steps
                      </p>
                      <ol className="space-y-1.5 list-decimal list-inside rounded-lg border border-[#DDE2E0] bg-[#F4F5F3]/50 p-3 text-[#27323A]">
                        {troubleshootingSteps.map((step, idx) => (
                          <li key={idx} className="leading-relaxed">
                            {step}
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {actionsPerformed.length > 0 && (
                    <div className="text-xs">
                      <p className="text-[#68747C] font-medium mb-1.5">
                        Actions Performed
                      </p>
                      <ul className="space-y-1 rounded-lg border border-[#DDE2E0] bg-[#F4F5F3]/50 p-3 text-[#27323A]">
                        {actionsPerformed.map((act, idx) => (
                          <li key={idx} className="leading-relaxed">
                            • {act}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {(isEscalated || detail.investigation?.whyNotResolved) && (
                    <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2]/70 p-4 space-y-2.5 text-xs">
                      <p className="font-semibold text-[#991B1B]">
                        Why AI Could Not Resolve Automatically &amp; Human Action Required
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                          <p className="font-medium text-[#991B1B]">
                            Why AI Could Not Resolve It
                          </p>
                          <p className="text-[#7F1D1D] mt-0.5 leading-relaxed">
                            {detail.investigation?.whyNotResolved ||
                              detail.escalationReason ||
                              'Requires human administrator intervention.'}
                          </p>
                        </div>
                        <div>
                          <p className="font-medium text-[#991B1B]">
                            Investigation Performed by AI
                          </p>
                          <p className="text-[#7F1D1D] mt-0.5 leading-relaxed">
                            {detail.aiSummary || detail.investigation?.detectedCause}
                            {detail.actionsAttempted.length > 0
                              ? ` (${detail.actionsAttempted.join(' -> ')})`
                              : ''}
                          </p>
                        </div>
                        <div>
                          <p className="font-medium text-[#991B1B]">
                            Action Required from Administrator
                          </p>
                          <p className="text-[#7F1D1D] mt-0.5 leading-relaxed">
                            {detail.investigation?.humanActionRequired ||
                              detail.escalation?.recommendedNextStep ||
                              'Review diagnostics and apply manual remediation.'}
                          </p>
                        </div>
                        <div>
                          <p className="font-medium text-[#991B1B]">
                            Why Human Intervention Is Necessary
                          </p>
                          <p className="text-[#7F1D1D] mt-0.5 leading-relaxed">
                            {detail.escalation?.reason ||
                              detail.escalationReason ||
                              'Automated systems do not have safe authorization or physical access to complete this change.'}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {detail.investigation && (
                    <div className="flex flex-wrap gap-6 text-xs text-[#68747C] pt-1">
                      <span>Risk: {detail.investigation.riskAssessment}</span>
                      <span>
                        Confidence:{' '}
                        {Math.round(detail.investigation.confidenceScore * 100)}%
                      </span>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-xs text-[#68747C]">
                  AI investigation details are being finalized.
                </p>
              )}
            </div>
          )}
        </div>

        {/* 2. Runbook Details */}
        <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] overflow-hidden">
          <button
            type="button"
            aria-expanded={openRunbook}
            onClick={() => setOpenRunbook((v) => !v)}
            className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-[#F4F5F3]/60 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#27323A]">
              <FileText className="w-4 h-4 text-[#167C72]" />
              <span>
                Runbook Details{' '}
                {detail.runbook ? `(${detail.runbook.code} — ${detail.runbook.name})` : ''}
              </span>
            </span>
            {openRunbook ? (
              <ChevronUp className="w-4 h-4 text-[#68747C]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#68747C]" />
            )}
          </button>
          {openRunbook && (
            <div className="px-5 pb-5 pt-3 border-t border-[#DDE2E0] text-sm space-y-3">
              {detail.runbook ? (
                <>
                  <p className="text-[#27323A]">{detail.runbook.purpose}</p>
                  <div className="flex flex-wrap gap-5 text-xs text-[#68747C]">
                    <span>Risk Level: {detail.runbook.riskLevel}</span>
                    <span>Permissions: {detail.runbook.requiredPermissions}</span>
                    <span>
                      Mode:{' '}
                      {detail.runbook.autonomousAllowed
                        ? 'Autonomous Approved'
                        : 'Escalation Only'}
                    </span>
                  </div>
                  <ol className="space-y-2 pt-2">
                    {detail.runbook.steps.map((s) => (
                      <li
                        key={s.stepNumber}
                        className="rounded-lg border border-[#DDE2E0] bg-[#F4F5F3]/60 px-3.5 py-2.5 text-xs"
                      >
                        <p className="font-medium text-[#27323A]">
                          {s.stepNumber}. {s.title}
                        </p>
                        <p className="font-mono text-[#68747C] mt-1">
                          {s.commandSummary}
                        </p>
                      </li>
                    ))}
                  </ol>
                </>
              ) : (
                <p className="text-xs text-[#68747C]">No runbook assigned yet.</p>
              )}
            </div>
          )}
        </div>

        {/* 3. Execution Monitor */}
        <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] overflow-hidden">
          <button
            type="button"
            aria-expanded={openExecution}
            onClick={() => setOpenExecution((v) => !v)}
            className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-[#F4F5F3]/60 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#27323A]">
              <Terminal className="w-4 h-4 text-[#167C72]" />
              <span>Execution Monitor ({detail.executionLogs.length} steps)</span>
            </span>
            {openExecution ? (
              <ChevronUp className="w-4 h-4 text-[#68747C]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#68747C]" />
            )}
          </button>
          {openExecution && (
            <div className="px-5 pb-5 pt-3 border-t border-[#DDE2E0] space-y-2.5">
              {detail.executionLogs.length === 0 ? (
                <p className="text-xs text-[#68747C]">
                  Execution steps will appear once diagnostics start running.
                </p>
              ) : (
                detail.executionLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-lg border border-[#DDE2E0] bg-[#F4F5F3]/60 p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#27323A]">
                        Step {log.stepIndex}: {log.stepName}
                      </span>
                      <span className="text-[#15803D] font-medium">{log.status}</span>
                    </div>
                    <p className="font-mono text-[#68747C]">{log.commandSummary}</p>
                    <p className="text-[#27323A]">{log.output}</p>
                    <p className="text-[11px] text-[#68747C] tabular-nums">
                      {formatDateTime(log.executedAt)}
                    </p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* 4. Verification Details */}
        <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] overflow-hidden">
          <button
            type="button"
            aria-expanded={openVerification}
            onClick={() => setOpenVerification((v) => !v)}
            className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-[#F4F5F3]/60 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#27323A]">
              <ShieldCheck className="w-4 h-4 text-[#167C72]" />
              <span>Verification Details</span>
            </span>
            {openVerification ? (
              <ChevronUp className="w-4 h-4 text-[#68747C]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#68747C]" />
            )}
          </button>
          {openVerification && (
            <div className="px-5 pb-5 pt-3 border-t border-[#DDE2E0] text-sm space-y-2.5">
              {detail.verification ? (
                <>
                  <div>
                    <p className="text-xs text-[#68747C]">Expected Outcome</p>
                    <p className="text-[#27323A]">
                      {detail.verification.expectedOutcome}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#68747C]">Actual Result</p>
                    <p className="text-[#27323A]">{detail.verification.actualResult}</p>
                  </div>
                  <div>
                    <p className="text-xs text-[#68747C]">Verification Evidence</p>
                    <p className="font-mono text-xs text-[#27323A] mt-0.5">
                      {detail.verification.evidence}
                    </p>
                  </div>
                  <p className="text-xs font-medium pt-1">
                    Verification Status:{' '}
                    <span
                      className={
                        detail.verification.passed
                          ? 'text-[#15803D]'
                          : 'text-[#B91C1C]'
                      }
                    >
                      {detail.verification.passed ? 'Passed' : 'Failed / Escalated'}
                    </span>
                  </p>
                </>
              ) : (
                <p className="text-xs text-[#68747C]">Verification pending.</p>
              )}
            </div>
          )}
        </div>

        {/* 5. Ticket Status History */}
        <div className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] overflow-hidden">
          <button
            type="button"
            aria-expanded={openHistory}
            onClick={() => setOpenHistory((v) => !v)}
            className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-[#F4F5F3]/60 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#27323A]">
              <Clock className="w-4 h-4 text-[#167C72]" />
              <span>Ticket Status Timeline ({detail.history.length})</span>
            </span>
            {openHistory ? (
              <ChevronUp className="w-4 h-4 text-[#68747C]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#68747C]" />
            )}
          </button>
          {openHistory && (
            <div className="px-5 pb-5 pt-3 border-t border-[#DDE2E0] space-y-3">
              {detail.history.map((h) => (
                <div
                  key={h.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs border-b border-[#DDE2E0] last:border-b-0 pb-2 last:pb-0"
                >
                  <div>
                    <span className="font-semibold text-[#27323A]">{h.status}</span>
                    <span className="text-[#68747C]"> — {h.note}</span>
                  </div>
                  <span className="text-[#68747C] tabular-nums shrink-0">
                    {h.actor} · {formatDateTime(h.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
