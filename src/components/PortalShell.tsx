import { useState, type ReactNode } from 'react';
import { ArrowLeft, Bell, Check } from 'lucide-react';
import type { AuthUser, NotificationItem } from '../shared/types';
import { formatDateTime } from './StatusBadge';

export interface BottomNavItem {
  id: string;
  label: string;
  shortLabel?: string;
  icon: ReactNode;
  badgeCount?: number;
}

interface PortalShellProps {
  user: AuthUser;
  pageTitle: string;
  onBack: () => void;
  navItems: BottomNavItem[];
  activeNavId: string;
  onSelectNav: (id: string) => void;
  onOpenProfile: () => void;
  notifications: NotificationItem[];
  onNotificationClick: (item: NotificationItem) => void;
  onMarkAllRead: () => void;
  children: ReactNode;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function PortalShell({
  user,
  pageTitle,
  onBack,
  navItems,
  activeNavId,
  onSelectNav,
  onOpenProfile,
  notifications,
  onNotificationClick,
  onMarkAllRead,
  children,
}: PortalShellProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="min-h-screen bg-[#F4F5F3] text-[#27323A] flex flex-col pb-20">
      {/* Top Header */}
      <header className="sticky top-0 z-30 h-14 bg-[#FFFFFF] border-b border-[#DDE2E0] px-4 sm:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[#27323A] hover:bg-[#E8F2F0] hover:text-[#167C72] transition-colors shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <h1 className="text-base sm:text-lg font-semibold text-[#27323A] truncate">
            {pageTitle}
          </h1>
        </div>

        {/* Top-Right: Notification Bell + User Name / Initials */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0 relative">
          <div className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((o) => !o)}
              aria-label={`Notifications (${unreadCount} unread)`}
              className="relative inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#DDE2E0] bg-[#FFFFFF] hover:bg-[#E8F2F0] text-[#27323A] transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#167C72] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setNotifOpen(false)}
                />
                <div
                  role="dialog"
                  aria-label="Notifications panel"
                  className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] shadow-lg z-40 overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-[#DDE2E0] flex items-center justify-between">
                    <span className="text-sm font-semibold text-[#27323A]">
                      Notifications
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={onMarkAllRead}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#167C72] hover:text-[#12665E] cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Mark all read</span>
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-[#DDE2E0]">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-xs text-[#68747C] text-center">
                        No notifications yet.
                      </p>
                    ) : (
                      notifications.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            onNotificationClick(item);
                          }}
                          className={`w-full text-left px-4 py-3 hover:bg-[#E8F2F0] transition-colors cursor-pointer ${
                            item.isRead ? 'bg-[#FFFFFF]' : 'bg-[#F4F5F3]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] text-[#68747C]">
                            <span className="font-medium text-[#167C72]">
                              {item.type}
                            </span>
                            <span>{formatDateTime(item.createdAt)}</span>
                          </div>
                          <p className="text-xs font-semibold text-[#27323A] mt-0.5">
                            {item.title}
                          </p>
                          <p className="text-xs text-[#68747C] mt-0.5 line-clamp-2">
                            {item.message}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenProfile}
            aria-label={`Open profile for ${user.fullName}`}
            className="inline-flex items-center gap-2 rounded-lg border border-[#DDE2E0] bg-[#FFFFFF] hover:bg-[#E8F2F0] px-2.5 py-1.5 transition-colors cursor-pointer"
          >
            {user.avatarDataUrl ? (
              <img
                src={user.avatarDataUrl}
                alt={user.fullName}
                className="h-6 w-6 rounded-md object-cover shrink-0 border border-[#DDE2E0]"
              />
            ) : (
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#293238] text-white text-[11px] font-semibold shrink-0">
                {getInitials(user.fullName)}
              </span>
            )}
            <span className="hidden sm:inline text-xs font-medium text-[#27323A] whitespace-nowrap">
              {user.fullName}
            </span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {children}
      </main>

      {/* Compact Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Portal bottom navigation"
        className="fixed bottom-0 left-0 right-0 z-30 h-16 bg-[#FFFFFF] border-t border-[#DDE2E0]"
      >
        <div
          className={`max-w-5xl mx-auto h-full grid ${
            navItems.length === 5 ? 'grid-cols-5' : 'grid-cols-4'
          }`}
        >
          {navItems.map((item) => {
            const active = activeNavId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectNav(item.id)}
                className={`relative flex flex-col items-center justify-center gap-1 px-1 text-center transition-colors cursor-pointer ${
                  active
                    ? 'text-[#167C72] bg-[#E8F2F0]/55 font-semibold'
                    : 'text-[#68747C] hover:text-[#27323A] font-medium'
                }`}
              >
                <div className="relative">
                  {item.icon}
                  {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#B91C1C] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                      {item.badgeCount}
                    </span>
                  )}
                </div>
                <span className="text-[11px] leading-tight truncate max-w-full">
                  {item.shortLabel ? (
                    <>
                      <span className="sm:hidden">{item.shortLabel}</span>
                      <span className="hidden sm:inline">{item.label}</span>
                    </>
                  ) : (
                    item.label
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
