import { useMemo, useState } from 'react';
import { BadgeCheck, Bell, Compass, Plus, Search, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { IS_BACKEND_CONNECTED } from '../services/backendStatus';
import type { PostItem } from '../types';
import { Avatar } from './Avatar';
import { FeedSkeleton } from './LoadingSkeleton';
import { PostCard } from './PostCard';
import { StoryStrip } from './StoryStrip';

interface HomeViewProps {
  onOpenStory: (authorId: string) => void;
  onAddStory: () => void;
  onCreatePost?: () => void;
  onOpenComments: (post: PostItem) => void;
  onOpenShare: (post: PostItem) => void;
  onOpenProfile: (userId: string) => void;
  onOpenReport: (post: PostItem) => void;
  onOpenSearch: () => void;
  onOpenNotifications: () => void;
  onOpenSettings: () => void;
  onOpenAuth: () => void;
}

export function HomeView({
  onOpenStory,
  onAddStory,
  onCreatePost,
  onOpenComments,
  onOpenShare,
  onOpenProfile,
  onOpenReport,
  onOpenSearch,
  onOpenNotifications,
  onOpenSettings,
  onOpenAuth,
}: HomeViewProps) {
  const {
    db,
    dataLoading,
    currentUser,
    isBlocked,
    isFollowing,
    toggleFollow,
    unreadNotificationCount,
  } = useApp();
  const [feedMode, setFeedMode] = useState<'for-you' | 'following'>('for-you');

  const feedPosts = useMemo(() => {
    const visible = db.posts.filter((p) => p.kind === 'post' && !isBlocked(p.authorId));
    const filtered =
      feedMode === 'following' && currentUser
        ? visible.filter(
            (p) => p.authorId === currentUser.id || currentUser.following.includes(p.authorId)
          )
        : visible;
    return filtered.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [db.posts, isBlocked, feedMode, currentUser]);

  const suggestedUsers = useMemo(
    () =>
      db.users
        .filter((u) => u.id !== currentUser?.id && !isBlocked(u.id))
        .sort(
          (a, b) =>
            (b.followersCount ?? b.followers.length) - (a.followersCount ?? a.followers.length)
        )
        .slice(0, 5),
    [db.users, currentUser?.id, isBlocked]
  );

  return (
    <div className="w-full max-w-[1060px] mx-auto md:px-6 lg:px-8 lg:grid lg:grid-cols-[minmax(0,610px)_310px] lg:gap-12 pb-24 md:pb-12">
      {/* Main Feed Column */}
      <div className="min-w-0">
        {/* Sticky Mobile Top App Bar */}
        <header className="md:hidden sticky top-0 z-30 h-[56px] px-4 flex items-center justify-between tp-glass border-b border-white/[0.07] pt-safe">
          <div className="flex items-center gap-2 shrink-0">
            <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#3987FF] to-[#1D4ED8] flex items-center justify-center font-display font-bold text-[11px] text-white shadow-[0_4px_14px_rgba(57,135,255,0.28)]">
              TP
            </span>
            <span className="font-display font-bold text-[18px] tracking-tight text-white whitespace-nowrap">
              TIME PASS
            </span>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label="Open notifications"
              className="relative min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[#E2E8F0] hover:text-[#3987FF] active:scale-95 transition-all"
            >
              <Bell className="w-[21px] h-[21px]" strokeWidth={1.9} />
              {unreadNotificationCount > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#3987FF] ring-2 ring-[#080B12] text-white text-[10px] font-bold flex items-center justify-center tabular-nums leading-none">
                  {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Explore and search"
              className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[#E2E8F0] hover:text-[#3987FF] active:scale-95 transition-all"
            >
              <Search className="w-[21px] h-[21px]" strokeWidth={1.9} />
            </button>
          </div>
        </header>

        {/* Stories Strip */}
        <StoryStrip onOpenStory={onOpenStory} onAddStory={onAddStory} />

        {/* Feed Mode Tabs */}
        <div className="flex items-center justify-between px-4 md:px-0 border-b border-white/[0.07]">
          <div className="flex items-center gap-6">
            {(
              [
                { id: 'for-you', label: 'For you' },
                { id: 'following', label: 'Following' },
              ] as const
            ).map((item) => {
              const active = feedMode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFeedMode(item.id)}
                  className={`relative py-3.5 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active ? 'text-white' : 'text-[#7C879B] hover:text-[#CBD5E1]'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 inset-x-0 h-[2.5px] rounded-full bg-[#3987FF]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            className="text-xs text-[#7C879B] hover:text-[#3987FF] transition-colors whitespace-nowrap shrink-0 py-2"
          >
            {IS_BACKEND_CONNECTED ? 'Privacy' : 'Settings'}
          </button>
        </div>

        {/* Feed Stream */}
        {dataLoading && feedPosts.length === 0 ? (
          <FeedSkeleton count={2} />
        ) : feedPosts.length === 0 ? (
          <div className="px-6 py-20 text-center space-y-3">
            <span className="w-14 h-14 mx-auto rounded-2xl bg-[#0E131D] border border-white/[0.08] flex items-center justify-center text-[#3987FF]">
              <Compass className="w-6 h-6" strokeWidth={1.8} />
            </span>
            <h2 className="font-display font-semibold text-lg text-white">
              {feedMode === 'following' ? 'Your following feed is quiet' : 'Welcome to TIME PASS'}
            </h2>
            <p className="text-sm text-[#7C879B] max-w-xs mx-auto leading-relaxed">
              {feedMode === 'following'
                ? 'Follow creators to see their latest photos and videos here.'
                : 'Share your first photo or video to bring the feed to life.'}
            </p>
            <div className="pt-2 flex items-center justify-center gap-2.5 flex-wrap">
              {feedMode === 'following' ? (
                <button
                  type="button"
                  onClick={() => setFeedMode('for-you')}
                  className="min-h-[44px] px-5 rounded-xl bg-[#3987FF] hover:bg-[#5398FF] text-xs font-semibold text-white transition-colors"
                >
                  Browse For you
                </button>
              ) : (
                onCreatePost && (
                  <button
                    type="button"
                    onClick={onCreatePost}
                    className="min-h-[44px] px-5 rounded-xl bg-[#3987FF] hover:bg-[#5398FF] text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Create post
                  </button>
                )
              )}
              <button
                type="button"
                onClick={onOpenSearch}
                className="min-h-[44px] px-4 rounded-xl bg-[#0E131D] hover:bg-[#141B29] border border-white/[0.08] text-xs font-semibold text-[#CBD5E1] transition-colors"
              >
                Explore
              </button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.07]">
            {feedPosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onOpenComments={onOpenComments}
                onOpenShare={onOpenShare}
                onOpenProfile={onOpenProfile}
                onOpenReport={onOpenReport}
              />
            ))}
          </div>
        )}
      </div>

      {/* Desktop Right Rail */}
      <aside className="hidden lg:block pt-6">
        <div className="sticky top-6 space-y-5">
          {/* Active account card */}
          {currentUser && (
            <div className="p-4 rounded-2xl bg-[#0E131D] border border-white/[0.07] flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onOpenProfile(currentUser.id)}
                className="flex items-center gap-3 min-w-0 text-left group"
              >
                <Avatar user={currentUser} size="md" ring="accent" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white group-hover:text-[#3987FF] transition-colors truncate">
                    {currentUser.username}
                  </p>
                  <p className="text-xs text-[#7C879B] truncate">{currentUser.displayName}</p>
                </div>
              </button>
              <button
                type="button"
                onClick={onOpenAuth}
                className="text-xs font-semibold text-[#3987FF] hover:text-[#5398FF] whitespace-nowrap shrink-0 px-2 py-1"
              >
                Switch
              </button>
            </div>
          )}

          {/* Suggested Creators */}
          <div className="p-4 rounded-2xl bg-[#0E131D] border border-white/[0.07]">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-white">Suggested for you</h2>
              <button
                type="button"
                onClick={onOpenSearch}
                className="text-xs font-medium text-[#3987FF] hover:text-[#5398FF]"
              >
                See all
              </button>
            </div>

            {suggestedUsers.length === 0 ? (
              <p className="text-xs text-[#7C879B] py-2">
                New creators who join TIME PASS will show up here.
              </p>
            ) : (
              <div className="space-y-3.5">
                {suggestedUsers.map((user) => {
                  const following = isFollowing(user.id);
                  return (
                    <div key={user.id} className="flex items-center justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={() => onOpenProfile(user.id)}
                        className="flex items-center gap-2.5 min-w-0 text-left flex-1 group"
                      >
                        <Avatar user={user} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <span className="text-sm font-medium text-white group-hover:text-[#3987FF] transition-colors truncate">
                              {user.username}
                            </span>
                            {user.isVerified && (
                              <BadgeCheck className="w-3.5 h-3.5 text-[#3987FF] shrink-0" />
                            )}
                          </div>
                          <p className="text-[11px] text-[#7C879B] truncate">{user.displayName}</p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleFollow(user.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                          following
                            ? 'bg-white/[0.06] text-[#9BA5B7] hover:text-white'
                            : 'bg-[#3987FF]/12 text-[#3987FF] hover:bg-[#3987FF] hover:text-white'
                        }`}
                      >
                        {following ? 'Following' : 'Follow'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Quiet Footer Links */}
          <div className="px-1 space-y-2 text-[11px] text-[#647084]">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={onOpenSearch}
                className="hover:text-[#CBD5E1] transition-colors"
              >
                Explore
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={onOpenNotifications}
                className="hover:text-[#CBD5E1] transition-colors"
              >
                Notifications
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={onOpenSettings}
                className="hover:text-[#CBD5E1] transition-colors inline-flex items-center gap-1"
              >
                <ShieldCheck className="w-3 h-3" />
                Privacy &amp; Security
              </button>
            </div>
            <p className="text-[#4F5A6D]">TIME PASS</p>
          </div>
        </div>
      </aside>
    </div>
  );
}
