import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  Bookmark,
  ChevronDown,
  ChevronUp,
  Film,
  Flag,
  Heart,
  Loader2,
  MapPin,
  MessageCircle,
  Music2,
  Pause,
  Play,
  Plus,
  Send,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useResolvedMediaUrl } from '../hooks/useResolvedMediaUrl';
import { formatCount, formatRelativeTime, isUserOnline } from '../services/format';
import type { PostItem } from '../types';
import { Avatar } from './Avatar';
import { ReelUploadModal } from './ReelUploadModal';

interface ReelCardProps {
  reel: PostItem;
  index: number;
  isActive: boolean;
  isMuted: boolean;
  onOpenComments: (post: PostItem) => void;
  onOpenShare: (post: PostItem) => void;
  onOpenProfile: (userId: string) => void;
  onOpenReport: (post: PostItem) => void;
}

function ReelCard({
  reel,
  index,
  isActive,
  isMuted,
  onOpenComments,
  onOpenShare,
  onOpenProfile,
  onOpenReport,
}: ReelCardProps) {
  const { currentUser, getUserById, toggleLike, toggleSave, isFollowing, toggleFollow, deletePost } =
    useApp();
  const [isPlaying, setIsPlaying] = useState(true);
  const [isBuffering, setIsBuffering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [showHeartBurst, setShowHeartBurst] = useState(false);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastTapRef = useRef(0);
  const singleTapTimerRef = useRef<number | null>(null);

  const resolvedMedia = useResolvedMediaUrl(reel.mediaUrl, reel.mediaDbKey);
  const author = getUserById(reel.authorId);

  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
      }
    };
  }, []);

  // Reset play state and delete confirmation whenever a card becomes active/inactive
  useEffect(() => {
    if (isActive) {
      setIsPlaying(true);
    } else {
      setConfirmingDelete(false);
      setCaptionExpanded(false);
      if (videoRef.current) {
        videoRef.current.pause();
      }
    }
  }, [isActive]);

  // Sync video playback state with visibility and user pause toggle
  useEffect(() => {
    const video = videoRef.current;
    if (reel.mediaKind !== 'video' || !video) return;

    if (isActive && isPlaying) {
      void video.play().catch(() => {
        // Browser may block unmuted autoplay until user gesture
      });
    } else {
      video.pause();
    }
  }, [isActive, isPlaying, reel.mediaKind, resolvedMedia]);

  if (!author) return null;

  const isMine = currentUser?.id === author.id;
  const liked = currentUser ? reel.likes.includes(currentUser.id) : false;
  const saved = currentUser ? reel.savedBy.includes(currentUser.id) : false;
  const following = isFollowing(author.id);
  const online = isUserOnline(author);
  const hasLongCaption = (reel.caption?.length ?? 0) > 85;

  const handleSurfaceTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 260) {
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      if (!liked) toggleLike(reel.id);
      setShowHeartBurst(true);
      window.setTimeout(() => setShowHeartBurst(false), 740);
    } else {
      singleTapTimerRef.current = window.setTimeout(() => {
        setIsPlaying((prev) => !prev);
        singleTapTimerRef.current = null;
      }, 220);
    }
    lastTapRef.current = now;
  };

  const handleDeleteConfirm = () => {
    deletePost(reel.id);
    setConfirmingDelete(false);
  };

  return (
    <div
      data-reel-index={index}
      className="relative w-full h-full snap-start snap-always shrink-0 flex items-center justify-center bg-[#080B12] md:py-5"
    >
      <div
        onClick={handleSurfaceTap}
        className="relative w-full h-full md:w-[420px] md:h-[min(calc(100dvh-40px),820px)] md:rounded-3xl overflow-hidden bg-[#0E131D] md:border md:border-white/[0.09] cursor-pointer select-none shadow-[0_24px_80px_rgba(0,0,0,0.65)]"
      >
        {/* Media layer */}
        {reel.mediaKind === 'video' && resolvedMedia ? (
          <video
            ref={videoRef}
            src={resolvedMedia}
            className="w-full h-full object-cover"
            loop
            muted={isMuted}
            playsInline
            preload={isActive ? 'auto' : 'metadata'}
            onWaiting={() => setIsBuffering(true)}
            onCanPlay={() => setIsBuffering(false)}
            onPlaying={() => setIsBuffering(false)}
            onTimeUpdate={(e) => {
              const el = e.currentTarget;
              if (el.duration > 0) setProgress((el.currentTime / el.duration) * 100);
            }}
          />
        ) : (
          <img
            src={resolvedMedia || reel.mediaUrl}
            alt={reel.caption || `Reel by ${author.username}`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        )}

        {/* Scrims for crisp foreground legibility */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/75 via-black/30 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-72 bg-gradient-to-t from-black/95 via-black/50 to-transparent" />

        {/* Buffering spinner */}
        {isActive && isPlaying && isBuffering && reel.mediaKind === 'video' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10">
            <span className="w-14 h-14 rounded-full bg-black/50 backdrop-blur-sm flex items-center justify-center text-[#3987FF]">
              <Loader2 className="w-6 h-6 animate-spin" />
            </span>
          </div>
        )}

        {/* Center play indicator when paused */}
        {!isPlaying && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10 animate-fade-in">
            <span className="w-16 h-16 rounded-full bg-black/55 backdrop-blur-sm border border-white/15 flex items-center justify-center text-white">
              <Play className="w-7 h-7 ml-1" fill="currentColor" />
            </span>
          </div>
        )}

        {/* Double-tap heart burst */}
        {showHeartBurst && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 animate-heart-pop z-20"
          >
            <Heart className="w-24 h-24 fill-[#3987FF] text-[#3987FF] drop-shadow-[0_6px_24px_rgba(57,135,255,0.65)]" />
          </span>
        )}

        {/* Right action rail */}
        <div
          className="absolute right-3 bottom-24 md:bottom-8 z-20 flex flex-col items-center gap-3"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => toggleLike(reel.id)}
            aria-label={liked ? 'Unlike reel' : 'Like reel'}
            className="flex flex-col items-center gap-1 min-w-[46px] min-h-[46px] justify-center active:scale-90 transition-transform"
          >
            <span
              className={`w-11 h-11 rounded-full backdrop-blur-md flex items-center justify-center border transition-colors ${
                liked
                  ? 'bg-[#3987FF]/25 border-[#3987FF]/45'
                  : 'bg-black/40 border-white/10 hover:bg-black/60'
              }`}
            >
              <Heart
                className={`w-6 h-6 drop-shadow ${
                  liked ? 'fill-[#3987FF] text-[#3987FF]' : 'text-white'
                }`}
                strokeWidth={1.9}
              />
            </span>
            <span className="text-[11px] font-semibold text-white tabular-nums drop-shadow">
              {formatCount(reel.likesCount ?? reel.likes.length)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenComments(reel)}
            aria-label="Open reel comments"
            className="flex flex-col items-center gap-1 min-w-[46px] min-h-[46px] justify-center active:scale-90 transition-transform"
          >
            <span className="w-11 h-11 rounded-full bg-black/40 hover:bg-black/60 backdrop-blur-md border border-white/10 flex items-center justify-center transition-colors">
              <MessageCircle className="w-6 h-6 text-white drop-shadow" strokeWidth={1.9} />
            </span>
            <span className="text-[11px] font-semibold text-white tabular-nums drop-shadow">
              {formatCount(reel.commentsCount ?? reel.comments.length)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenShare(reel)}
            aria-label="Share reel"
            className="flex flex-col items-center gap-1 min-w-[46px] min-h-[46px] justify-center active:scale-90 transition-transform"
          >
            <span className="w-11 h-11 rounded-full bg-black/40 hover:bg-black/60 backdrop-blur-md border border-white/10 flex items-center justify-center transition-colors">
              <Send className="w-5 h-5 text-white drop-shadow" strokeWidth={1.9} />
            </span>
            <span className="text-[11px] font-semibold text-white tabular-nums drop-shadow">
              {formatCount(reel.sharesCount)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => toggleSave(reel.id)}
            aria-label={saved ? 'Remove bookmark' : 'Save reel'}
            className="flex flex-col items-center min-w-[46px] min-h-[46px] justify-center active:scale-90 transition-transform"
          >
            <span
              className={`w-11 h-11 rounded-full backdrop-blur-md flex items-center justify-center border transition-colors ${
                saved
                  ? 'bg-[#3987FF]/25 border-[#3987FF]/45'
                  : 'bg-black/40 border-white/10 hover:bg-black/60'
              }`}
            >
              <Bookmark
                className={`w-5 h-5 drop-shadow ${
                  saved ? 'fill-[#3987FF] text-[#3987FF]' : 'text-white'
                }`}
                strokeWidth={1.9}
              />
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            aria-label={isPlaying ? 'Pause reel' : 'Play reel'}
            className="w-10 h-10 rounded-full bg-white/15 backdrop-blur-sm border border-white/10 flex items-center justify-center text-white hover:bg-white/25 transition-colors"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>

          {isMine ? (
            confirmingDelete ? (
              <div className="flex flex-col items-center gap-1.5 bg-black/80 backdrop-blur-sm border border-white/15 rounded-xl p-1.5">
                <button
                  type="button"
                  onClick={handleDeleteConfirm}
                  aria-label="Confirm delete reel"
                  className="px-2.5 py-1.5 rounded-lg bg-red-500 text-white text-[10px] font-semibold hover:bg-red-400 transition-colors"
                >
                  Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  aria-label="Cancel delete reel"
                  className="w-full py-1 rounded-lg bg-white/10 text-white/80 text-[10px] font-medium flex items-center justify-center hover:bg-white/20"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                aria-label="Delete reel"
                className="w-10 h-10 rounded-full flex items-center justify-center text-white/75 hover:text-red-400 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={() => onOpenReport(reel)}
              aria-label="Report reel"
              className="w-10 h-10 rounded-full flex items-center justify-center text-white/75 hover:text-white transition-colors"
            >
              <Flag className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Bottom metadata */}
        <div
          className="absolute left-4 right-20 bottom-24 md:bottom-8 z-20 space-y-2.5"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={() => onOpenProfile(author.id)}
              className="flex items-center gap-2 min-w-0 text-left"
            >
              <Avatar user={author} size="sm" showStatus isOnline={online} />
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <span className="text-sm font-semibold text-white truncate drop-shadow">
                    {author.username}
                  </span>
                  {author.isVerified && (
                    <BadgeCheck className="w-3.5 h-3.5 text-[#3987FF] shrink-0" />
                  )}
                </div>
                <span className="block text-[11px] text-white/65 leading-none mt-0.5">
                  {formatRelativeTime(reel.createdAt)}
                </span>
              </div>
            </button>
            {!isMine && (
              <button
                type="button"
                onClick={() => toggleFollow(author.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[32px] ${
                  following
                    ? 'bg-white/20 text-white hover:bg-white/30'
                    : 'bg-[#3987FF] text-white hover:bg-[#5398FF]'
                }`}
              >
                {following ? 'Following' : 'Follow'}
              </button>
            )}
          </div>

          {reel.caption && (
            <button
              type="button"
              onClick={() => hasLongCaption && setCaptionExpanded((v) => !v)}
              className={`block text-left text-[13px] text-white/95 leading-snug drop-shadow ${
                hasLongCaption ? 'cursor-pointer' : 'cursor-default'
              }`}
            >
              <span className={captionExpanded ? '' : 'line-clamp-2'}>{reel.caption}</span>
              {hasLongCaption && (
                <span className="ml-1 text-white/65 font-medium">
                  {captionExpanded ? 'less' : 'more'}
                </span>
              )}
            </button>
          )}

          <div className="flex items-center gap-3 text-xs text-white/80 min-w-0">
            {reel.audioLabel && (
              <div className="flex items-center gap-1.5 min-w-0">
                <Music2 className="w-3.5 h-3.5 shrink-0 text-[#3987FF]" />
                <span className="truncate">{reel.audioLabel}</span>
              </div>
            )}
            {reel.location && (
              <div className="flex items-center gap-1 min-w-0 text-white/70">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{reel.location}</span>
              </div>
            )}
          </div>
        </div>

        {/* Bottom real-time playback progress bar */}
        <div className="absolute bottom-[calc(60px+env(safe-area-inset-bottom,0px))] md:bottom-0 inset-x-0 h-[3px] bg-white/15 z-20">
          <div
            className="h-full bg-gradient-to-r from-[#3987FF] to-[#60A5FA] transition-[width] duration-150 ease-linear"
            style={{ width: `${Math.min(100, progress)}%` }}
          />
        </div>
      </div>
    </div>
  );
}

interface ReelsViewProps {
  onOpenComments: (post: PostItem) => void;
  onOpenShare: (post: PostItem) => void;
  onOpenProfile: (userId: string) => void;
  onOpenReport: (post: PostItem) => void;
}

export function ReelsView({
  onOpenComments,
  onOpenShare,
  onOpenProfile,
  onOpenReport,
}: ReelsViewProps) {
  const { db, isBlocked } = useApp();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(true);
  const [uploadOpen, setUploadOpen] = useState(false);
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  const reels = useMemo(
    () =>
      db.posts
        .filter((p) => p.kind === 'reel' && !isBlocked(p.authorId))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [db.posts, isBlocked]
  );

  // Clamp activeIndex if reels list shrinks (e.g. after delete)
  useEffect(() => {
    if (reels.length === 0) {
      setActiveIndex(0);
    } else if (activeIndex >= reels.length) {
      setActiveIndex(reels.length - 1);
    }
  }, [reels.length, activeIndex]);

  // Accurate active reel tracking via IntersectionObserver
  useEffect(() => {
    const root = scrollerRef.current;
    if (!root || reels.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const raw = entry.target.getAttribute('data-reel-index');
            const parsed = raw ? Number(raw) : NaN;
            if (!Number.isNaN(parsed)) {
              setActiveIndex(parsed);
            }
          }
        }
      },
      { root, threshold: 0.65 }
    );

    const nodes = root.querySelectorAll('[data-reel-index]');
    nodes.forEach((node) => observer.observe(node));

    return () => observer.disconnect();
  }, [reels.length]);

  const scrollToIndex = useCallback(
    (target: number) => {
      const root = scrollerRef.current;
      if (!root || reels.length === 0) return;
      const clamped = Math.max(0, Math.min(reels.length - 1, target));
      const el = root.querySelector(`[data-reel-index="${clamped}"]`) as HTMLElement | null;
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      setActiveIndex(clamped);
    },
    [reels.length]
  );

  // Desktop keyboard navigation (ArrowDown / ArrowUp)
  useEffect(() => {
    if (uploadOpen || reels.length <= 1) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || target?.isContentEditable) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        scrollToIndex(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeIndex, reels.length, scrollToIndex, uploadOpen]);

  return (
    <div className="relative h-[100dvh] w-full bg-[#080B12] overflow-hidden">
      {/* Persistent top overlay bar */}
      <header className="absolute top-0 inset-x-0 z-30 flex items-center justify-between px-4 md:px-6 pt-3.5 pt-safe pb-2 pointer-events-none">
        <div className="flex items-center gap-2.5 pointer-events-auto">
          <h1 className="font-display font-bold text-lg text-white tracking-tight drop-shadow">
            Reels
          </h1>
          {reels.length > 0 && (
            <span className="hidden sm:inline-block text-xs font-mono text-white/70 tabular-nums">
              {activeIndex + 1} / {reels.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 pointer-events-auto">
          {reels.length > 0 && (
            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              aria-label={isMuted ? 'Unmute reels' : 'Mute reels'}
              className="w-10 h-10 rounded-full bg-black/50 backdrop-blur-sm border border-white/10 flex items-center justify-center text-white hover:bg-black/75 transition-colors"
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="min-h-[40px] px-3.5 rounded-full bg-[#3987FF] hover:bg-[#5398FF] text-white text-xs font-semibold flex items-center gap-1.5 shadow-lg shadow-[#3987FF]/25 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Upload</span>
          </button>
        </div>
      </header>

      {/* Desktop prev/next navigation chevrons */}
      {reels.length > 1 && (
        <div className="hidden md:flex flex-col gap-2.5 absolute right-6 top-1/2 -translate-y-1/2 z-30">
          <button
            type="button"
            onClick={() => scrollToIndex(activeIndex - 1)}
            disabled={activeIndex === 0}
            aria-label="Previous reel"
            className="w-11 h-11 rounded-full bg-[#141B29]/90 border border-white/[0.1] flex items-center justify-center text-white hover:bg-[#1C2538] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronUp className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => scrollToIndex(activeIndex + 1)}
            disabled={activeIndex >= reels.length - 1}
            aria-label="Next reel"
            className="w-11 h-11 rounded-full bg-[#141B29]/90 border border-white/[0.1] flex items-center justify-center text-white hover:bg-[#1C2538] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronDown className="w-5 h-5" />
          </button>
        </div>
      )}

      {reels.length === 0 ? (
        <div className="h-full flex flex-col items-center justify-center px-6 text-center pb-20">
          <span className="w-16 h-16 rounded-2xl bg-[#141B29] border border-white/[0.08] flex items-center justify-center text-[#3987FF] mb-4">
            <Film className="w-7 h-7" />
          </span>
          <p className="text-base font-semibold text-white">No reels yet</p>
          <p className="text-sm text-[#6C7689] mt-1 max-w-xs">
            Upload a short vertical video from your gallery to start the Reels feed.
          </p>
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="mt-5 min-h-[44px] px-5 rounded-xl bg-[#3987FF] hover:bg-[#5398FF] text-white text-sm font-semibold flex items-center gap-2 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Upload your first Reel
          </button>
        </div>
      ) : (
        <div
          ref={scrollerRef}
          className="h-full w-full overflow-y-scroll snap-y snap-mandatory overscroll-y-contain scrollbar-none bg-[#080B12] scroll-smooth"
        >
          {reels.map((reel, idx) => (
            <ReelCard
              key={reel.id}
              reel={reel}
              index={idx}
              isActive={idx === activeIndex}
              isMuted={isMuted}
              onOpenComments={onOpenComments}
              onOpenShare={onOpenShare}
              onOpenProfile={onOpenProfile}
              onOpenReport={onOpenReport}
            />
          ))}
        </div>
      )}

      {uploadOpen && (
        <ReelUploadModal
          onClose={() => setUploadOpen(false)}
          onUploaded={() => scrollToIndex(0)}
        />
      )}
    </div>
  );
}
