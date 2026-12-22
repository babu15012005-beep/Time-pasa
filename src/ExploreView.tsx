import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Clapperboard,
  Clock,
  Flame,
  Hash,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  Play,
  Search,
  Trash2,
  TrendingUp,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useResolvedMediaUrl } from '../hooks/useResolvedMediaUrl';
import {
  clearSearchHistoryDoc,
  deleteSearchHistoryEntryDoc,
  subscribeMySearchHistory,
  upsertSearchHistoryDoc,
} from '../services/firestoreService';
import { formatCount, isUserOnline } from '../services/format';
import type { PostItem, SearchHistoryEntry } from '../types';
import { Avatar } from './Avatar';
import { ExploreGridSkeleton } from './LoadingSkeleton';

type ExploreCategory = 'trending' | 'popular' | 'photos' | 'videos';
type SearchScope = 'top' | 'users' | 'posts' | 'hashtags';

interface ExploreTileProps {
  post: PostItem;
  onClick: () => void;
  featured?: boolean;
}

function ExploreTile({ post, onClick, featured = false }: ExploreTileProps) {
  const mediaUrl = useResolvedMediaUrl(post.mediaUrl, post.mediaDbKey);
  const [imgFailed, setImgFailed] = useState(false);
  const likes = post.likesCount ?? post.likes.length;
  const comments = post.commentsCount ?? post.comments.length;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={post.caption ? `Open post: ${post.caption.slice(0, 60)}` : 'Open post'}
      className={`group relative overflow-hidden bg-[#0E131D] text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3987FF] ${
        featured ? 'col-span-2 row-span-2 aspect-square' : 'aspect-square'
      }`}
    >
      {post.mediaKind === 'video' && mediaUrl ? (
        <video
          src={mediaUrl}
          muted
          playsInline
          preload="metadata"
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
        />
      ) : imgFailed ? (
        <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#141B29] to-[#080B12] text-[#7C879B] p-2">
          <ImageIcon className="w-5 h-5 mb-1 text-[#3987FF]/70" />
          <span className="text-[10px]">Media</span>
        </div>
      ) : (
        <img
          src={mediaUrl || post.mediaUrl}
          alt={post.caption || 'Explore post'}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
        />
      )}

      {/* Subtle top-right media type badge */}
      {(post.kind === 'reel' || post.mediaKind === 'video') && (
        <span
          aria-hidden="true"
          className="absolute top-2 right-2 w-6 h-6 rounded-md bg-black/55 backdrop-blur-sm flex items-center justify-center text-white"
        >
          {post.kind === 'reel' ? (
            <Clapperboard className="w-3.5 h-3.5" />
          ) : (
            <Play className="w-3 h-3 ml-0.5" fill="currentColor" />
          )}
        </span>
      )}

      {/* Mobile subtle bottom gradient + engagement count */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/75 to-transparent flex items-end px-2 pb-1.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
        <div className="flex items-center gap-2.5 text-[11px] font-semibold text-white tabular-nums">
          <span className="inline-flex items-center gap-1">
            <Heart className="w-3 h-3 fill-white text-white" />
            {formatCount(likes)}
          </span>
          <span className="inline-flex items-center gap-1">
            <MessageCircle className="w-3 h-3 fill-white text-white" />
            {formatCount(comments)}
          </span>
        </div>
      </div>

      {/* Desktop centered hover overlay */}
      <div className="pointer-events-none hidden sm:flex absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity items-center justify-center gap-5 text-white text-sm font-semibold tabular-nums">
        <span className="inline-flex items-center gap-1.5">
          <Heart className="w-4 h-4 fill-white" />
          {formatCount(likes)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <MessageCircle className="w-4 h-4 fill-white" />
          {formatCount(comments)}
        </span>
      </div>
    </button>
  );
}

interface ExploreViewProps {
  onBack: () => void;
  onOpenProfile: (userId: string) => void;
  onOpenPost: (post: PostItem) => void;
}

function getEngagementScore(post: PostItem): number {
  const likes = post.likesCount ?? post.likes.length;
  const comments = post.commentsCount ?? post.comments.length;
  const shares = post.sharesCount ?? 0;
  return likes + comments * 2 + shares * 2;
}

function getTrendingScore(post: PostItem, nowMs: number): number {
  const base = getEngagementScore(post);
  const ageHours = Math.max(0, (nowMs - new Date(post.createdAt).getTime()) / (1000 * 60 * 60));
  const recencyBoost = Math.max(0, 14 - ageHours * 0.15);
  return base * 1.4 + recencyBoost;
}

export function ExploreView({ onBack, onOpenProfile, onOpenPost }: ExploreViewProps) {
  const { db, dataLoading, currentUser, getUserById, isBlocked, isFollowing, toggleFollow, showToast } =
    useApp();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ExploreCategory>('trending');
  const [searchScope, setSearchScope] = useState<SearchScope>('top');
  const [history, setHistory] = useState<SearchHistoryEntry[]>([]);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Subscribe to owner-only Firestore search history
  useEffect(() => {
    if (!currentUser?.id) {
      setHistory([]);
      return;
    }
    const unsub = subscribeMySearchHistory(currentUser.id, setHistory);
    return () => unsub();
  }, [currentUser?.id]);

  const visiblePosts = useMemo(
    () => db.posts.filter((p) => !isBlocked(p.authorId)),
    [db.posts, isBlocked]
  );

  const visibleUsers = useMemo(
    () => db.users.filter((u) => !isBlocked(u.id)),
    [db.users, isBlocked]
  );

  // Dynamically compute trending hashtags from real Firestore posts
  const trendingHashtags = useMemo(() => {
    const map = new Map<string, { tag: string; count: number; engagement: number }>();
    for (const post of visiblePosts) {
      const matches = post.caption.match(/#[a-zA-Z0-9_]+/g) ?? [];
      const uniqueInPost = new Set(matches.map((m) => m.toLowerCase()));
      const eng = getEngagementScore(post);
      for (const tag of uniqueInPost) {
        const existing = map.get(tag) ?? { tag, count: 0, engagement: 0 };
        existing.count += 1;
        existing.engagement += eng;
        map.set(tag, existing);
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => b.count * 4 + b.engagement - (a.count * 4 + a.engagement)
    );
  }, [visiblePosts]);

  // Explore grid posts based on selected category
  const explorePosts = useMemo(() => {
    const nowMs = Date.now();
    let list = [...visiblePosts];
    if (category === 'photos') {
      list = list.filter((p) => p.mediaKind === 'image');
      list.sort((a, b) => getEngagementScore(b) - getEngagementScore(a));
    } else if (category === 'videos') {
      list = list.filter((p) => p.mediaKind === 'video' || p.kind === 'reel');
      list.sort((a, b) => getEngagementScore(b) - getEngagementScore(a));
    } else if (category === 'popular') {
      list.sort((a, b) => getEngagementScore(b) - getEngagementScore(a));
    } else {
      list.sort((a, b) => getTrendingScore(b, nowMs) - getTrendingScore(a, nowMs));
    }
    return list;
  }, [visiblePosts, category]);

  // Suggested creators ordered by follower count
  const discoverCreators = useMemo(
    () =>
      visibleUsers
        .filter((u) => u.id !== currentUser?.id)
        .sort(
          (a, b) =>
            (b.followersCount ?? b.followers.length) -
            (a.followersCount ?? a.followers.length)
        )
        .slice(0, 8),
    [visibleUsers, currentUser?.id]
  );

  // Filtered search results across Firestore users, posts, and hashtags
  const trimmed = query.trim();
  const normalized = trimmed.toLowerCase();
  const userSearchTerm = normalized.startsWith('@') ? normalized.slice(1) : normalized;
  const tagSearchTerm = normalized.startsWith('#') ? normalized : `#${normalized}`;
  const isSearching = trimmed.length > 0;

  const matchedUsers = useMemo(() => {
    if (!isSearching) return [];
    return visibleUsers
      .filter(
        (u) =>
          u.username.toLowerCase().includes(userSearchTerm) ||
          u.displayName.toLowerCase().includes(userSearchTerm) ||
          u.bio.toLowerCase().includes(userSearchTerm)
      )
      .sort((a, b) => {
        const aExact = a.username.toLowerCase().startsWith(userSearchTerm) ? 1 : 0;
        const bExact = b.username.toLowerCase().startsWith(userSearchTerm) ? 1 : 0;
        if (aExact !== bExact) return bExact - aExact;
        return (
          (b.followersCount ?? b.followers.length) -
          (a.followersCount ?? a.followers.length)
        );
      });
  }, [visibleUsers, isSearching, userSearchTerm]);

  const matchedHashtags = useMemo(() => {
    if (!isSearching) return [];
    const needle = normalized.replace(/^#/, '');
    return trendingHashtags.filter((item) => item.tag.slice(1).includes(needle));
  }, [trendingHashtags, isSearching, normalized]);

  const matchedPosts = useMemo(() => {
    if (!isSearching) return [];
    const isTagQuery = normalized.startsWith('#');
    return visiblePosts
      .filter((post) => {
        const cap = post.caption.toLowerCase();
        if (isTagQuery) {
          const tags = (post.caption.match(/#[a-zA-Z0-9_]+/g) ?? []).map((t) =>
            t.toLowerCase()
          );
          return tags.some((t) => t === tagSearchTerm || t.includes(tagSearchTerm));
        }
        return (
          cap.includes(normalized) ||
          (post.location?.toLowerCase().includes(normalized) ?? false) ||
          (post.audioLabel?.toLowerCase().includes(normalized) ?? false)
        );
      })
      .sort((a, b) => getEngagementScore(b) - getEngagementScore(a));
  }, [visiblePosts, isSearching, normalized, tagSearchTerm]);

  const recentUsers = useMemo(
    () =>
      history
        .filter((h) => h.kind === 'user' && h.targetUserId)
        .map((h) => ({ entry: h, user: getUserById(h.targetUserId!) }))
        .filter((x): x is { entry: SearchHistoryEntry; user: NonNullable<ReturnType<typeof getUserById>> } =>
          Boolean(x.user && !isBlocked(x.user.id))
        )
        .slice(0, 6),
    [history, getUserById, isBlocked]
  );

  const recentTerms = useMemo(
    () => history.filter((h) => h.kind !== 'user').slice(0, 8),
    [history]
  );

  const saveQueryHistory = (term: string, kind: 'query' | 'hashtag' = 'query') => {
    if (!currentUser?.id || !term.trim()) return;
    void upsertSearchHistoryDoc({
      userId: currentUser.id,
      kind,
      term: term.trim(),
    });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmed) return;
    saveQueryHistory(trimmed, trimmed.startsWith('#') ? 'hashtag' : 'query');
    inputRef.current?.blur();
  };

  const handleOpenUserResult = (userId: string, username: string) => {
    if (currentUser?.id) {
      void upsertSearchHistoryDoc({
        userId: currentUser.id,
        kind: 'user',
        term: `@${username}`,
        targetUserId: userId,
      });
    }
    onOpenProfile(userId);
  };

  const handleSelectHashtag = (tag: string) => {
    setQuery(tag);
    setSearchScope('posts');
    saveQueryHistory(tag, 'hashtag');
  };

  const handleOpenPostResult = (post: PostItem) => {
    if (trimmed) {
      saveQueryHistory(trimmed, trimmed.startsWith('#') ? 'hashtag' : 'query');
    }
    onOpenPost(post);
  };

  const handleRemoveHistoryItem = async (entryId: string) => {
    if (!currentUser?.id) return;
    try {
      await deleteSearchHistoryEntryDoc(currentUser.id, entryId);
    } catch {
      showToast('Could not remove search history item.', 'error');
    }
  };

  const handleClearAllHistory = async () => {
    if (!currentUser?.id || history.length === 0) return;
    try {
      await clearSearchHistoryDoc(
        currentUser.id,
        history.map((h) => h.id)
      );
      setConfirmingClear(false);
      showToast('Search history cleared');
    } catch {
      showToast('Could not clear search history.', 'error');
    }
  };

  const hasHistory = recentUsers.length > 0 || recentTerms.length > 0;

  return (
    <div className="w-full max-w-[960px] mx-auto pb-24 md:pb-12 min-h-[100dvh]">
      {/* Sticky Search Header */}
      <header className="sticky top-0 z-30 tp-glass border-b border-white/[0.07] px-3 sm:px-4 md:px-6 pt-safe">
        <div className="flex items-center gap-2 py-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to home"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#9BA5B7] hover:text-white hover:bg-white/[0.06] shrink-0 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <form onSubmit={handleSearchSubmit} className="flex-1 min-w-0">
            <div className="flex items-center gap-2.5 h-11 px-3.5 rounded-xl bg-[#111722] border border-white/[0.08] focus-within:border-[#3987FF] transition-colors">
              <Search className="w-4 h-4 text-[#6C7689] shrink-0" />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (!e.target.value.trim()) setSearchScope('top');
                }}
                placeholder="Search users, captions, or #hashtags..."
                className="w-full bg-transparent text-sm text-white placeholder:text-[#6C7689] focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setSearchScope('top');
                    inputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-[#CBD5E1] shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Search Scope Tabs (when searching) */}
        {isSearching && (
          <div className="flex items-center gap-1 overflow-x-auto scrollbar-none pb-2">
            {(
              [
                { id: 'top', label: 'Top' },
                { id: 'users', label: `Users (${matchedUsers.length})` },
                { id: 'posts', label: `Posts (${matchedPosts.length})` },
                { id: 'hashtags', label: `Hashtags (${matchedHashtags.length})` },
              ] as const
            ).map(({ id, label }) => {
              const active = searchScope === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSearchScope(id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#3987FF] text-white'
                      : 'text-[#9BA5B7] hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}
      </header>

      <div className="px-4 md:px-6 pt-5 space-y-6">
        {!isSearching ? (
          <>
            {/* Search History Section (Firestore-backed) */}
            {hasHistory && (
              <section aria-label="Search history" className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-sm font-semibold text-white flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-[#3987FF]" />
                    Recent
                  </h2>
                  {confirmingClear ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmingClear(false)}
                        className="text-xs text-[#9BA5B7] hover:text-white px-2 py-1"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleClearAllHistory()}
                        className="text-xs font-semibold text-red-400 hover:text-red-300 bg-red-500/10 border border-red-500/20 px-2.5 py-1 rounded-lg"
                      >
                        Confirm clear
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmingClear(true)}
                      className="text-xs font-medium text-[#3987FF] hover:text-[#5398FF] inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      Clear history
                    </button>
                  )}
                </div>

                {/* Recently Searched Users */}
                {recentUsers.length > 0 && (
                  <div className="flex items-center gap-3 overflow-x-auto scrollbar-none pb-1">
                    {recentUsers.map(({ entry, user }) => (
                      <div key={entry.id} className="relative shrink-0 flex flex-col items-center w-[72px]">
                        <button
                          type="button"
                          onClick={() => void handleRemoveHistoryItem(entry.id)}
                          aria-label={`Remove ${user.username} from history`}
                          className="absolute -top-1 right-1 z-10 w-5 h-5 rounded-full bg-[#1C2538] border border-white/15 flex items-center justify-center text-[#9BA5B7] hover:text-white"
                        >
                          <X className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenUserResult(user.id, user.username)}
                          className="flex flex-col items-center gap-1.5 w-full"
                        >
                          <Avatar user={user} size="lg" showStatus isOnline={isUserOnline(user)} />
                          <span className="text-[11px] font-medium text-[#DDE3EE] truncate w-full text-center">
                            {user.username}
                          </span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Recent Queries & Hashtags */}
                {recentTerms.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {recentTerms.map((entry) => (
                      <div
                        key={entry.id}
                        className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 rounded-xl bg-[#111722] border border-white/[0.08] text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setQuery(entry.term);
                            setSearchScope(entry.kind === 'hashtag' ? 'posts' : 'top');
                            saveQueryHistory(entry.term, entry.kind === 'hashtag' ? 'hashtag' : 'query');
                          }}
                          className="inline-flex items-center gap-1.5 text-[#DDE3EE] hover:text-white"
                        >
                          {entry.kind === 'hashtag' ? (
                            <Hash className="w-3 h-3 text-[#3987FF]" />
                          ) : (
                            <Search className="w-3 h-3 text-[#6C7689]" />
                          )}
                          <span>{entry.term}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRemoveHistoryItem(entry.id)}
                          aria-label={`Remove ${entry.term} from history`}
                          className="w-5 h-5 rounded-full flex items-center justify-center text-[#6C7689] hover:text-white"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Trending Hashtags */}
            {trendingHashtags.length > 0 && (
              <section aria-label="Trending hashtags" className="space-y-3">
                <h2 className="text-sm font-semibold text-white flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-[#3987FF]" />
                  Trending hashtags
                </h2>
                <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-1">
                  {trendingHashtags.slice(0, 12).map(({ tag, count, engagement }) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => handleSelectHashtag(tag)}
                      className="shrink-0 flex flex-col items-start px-3.5 py-2.5 rounded-xl bg-[#0E131D] border border-white/[0.08] hover:border-[#3987FF]/50 transition-colors text-left"
                    >
                      <span className="text-sm font-semibold text-[#3987FF]">{tag}</span>
                      <span className="text-[11px] text-[#6C7689] tabular-nums mt-0.5">
                        {count} {count === 1 ? 'post' : 'posts'} · {formatCount(engagement)} eng
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Discover Creators Row */}
            {discoverCreators.length > 0 && (
              <section aria-label="Creators on TIME PASS" className="space-y-3">
                <h2 className="text-sm font-semibold text-white flex items-center gap-1.5">
                  <UserIcon className="w-4 h-4 text-[#3987FF]" />
                  Creators to discover
                </h2>
                <div className="flex gap-3 overflow-x-auto scrollbar-none pb-1">
                  {discoverCreators.map((user) => {
                    const following = isFollowing(user.id);
                    const followerCount = Math.max(0, user.followersCount ?? user.followers.length);
                    return (
                      <div
                        key={user.id}
                        className="shrink-0 w-[148px] p-3.5 rounded-2xl bg-[#0E131D] border border-white/[0.08] flex flex-col items-center text-center gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => handleOpenUserResult(user.id, user.username)}
                          className="flex flex-col items-center gap-2 w-full min-w-0"
                        >
                          <Avatar user={user} size="lg" showStatus isOnline={isUserOnline(user)} />
                          <div className="w-full min-w-0">
                            <div className="flex items-center justify-center gap-1">
                              <span className="text-xs font-semibold text-white truncate">
                                {user.username}
                              </span>
                              {user.isVerified && (
                                <BadgeCheck className="w-3.5 h-3.5 text-[#3987FF] shrink-0" />
                              )}
                            </div>
                            <p className="text-[11px] text-[#6C7689] truncate mt-0.5 tabular-nums">
                              {formatCount(followerCount)} {followerCount === 1 ? 'follower' : 'followers'}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleFollow(user.id)}
                          className={`w-full min-h-[34px] rounded-xl text-xs font-semibold transition-colors ${
                            following
                              ? 'bg-white/[0.08] text-white hover:bg-white/[0.14]'
                              : 'bg-[#3987FF] text-white hover:bg-[#5398FF]'
                          }`}
                        >
                          {following ? 'Following' : 'Follow'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Explore Category Filters + Grid */}
            <section aria-label="Explore posts" className="space-y-3">
              <div className="flex items-center gap-1.5 border-b border-white/[0.08] overflow-x-auto scrollbar-none">
                {(
                  [
                    { id: 'trending', label: 'Trending', icon: Flame },
                    { id: 'popular', label: 'Popular', icon: TrendingUp },
                    { id: 'photos', label: 'Photos', icon: ImageIcon },
                    { id: 'videos', label: 'Videos', icon: Clapperboard },
                  ] as const
                ).map(({ id, label, icon: Icon }) => {
                  const active = category === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setCategory(id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? 'border-[#3987FF] text-white'
                          : 'border-transparent text-[#8B95A8] hover:text-white'
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#3987FF]' : ''}`} />
                      {label}
                    </button>
                  );
                })}
              </div>

              {dataLoading && explorePosts.length === 0 ? (
                <ExploreGridSkeleton />
              ) : explorePosts.length === 0 ? (
                <div className="py-16 text-center rounded-2xl bg-[#0E131D] border border-white/[0.06] px-6 space-y-2">
                  <p className="text-sm font-semibold text-white">No posts found in {category}</p>
                  <p className="text-xs text-[#7C879B]">
                    Publish photos or short videos from Create or Reels to populate Explore.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-1 sm:gap-1.5 -mx-4 md:mx-0">
                  {explorePosts.map((post, idx) => (
                    <ExploreTile
                      key={post.id}
                      post={post}
                      featured={category === 'trending' && idx === 0 && explorePosts.length >= 6}
                      onClick={() => onOpenPost(post)}
                    />
                  ))}
                </div>
              )}
            </section>
          </>
        ) : (
          /* Live Search Results */
          <div className="space-y-6">
            {/* Matching Users */}
            {(searchScope === 'top' || searchScope === 'users') && (
              <section aria-label="Matching users" className="space-y-2.5">
                {searchScope === 'top' && matchedUsers.length > 0 && (
                  <h2 className="text-sm font-semibold text-white">
                    Users
                  </h2>
                )}
                {matchedUsers.length === 0 ? (
                  searchScope === 'users' && (
                    <p className="text-sm text-[#9BA5B7] py-12 text-center">
                      No users match &ldquo;{trimmed}&rdquo;.
                    </p>
                  )
                ) : (
                  <div className="space-y-1">
                    {(searchScope === 'top' ? matchedUsers.slice(0, 5) : matchedUsers).map(
                      (user) => {
                        const isMe = currentUser?.id === user.id;
                        const following = isFollowing(user.id);
                        const followerCount = Math.max(
                          0,
                          user.followersCount ?? user.followers.length
                        );
                        return (
                          <div
                            key={user.id}
                            className="flex items-center justify-between gap-3 px-2.5 py-2.5 rounded-xl hover:bg-white/[0.04] transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => handleOpenUserResult(user.id, user.username)}
                              className="flex items-center gap-3 min-w-0 flex-1 text-left"
                            >
                              <Avatar
                                user={user}
                                size="md"
                                showStatus
                                isOnline={isUserOnline(user)}
                              />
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
                                    {formatCount(followerCount)}{' '}
                                    {followerCount === 1 ? 'follower' : 'followers'}
                                  </span>
                                </p>
                              </div>
                            </button>
                            {!isMe && (
                              <button
                                type="button"
                                onClick={() => toggleFollow(user.id)}
                                className={`min-h-[36px] px-4 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
                                  following
                                    ? 'bg-white/[0.08] text-white hover:bg-white/[0.14]'
                                    : 'bg-[#3987FF] text-white hover:bg-[#5398FF]'
                                }`}
                              >
                                {following ? 'Following' : 'Follow'}
                              </button>
                            )}
                          </div>
                        );
                      }
                    )}
                    {searchScope === 'top' && matchedUsers.length > 5 && (
                      <button
                        type="button"
                        onClick={() => setSearchScope('users')}
                        className="w-full py-2 text-xs font-semibold text-[#3987FF] hover:text-[#5398FF]"
                      >
                        See all {matchedUsers.length} users
                      </button>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* Matching Hashtags */}
            {(searchScope === 'top' || searchScope === 'hashtags') && (
              <section aria-label="Matching hashtags" className="space-y-2.5">
                {searchScope === 'top' && matchedHashtags.length > 0 && (
                  <h2 className="text-sm font-semibold text-white">
                    Hashtags
                  </h2>
                )}
                {matchedHashtags.length === 0 ? (
                  searchScope === 'hashtags' && (
                    <p className="text-sm text-[#9BA5B7] py-12 text-center">
                      No hashtags match &ldquo;{trimmed}&rdquo;.
                    </p>
                  )
                ) : (
                  <div className="space-y-1">
                    {(searchScope === 'top' ? matchedHashtags.slice(0, 4) : matchedHashtags).map(
                      ({ tag, count, engagement }) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => handleSelectHashtag(tag)}
                          className="w-full flex items-center gap-3 px-2.5 py-2.5 rounded-xl hover:bg-white/[0.04] text-left transition-colors"
                        >
                          <span className="w-10 h-10 rounded-xl bg-[#141B29] border border-white/[0.08] flex items-center justify-center text-[#3987FF] shrink-0">
                            <Hash className="w-4 h-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-white truncate">{tag}</p>
                            <p className="text-xs text-[#6C7689] tabular-nums">
                              {count} {count === 1 ? 'post' : 'posts'} · {formatCount(engagement)}{' '}
                              engagement
                            </p>
                          </div>
                        </button>
                      )
                    )}
                  </div>
                )}
              </section>
            )}

            {/* Matching Posts & Videos */}
            {(searchScope === 'top' || searchScope === 'posts') && (
              <section aria-label="Matching posts" className="space-y-2.5">
                {searchScope === 'top' && matchedPosts.length > 0 && (
                  <h2 className="text-sm font-semibold text-white">
                    Posts &amp; Reels
                  </h2>
                )}
                {matchedPosts.length === 0 ? (
                  searchScope === 'posts' && (
                    <p className="text-sm text-[#9BA5B7] py-12 text-center">
                      No posts match &ldquo;{trimmed}&rdquo;.
                    </p>
                  )
                ) : (
                  <div className="grid grid-cols-3 gap-1 sm:gap-1.5 -mx-4 md:mx-0">
                    {matchedPosts.map((post) => (
                      <ExploreTile
                        key={post.id}
                        post={post}
                        onClick={() => handleOpenPostResult(post)}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Combined empty state for Top scope */}
            {searchScope === 'top' &&
              matchedUsers.length === 0 &&
              matchedHashtags.length === 0 &&
              matchedPosts.length === 0 && (
                <div className="py-16 text-center space-y-2">
                  <span className="w-14 h-14 mx-auto rounded-2xl bg-[#111722] border border-white/[0.08] flex items-center justify-center text-[#6C7689]">
                    <Search className="w-6 h-6" />
                  </span>
                  <p className="text-base font-semibold text-white">No results found</p>
                  <p className="text-sm text-[#6C7689]">
                    Try searching a different name, username, caption keyword, or #hashtag.
                  </p>
                </div>
              )}
          </div>
        )}
      </div>
    </div>
  );
}
