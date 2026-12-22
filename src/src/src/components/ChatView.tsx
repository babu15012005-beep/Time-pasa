import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  CheckCheck,
  ChevronLeft,
  Loader2,
  MessageCircle,
  MessageSquarePlus,
  Search,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  formatLastSeen,
  formatMessageDateLabel,
  formatMessageTime,
  formatRelativeTime,
  isUserOnline,
} from '../services/format';
import { Avatar } from './Avatar';

interface ChatViewProps {
  initialUserId?: string | null;
  onClearInitialUser: () => void;
  onOpenProfile: (userId: string) => void;
  onOpenPost?: (postId: string) => void;
}

type InboxTab = 'chats' | 'unread' | 'people';

export function ChatView({
  initialUserId,
  onClearInitialUser,
  onOpenProfile,
  onOpenPost,
}: ChatViewProps) {
  const {
    db,
    currentUser,
    getUserById,
    isBlocked,
    isFollowing,
    getOrCreateConversation,
    subscribeConversation,
    setActiveChatScreenOpen,
    sendMessage,
    deleteMessage,
    markConversationRead,
    markAllMessagesRead,
    unreadMessageCount,
    browserNotificationsEnabled,
    toggleBrowserNotifications,
  } = useApp();

  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [inboxTab, setInboxTab] = useState<InboxTab>('chats');
  const [filterText, setFilterText] = useState('');
  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [selectedMsgId, setSelectedMsgId] = useState<string | null>(null);
  const [confirmDeleteMsgId, setConfirmDeleteMsgId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const endRef = useRef<HTMLDivElement | null>(null);

  // Track chat screen mount so in-app message banners suppress when reading the same thread
  useEffect(() => {
    setActiveChatScreenOpen(true);
    return () => {
      setActiveChatScreenOpen(false);
    };
  }, [setActiveChatScreenOpen]);

  // Periodically refresh relative online/last-seen display
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    subscribeConversation(selectedConvId);
    setSelectedMsgId(null);
    setConfirmDeleteMsgId(null);
    setSendError(null);
    return () => subscribeConversation(null);
  }, [selectedConvId, subscribeConversation]);

  useEffect(() => {
    if (initialUserId && currentUser && initialUserId !== currentUser.id) {
      const conv = getOrCreateConversation(initialUserId);
      if (conv) {
        setSelectedConvId(conv.id);
        setInboxTab('chats');
        markConversationRead(conv.id);
      }
      onClearInitialUser();
    }
  }, [initialUserId, currentUser, getOrCreateConversation, markConversationRead, onClearInitialUser]);

  const allUsers = useMemo(() => {
    if (!currentUser) return [];
    return db.users
      .filter((u) => u.id !== currentUser.id && !isBlocked(u.id))
      .sort((a, b) => {
        const aOnline = isUserOnline(a, nowMs) ? 1 : 0;
        const bOnline = isUserOnline(b, nowMs) ? 1 : 0;
        if (aOnline !== bOnline) return bOnline - aOnline;
        return a.displayName.localeCompare(b.displayName);
      });
  }, [db.users, currentUser, isBlocked, nowMs]);

  const filteredUsers = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return allUsers;
    return allUsers.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q)
    );
  }, [allUsers, filterText]);

  const myConversations = useMemo(() => {
    if (!currentUser) return [];
    const q = filterText.trim().toLowerCase();
    return db.conversations
      .filter((c) => {
        if (!c.participantIds.includes(currentUser.id)) return false;
        const otherId = c.participantIds.find((id) => id !== currentUser.id);
        if (!otherId || isBlocked(otherId)) return false;
        if (!q) return true;
        const other = getUserById(otherId);
        return (
          other?.username.toLowerCase().includes(q) ||
          other?.displayName.toLowerCase().includes(q) ||
          (c.lastMessageText ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [db.conversations, currentUser, filterText, isBlocked, getUserById]);

  const visibleConversations = useMemo(() => {
    if (inboxTab === 'unread' && currentUser) {
      return myConversations.filter((c) => c.unreadBy?.includes(currentUser.id));
    }
    return myConversations;
  }, [myConversations, inboxTab, currentUser]);

  const activeConversation = useMemo(
    () => db.conversations.find((c) => c.id === selectedConvId) ?? null,
    [db.conversations, selectedConvId]
  );

  const otherUser = activeConversation
    ? getUserById(
        activeConversation.participantIds.find((id) => id !== currentUser?.id) ?? ''
      )
    : undefined;

  const activeConvUnread = Boolean(
    activeConversation && currentUser && activeConversation.unreadBy?.includes(currentUser.id)
  );

  useEffect(() => {
    if (activeConversation) {
      if (activeConvUnread) {
        markConversationRead(activeConversation.id);
      }
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeConversation?.id, activeConversation?.messages.length, activeConvUnread, markConversationRead]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversation || !draft.trim() || isSending) return;
    const text = draft;
    setIsSending(true);
    setSendError(null);
    const res = await sendMessage(activeConversation.id, text);
    setIsSending(false);
    if (res.ok) {
      setDraft('');
    } else {
      setSendError(res.error || 'Could not send message. Try again.');
    }
  };

  const startChatWith = (userId: string) => {
    const conv = getOrCreateConversation(userId);
    if (conv) {
      setSelectedConvId(conv.id);
      setInboxTab('chats');
      markConversationRead(conv.id);
    }
  };

  const handleDeleteConfirmed = async (msgId: string) => {
    if (!activeConversation) return;
    await deleteMessage(activeConversation.id, msgId);
    setConfirmDeleteMsgId(null);
    setSelectedMsgId(null);
  };

  const onlineCount = allUsers.filter((u) => isUserOnline(u, nowMs)).length;

  return (
    <div className="h-[100dvh] pb-[calc(60px+env(safe-area-inset-bottom,0px))] md:pb-0 flex md:grid md:grid-cols-[356px_minmax(0,1fr)] bg-[#080B12]">
      {/* Inbox & People Pane */}
      <div
        className={`w-full md:border-r md:border-white/[0.07] flex flex-col bg-[#080B12] ${
          activeConversation ? 'hidden md:flex' : 'flex animate-page-enter'
        }`}
      >
        <header className="px-4 pt-5 pt-safe pb-3.5 border-b border-white/[0.07] space-y-3 shrink-0 tp-glass">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-display font-bold text-xl text-white">Messages</h1>
                {unreadMessageCount > 0 && (
                  <span className="text-[11px] font-semibold text-[#3987FF] tabular-nums">
                    {unreadMessageCount} unread
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#6C7689] tabular-nums">
                {allUsers.length} {allUsers.length === 1 ? 'user' : 'users'}
                {onlineCount > 0 ? ` · ${onlineCount} online` : ''}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => void toggleBrowserNotifications()}
                aria-label={
                  browserNotificationsEnabled
                    ? 'Turn off desktop message notifications'
                    : 'Enable desktop message notifications'
                }
                title={
                  browserNotificationsEnabled
                    ? 'Message alerts on'
                    : 'Enable message alerts'
                }
                className={`min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center transition-colors ${
                  browserNotificationsEnabled
                    ? 'text-[#3987FF] bg-[#3987FF]/12'
                    : 'text-[#9BA5B7] hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                {browserNotificationsEnabled ? (
                  <Bell className="w-[18px] h-[18px]" />
                ) : (
                  <BellOff className="w-[18px] h-[18px]" />
                )}
              </button>
              {unreadMessageCount > 0 && (
                <button
                  type="button"
                  onClick={markAllMessagesRead}
                  aria-label="Mark all messages read"
                  title="Mark all read"
                  className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#3987FF] hover:bg-white/[0.06]"
                >
                  <CheckCheck className="w-5 h-5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setInboxTab((t) => (t === 'people' ? 'chats' : 'people'))}
                aria-label="Browse users to message"
                title="People"
                className={`min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center transition-colors ${
                  inboxTab === 'people'
                    ? 'text-[#3987FF] bg-[#3987FF]/12'
                    : 'text-white hover:bg-white/[0.06]'
                }`}
              >
                <MessageSquarePlus className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 h-10 px-3 rounded-xl bg-[#0E131D] border border-white/[0.08] focus-within:border-[#3987FF]">
            <Search className="w-4 h-4 text-[#6C7689] shrink-0" />
            <input
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder={inboxTab === 'people' ? 'Search users...' : 'Search chats or messages...'}
              className="w-full bg-transparent text-sm text-white placeholder:text-[#6C7689] focus:outline-none"
            />
          </div>

          {/* Filter tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#0E131D] border border-white/[0.06]">
            {(
              [
                { id: 'chats', label: 'Chats' },
                {
                  id: 'unread',
                  label: unreadMessageCount > 0 ? `Unread (${unreadMessageCount})` : 'Unread',
                },
                { id: 'people', label: `People (${allUsers.length})` },
              ] as { id: InboxTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setInboxTab(tab.id)}
                className={`min-h-[34px] px-2 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  inboxTab === tab.id
                    ? 'bg-[#3987FF] text-white'
                    : 'text-[#9BA5B7] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </header>

        {/* Horizontal Active & Users strip inside Chats tab */}
        {inboxTab === 'chats' && allUsers.length > 0 && (
          <div className="px-4 py-3 border-b border-white/[0.06] shrink-0">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-medium text-[#7C879B]">Active &amp; people</span>
              <button
                type="button"
                onClick={() => setInboxTab('people')}
                className="text-[11px] font-medium text-[#3987FF] hover:text-[#5398FF]"
              >
                See all
              </button>
            </div>
            <div className="flex items-start gap-3 overflow-x-auto scrollbar-none snap-x pb-1">
              {allUsers.slice(0, 12).map((u) => {
                const online = isUserOnline(u, nowMs);
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => startChatWith(u.id)}
                    className="flex flex-col items-center gap-1 w-14 shrink-0 group"
                  >
                    <Avatar user={u} size="md" showStatus isOnline={online} />
                    <span className="text-[11px] text-[#CBD5E1] group-hover:text-white truncate w-full text-center">
                      {u.displayName.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* List Content */}
        <div className="flex-1 overflow-y-auto">
          {inboxTab === 'people' ? (
            filteredUsers.length === 0 ? (
              <div className="px-6 py-12 text-center space-y-2">
                <Users className="w-7 h-7 text-[#6C7689] mx-auto" />
                <p className="text-sm text-[#9BA5B7]">No users found.</p>
                <p className="text-xs text-[#6C7689]">
                  Invite another account to sign up on TIME PASS to start chatting in real time.
                </p>
              </div>
            ) : (
              filteredUsers.map((u) => {
                const online = isUserOnline(u, nowMs);
                const statusLabel = formatLastSeen(u, nowMs);
                return (
                  <div
                    key={u.id}
                    className="flex items-center gap-3 px-4 py-3 border-b border-white/[0.04] hover:bg-white/[0.03] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenProfile(u.id)}
                      className="shrink-0"
                      aria-label={`View ${u.displayName}'s profile`}
                    >
                      <Avatar user={u} size="md" showStatus isOnline={online} />
                    </button>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{u.displayName}</p>
                      <p className="text-xs truncate flex items-center gap-1.5">
                        <span className="text-[#6C7689] truncate">@{u.username}</span>
                        <span className="text-[#3C4658]" aria-hidden="true">·</span>
                        <span className={online ? 'text-emerald-400 shrink-0' : 'text-[#6C7689] shrink-0'}>
                          {statusLabel}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => startChatWith(u.id)}
                      className="min-h-[38px] px-3.5 rounded-xl bg-[#3987FF] hover:bg-[#5398FF] text-xs font-semibold text-white flex items-center gap-1.5 shrink-0 transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      Message
                    </button>
                  </div>
                );
              })
            )
          ) : visibleConversations.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm text-[#9BA5B7]">
                {inboxTab === 'unread' ? 'All caught up — no unread messages.' : 'No conversations yet.'}
              </p>
              {inboxTab !== 'unread' && (
                <button
                  type="button"
                  onClick={() => setInboxTab('people')}
                  className="mt-3 px-4 min-h-[40px] rounded-xl bg-[#3987FF] hover:bg-[#5398FF] text-xs font-semibold text-white transition-colors"
                >
                  Browse people
                </button>
              )}
            </div>
          ) : (
            visibleConversations.map((conv) => {
              const peerId = conv.participantIds.find((id) => id !== currentUser?.id) ?? '';
              const peer = getUserById(peerId);
              if (!peer) return null;
              const online = isUserOnline(peer, nowMs);
              const lastMsg = conv.messages[conv.messages.length - 1];
              const lastSenderId = lastMsg?.senderId ?? conv.lastMessageSenderId;
              const rawPreview = lastMsg?.text || conv.lastMessageText || 'Say hello';
              const previewText =
                lastSenderId && lastSenderId === currentUser?.id && rawPreview !== 'Say hello'
                  ? `You: ${rawPreview}`
                  : rawPreview;
              const isUnread = Boolean(
                currentUser && conv.unreadBy?.includes(currentUser.id)
              );
              const isSelected = activeConversation?.id === conv.id;

              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => setSelectedConvId(conv.id)}
                  className={`w-full flex items-center gap-3 px-4 py-3.5 text-left border-b border-white/[0.04] transition-colors ${
                    isSelected
                      ? 'bg-[#3987FF]/12'
                      : isUnread
                        ? 'bg-[#3987FF]/[0.04] hover:bg-white/[0.05]'
                        : 'hover:bg-white/[0.04]'
                  }`}
                >
                  <Avatar user={peer} size="md" showStatus isOnline={online} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm truncate ${
                          isUnread ? 'font-bold text-white' : 'font-medium text-[#E4E9F2]'
                        }`}
                      >
                        {peer.displayName}
                      </span>
                      <span
                        className={`text-[11px] tabular-nums shrink-0 ${
                          isUnread ? 'text-[#3987FF] font-semibold' : 'text-[#6C7689]'
                        }`}
                      >
                        {formatRelativeTime(lastMsg?.createdAt ?? conv.updatedAt)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p
                        className={`text-xs truncate ${
                          isUnread ? 'text-[#F2F5FB] font-medium' : 'text-[#6C7689]'
                        }`}
                      >
                        {previewText}
                      </p>
                      {isUnread && (
                        <span
                          className="w-2.5 h-2.5 rounded-full bg-[#3987FF] shrink-0"
                          aria-label="Unread message"
                        />
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Active Thread Pane */}
      <div
        className={`flex-col flex-1 min-w-0 bg-[#080B12] ${
          activeConversation ? 'flex animate-page-enter' : 'hidden md:flex'
        }`}
      >
        {activeConversation && otherUser ? (
          <>
            {(() => {
              const peerOnline = isUserOnline(otherUser, nowMs);
              const peerStatus = formatLastSeen(otherUser, nowMs);
              return (
                <header className="h-[66px] px-3 md:px-5 pt-safe flex items-center justify-between gap-3 border-b border-white/[0.07] tp-glass shrink-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => setSelectedConvId(null)}
                      aria-label="Back to conversations"
                      className="md:hidden min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-white hover:bg-white/[0.06]"
                    >
                      <ChevronLeft className="w-6 h-6" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenProfile(otherUser.id)}
                      className="flex items-center gap-3 min-w-0 text-left"
                    >
                      <Avatar user={otherUser} size="sm" showStatus isOnline={peerOnline} />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">
                          {otherUser.displayName}
                        </p>
                        <p className="text-xs truncate flex items-center gap-1.5">
                          <span className={peerOnline ? 'text-emerald-400 font-medium' : 'text-[#6C7689]'}>
                            {peerStatus}
                          </span>
                          <span className="text-[#3C4658]" aria-hidden="true">·</span>
                          <span className="text-[#6C7689] truncate">@{otherUser.username}</span>
                        </p>
                      </div>
                    </button>
                  </div>
                </header>
              );
            })()}

            <div className="flex-1 overflow-y-auto px-4 md:px-6 py-5 space-y-2.5">
              {activeConversation.messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-12">
                  <Avatar
                    user={otherUser}
                    size="lg"
                    showStatus
                    isOnline={isUserOnline(otherUser, nowMs)}
                  />
                  <p className="text-sm font-semibold text-white mt-3">{otherUser.displayName}</p>
                  <p className="text-xs text-[#6C7689] mt-0.5">@{otherUser.username}</p>
                  <p className="text-xs text-[#9BA5B7] mt-2 max-w-xs">
                    Start a private conversation. Messages sync in real time with Cloud Firestore.
                  </p>
                </div>
              ) : (
                activeConversation.messages.map((msg, idx) => {
                  const isMine = msg.senderId === currentUser?.id;
                  const prevMsg = idx > 0 ? activeConversation.messages[idx - 1] : null;
                  const currentDateLabel = formatMessageDateLabel(msg.createdAt);
                  const prevDateLabel = prevMsg ? formatMessageDateLabel(prevMsg.createdAt) : '';
                  const showDateDivider = currentDateLabel !== prevDateLabel;
                  const isSelected = selectedMsgId === msg.id;
                  const isConfirming = confirmDeleteMsgId === msg.id;
                  const sharedPost = msg.sharedPostId
                    ? db.posts.find((p) => p.id === msg.sharedPostId)
                    : undefined;

                  return (
                    <div key={msg.id} className="space-y-2">
                      {showDateDivider && (
                        <div className="flex items-center justify-center py-2.5">
                          <span className="text-[11px] font-medium text-[#7C879B]">
                            {currentDateLabel}
                          </span>
                        </div>
                      )}

                      <div
                        className={`group flex items-end gap-2 ${
                          isMine ? 'justify-end' : 'justify-start'
                        }`}
                      >
                        {isMine && !isConfirming && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteMsgId(msg.id)}
                            aria-label="Delete message"
                            className={`p-2 rounded-full text-[#6C7689] hover:text-red-400 hover:bg-white/[0.05] transition-opacity ${
                              isSelected
                                ? 'opacity-100'
                                : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}

                        <div className="max-w-[78%] md:max-w-[62%] space-y-1">
                          {sharedPost && (
                            <button
                              type="button"
                              onClick={() => onOpenPost?.(sharedPost.id)}
                              className="block w-56 rounded-2xl overflow-hidden border border-white/[0.1] bg-[#0E131D] text-left hover:border-[#3987FF]/50 transition-colors"
                            >
                              {sharedPost.mediaKind === 'image' && (
                                <img
                                  src={sharedPost.posterUrl || sharedPost.mediaUrl}
                                  alt="Shared media"
                                  referrerPolicy="no-referrer"
                                  className="w-full h-32 object-cover"
                                />
                              )}
                              <p className="px-3 py-2 text-xs text-[#DDE3EE] line-clamp-2">
                                {sharedPost.caption || `Shared ${sharedPost.kind}`}
                              </p>
                            </button>
                          )}

                          {msg.text && (
                            <div
                              onClick={() => {
                                if (!isMine) return;
                                setSelectedMsgId((prev) => (prev === msg.id ? null : msg.id));
                                setConfirmDeleteMsgId(null);
                              }}
                              className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed break-words select-text transition-colors ${
                                isMine
                                  ? 'bg-gradient-to-br from-[#3987FF] to-[#2563EB] text-white rounded-br-sm cursor-pointer shadow-[0_4px_16px_rgba(57,135,255,0.2)]'
                                  : 'bg-[#121826] text-[#F2F5FB] rounded-bl-sm border border-white/[0.06]'
                              }`}
                            >
                              {msg.text}
                            </div>
                          )}

                          {isMine && isConfirming ? (
                            <div className="flex items-center justify-end gap-2 pt-0.5">
                              <span className="text-[11px] text-[#9BA5B7]">Delete message?</span>
                              <button
                                type="button"
                                onClick={() => void handleDeleteConfirmed(msg.id)}
                                className="text-[11px] font-semibold text-red-400 hover:text-red-300 min-h-[28px] px-2 rounded-lg bg-red-500/10"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteMsgId(null)}
                                className="text-[11px] text-[#9BA5B7] hover:text-white min-h-[28px] px-2"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div
                              className={`flex items-center gap-2 text-[10px] text-[#6C7689] tabular-nums ${
                                isMine ? 'justify-end' : 'justify-start'
                              }`}
                            >
                              <span>{formatMessageTime(msg.createdAt)}</span>
                              {isMine && isSelected && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteMsgId(msg.id)}
                                  className="text-red-400 hover:text-red-300 font-semibold"
                                >
                                  Delete
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={endRef} />
            </div>

            {sendError && (
              <p className="px-4 py-1.5 text-xs text-red-400 bg-red-500/10 border-t border-red-500/20">
                {sendError}
              </p>
            )}

            {(() => {
              const policy = otherUser.privacy.allowMessagesFrom;
              const messageBlockedReason = isBlocked(otherUser.id)
                ? `Unblock @${otherUser.username} to send a message.`
                : policy === 'nobody'
                  ? `@${otherUser.username} has turned off direct messages.`
                  : policy === 'followers' && !isFollowing(otherUser.id)
                    ? `Only followers can message @${otherUser.username}. Follow them to chat.`
                    : null;

              if (messageBlockedReason) {
                return (
                  <div className="px-4 py-3.5 border-t border-white/[0.08] bg-[#0B0F18] text-center text-xs text-[#9BA5B7] shrink-0">
                    {messageBlockedReason}
                  </div>
                );
              }

              return (
                <form
                  onSubmit={handleSend}
                  className="px-3 md:px-5 py-3 border-t border-white/[0.07] flex items-center gap-2.5 bg-[#080B12] shrink-0"
                >
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => {
                      setDraft(e.target.value);
                      if (sendError) setSendError(null);
                    }}
                    placeholder={`Message @${otherUser.username}...`}
                    maxLength={800}
                    className="flex-1 h-11 px-4 rounded-full bg-[#0E131D] border border-white/[0.08] text-sm text-white placeholder:text-[#6C7689] focus:border-[#3987FF] focus:outline-none transition-colors"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim() || isSending}
                    aria-label="Send message"
                    className="w-11 h-11 rounded-full bg-[#3987FF] hover:bg-[#5398FF] disabled:bg-white/[0.08] disabled:text-[#6C7689] flex items-center justify-center text-white active:scale-95 transition-all shrink-0"
                  >
                    {isSending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                  </button>
                </form>
              );
            })()}
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
            <span className="w-14 h-14 rounded-2xl bg-[#0E131D] border border-white/[0.08] flex items-center justify-center text-[#3987FF] mb-4">
              <MessageSquarePlus className="w-6 h-6" />
            </span>
            <h2 className="font-display font-semibold text-lg text-white">Your messages</h2>
            <p className="text-sm text-[#6C7689] mt-1 max-w-xs">
              Pick a conversation on the left or choose any TIME PASS user from the People list.
            </p>
            <button
              type="button"
              onClick={() => setInboxTab('people')}
              className="mt-5 px-5 min-h-[44px] rounded-xl bg-[#3987FF] hover:bg-[#5398FF] text-xs font-semibold text-white transition-colors"
            >
              Browse people
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
