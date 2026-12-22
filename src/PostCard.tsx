import { useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  Bookmark,
  Edit3,
  Flag,
  Heart,
  MessageCircle,
  MessageSquareOff,
  MoreHorizontal,
  Play,
  Send,
  ShieldBan,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useResolvedMediaUrl } from '../hooks/useResolvedMediaUrl';
import { formatCount, formatRelativeTime } from '../services/format';
import type { PostItem } from '../types';
import { Avatar } from './Avatar';

interface PostCardProps {
  post: PostItem;
  onOpenComments: (post: PostItem) => void;
  onOpenShare: (post: PostItem) => void;
  onOpenProfile: (userId: string) => void;
  onOpenReport: (post: PostItem) => void;
}

export function PostCard({
  post,
  onOpenComments,
  onOpenShare,
  onOpenProfile,
  onOpenReport,
}: PostCardProps) {
  const {
    currentUser,
    getUserById,
    toggleLike,
    toggleSave,
    updatePost,
    deletePost,
    blockUser,
    isFollowing,
    hasPendingFollowRequest,
    toggleFollow,
  } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editCaption, setEditCaption] = useState(post.caption);
  const [editLocation, setEditLocation] = useState(post.location ?? '');
  const [editSaving, setEditSaving] = useState(false);
  const [showHeartBurst, setShowHeartBurst] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [mediaLoaded, setMediaLoaded] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [isPlaying, setIsPlaying] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const lastTapRef = useRef<number>(0);

  const resolvedMedia = useResolvedMediaUrl(post.mediaUrl, post.mediaDbKey);
  const author = getUserById(post.authorId);

  useEffect(() => {
    if (!menuOpen) {
      setConfirmDelete(false);
      return;
    }
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  if (!author) return null;

  const isMine = currentUser?.id === author.id;
  const liked = currentUser ? post.likes.includes(currentUser.id) : false;
  const saved = currentUser ? post.savedBy.includes(currentUser.id) : false;
  const hideLikes = currentUser?.privacy.hideLikeCounts ?? false;
  const following = isFollowing(author.id);
  const requested = hasPendingFollowRequest(author.id);

  const triggerLikeBurst = () => {
    if (!liked) toggleLike(post.id);
    setShowHeartBurst(true);
    window.setTimeout(() => setShowHeartBurst(false), 740);
  };

  const handleMediaTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 280) {
      triggerLikeBurst();
    } else if (post.mediaKind === 'video' && videoRef.current) {
      if (videoRef.current.paused) {
        void videoRef.current.play();
        setIsPlaying(true);
      } else {
        videoRef.current.pause();
        setIsPlaying(false);
      }
    }
    lastTapRef.current = now;
  };

  return (
    <article className="py-4 md:py-5">
      {/* Header */}
      <header className="flex items-center justify-between gap-3 px-4 mb-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onOpenProfile(author.id)}
            className="shrink-0 rounded-full active:scale-95 transition-transform"
            aria-label={`Open ${author.username}'s profile`}
          >
            <Avatar user={author} size="sm" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenProfile(author.id)}
                className="text-sm font-semibold text-white hover:text-[#3987FF] transition-colors truncate"
              >
                {author.username}
              </button>
              {author.isVerified && (
                <BadgeCheck className="w-3.5 h-3.5 text-[#3987FF] shrink-0" aria-label="Verified profile" />
              )}
              <span className="text-xs text-[#6C7689]" aria-hidden="true">·</span>
              <span className="text-xs text-[#6C7689] tabular-nums shrink-0">
                {formatRelativeTime(post.createdAt)}
              </span>
            </div>
            {post.location && (
              <p className="text-xs text-[#9BA5B7] truncate">{post.location}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0 relative" ref={menuRef}>
          {!isMine && !following && (
            <button
              type="button"
              onClick={() => toggleFollow(author.id)}
              className={`px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                requested ? 'text-[#9BA5B7] hover:text-white' : 'text-[#3987FF] hover:text-[#5398FF]'
              }`}
            >
              {requested ? 'Requested' : 'Follow'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="Post options"
            className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[#9BA5B7] hover:text-white hover:bg-white/[0.06] transition-colors"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-11 z-20 w-48 rounded-xl bg-[#141B29] border border-white/[0.1] shadow-2xl overflow-hidden py-1 animate-fade-in">
              {isMine ? (
                confirmDelete ? (
                  <div className="p-1.5 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setConfirmDelete(false);
                        deletePost(post.id);
                      }}
                      className="w-full px-3 py-2.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-left text-xs font-semibold text-red-300 flex items-center gap-2 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      Confirm delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="w-full px-3 py-2 rounded-lg text-left text-xs text-[#9BA5B7] hover:bg-white/[0.05] transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setEditCaption(post.caption);
                        setEditLocation(post.location ?? '');
                        setEditing(true);
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-sm text-[#F2F5FB] hover:bg-white/[0.05] flex items-center gap-2.5"
                    >
                      <Edit3 className="w-4 h-4 text-[#9BA5B7]" />
                      Edit post
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        void updatePost(post.id, { commentsDisabled: !post.commentsDisabled });
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-sm text-[#F2F5FB] hover:bg-white/[0.05] flex items-center gap-2.5"
                    >
                      <MessageSquareOff className="w-4 h-4 text-[#9BA5B7]" />
                      {post.commentsDisabled ? 'Enable comments' : 'Turn off comments'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="w-full px-3.5 py-2.5 text-left text-sm text-red-400 hover:bg-white/[0.05] flex items-center gap-2.5"
                    >
                      <Trash2 className="w-4 h-4" />
                      Delete post
                    </button>
                  </>
                )
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenReport(post);
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-sm text-[#F2F5FB] hover:bg-white/[0.05] flex items-center gap-2.5"
                  >
                    <Flag className="w-4 h-4 text-[#9BA5B7]" />
                    Report post
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      blockUser(author.id);
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-sm text-red-400 hover:bg-white/[0.05] flex items-center gap-2.5"
                  >
                    <ShieldBan className="w-4 h-4" />
                    Block @{author.username}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Owner-only inline edit post panel */}
      {isMine && editing && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (editSaving) return;
            setEditSaving(true);
            const res = await updatePost(post.id, {
              caption: editCaption,
              location: editLocation,
            });
            setEditSaving(false);
            if (res.ok) setEditing(false);
          }}
          className="mx-4 mb-3 p-3.5 rounded-xl bg-[#0E131D] border border-white/[0.1] space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white">Edit post</span>
            <button
              type="button"
              onClick={() => setEditing(false)}
              aria-label="Cancel edit"
              className="text-[#9BA5B7] hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <textarea
            value={editCaption}
            onChange={(e) => setEditCaption(e.target.value.slice(0, 500))}
            rows={2}
            placeholder="Write a caption..."
            className="w-full px-3 py-2 rounded-lg bg-[#141B29] border border-white/[0.08] text-sm text-white placeholder:text-[#6C7689] focus:border-[#3987FF] focus:outline-none resize-none"
          />
          <input
            type="text"
            value={editLocation}
            onChange={(e) => setEditLocation(e.target.value.slice(0, 60))}
            placeholder="Location (optional)"
            className="w-full h-9 px-3 rounded-lg bg-[#141B29] border border-white/[0.08] text-xs text-white placeholder:text-[#6C7689] focus:border-[#3987FF] focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="px-3 py-1.5 rounded-lg bg-white/[0.06] text-xs font-medium text-[#CBD5E1]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={editSaving}
              className="px-3.5 py-1.5 rounded-lg bg-[#3987FF] hover:bg-[#5398FF] disabled:opacity-50 text-xs font-semibold text-white"
            >
              {editSaving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      )}

      {/* Media container */}
      <div
        onClick={handleMediaTap}
        className="relative w-full aspect-[4/5] sm:aspect-[4/3] max-h-[600px] bg-[#0E131D] md:rounded-2xl md:mx-4 md:w-[calc(100%-2rem)] md:border md:border-white/[0.07] overflow-hidden select-none cursor-pointer"
      >
        {!mediaLoaded && !imgFailed && (
          <div className="absolute inset-0 skeleton" aria-hidden="true" />
        )}
        {post.mediaKind === 'video' && resolvedMedia ? (
          <>
            <video
              ref={videoRef}
              src={resolvedMedia}
              className={`w-full h-full object-cover transition-opacity duration-300 ${
                mediaLoaded ? 'opacity-100' : 'opacity-0'
              }`}
              autoPlay
              loop
              muted={isMuted}
              playsInline
              onLoadedData={() => setMediaLoaded(true)}
            />
            {!isPlaying && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/25 pointer-events-none animate-fade-in">
                <span className="w-14 h-14 rounded-full bg-black/60 backdrop-blur-md border border-white/15 flex items-center justify-center text-white">
                  <Play className="w-6 h-6 ml-0.5" fill="currentColor" />
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsMuted((m) => !m);
              }}
              aria-label={isMuted ? 'Unmute video' : 'Mute video'}
              className="absolute bottom-3 right-3 w-10 h-10 rounded-full bg-black/65 backdrop-blur-md border border-white/10 flex items-center justify-center text-white hover:bg-black/80 active:scale-95 transition-all"
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </>
        ) : imgFailed ? (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#141B29] to-[#080B12] text-[#7C879B] p-6 text-center gap-1.5">
            <span className="font-display font-bold text-lg text-[#CBD5E1]">TIME PASS</span>
            <p className="text-xs">Media preview unavailable</p>
          </div>
        ) : (
          <img
            src={resolvedMedia || post.mediaUrl}
            alt={post.caption || `Post by ${author.username}`}
            referrerPolicy="no-referrer"
            onLoad={() => setMediaLoaded(true)}
            onError={() => {
              setImgFailed(true);
              setMediaLoaded(true);
            }}
            className={`w-full h-full object-cover transition-opacity duration-300 ${
              mediaLoaded ? 'opacity-100' : 'opacity-0'
            }`}
          />
        )}

        {showHeartBurst && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 animate-heart-pop text-[#3987FF] drop-shadow-[0_6px_28px_rgba(57,135,255,0.65)]"
          >
            <Heart className="w-24 h-24 fill-[#3987FF] text-[#3987FF]" />
          </span>
        )}
      </div>

      {/* Action bar */}
      <div className="flex items-center justify-between px-3 pt-2.5 pb-1">
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => toggleLike(post.id)}
            aria-label={liked ? 'Unlike post' : 'Like post'}
            className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-transform active:scale-90 ${
              liked ? 'text-[#3987FF]' : 'text-[#F2F5FB] hover:text-[#3987FF]'
            }`}
          >
            <Heart
              className={`w-[23px] h-[23px] ${liked ? 'fill-[#3987FF]' : ''}`}
              strokeWidth={1.9}
            />
          </button>

          {!post.commentsDisabled && (
            <button
              type="button"
              onClick={() => onOpenComments(post)}
              aria-label="Open comments"
              className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[#F2F5FB] hover:text-[#3987FF] transition-colors active:scale-90"
            >
              <MessageCircle className="w-[23px] h-[23px]" strokeWidth={1.9} />
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenShare(post)}
            aria-label="Share post"
            className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[#F2F5FB] hover:text-[#3987FF] transition-colors active:scale-90"
          >
            <Send className="w-[21px] h-[21px]" strokeWidth={1.9} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => toggleSave(post.id)}
          aria-label={saved ? 'Remove bookmark' : 'Save post'}
          className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-transform active:scale-90 ${
            saved ? 'text-[#3987FF]' : 'text-[#F2F5FB] hover:text-[#3987FF]'
          }`}
        >
          <Bookmark
            className={`w-[22px] h-[22px] ${saved ? 'fill-[#3987FF]' : ''}`}
            strokeWidth={1.9}
          />
        </button>
      </div>

      {/* Counts & Caption */}
      <div className="px-4 space-y-1.5">
        {!hideLikes && (
          <p className="text-sm font-semibold text-white tabular-nums">
            {formatCount(post.likesCount ?? post.likes.length)}{' '}
            {(post.likesCount ?? post.likes.length) === 1 ? 'like' : 'likes'}
          </p>
        )}

        {post.caption && (
          <p className="text-[14px] leading-relaxed text-[#E4E9F2] break-words">
            <button
              type="button"
              onClick={() => onOpenProfile(author.id)}
              className="font-semibold text-white hover:text-[#3987FF] mr-1.5 transition-colors"
            >
              {author.username}
            </button>
            {post.caption.split(/(\s+)/).map((token, idx) =>
              /^[#@][a-zA-Z0-9_]+/.test(token) ? (
                <span key={idx} className="text-[#5CA0FF]">
                  {token}
                </span>
              ) : (
                token
              )
            )}
          </p>
        )}

        {!post.commentsDisabled && (post.commentsCount ?? post.comments.length) > 0 && (
          <button
            type="button"
            onClick={() => onOpenComments(post)}
            className="text-xs text-[#9BA5B7] hover:text-white transition-colors pt-0.5 tabular-nums"
          >
            View all {post.commentsCount ?? post.comments.length}{' '}
            {(post.commentsCount ?? post.comments.length) === 1 ? 'comment' : 'comments'}
          </button>
        )}
      </div>
    </article>
  );
}
