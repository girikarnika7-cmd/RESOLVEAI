import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  Play,
  ShieldAlert,
} from 'lucide-react';
import type { IncidentPriority, IncidentSeverity, TicketStatus } from '../shared/types';

export function StatusIndicator({ status }: { status: TicketStatus | string }) {
  switch (status) {
    case 'AI Resolved':
    case 'Resolved':
    case 'Closed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D]">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{status}</span>
        </span>
      );
    case 'Escalated':
    case 'Awaiting Human Action':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B91C1C]">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{status}</span>
        </span>
      );
    case 'AI Investigating':
    case 'Runbook Selected':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#167C72]">
          <Cpu className="w-3.5 h-3.5 shrink-0" />
          <span>{status}</span>
        </span>
      );
    case 'In Progress':
    case 'Executing':
    case 'Verification Pending':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B45309]">
          <Play className="w-3.5 h-3.5 shrink-0" />
          <span>{status}</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#68747C]">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>{status}</span>
        </span>
      );
  }
}

export function PriorityLabel({
  priority,
}: {
  priority: IncidentPriority | IncidentSeverity | string | null;
}) {
  if (!priority) return <span className="text-xs text-[#68747C]">—</span>;
  if (priority === 'Critical' || priority === 'High') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#B91C1C]">
        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
        <span>{priority}</span>
      </span>
    );
  }
  if (priority === 'Medium') {
    return <span className="text-xs font-medium text-[#B45309]">{priority}</span>;
  }
  return <span className="text-xs font-medium text-[#68747C]">{priority}</span>;
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
