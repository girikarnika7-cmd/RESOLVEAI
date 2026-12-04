import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  KeyRound,
  Loader2,
  LogOut,
  Pencil,
  UserCheck,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import type { AuthUser } from '../shared/types';

interface ProfileViewProps {
  user: AuthUser;
  onUserUpdated: (user: AuthUser) => void;
  onLogout: () => void;
}

export function ProfileView({ user, onUserUpdated, onLogout }: ProfileViewProps) {
  // Profile edit state
  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState(user.fullName);
  const [displayRole, setDisplayRole] = useState(
    user.displayRole || (user.role === 'admin' ? 'IT Administrator' : 'Employee')
  );
  const [employeeId, setEmployeeId] = useState(user.employeeId ?? '');
  const [email, setEmail] = useState(user.email);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(
    user.avatarDataUrl ?? null
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setFullName(user.fullName);
    setDisplayRole(
      user.displayRole || (user.role === 'admin' ? 'IT Administrator' : 'Employee')
    );
    setEmployeeId(user.employeeId ?? '');
    setEmail(user.email);
    setAvatarPreview(user.avatarDataUrl ?? null);
  }, [user]);

  const handleAvatarSelected = (e: ChangeEvent<HTMLInputElement>) => {
    setProfileError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
      setProfileError('Please choose a PNG, JPEG, WebP, or GIF image.');
      return;
    }
    if (file.size > 1_800_000) {
      setProfileError('Profile picture must be smaller than 1.8 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarPreview(reader.result);
        setEditing(true);
      }
    };
    reader.onerror = () => {
      setProfileError('Could not read the selected image file.');
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);

    if (!fullName.trim() || fullName.trim().length < 2) {
      setProfileError('Full Name must be at least 2 characters.');
      return;
    }
    if (!displayRole.trim() || displayRole.trim().length < 2) {
      setProfileError('Role title must be at least 2 characters.');
      return;
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setProfileError('Please enter a valid Work Email address.');
      return;
    }

    setSavingProfile(true);
    try {
      const res = await api.updateProfile({
        fullName: fullName.trim(),
        displayRole: displayRole.trim(),
        employeeId: employeeId.trim() || null,
        email: email.trim(),
        avatarDataUrl: avatarPreview,
      });
      onUserUpdated(res.user);
      setProfileSuccess(res.message);
      setEditing(false);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCancelEdit = () => {
    setEditing(false);
    setProfileError(null);
    setFullName(user.fullName);
    setDisplayRole(
      user.displayRole || (user.role === 'admin' ? 'IT Administrator' : 'Employee')
    );
    setEmployeeId(user.employeeId ?? '');
    setEmail(user.email);
    setAvatarPreview(user.avatarDataUrl ?? null);
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!currentPassword || newPassword.length < 8) {
      setError('Enter your current password and a new password (min 8 characters).');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.changePassword(currentPassword, newPassword);
      setSuccessMsg(res.message);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setLoading(false);
    }
  };

  const shownAvatar = editing ? avatarPreview : user.avatarDataUrl;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* User Summary & Edit Profile Card */}
      <section className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Click to upload profile picture"
              aria-label="Upload profile picture"
              className="relative group w-12 h-12 rounded-lg bg-[#293238] text-white flex items-center justify-center overflow-hidden border border-[#DDE2E0] shrink-0 cursor-pointer"
            >
              {shownAvatar ? (
                <img
                  src={shownAvatar}
                  alt={user.fullName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <UserCheck className="w-5 h-5" />
              )}
              <span className="absolute inset-0 bg-[#27323A]/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <Camera className="w-4 h-4 text-white" />
              </span>
            </button>
            <input
              ref={fileInputRef}
              id="profile-avatar-input"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handleAvatarSelected}
              className="sr-only"
            />

            <div>
              <h2 className="text-lg font-semibold text-[#27323A]">{user.fullName}</h2>
              <p className="text-sm text-[#68747C]">{user.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-[#167C72] uppercase tracking-wide">
              {user.role === 'admin' ? 'IT Administrator' : 'Employee'}
            </span>
            {!editing && (
              <button
                type="button"
                onClick={() => {
                  setProfileError(null);
                  setProfileSuccess(null);
                  setEditing(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE2E0] bg-[#FFFFFF] hover:bg-[#E8F2F0] text-xs font-medium text-[#27323A] px-3 py-1.5 transition-colors cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5 text-[#167C72]" />
                <span>Edit Profile</span>
              </button>
            )}
          </div>
        </div>

        {profileError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B]"
          >
            {profileError}
          </div>
        )}
        {profileSuccess && (
          <div className="mt-4 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2.5 text-xs text-[#166534]">
            {profileSuccess}
          </div>
        )}

        {editing ? (
          <form onSubmit={handleSaveProfile} className="mt-6 pt-5 border-t border-[#DDE2E0] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#DDE2E0] bg-[#F4F5F3]/60 px-4 py-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#293238] text-white flex items-center justify-center overflow-hidden border border-[#DDE2E0] shrink-0">
                  {avatarPreview ? (
                    <img
                      src={avatarPreview}
                      alt="Profile preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <UserCheck className="w-4 h-4" />
                  )}
                </div>
                <div>
                  <p className="text-xs font-medium text-[#27323A]">Profile Picture</p>
                  <p className="text-[11px] text-[#68747C]">
                    PNG, JPEG, WebP, or GIF up to 1.8 MB.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE2E0] bg-[#FFFFFF] hover:bg-[#E8F2F0] text-xs font-medium text-[#27323A] px-3 py-1.5 transition-colors cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5 text-[#167C72]" />
                  <span>Upload Photo</span>
                </button>
                {avatarPreview && (
                  <button
                    type="button"
                    onClick={() => setAvatarPreview(null)}
                    aria-label="Remove profile picture"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DDE2E0] bg-[#FFFFFF] hover:bg-[#FEF2F2] hover:text-[#B91C1C] text-xs font-medium text-[#68747C] px-2.5 py-1.5 transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="profile-full-name"
                  className="block text-xs font-medium text-[#27323A] mb-1"
                >
                  Full Name <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="profile-full-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-[#DDE2E0] px-3 py-2 text-sm text-[#27323A] focus:outline-none focus:border-[#167C72]"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="profile-role-title"
                  className="block text-xs font-medium text-[#27323A] mb-1"
                >
                  Role <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="profile-role-title"
                  type="text"
                  value={displayRole}
                  onChange={(e) => setDisplayRole(e.target.value)}
                  placeholder={user.role === 'admin' ? 'IT Administrator' : 'Employee'}
                  className="w-full rounded-lg border border-[#DDE2E0] px-3 py-2 text-sm text-[#27323A] focus:outline-none focus:border-[#167C72]"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="profile-employee-id"
                  className="block text-xs font-medium text-[#27323A] mb-1"
                >
                  Employee ID
                </label>
                <input
                  id="profile-employee-id"
                  type="text"
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  placeholder="EMP-2041"
                  className="w-full rounded-lg border border-[#DDE2E0] px-3 py-2 text-sm text-[#27323A] focus:outline-none focus:border-[#167C72]"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-work-email"
                  className="block text-xs font-medium text-[#27323A] mb-1"
                >
                  Work Email <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="profile-work-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-[#DDE2E0] px-3 py-2 text-sm text-[#27323A] focus:outline-none focus:border-[#167C72]"
                  required
                />
              </div>
            </div>

            {user.role === 'employee' && (
              <p className="text-[11px] text-[#68747C]">
                Editing your job title updates your profile display only. Portal access
                permissions remain scoped to your assigned Employee role.
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleCancelEdit}
                className="rounded-lg border border-[#DDE2E0] bg-[#FFFFFF] hover:bg-[#F4F5F3] text-xs font-medium text-[#27323A] px-4 py-2 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex items-center gap-2 rounded-lg bg-[#167C72] hover:bg-[#12665E] disabled:opacity-60 text-white text-xs font-medium px-4 py-2 transition-colors cursor-pointer"
              >
                {savingProfile && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save Profile</span>
              </button>
            </div>
          </form>
        ) : (
          <dl className="mt-6 pt-5 border-t border-[#DDE2E0] grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-xs text-[#68747C]">Full Name</dt>
              <dd className="font-medium text-[#27323A] mt-0.5">{user.fullName}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#68747C]">Work Email</dt>
              <dd className="font-medium text-[#27323A] mt-0.5">{user.email}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#68747C]">Role</dt>
              <dd className="font-medium text-[#27323A] mt-0.5">
                {user.displayRole || (user.role === 'admin' ? 'Administrator' : 'Employee')}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#68747C]">Employee ID</dt>
              <dd className="font-mono text-xs font-medium text-[#27323A] mt-1">
                {user.employeeId || 'Not assigned'}
              </dd>
            </div>
          </dl>
        )}
      </section>

      {/* Settings: Change Password + Logout */}
      <section className="rounded-xl border border-[#DDE2E0] bg-[#FFFFFF] p-6">
        <div className="flex items-center gap-2 mb-4">
          <KeyRound className="w-4 h-4 text-[#167C72]" />
          <h3 className="text-base font-semibold text-[#27323A]">Change Password</h3>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B]">
            {error}
          </div>
        )}
        {successMsg && (
          <div className="mb-4 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2.5 text-xs text-[#166534]">
            {successMsg}
          </div>
        )}

        <form onSubmit={handleChangePassword} className="space-y-4">
          <div>
            <label
              htmlFor="profile-current-pw"
              className="block text-xs font-medium text-[#27323A] mb-1"
            >
              Current Password
            </label>
            <input
              id="profile-current-pw"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-lg border border-[#DDE2E0] px-3 py-2 text-sm text-[#27323A] focus:outline-none focus:border-[#167C72]"
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="profile-new-pw"
                className="block text-xs font-medium text-[#27323A] mb-1"
              >
                New Password
              </label>
              <input
                id="profile-new-pw"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-lg border border-[#DDE2E0] px-3 py-2 text-sm text-[#27323A] focus:outline-none focus:border-[#167C72]"
                required
              />
            </div>
            <div>
              <label
                htmlFor="profile-confirm-pw"
                className="block text-xs font-medium text-[#27323A] mb-1"
              >
                Confirm New Password
              </label>
              <input
                id="profile-confirm-pw"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-lg border border-[#DDE2E0] px-3 py-2 text-sm text-[#27323A] focus:outline-none focus:border-[#167C72]"
                required
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-[#167C72] hover:bg-[#12665E] disabled:opacity-60 text-white text-sm font-medium px-4 py-2 transition-colors cursor-pointer"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Update Password</span>
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-[#DDE2E0] flex items-center justify-between">
          <p className="text-xs text-[#68747C]">
            Sign out of your current ResolveCore session.
          </p>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 rounded-lg border border-[#DDE2E0] bg-[#FFFFFF] hover:bg-[#FEF2F2] hover:border-[#FECACA] hover:text-[#B91C1C] text-[#27323A] text-sm font-medium px-4 py-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </div>
      </section>
    </div>
  );
}
