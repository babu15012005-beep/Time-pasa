import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  RotateCcw,
  Shield,
  ShieldCheck,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BACKEND_CAPABILITIES, BACKEND_MODE_SUMMARY } from '../services/backendStatus';
import { formatRelativeTime } from '../services/format';
import type { FollowPolicy, MessageAudience } from '../types';
import { Avatar } from './Avatar';

interface SettingsModalProps {
  onClose: () => void;
  onOpenAuth: () => void;
}

export function SettingsModal({ onClose, onOpenAuth }: SettingsModalProps) {
  const {
    db,
    currentUser,
    firebaseUser,
    getUserById,
    incomingFollowRequests,
    acceptFollowRequest,
    declineFollowRequest,
    updatePrivacy,
    unblockUser,
    resetPassword,
    resendVerificationEmail,
    refreshAuthUser,
    logout,
    deactivateAccount,
    clearLocalCache,
  } = useApp();

  const [activeTab, setActiveTab] = useState<'privacy' | 'safety' | 'security'>('privacy');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetMessage, setResetMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [deactivateBusy, setDeactivateBusy] = useState(false);
  const [deactivateError, setDeactivateError] = useState<string | null>(null);

  if (!currentUser) return null;

  const blockedUsers = currentUser.blockedUserIds
    .map((id) => getUserById(id))
    .filter((u): u is NonNullable<typeof u> => Boolean(u));

  const myReports = db.reports.filter((r) => r.reporterId === currentUser.id);
  const accountEmail = firebaseUser?.email || currentUser.email || '';

  const handleSendPasswordReset = async () => {
    if (!accountEmail || resetBusy) return;
    setResetBusy(true);
    setResetMessage(null);
    const res = await resetPassword(accountEmail);
    setResetBusy(false);
    setResetMessage({
      ok: res.ok,
      text: res.ok
        ? `Password reset link sent to ${accountEmail}.`
        : res.error || 'Could not send password reset email.',
    });
  };

  const handleConfirmDeactivate = async () => {
    if (deactivateBusy) return;
    setDeactivateBusy(true);
    setDeactivateError(null);
    const res = await deactivateAccount();
    setDeactivateBusy(false);
    if (res.ok) {
      onClose();
    } else {
      setDeactivateError(res.error || 'Could not deactivate account.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end md:items-center justify-center animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Privacy and security settings"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-xl max-h-[88vh] bg-[#0E131D] border border-white/[0.1] rounded-t-3xl md:rounded-2xl flex flex-col overflow-hidden animate-sheet-up"
      >
        <div className="md:hidden w-10 h-1 bg-white/20 rounded-full mx-auto mt-3" />

        <header className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-[#3987FF]" />
            <h2 className="font-display font-semibold text-lg text-white">
              Privacy &amp; Security
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[#9BA5B7] hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-white/[0.08]">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#141B29]">
            {(
              [
                { id: 'privacy', label: 'Privacy', badge: 0 },
                { id: 'safety', label: 'Safety', badge: incomingFollowRequests.length },
                { id: 'security', label: 'Security', badge: 0 },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`h-9 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors flex items-center justify-center gap-1.5 ${
                  activeTab === t.id
                    ? 'bg-[#3987FF] text-white'
                    : 'text-[#9BA5B7] hover:text-white'
                }`}
              >
                <span>{t.label}</span>
                {t.badge > 0 && (
                  <span
                    className={`min-w-[16px] h-[16px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center tabular-nums ${
                      activeTab === t.id
                        ? 'bg-white text-[#3987FF]'
                        : 'bg-[#3987FF] text-white'
                    }`}
                  >
                    {t.badge}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {activeTab === 'privacy' && (
            <>
              <ToggleRow
                title="Private account"
                description="Hide your profile from public discovery and require approval before users can follow you or see your posts."
                checked={currentUser.privacy.isPrivateAccount}
                onChange={(val) =>
                  updatePrivacy({
                    isPrivateAccount: val,
                    ...(val ? { whoCanFollow: 'approval' } : {}),
                  })
                }
              />

              <div className="pt-2 border-t border-white/[0.08]">
                <label className="block text-sm font-medium text-white mb-1">
                  Who can follow you
                </label>
                <p className="text-xs text-[#6C7689] mb-2.5">
                  {currentUser.privacy.isPrivateAccount
                    ? 'Private accounts always require follow approval.'
                    : 'Choose whether anyone can follow immediately or send a request first.'}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'everyone', label: 'Everyone' },
                      { id: 'approval', label: 'Approve requests' },
                    ] as { id: FollowPolicy; label: string }[]
                  ).map((opt) => {
                    const disabled =
                      currentUser.privacy.isPrivateAccount && opt.id === 'everyone';
                    const active =
                      (currentUser.privacy.isPrivateAccount ? 'approval' : currentUser.privacy.whoCanFollow) ===
                      opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => updatePrivacy({ whoCanFollow: opt.id })}
                        className={`h-10 rounded-xl border text-xs font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                          active
                            ? 'border-[#3987FF] bg-[#3987FF]/12 text-[#3987FF]'
                            : 'border-white/[0.08] text-[#9BA5B7] hover:bg-white/[0.04]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-white/[0.08]">
                <label className="block text-sm font-medium text-white mb-1">
                  Who can message you
                </label>
                <p className="text-xs text-[#6C7689] mb-2.5">
                  Enforced in real time across Messages and synced securely in Cloud Firestore.
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'everyone', label: 'Everyone' },
                      { id: 'followers', label: 'Followers' },
                      { id: 'nobody', label: 'No one' },
                    ] as { id: MessageAudience; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updatePrivacy({ allowMessagesFrom: opt.id })}
                      className={`h-10 rounded-xl border text-xs font-semibold transition-colors ${
                        currentUser.privacy.allowMessagesFrom === opt.id
                          ? 'border-[#3987FF] bg-[#3987FF]/12 text-[#3987FF]'
                          : 'border-white/[0.08] text-[#9BA5B7] hover:bg-white/[0.04]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-white/[0.08] space-y-5">
                <ToggleRow
                  title="Allow comments on my posts"
                  description="When turned off, other users cannot comment on any of your posts or reels. You can also toggle comments per post."
                  checked={currentUser.privacy.allowComments}
                  onChange={(val) => updatePrivacy({ allowComments: val })}
                />
                <ToggleRow
                  title="Show activity status"
                  description="Show your live online/last-seen status to other users in Messages and on your profile."
                  checked={currentUser.privacy.showActivityStatus}
                  onChange={(val) => updatePrivacy({ showActivityStatus: val })}
                />
                <ToggleRow
                  title="Hide like counts"
                  description="Hide total like numbers across your feed view."
                  checked={currentUser.privacy.hideLikeCounts}
                  onChange={(val) => updatePrivacy({ hideLikeCounts: val })}
                />
              </div>
            </>
          )}

          {activeTab === 'safety' && (
            <div className="space-y-6">
              {/* Pending Follow Requests */}
              <div>
                <h3 className="text-sm font-semibold text-white mb-1">
                  Follow requests{' '}
                  <span className="text-[#6C7689] font-normal tabular-nums">
                    · {incomingFollowRequests.length}
                  </span>
                </h3>
                <p className="text-xs text-[#6C7689] mb-3">
                  Approve or decline people who want to follow your account.
                </p>
                {incomingFollowRequests.length === 0 ? (
                  <p className="text-xs text-[#9BA5B7] py-4 px-3 rounded-xl bg-[#141B29]">
                    No pending follow requests.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {incomingFollowRequests.map((req) => {
                      const requester = getUserById(req.fromId);
                      return (
                        <div
                          key={req.id}
                          className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-[#141B29]"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Avatar user={requester} size="sm" />
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-white truncate">
                                {requester?.displayName ?? 'TIME PASS user'}
                              </p>
                              <p className="text-xs text-[#6C7689] truncate">
                                @{requester?.username ?? req.fromId.slice(0, 8)} ·{' '}
                                {formatRelativeTime(req.createdAt)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => void acceptFollowRequest(req.fromId)}
                              className="px-3 py-1.5 rounded-lg bg-[#3987FF] hover:bg-[#5398FF] text-xs font-semibold text-white flex items-center gap-1"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Accept
                            </button>
                            <button
                              type="button"
                              onClick={() => void declineFollowRequest(req.fromId)}
                              className="px-2.5 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-[#CBD5E1]"
                            >
                              Decline
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Blocked Users */}
              <div className="pt-4 border-t border-white/[0.08]">
                <h3 className="text-sm font-semibold text-white mb-1">
                  Blocked users{' '}
                  <span className="text-[#6C7689] font-normal tabular-nums">
                    · {blockedUsers.length}
                  </span>
                </h3>
                <p className="text-xs text-[#6C7689] mb-3">
                  Posts, reels, stories, comments, and chats from blocked users are hidden across all your devices.
                </p>
                {blockedUsers.length === 0 ? (
                  <p className="text-xs text-[#9BA5B7] py-4 px-3 rounded-xl bg-[#141B29]">
                    No blocked accounts.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {blockedUsers.map((u) => (
                      <div
                        key={u.id}
                        className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-[#141B29]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar user={u} size="sm" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-white truncate">
                              {u.displayName}
                            </p>
                            <p className="text-xs text-[#6C7689] truncate">@{u.username}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => unblockUser(u.id)}
                          className="px-3.5 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-white shrink-0"
                        >
                          Unblock
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Submitted Reports */}
              <div className="pt-4 border-t border-white/[0.08]">
                <h3 className="text-sm font-semibold text-white mb-1">
                  Submitted reports{' '}
                  <span className="text-[#6C7689] font-normal tabular-nums">
                    · {myReports.length}
                  </span>
                </h3>
                <p className="text-xs text-[#6C7689] mb-3">
                  Saved in Cloud Firestore under /reports (readable only by you).
                </p>
                {myReports.length === 0 ? (
                  <p className="text-xs text-[#9BA5B7] py-4 px-3 rounded-xl bg-[#141B29]">
                    You have not submitted any reports.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {myReports.map((rep) => {
                      const target = getUserById(rep.targetUserId);
                      return (
                        <div
                          key={rep.id}
                          className="px-3.5 py-3 rounded-xl bg-[#141B29] space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-white">
                              {rep.reason}
                            </span>
                            <span className="text-[11px] text-[#6C7689] tabular-nums">
                              {formatRelativeTime(rep.createdAt)}
                            </span>
                          </div>
                          <p className="text-xs text-[#9BA5B7]">
                            {rep.targetType} by @{target?.username ?? 'unknown'}
                            {rep.details ? ` · ${rep.details}` : ''}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'security' && (
            <div className="space-y-5">
              {/* Personal Info Protection */}
              <div className="p-4 rounded-xl bg-[#141B29] border border-white/[0.08] space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Lock className="w-4 h-4 text-[#3987FF]" />
                  Personal Information Protection
                </div>
                <p className="text-xs text-[#9BA5B7] leading-relaxed">
                  Your email address and private preferences are isolated in an owner-only Firestore subcollection and are never exposed on your public profile.
                </p>
                {accountEmail && (
                  <div className="pt-2 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[#DDE3EE] truncate">
                      {accountEmail}
                      <span
                        className={
                          firebaseUser?.emailVerified
                            ? 'text-[#3987FF] ml-1.5'
                            : 'text-[#9BA5B7] ml-1.5'
                        }
                      >
                        · {firebaseUser?.emailVerified ? 'Verified' : 'Unverified'}
                      </span>
                    </span>
                    {!firebaseUser?.emailVerified && firebaseUser && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void resendVerificationEmail()}
                          className="text-[#3987FF] hover:text-[#5398FF] font-semibold"
                        >
                          Verify email
                        </button>
                        <button
                          type="button"
                          onClick={() => void refreshAuthUser()}
                          className="text-[#9BA5B7] hover:text-white font-medium"
                        >
                          Refresh
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Secure Password Reset */}
              <div className="p-4 rounded-xl bg-[#141B29] border border-white/[0.08] space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <KeyRound className="w-4 h-4 text-[#3987FF]" />
                  Password Reset
                </div>
                <p className="text-xs text-[#9BA5B7] leading-relaxed">
                  Send a secure Firebase Authentication password reset link directly to your account email.
                </p>
                <button
                  type="button"
                  disabled={!accountEmail || resetBusy}
                  onClick={() => void handleSendPasswordReset()}
                  className="min-h-[40px] px-4 rounded-xl bg-[#3987FF] hover:bg-[#5398FF] disabled:opacity-50 text-xs font-semibold text-white inline-flex items-center gap-2 transition-colors"
                >
                  {resetBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <KeyRound className="w-3.5 h-3.5" />
                  )}
                  Send password reset link
                </button>
                {resetMessage && (
                  <p
                    className={`text-xs ${
                      resetMessage.ok ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {resetMessage.text}
                  </p>
                )}
              </div>

              {/* Database Security Summary */}
              <div className="p-4 rounded-xl bg-[#141B29] border border-white/[0.08] space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <ShieldCheck className="w-4 h-4 text-[#3987FF]" />
                  Firebase Security Rules Active
                </div>
                <p className="text-xs text-[#9BA5B7] leading-relaxed">
                  {BACKEND_MODE_SUMMARY} Users can only edit or delete their own posts, reels, stories, comments, messages, and private records.
                </p>
                <div className="pt-2 space-y-1.5">
                  {BACKEND_CAPABILITIES.filter((c) => c.mode === 'firebase-live')
                    .slice(0, 4)
                    .map((cap) => (
                      <div key={cap.id} className="flex items-center gap-2 text-xs text-[#CBD5E1]">
                        <Check className="w-3.5 h-3.5 text-[#3987FF] shrink-0" />
                        <span>{cap.label}</span>
                      </div>
                    ))}
                </div>
              </div>

              {/* Account Deactivation */}
              <div className="p-4 rounded-xl bg-red-500/[0.06] border border-red-500/20 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-red-400">
                  <UserX className="w-4 h-4" />
                  Deactivate Account
                </div>
                <p className="text-xs text-[#9BA5B7] leading-relaxed">
                  Temporarily hide your profile, posts, reels, and stories from everyone else on TIME PASS. You can reactivate anytime simply by signing back in.
                </p>
                {confirmDeactivate ? (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-start gap-2 text-xs text-red-300 bg-red-500/10 rounded-lg p-2.5">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        Are you sure? You will be signed out immediately until you choose to reactivate your account.
                      </span>
                    </div>
                    {deactivateError && (
                      <p className="text-xs text-red-400">{deactivateError}</p>
                    )}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={deactivateBusy}
                        onClick={() => {
                          setConfirmDeactivate(false);
                          setDeactivateError(null);
                        }}
                        className="flex-1 min-h-[40px] rounded-xl bg-white/[0.08] text-xs font-semibold text-white disabled:opacity-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={deactivateBusy}
                        onClick={() => void handleConfirmDeactivate()}
                        className="flex-1 min-h-[40px] rounded-xl bg-red-500 hover:bg-red-400 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        {deactivateBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        Confirm deactivate
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeactivate(true)}
                    className="min-h-[40px] px-4 rounded-xl border border-red-500/40 text-red-400 hover:bg-red-500/10 text-xs font-semibold transition-colors"
                  >
                    Deactivate my account
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <footer className="p-4 border-t border-white/[0.08] flex flex-wrap gap-2 pb-safe bg-[#0B0F18]">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAuth();
            }}
            className="flex-1 min-w-[120px] h-10 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-xs font-semibold text-white flex items-center justify-center gap-1.5"
          >
            <UserCheck className="w-4 h-4" /> Switch account
          </button>
          <button
            type="button"
            onClick={() => {
              void clearLocalCache();
              onClose();
            }}
            className="flex-1 min-w-[120px] h-10 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-xs font-semibold text-[#9BA5B7] hover:text-white flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Clear cache
          </button>
          <button
            type="button"
            onClick={() => {
              void logout();
              onClose();
            }}
            className="flex-1 min-w-[110px] h-10 rounded-xl bg-red-500/12 hover:bg-red-500/20 text-xs font-semibold text-red-400 flex items-center justify-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign out
          </button>
        </footer>
      </div>
    </div>
  );
}

function ToggleRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="text-sm font-medium text-white">{title}</p>
        <p className="text-xs text-[#6C7689] mt-0.5 leading-relaxed">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative w-11 h-6 rounded-full shrink-0 transition-colors mt-0.5 ${
          checked ? 'bg-[#3987FF]' : 'bg-white/15'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform duration-150 ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}
