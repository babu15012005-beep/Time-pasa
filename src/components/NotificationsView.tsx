import { useMemo, useState } from 'react';
import {
  AtSign,
  Bell,
  BellOff,
  BellRing,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  Heart,
  MessageCircle,
  Send,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatNotificationDateTime, isUserOnline } from '../services/format';
import { getFcmVapidKey } from '../services/pushNotifications';
import type { AppNotification, NotificationPreferences, NotificationType } from '../types';
import { Avatar } from './Avatar';

interface NotificationsViewProps {
  onBack: () => void;
  onSelectNotification: (notification: AppNotification) => void;
  onOpenProfile: (userId: string) => void;
}

type FilterKey = 'all' | 'unread' | NotificationType;

const FILTER_OPTIONS: { id: FilterKey; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'like', label: 'Likes' },
  { id: 'comment', label: 'Comments' },
  { id: 'follow', label: 'Follows' },
  { id: 'message', label: 'Messages' },
  { id: 'mention', label: 'Mentions' },
];

const PREF_ITEMS: { key: keyof Omit<NotificationPreferences, 'enabled'>; label: string; desc: string }[] = [
  { key: 'follows', label: 'New followers', desc: 'When someone starts following you' },
  { key: 'likes', label: 'Likes', desc: 'When someone likes your post or reel' },
  { key: 'comments', label: 'Comments', desc: 'When someone comments on your content' },
  { key: 'messages', label: 'Messages', desc: 'When you receive a new direct message' },
  { key: 'mentions', label: 'Mentions', desc: 'When someone tags you with @username' },
];

function NotificationIconBadge({ type }: { type: NotificationType }) {
  const Icon =
    type === 'like'
      ? Heart
      : type === 'comment'
        ? MessageCircle
        : type === 'follow'
          ? UserPlus
          : type === 'mention'
            ? AtSign
            : Send;

  const toneClass =
    type === 'like'
      ? 'bg-rose-500 text-white'
      : type === 'comment'
        ? 'bg-[#3987FF] text-white'
        : type === 'follow'
          ? 'bg-emerald-500 text-white'
          : type === 'mention'
            ? 'bg-indigo-500 text-white'
            : 'bg-sky-500 text-white';

  return (
    <span
      className={`absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full border-2 border-[#080B12] flex items-center justify-center ${toneClass}`}
      aria-hidden="true"
    >
      <Icon className="w-2.5 h-2.5" strokeWidth={2.5} fill={type === 'like' ? 'currentColor' : 'none'} />
    </span>
  );
}

function getActionHeadline(type: NotificationType): string {
  switch (type) {
    case 'like':
      return 'liked your post';
    case 'comment':
      return 'commented on your post';
    case 'follow':
      return 'started following you';
    case 'message':
      return 'sent you a message';
    case 'mention':
      return 'mentioned you';
  }
}

export function NotificationsView({
  onBack,
  onSelectNotification,
  onOpenProfile,
}: NotificationsViewProps) {
  const {
    notifications,
    unreadNotificationCount,
    getUserById,
    isBlocked,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
    clearAllNotifications,
    browserNotificationsEnabled,
    notificationPrefs,
    updateNotificationPrefs,
    pushPermission,
    pushStatusMessage,
    enablePushNotifications,
    disablePushNotifications,
    sendTestNotification,
  } = useApp();

  const [filter, setFilter] = useState<FilterKey>('all');
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);

  const hasVapidKey = Boolean(getFcmVapidKey());

  const visibleNotifications = useMemo(() => {
    return notifications.filter((n) => {
      if (isBlocked(n.actorId)) return false;
      if (filter === 'all') return true;
      if (filter === 'unread') return !n.read;
      return n.type === filter;
    });
  }, [notifications, filter, isBlocked]);

  const totalVisible = notifications.filter((n) => !isBlocked(n.actorId)).length;

  const isPushActive = browserNotificationsEnabled && pushPermission === 'granted' && notificationPrefs.enabled;

  const handleTogglePush = async () => {
    setPushBusy(true);
    try {
      if (isPushActive) {
        await disablePushNotifications();
      } else {
        await enablePushNotifications();
      }
    } finally {
      setPushBusy(false);
    }
  };

  return (
    <div className="w-full max-w-2xl mx-auto px-4 md:px-6 pt-4 md:pt-8 pb-24 md:pb-12">
      {/* Header */}
      <header className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Home"
            className="md:hidden min-w-[42px] min-h-[42px] -ml-2 rounded-full flex items-center justify-center text-white hover:bg-white/[0.06]"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="font-display font-bold text-2xl text-white tracking-tight">
                Notifications
              </h1>
              {unreadNotificationCount > 0 && (
                <span className="text-xs font-semibold text-[#3987FF] tabular-nums">
                  {unreadNotificationCount} unread
                </span>
              )}
            </div>
            <p className="text-xs text-[#6C7689] mt-0.5">
              Real-time likes, comments, follows, messages, and mentions.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {unreadNotificationCount > 0 && (
            <button
              type="button"
              onClick={markAllNotificationsRead}
              title="Mark all as read"
              className="min-h-[40px] px-3 rounded-xl bg-[#3987FF]/12 hover:bg-[#3987FF]/20 border border-[#3987FF]/30 text-xs font-semibold text-[#3987FF] flex items-center gap-1.5 transition-colors"
            >
              <CheckCheck className="w-4 h-4" />
              <span className="hidden sm:inline">Mark all read</span>
            </button>
          )}
          {totalVisible > 0 &&
            (confirmClearAll ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    clearAllNotifications();
                    setConfirmClearAll(false);
                  }}
                  className="min-h-[40px] px-3 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-xs font-semibold text-red-300 transition-colors"
                >
                  Confirm clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="min-h-[40px] px-2.5 rounded-xl bg-white/[0.06] text-xs text-[#9BA5B7] hover:text-white transition-colors"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                aria-label="Clear all notifications"
                title="Clear all"
                className="min-h-[40px] px-3 rounded-xl bg-[#0E131D] hover:bg-red-500/15 border border-white/[0.08] text-xs font-medium text-[#9BA5B7] hover:text-red-400 flex items-center gap-1.5 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span className="hidden sm:inline">Clear all</span>
              </button>
            ))}
        </div>
      </header>

      {/* Push Notifications & Preferences Card */}
      <section className="mb-4 rounded-2xl bg-[#0E131D] border border-white/[0.08] overflow-hidden">
        <div className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isPushActive
                  ? 'bg-[#3987FF]/15 text-[#3987FF]'
                  : pushPermission === 'denied'
                    ? 'bg-amber-500/15 text-amber-400'
                    : 'bg-white/[0.06] text-[#9BA5B7]'
              }`}
            >
              {isPushActive ? (
                <BellRing className="w-5 h-5" />
              ) : (
                <BellOff className="w-5 h-5" />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-semibold text-white">Push notifications</h2>
                <span
                  className={`text-[11px] font-medium ${
                    isPushActive
                      ? 'text-emerald-400'
                      : pushPermission === 'denied'
                        ? 'text-amber-400'
                        : 'text-[#6C7689]'
                  }`}
                >
                  {isPushActive
                    ? 'Active'
                    : pushPermission === 'denied'
                      ? 'Blocked in browser'
                      : pushPermission === 'unsupported'
                        ? 'Unavailable'
                        : 'Off'}
                </span>
              </div>
              <p className="text-xs text-[#9BA5B7] mt-0.5 leading-relaxed">
                {pushPermission === 'denied'
                  ? 'Allow notifications in your browser or Android site settings, then try again.'
                  : pushPermission === 'unsupported'
                    ? 'This browser does not support Web Push notifications.'
                    : isPushActive
                      ? 'Alerts are enabled for this device with Android support.'
                      : 'Get instant alerts for followers, likes, comments, messages, and @mentions.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
            {pushPermission !== 'unsupported' && pushPermission !== 'denied' && (
              <button
                type="button"
                disabled={pushBusy}
                onClick={() => void handleTogglePush()}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-colors disabled:opacity-60 ${
                  isPushActive
                    ? 'bg-white/[0.06] hover:bg-white/[0.1] text-[#CBD5E1]'
                    : 'bg-[#3987FF] hover:bg-[#5398FF] text-white'
                }`}
              >
                {pushBusy ? 'Updating...' : isPushActive ? 'Turn off' : 'Enable push'}
              </button>
            )}
            {isPushActive && (
              <button
                type="button"
                onClick={() => void sendTestNotification()}
                className="min-h-[40px] px-3 rounded-xl bg-[#3987FF]/12 hover:bg-[#3987FF]/20 border border-[#3987FF]/30 text-xs font-semibold text-[#3987FF] transition-colors"
              >
                Test alert
              </button>
            )}
            <button
              type="button"
              onClick={() => setPrefsOpen((prev) => !prev)}
              aria-expanded={prefsOpen}
              className="min-h-[40px] px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.09] text-xs font-medium text-[#CBD5E1] flex items-center gap-1.5 transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Preferences</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${prefsOpen ? 'rotate-180' : ''}`}
              />
            </button>
          </div>
        </div>

        {(pushStatusMessage || !hasVapidKey) && (
          <div className="px-4 py-2.5 border-t border-white/[0.06] bg-[#0B101A] flex items-start gap-2 text-[11px] text-[#9BA5B7] leading-relaxed">
            <Smartphone className="w-3.5 h-3.5 text-[#3987FF] shrink-0 mt-0.5" />
            <p>
              {pushStatusMessage
                ? pushStatusMessage
                : 'FCM background push requires VITE_FIREBASE_VAPID_KEY (Firebase Console → Cloud Messaging → Web Push certificates) and a server-side sender for closed-app delivery. Active-tab and Android service worker alerts work now.'}
            </p>
          </div>
        )}

        {prefsOpen && (
          <div className="px-4 py-3 border-t border-white/[0.08] bg-[#0A0F18] space-y-2.5">
            <div className="flex items-center justify-between gap-3 pb-2 border-b border-white/[0.06]">
              <div>
                <p className="text-xs font-semibold text-white">Master alerts</p>
                <p className="text-[11px] text-[#6C7689]">Pause or resume all notification categories</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={notificationPrefs.enabled}
                onClick={() => void updateNotificationPrefs({ enabled: !notificationPrefs.enabled })}
                className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                  notificationPrefs.enabled ? 'bg-[#3987FF]' : 'bg-white/[0.14]'
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                    notificationPrefs.enabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {PREF_ITEMS.map((pref) => {
              const checked = notificationPrefs[pref.key];
              const disabled = !notificationPrefs.enabled;
              return (
                <div
                  key={pref.key}
                  className={`flex items-center justify-between gap-3 py-1 ${disabled ? 'opacity-45' : ''}`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#E4E9F2]">{pref.label}</p>
                    <p className="text-[11px] text-[#6C7689]">{pref.desc}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    disabled={disabled}
                    aria-checked={checked}
                    aria-label={pref.label}
                    onClick={() => void updateNotificationPrefs({ [pref.key]: !checked })}
                    className={`relative w-11 h-6 rounded-full transition-colors shrink-0 disabled:cursor-not-allowed ${
                      checked && !disabled ? 'bg-[#3987FF]' : 'bg-white/[0.14]'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                        checked ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Filter Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-3 mb-3 border-b border-white/[0.08]">
        {FILTER_OPTIONS.map((opt) => {
          const active = filter === opt.id;
          const label =
            opt.id === 'unread' && unreadNotificationCount > 0
              ? `Unread (${unreadNotificationCount})`
              : opt.label;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilter(opt.id)}
              className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-[#3987FF] text-white'
                  : 'bg-[#0E131D] border border-white/[0.06] text-[#9BA5B7] hover:text-white'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Notification List */}
      {visibleNotifications.length === 0 ? (
        <div className="py-20 text-center space-y-3">
          <span className="w-14 h-14 rounded-2xl bg-[#0E131D] border border-white/[0.08] flex items-center justify-center text-[#3987FF] mx-auto">
            <Bell className="w-6 h-6" />
          </span>
          <h2 className="font-display font-semibold text-base text-white">
            {filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
          </h2>
          <p className="text-xs text-[#6C7689] max-w-xs mx-auto leading-relaxed">
            {filter === 'all'
              ? 'When someone likes your post, comments, follows you, sends a message, or mentions you, it appears here in real time.'
              : 'Try switching filters to view other activity.'}
          </p>
        </div>
      ) : (
        <div className="space-y-1.5">
          {visibleNotifications.map((item) => {
            const actor = getUserById(item.actorId);
            const actorName = actor?.displayName ?? 'TIME PASS user';
            const actorHandle = actor ? `@${actor.username}` : 'Someone';
            const isUnread = !item.read;

            return (
              <div
                key={item.id}
                className={`group flex items-start gap-3 p-3.5 rounded-2xl border transition-colors ${
                  isUnread
                    ? 'bg-[#3987FF]/[0.07] border-[#3987FF]/25 hover:bg-[#3987FF]/[0.1]'
                    : 'bg-[#0E131D] border-white/[0.06] hover:bg-[#121926]'
                }`}
              >
                {/* Avatar + Type badge */}
                <button
                  type="button"
                  onClick={() => onOpenProfile(item.actorId)}
                  aria-label={`Open ${actorName}'s profile`}
                  className="relative shrink-0 mt-0.5"
                >
                  <Avatar user={actor} size="md" showStatus={false} isOnline={isUserOnline(actor)} />
                  <NotificationIconBadge type={item.type} />
                </button>

                {/* Body (click to open target & mark read) */}
                <button
                  type="button"
                  onClick={() => {
                    if (isUnread) markNotificationRead(item.id);
                    onSelectNotification(item);
                  }}
                  className="flex-1 min-w-0 text-left space-y-1"
                >
                  <p className="text-sm text-[#E4E9F2] leading-snug">
                    <span className={isUnread ? 'font-bold text-white' : 'font-semibold text-white'}>
                      {actorHandle}
                    </span>{' '}
                    <span className="text-[#CBD5E1]">{getActionHeadline(item.type)}</span>
                  </p>

                  {item.text && item.type !== 'follow' && (
                    <p className="text-xs text-[#9BA5B7] line-clamp-2 break-words">
                      {item.type === 'comment' || item.type === 'message' || item.type === 'mention'
                        ? `"${item.text}"`
                        : item.text}
                    </p>
                  )}

                  <p className="text-[11px] text-[#6C7689] tabular-nums pt-0.5">
                    {formatNotificationDateTime(item.createdAt)}
                  </p>
                </button>

                {/* Controls */}
                <div className="flex items-center gap-1 shrink-0 pt-0.5">
                  {isUnread && (
                    <>
                      <span
                        className="w-2 h-2 rounded-full bg-[#3987FF] mr-1 shrink-0"
                        aria-label="Unread notification"
                      />
                      <button
                        type="button"
                        onClick={() => markNotificationRead(item.id)}
                        aria-label="Mark notification as read"
                        title="Mark read"
                        className="min-w-[34px] min-h-[34px] rounded-xl flex items-center justify-center text-[#9BA5B7] hover:text-[#3987FF] hover:bg-white/[0.06] transition-colors"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => deleteNotification(item.id)}
                    aria-label="Delete notification"
                    title="Remove"
                    className="min-w-[34px] min-h-[34px] rounded-xl flex items-center justify-center text-[#6C7689] hover:text-red-400 hover:bg-white/[0.06] transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
