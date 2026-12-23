import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  Bookmark,
  Camera,
  ChevronLeft,
  Clapperboard,
  Flag,
  Grid,
  Heart,
  Loader2,
  Lock,
  MessageCircle,
  Settings,
  ShieldBan,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useResolvedMediaUrl } from '../hooks/useResolvedMediaUrl';
import { formatCount, formatLastSeen, isUserOnline } from '../services/format';
import {
  formatBytes,
  MAX_AVATAR_BYTES,
  startMediaUpload,
} from '../services/storageUpload';
import type { PostItem, UserAccount } from '../types';
import { Avatar } from './Avatar';
import { ProfileSkeleton } from './LoadingSkeleton';
import { PostCard } from './PostCard';

interface ProfileViewProps {
  profileUserId: string;
  isSubView?: boolean;
  onBack?: () => void;
  onOpenSettings: () => void;
  onOpenChatWith: (userId: string) => void;
  onOpenProfile: (userId: string) => void;
  onOpenComments: (post: PostItem) => void;
  onOpenShare: (post: PostItem) => void;
  onOpenReport: (target: {
    targetType: 'user' | 'post' | 'reel';
    targetId: string;
    targetUserId: string;
    targetUsername: string;
  }) => void;
}

function ProfileGridTile({
  item,
  onClick,
}: {
  item: PostItem;
  onClick: () => void;
}) {
  const resolved = useResolvedMediaUrl(item.posterUrl || item.mediaUrl, item.mediaDbKey);
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative aspect-square bg-[#0E131D] overflow-hidden rounded-sm md:rounded-lg"
    >
      {item.mediaKind === 'image' && resolved ? (
        <img
          src={resolved}
          alt={item.caption || item.kind}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
        />
      ) : resolved ? (
        <video
          src={resolved}
          preload="metadata"
          muted
          playsInline
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#162947] to-[#080B12] text-[#3987FF] p-2">
          <Clapperboard className="w-7 h-7" />
          <span className="text-[11px] text-[#DDE3EE] mt-1">Video</span>
        </div>
      )}
      {(item.kind === 'reel' || item.mediaKind === 'video') && (
        <span className="absolute top-2 right-2 w-6 h-6 rounded-md bg-black/55 backdrop-blur-sm flex items-center justify-center text-white">
          <Clapperboard className="w-3.5 h-3.5" />
        </span>
      )}
      <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4 text-xs font-semibold text-white">
        <span className="flex items-center gap-1 tabular-nums">
          <Heart className="w-4 h-4 fill-white" /> {item.likesCount ?? item.likes.length}
        </span>
        <span className="flex items-center gap-1 tabular-nums">
          <MessageCircle className="w-4 h-4 fill-white" /> {item.commentsCount ?? item.comments.length}
        </span>
      </div>
    </button>
  );
}

export function ProfileView({
  profileUserId,
  isSubView = false,
  onBack,
  onOpenSettings,
  onOpenChatWith,
  onOpenProfile,
  onOpenComments,
  onOpenShare,
  onOpenReport,
}: ProfileViewProps) {
  const {
    db,
    currentUser,
    getUserById,
    isBlocked,
    isFollowing,
    hasPendingFollowRequest,
    toggleFollow,
    updateProfile,
    loadUserProfile,
    loadFollowLists,
    blockUser,
    unblockUser,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<'posts' | 'reels' | 'saved'>('posts');
  const [editing, setEditing] = useState(false);
  const [listModal, setListModal] = useState<'followers' | 'following' | null>(null);
  const [listLoading, setListLoading] = useState(false);
  const [fetchedLists, setFetchedLists] = useState<{
    followers: UserAccount[];
    following: UserAccount[];
  }>({ followers: [], following: [] });
  const [lightboxPost, setLightboxPost] = useState<PostItem | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [profileMissing, setProfileMissing] = useState(false);

  const cachedUser = getUserById(profileUserId);
  const user =
    cachedUser ?? (currentUser && profileUserId === currentUser.id ? currentUser : undefined);

  const [editName, setEditName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editAvatar, setEditAvatar] = useState<string | undefined>(undefined);
  const [editAvatarChanged, setEditAvatarChanged] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarProgress, setAvatarProgress] = useState(0);
  const [quickAvatarUploading, setQuickAvatarUploading] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setTab('posts');
    setListModal(null);
    setProfileMissing(false);
    if (!getUserById(profileUserId) && profileUserId !== currentUser?.id) {
      setLoadingProfile(true);
      void loadUserProfile(profileUserId).then((found) => {
        setLoadingProfile(false);
        if (!found) setProfileMissing(true);
      });
    }
  }, [profileUserId, currentUser?.id, getUserById, loadUserProfile]);

  const userPosts = useMemo(
    () =>
      db.posts
        .filter((p) => p.authorId === user?.id && p.kind === 'post')
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [db.posts, user?.id]
  );

  const userReels = useMemo(
    () =>
      db.posts
        .filter((p) => p.authorId === user?.id && p.kind === 'reel')
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [db.posts, user?.id]
  );

  const savedPosts = useMemo(
    () =>
      user && currentUser?.id === user.id
        ? db.posts.filter((p) => p.savedBy.includes(currentUser.id) && !isBlocked(p.authorId))
        : [],
    [db.posts, user, currentUser, isBlocked]
  );

  if (loadingProfile) {
    return <ProfileSkeleton />;
  }

  if (!user || profileMissing) {
    return (
      <div className="w-full max-w-3xl mx-auto px-4 md:px-6 pt-12 pb-24 text-center space-y-4">
        {isSubView && onBack && (
          <div className="flex justify-start">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[40px] px-3 rounded-xl flex items-center gap-1 text-sm text-[#9BA5B7] hover:text-white hover:bg-white/[0.06]"
            >
              <ChevronLeft className="w-5 h-5" /> Back
            </button>
          </div>
        )}
        <Lock className="w-8 h-8 text-[#6C7689] mx-auto" />
        <h1 className="font-display font-semibold text-lg text-white">Profile unavailable</h1>
        <p className="text-sm text-[#9BA5B7] max-w-xs mx-auto">
          This account may be private or no longer exists.
        </p>
      </div>
    );
  }

  const isMine = currentUser?.id === user.id;
  const blocked = isBlocked(user.id);
  const following = isFollowing(user.id);
  const requested = hasPendingFollowRequest(user.id);
  const isPrivateLocked = !isMine && user.privacy.isPrivateAccount && !following;
  const online = isUserOnline(user);

  const gridItems =
    tab === 'posts' ? userPosts : tab === 'reels' ? userReels : savedPosts;

  const openEdit = () => {
    setEditName(user.displayName);
    setEditUsername(user.username);
    setEditBio(user.bio);
    setEditAvatar(user.avatarUrl);
    setEditAvatarChanged(false);
    setAvatarProgress(0);
    setEditError(null);
    setEditing(true);
  };

  const openFollowModal = async (kind: 'followers' | 'following') => {
    setListModal(kind);
    setListLoading(true);
    const res = await loadFollowLists(user.id);
    setFetchedLists(res);
    setListLoading(false);
  };

  const validateAvatarFile = (file: File): string | null => {
    if (!file.type.startsWith('image/')) {
      return 'Please pick an image file (JPG, PNG, or WebP).';
    }
    if (file.size > MAX_AVATAR_BYTES) {
      return `Profile pictures must be ${formatBytes(MAX_AVATAR_BYTES)} or smaller.`;
    }
    return null;
  };

  const uploadAvatarToStorage = async (
    file: File,
    onProgress: (percent: number) => void
  ): Promise<string> => {
    if (!currentUser) throw new Error('Sign in required.');
    const upload = startMediaUpload(file, {
      userId: currentUser.id,
      kind: 'avatar',
      onProgress: (snap) => onProgress(snap.percent),
    });
    const res = await upload.promise;
    return res.downloadUrl;
  };

  const handleQuickAvatarFile = async (file: File | undefined) => {
    if (!file || quickAvatarUploading) return;
    const validationErr = validateAvatarFile(file);
    if (validationErr) {
      showToast(validationErr, 'error');
      return;
    }
    setQuickAvatarUploading(true);
    try {
      const downloadUrl = await uploadAvatarToStorage(file, () => {});
      const saved = await updateProfile({ avatarUrl: downloadUrl });
      if (!saved.ok) {
        showToast(saved.error ?? 'Could not save profile picture.', 'error');
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not upload profile picture.',
        'error'
      );
    } finally {
      setQuickAvatarUploading(false);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  const handleModalAvatarFile = async (file: File | undefined) => {
    if (!file || avatarUploading) return;
    const validationErr = validateAvatarFile(file);
    if (validationErr) {
      setEditError(validationErr);
      return;
    }
    setEditError(null);
    setAvatarUploading(true);
    setAvatarProgress(0);
    try {
      const downloadUrl = await uploadAvatarToStorage(file, (pct) => setAvatarProgress(pct));
      setEditAvatar(downloadUrl);
      setEditAvatarChanged(true);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Could not upload photo.');
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingEdit || avatarUploading) return;
    setSavingEdit(true);
    setEditError(null);
    const res = await updateProfile({
      displayName: editName,
      username: editUsername,
      bio: editBio,
      ...(editAvatarChanged ? { avatarUrl: editAvatar ?? '' } : {}),
    });
    setSavingEdit(false);
    if (!res.ok) {
      setEditError(res.error ?? 'Could not save profile.');
      return;
    }
    setEditing(false);
  };

  const listUsers =
    listModal === 'followers'
      ? fetchedLists.followers
      : listModal === 'following'
        ? fetchedLists.following
        : [];

  const totalPostsCount = userPosts.length + userReels.length;

  return (
    <div className="w-full max-w-3xl mx-auto pb-24 md:pb-12">
      {/* Subtle ambient obsidian-blue header surface */}
      <div className="bg-gradient-to-b from-[#11203B]/55 via-[#0B1120]/30 to-transparent px-4 md:px-6 pt-4 md:pt-8 pt-safe">
      {/* Header bar */}
      <div className="flex items-center justify-between gap-2 mb-6">
        <div className="flex items-center gap-2 min-w-0">
          {isSubView && onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Go back"
              className="min-w-[40px] min-h-[40px] -ml-2 rounded-full flex items-center justify-center text-white hover:bg-white/[0.06]"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
          )}
          <div className="flex items-center gap-1.5 min-w-0">
            {user.privacy.isPrivateAccount && (
              <Lock className="w-4 h-4 text-[#9BA5B7] shrink-0" />
            )}
            <h1 className="font-display font-bold text-xl text-white truncate">
              @{user.username}
            </h1>
            {user.isVerified && (
              <BadgeCheck className="w-4 h-4 text-[#3987FF] shrink-0" />
            )}
          </div>
        </div>

        {isMine ? (
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open privacy and settings"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#DDE3EE] hover:bg-white/[0.06] transition-colors"
          >
            <Settings className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() =>
              onOpenReport({
                targetType: 'user',
                targetId: user.id,
                targetUserId: user.id,
                targetUsername: user.username,
              })
            }
            aria-label="Report user"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#9BA5B7] hover:text-white hover:bg-white/[0.06]"
          >
            <Flag className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Profile Hero */}
      <div className="flex items-center gap-5 md:gap-8 mb-5">
        <div className="relative shrink-0">
          <Avatar
            user={user}
            size="xl"
            ring="accent"
            showStatus={!isMine}
            isOnline={online}
          />
          {isMine && (
            <>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleQuickAvatarFile(e.target.files?.[0])}
              />
              <button
                type="button"
                disabled={quickAvatarUploading}
                onClick={() => avatarInputRef.current?.click()}
                aria-label="Change profile photo"
                className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#3987FF] border-2 border-[#080B12] flex items-center justify-center text-white hover:bg-[#5398FF] disabled:opacity-70 transition-colors"
              >
                {quickAvatarUploading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Camera className="w-3.5 h-3.5" />
                )}
              </button>
            </>
          )}
        </div>

        <div className="flex-1 grid grid-cols-3 gap-2 text-center md:text-left">
          <div>
            <p className="font-display font-bold text-lg md:text-xl text-white tabular-nums">
              {formatCount(totalPostsCount)}
            </p>
            <p className="text-xs text-[#9BA5B7]">Posts</p>
          </div>
          <button
            type="button"
            onClick={() => void openFollowModal('followers')}
            className="text-center md:text-left hover:opacity-80 transition-opacity"
          >
            <p className="font-display font-bold text-lg md:text-xl text-white tabular-nums">
              {formatCount(Math.max(0, user.followersCount ?? user.followers.length))}
            </p>
            <p className="text-xs text-[#9BA5B7]">Followers</p>
          </button>
          <button
            type="button"
            onClick={() => void openFollowModal('following')}
            className="text-center md:text-left hover:opacity-80 transition-opacity"
          >
            <p className="font-display font-bold text-lg md:text-xl text-white tabular-nums">
              {formatCount(Math.max(0, user.followingCount ?? user.following.length))}
            </p>
            <p className="text-xs text-[#9BA5B7]">Following</p>
          </button>
        </div>
      </div>

      {/* Name, Bio & Status */}
      <div className="space-y-1 mb-5">
        <p className="text-sm font-semibold text-white">{user.displayName}</p>
        {user.bio && (
          <p className="text-sm text-[#CDD5E3] leading-relaxed max-w-lg whitespace-pre-line">
            {user.bio}
          </p>
        )}
        <p className="text-xs text-[#6C7689] pt-0.5 flex items-center gap-1.5">
          <span>{user.privacy.isPrivateAccount ? 'Private account' : 'Public account'}</span>
          {!isMine && (
            <>
              <span aria-hidden="true">·</span>
              <span className={online ? 'text-emerald-400 font-medium' : 'text-[#6C7689]'}>
                {formatLastSeen(user)}
              </span>
            </>
          )}
        </p>
      </div>

      {/* Primary action row */}
      <div className="flex gap-2.5 mb-7">
        {isMine ? (
          <>
            <button
              type="button"
              onClick={openEdit}
              className="flex-1 min-h-[42px] rounded-xl bg-[#141B29] hover:bg-[#1A2233] border border-white/[0.08] text-sm font-semibold text-white transition-colors"
            >
              Edit profile
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex-1 min-h-[42px] rounded-xl bg-[#141B29] hover:bg-[#1A2233] border border-white/[0.08] text-sm font-semibold text-white transition-colors"
            >
              Privacy settings
            </button>
          </>
        ) : blocked ? (
          <button
            type="button"
            onClick={() => unblockUser(user.id)}
            className="flex-1 min-h-[42px] rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-sm font-semibold text-white transition-colors"
          >
            Unblock @{user.username}
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => toggleFollow(user.id)}
              className={`flex-1 min-h-[42px] rounded-xl text-sm font-semibold transition-colors ${
                following || requested
                  ? 'bg-[#141B29] hover:bg-[#1A2233] border border-white/[0.08] text-white'
                  : 'bg-[#3987FF] hover:bg-[#5398FF] text-white'
              }`}
            >
              {following ? 'Unfollow' : requested ? 'Requested' : 'Follow'}
            </button>
            <button
              type="button"
              onClick={() => onOpenChatWith(user.id)}
              className="flex-1 min-h-[42px] rounded-xl bg-[#141B29] hover:bg-[#1A2233] border border-white/[0.08] text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors"
            >
              <MessageCircle className="w-4 h-4" /> Message
            </button>
            <button
              type="button"
              onClick={() => blockUser(user.id)}
              aria-label={`Block ${user.username}`}
              className="w-[42px] min-h-[42px] rounded-xl bg-[#141B29] hover:bg-red-500/20 border border-white/[0.08] flex items-center justify-center text-[#9BA5B7] hover:text-red-400 transition-colors shrink-0"
            >
              <ShieldBan className="w-4 h-4" />
            </button>
          </>
        )}
      </div>
      </div>

      {/* Content Tabs */}
      <div className="px-4 md:px-6">
      {!blocked && isPrivateLocked ? (
        <div className="border-t border-white/[0.08] py-16 text-center space-y-2">
          <span className="w-12 h-12 rounded-2xl bg-[#0E131D] border border-white/[0.08] flex items-center justify-center text-[#9BA5B7] mx-auto">
            <Lock className="w-5 h-5" />
          </span>
          <p className="text-sm font-semibold text-white">This account is private</p>
          <p className="text-xs text-[#6C7689]">Follow @{user.username} to see their posts and reels.</p>
        </div>
      ) : (
        !blocked && (
          <>
            <div
              className={`grid ${isMine ? 'grid-cols-3' : 'grid-cols-2'} border-t border-white/[0.08] mb-1`}
            >
              {(
                [
                  { id: 'posts', label: 'Posts', icon: Grid, show: true },
                  { id: 'reels', label: 'Reels', icon: Clapperboard, show: true },
                  { id: 'saved', label: 'Saved', icon: Bookmark, show: isMine },
                ] as const
              )
                .filter((t) => t.show)
                .map(({ id, label, icon: Icon }) => {
                  const active = tab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setTab(id)}
                      className={`h-12 flex items-center justify-center gap-2 text-xs font-semibold border-t-2 -mt-[1px] transition-colors ${
                        active
                          ? 'border-[#3987FF] text-white'
                          : 'border-transparent text-[#6C7689] hover:text-[#DDE3EE]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{label}</span>
                    </button>
                  );
                })}
            </div>

            {gridItems.length === 0 ? (
              <div className="py-20 text-center space-y-2.5">
                <span className="w-12 h-12 mx-auto rounded-2xl bg-[#0E131D] border border-white/[0.08] flex items-center justify-center text-[#7C879B]">
                  {tab === 'saved' ? (
                    <Bookmark className="w-5 h-5" />
                  ) : tab === 'reels' ? (
                    <Clapperboard className="w-5 h-5" />
                  ) : (
                    <Grid className="w-5 h-5" />
                  )}
                </span>
                <p className="text-sm font-semibold text-white">
                  {tab === 'saved'
                    ? 'No saved posts yet'
                    : tab === 'reels'
                      ? 'No reels published yet'
                      : 'No posts yet'}
                </p>
                <p className="text-xs text-[#7C879B] max-w-xs mx-auto">
                  {tab === 'saved'
                    ? 'Bookmark posts and reels to find them quickly here.'
                    : isMine
                      ? 'Share your first photo or video from the Create tab.'
                      : `@${user.username} hasn't shared anything here yet.`}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-1 md:gap-2">
                {gridItems.map((item) => (
                  <ProfileGridTile
                    key={item.id}
                    item={item}
                    onClick={() => setLightboxPost(item)}
                  />
                ))}
              </div>
            )}
          </>
        )
      )}
      </div>

      {/* Edit Profile Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end md:items-center justify-center animate-fade-in"
          onClick={() => !savingEdit && !avatarUploading && setEditing(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Edit profile"
        >
          <form
            onSubmit={(e) => void handleSaveEdit(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full md:max-w-md bg-[#0E131D] border border-white/[0.1] rounded-t-3xl md:rounded-2xl overflow-hidden animate-sheet-up"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
              <h2 className="font-display font-semibold text-base text-white">Edit profile</h2>
              <button
                type="button"
                disabled={savingEdit || avatarUploading}
                onClick={() => setEditing(false)}
                aria-label="Close edit profile"
                className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[#9BA5B7] hover:text-white disabled:opacity-40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-center gap-4">
                <Avatar
                  user={{
                    ...user,
                    displayName: editName || user.displayName,
                    avatarUrl: editAvatar,
                  }}
                  size="lg"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <label className="min-h-[40px] px-4 rounded-xl bg-[#3987FF]/15 hover:bg-[#3987FF]/25 border border-[#3987FF]/40 text-xs font-semibold text-white cursor-pointer flex items-center gap-1.5 transition-colors">
                    {avatarUploading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#3987FF]" />
                        Uploading {avatarProgress}%
                      </>
                    ) : (
                      <>
                        <Camera className="w-3.5 h-3.5 text-[#3987FF]" />
                        Upload photo
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={avatarUploading || savingEdit}
                      className="hidden"
                      onChange={(e) => void handleModalAvatarFile(e.target.files?.[0])}
                    />
                  </label>
                  {editAvatar && !avatarUploading && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditAvatar(undefined);
                        setEditAvatarChanged(true);
                      }}
                      className="min-h-[40px] px-3 rounded-xl bg-white/[0.06] hover:bg-red-500/15 text-xs font-medium text-[#9BA5B7] hover:text-red-400 flex items-center gap-1.5 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#9BA5B7] mb-1.5">
                  Display name
                </label>
                <input
                  type="text"
                  value={editName}
                  disabled={savingEdit}
                  onChange={(e) => setEditName(e.target.value)}
                  maxLength={40}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#141B29] border border-white/[0.08] text-sm text-white focus:border-[#3987FF] focus:outline-none disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#9BA5B7] mb-1.5">Username</label>
                <input
                  type="text"
                  value={editUsername}
                  disabled={savingEdit}
                  onChange={(e) => setEditUsername(e.target.value)}
                  maxLength={24}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#141B29] border border-white/[0.08] text-sm text-white focus:border-[#3987FF] focus:outline-none disabled:opacity-60"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-[#9BA5B7]">Bio</label>
                  <span className="text-[11px] text-[#6C7689] tabular-nums">
                    {editBio.length}/180
                  </span>
                </div>
                <textarea
                  value={editBio}
                  disabled={savingEdit}
                  onChange={(e) => setEditBio(e.target.value.slice(0, 180))}
                  rows={3}
                  placeholder="Tell people a bit about yourself..."
                  className="w-full p-3.5 rounded-xl bg-[#141B29] border border-white/[0.08] text-sm text-white placeholder:text-[#6C7689] focus:border-[#3987FF] focus:outline-none resize-none disabled:opacity-60"
                />
              </div>

              {editError && (
                <p role="alert" className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl px-3.5 py-2.5">
                  {editError}
                </p>
              )}
            </div>

            <div className="p-4 border-t border-white/[0.08] flex gap-2.5 pb-safe">
              <button
                type="button"
                disabled={savingEdit || avatarUploading}
                onClick={() => setEditing(false)}
                className="flex-1 min-h-[44px] rounded-xl bg-white/[0.06] text-sm font-semibold text-white disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit || avatarUploading}
                className="flex-1 min-h-[44px] rounded-xl bg-[#3987FF] hover:bg-[#5398FF] disabled:opacity-60 text-sm font-semibold text-white flex items-center justify-center gap-2"
              >
                {savingEdit && <Loader2 className="w-4 h-4 animate-spin" />}
                {savingEdit ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Followers / Following Modal */}
      {listModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end md:items-center justify-center animate-fade-in"
          onClick={() => setListModal(null)}
          role="dialog"
          aria-modal="true"
          aria-label={listModal}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full md:max-w-md max-h-[70vh] bg-[#0E131D] border border-white/[0.1] rounded-t-3xl md:rounded-2xl flex flex-col overflow-hidden animate-sheet-up"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
              <h2 className="font-display font-semibold text-base text-white capitalize">
                {listModal}
              </h2>
              <button
                type="button"
                onClick={() => setListModal(null)}
                aria-label="Close list"
                className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[#9BA5B7] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {listLoading ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#9BA5B7]">
                  <Loader2 className="w-4 h-4 text-[#3987FF] animate-spin" />
                  Loading {listModal}...
                </div>
              ) : listUsers.length === 0 ? (
                <p className="text-sm text-[#6C7689] text-center py-8">Nobody here yet.</p>
              ) : (
                listUsers.map((u) => {
                  const isMe = currentUser?.id === u.id;
                  const followState = isFollowing(u.id);
                  return (
                    <div key={u.id} className="flex items-center justify-between gap-3 py-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setListModal(null);
                          onOpenProfile(u.id);
                        }}
                        className="flex items-center gap-3 min-w-0 text-left flex-1"
                      >
                        <Avatar user={u} size="sm" showStatus isOnline={isUserOnline(u)} />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white truncate">
                            @{u.username}
                          </p>
                          <p className="text-xs text-[#6C7689] truncate">{u.displayName}</p>
                        </div>
                      </button>
                      {!isMe && (
                        <button
                          type="button"
                          onClick={() => toggleFollow(u.id)}
                          className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
                            followState
                              ? 'bg-white/[0.08] hover:bg-white/[0.14] text-white'
                              : 'bg-[#3987FF] hover:bg-[#5398FF] text-white'
                          }`}
                        >
                          {followState ? 'Unfollow' : 'Follow'}
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Post Lightbox */}
      {lightboxPost && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 md:p-6 overflow-y-auto animate-fade-in"
          onClick={() => setLightboxPost(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Post detail"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl bg-[#0E131D] border border-white/[0.1] rounded-2xl overflow-hidden relative my-auto"
          >
            <button
              type="button"
              onClick={() => setLightboxPost(null)}
              aria-label="Close post detail"
              className="absolute top-3 right-3 z-30 w-10 h-10 rounded-full bg-black/60 flex items-center justify-center text-white hover:bg-black"
            >
              <X className="w-4 h-4" />
            </button>
            <PostCard
              post={db.posts.find((p) => p.id === lightboxPost.id) ?? lightboxPost}
              onOpenComments={(p) => {
                setLightboxPost(null);
                onOpenComments(p);
              }}
              onOpenShare={(p) => {
                setLightboxPost(null);
                onOpenShare(p);
              }}
              onOpenProfile={(uid) => {
                setLightboxPost(null);
                onOpenProfile(uid);
              }}
              onOpenReport={(p) => {
                const author = getUserById(p.authorId);
                setLightboxPost(null);
                onOpenReport({
                  targetType: p.kind,
                  targetId: p.id,
                  targetUserId: p.authorId,
                  targetUsername: author?.username ?? 'unknown',
                });
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
