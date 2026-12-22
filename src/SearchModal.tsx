import { useMemo, useState } from 'react';
import { BadgeCheck, Search, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatCount, isUserOnline } from '../services/format';
import { Avatar } from './Avatar';

interface SearchModalProps {
  onClose: () => void;
  onOpenProfile: (userId: string) => void;
}

export function SearchModal({ onClose, onOpenProfile }: SearchModalProps) {
  const { db, currentUser, isBlocked, isFollowing, toggleFollow } = useApp();
  const [query, setQuery] = useState('');

  const trimmed = query.trim().toLowerCase();

  const matchedUsers = useMemo(() => {
    return db.users.filter((u) => {
      if (isBlocked(u.id)) return false;
      if (!trimmed) return u.id !== currentUser?.id;
      return (
        u.username.toLowerCase().includes(trimmed) ||
        u.displayName.toLowerCase().includes(trimmed) ||
        u.bio.toLowerCase().includes(trimmed)
      );
    });
  }, [db.users, isBlocked, trimmed, currentUser?.id]);

  const matchedTags = useMemo(() => {
    const tagSet = new Map<string, number>();
    for (const post of db.posts) {
      if (isBlocked(post.authorId)) continue;
      const matches = post.caption.match(/#[a-zA-Z0-9_]+/g) ?? [];
      for (const raw of matches) {
        const tag = raw.toLowerCase();
        tagSet.set(tag, (tagSet.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(tagSet.entries())
      .filter(([tag]) => !trimmed || tag.includes(trimmed))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [db.posts, isBlocked, trimmed]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start md:items-center justify-center md:p-6 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Search users"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-lg h-full md:h-auto md:max-h-[78vh] bg-[#0E131D] md:border md:border-white/[0.1] md:rounded-2xl flex flex-col overflow-hidden"
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-white/[0.08]">
          <div className="flex-1 flex items-center gap-2.5 h-11 px-3.5 rounded-xl bg-[#141B29] border border-white/[0.08] focus-within:border-[#3987FF]">
            <Search className="w-4 h-4 text-[#6C7689] shrink-0" />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search people or #tags..."
              className="w-full bg-transparent text-sm text-white placeholder:text-[#6C7689] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#9BA5B7] hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
          <div>
            <p className="text-xs font-medium text-[#6C7689] mb-2.5 px-1">
              {trimmed ? `People matching "${query}"` : 'Public profiles'}
            </p>
            {matchedUsers.length === 0 ? (
              <p className="text-sm text-[#9BA5B7] py-8 text-center">No matching users found.</p>
            ) : (
              <div className="space-y-1">
                {matchedUsers.map((user) => {
                  const isMe = currentUser?.id === user.id;
                  const following = isFollowing(user.id);
                  const followerCount = Math.max(0, user.followersCount ?? user.followers.length);
                  return (
                    <div
                      key={user.id}
                      className="flex items-center justify-between gap-3 px-2 py-2.5 rounded-xl hover:bg-white/[0.04] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenProfile(user.id);
                        }}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left"
                      >
                        <Avatar user={user} size="md" showStatus isOnline={isUserOnline(user)} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-semibold text-white truncate">
                              @{user.username}
                            </span>
                            {user.isVerified && (
                              <BadgeCheck className="w-3.5 h-3.5 text-[#3987FF] shrink-0" />
                            )}
                          </div>
                          <p className="text-xs text-[#9BA5B7] truncate">
                            {user.displayName} ·{' '}
                            <span className="tabular-nums text-[#6C7689]">
                              {formatCount(followerCount)} {followerCount === 1 ? 'follower' : 'followers'}
                            </span>
                          </p>
                        </div>
                      </button>

                      {!isMe && (
                        <button
                          type="button"
                          onClick={() => toggleFollow(user.id)}
                          className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold shrink-0 whitespace-nowrap transition-colors ${
                            following
                              ? 'bg-white/[0.08] text-white hover:bg-white/[0.14]'
                              : 'bg-[#3987FF] text-white hover:bg-[#5398FF]'
                          }`}
                        >
                          {following ? 'Unfollow' : 'Follow'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {matchedTags.length > 0 && (
            <div className="pt-3 border-t border-white/[0.08]">
              <p className="text-xs font-medium text-[#6C7689] mb-2.5 px-1">Tags in feed</p>
              <div className="space-y-1">
                {matchedTags.map(([tag, count]) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setQuery(tag)}
                    className="w-full flex items-center justify-between px-2 py-2 rounded-lg hover:bg-white/[0.04] text-left transition-colors"
                  >
                    <span className="text-sm font-medium text-[#3987FF]">{tag}</span>
                    <span className="text-xs text-[#6C7689] tabular-nums">
                      {count} {count === 1 ? 'post' : 'posts'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
