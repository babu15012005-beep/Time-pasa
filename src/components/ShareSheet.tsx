import { useState } from 'react';
import { Check, Copy, Send, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { PostItem } from '../types';
import { Avatar } from './Avatar';

interface ShareSheetProps {
  post: PostItem;
  onClose: () => void;
}

export function ShareSheet({ post, onClose }: ShareSheetProps) {
  const {
    db,
    currentUser,
    isBlocked,
    getOrCreateConversation,
    sendMessage,
    incrementShare,
    showToast,
  } = useApp();
  const [copied, setCopied] = useState(false);
  const [sentIds, setSentIds] = useState<string[]>([]);

  const recipients = db.users.filter(
    (u) => u.id !== currentUser?.id && !isBlocked(u.id)
  );

  const handleCopyLink = async () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}#${post.kind}/${post.id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      incrementShare(post.id);
      showToast('Link copied to clipboard', 'success');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast('Copy unavailable in this browser context', 'info');
    }
  };

  const handleSendToUser = (userId: string, username: string) => {
    const conv = getOrCreateConversation(userId);
    if (!conv) return;
    sendMessage(conv.id, `Shared a ${post.kind}`, post.id);
    incrementShare(post.id);
    setSentIds((prev) => [...prev, userId]);
    showToast(`Sent to @${username}`, 'success');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end md:items-center justify-center animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Share"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-md bg-[#0E131D] border border-white/[0.1] rounded-t-3xl md:rounded-2xl overflow-hidden animate-sheet-up"
      >
        <div className="md:hidden w-10 h-1 bg-white/20 rounded-full mx-auto mt-3" />
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.08]">
          <h2 className="font-display font-semibold text-base text-white">Share</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share sheet"
            className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[#9BA5B7] hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-2 max-h-[55vh] overflow-y-auto">
          <p className="text-xs text-[#6C7689] px-1 mb-2">Send via TIME PASS Chat</p>
          {recipients.map((user) => {
            const wasSent = sentIds.includes(user.id);
            return (
              <div
                key={user.id}
                className="flex items-center justify-between gap-3 px-2 py-2 rounded-xl hover:bg-white/[0.04]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar user={user} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">
                      {user.displayName}
                    </p>
                    <p className="text-xs text-[#6C7689] truncate">@{user.username}</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={wasSent}
                  onClick={() => handleSendToUser(user.id, user.username)}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 ${
                    wasSent
                      ? 'bg-white/[0.08] text-[#9BA5B7]'
                      : 'bg-[#3987FF] text-white hover:bg-[#5398FF]'
                  }`}
                >
                  {wasSent ? <Check className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5" />}
                  {wasSent ? 'Sent' : 'Send'}
                </button>
              </div>
            );
          })}
        </div>

        <div className="p-4 border-t border-white/[0.08] pb-safe">
          <button
            type="button"
            onClick={handleCopyLink}
            className="w-full h-11 rounded-xl bg-[#141B29] hover:bg-[#1A2233] border border-white/[0.08] text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors"
          >
            {copied ? <Check className="w-4 h-4 text-[#3987FF]" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Link copied' : 'Copy share link'}
          </button>
        </div>
      </div>
    </div>
  );
}
