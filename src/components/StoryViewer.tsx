import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, Send, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useResolvedMediaUrl } from '../hooks/useResolvedMediaUrl';
import { formatRelativeTime } from '../services/format';
import type { StoryItem } from '../types';
import { Avatar } from './Avatar';

interface StoryViewerProps {
  authorId: string;
  onClose: () => void;
  onOpenProfile: (userId: string) => void;
}

const STORY_DURATION_MS = 5500;

export function StoryViewer({ authorId, onClose, onOpenProfile }: StoryViewerProps) {
  const {
    db,
    currentUser,
    getUserById,
    isBlocked,
    markStoryViewed,
    deleteStory,
    getOrCreateConversation,
    sendMessage,
    showToast,
  } = useApp();

  const availableAuthors = Array.from(
    new Set(db.stories.filter((s) => !isBlocked(s.authorId)).map((s) => s.authorId))
  );
  const startIdx = availableAuthors.indexOf(authorId);
  const [authorIndex, setAuthorIndex] = useState(startIdx >= 0 ? startIdx : 0);
  const [storyIndex, setStoryIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [mediaLoaded, setMediaLoaded] = useState(false);
  const [reply, setReply] = useState('');
  const [progress, setProgress] = useState(0);

  const activeAuthorId = availableAuthors[authorIndex] ?? authorId;
  const authorStories: StoryItem[] = db.stories.filter((s) => s.authorId === activeAuthorId);
  const currentStory = authorStories[storyIndex] ?? authorStories[0];
  const author = getUserById(activeAuthorId);
  const resolvedMedia = useResolvedMediaUrl(
    currentStory?.mediaUrl ?? '',
    currentStory?.mediaDbKey
  );

  useEffect(() => {
    if (!currentStory) {
      onClose();
      return;
    }
    markStoryViewed(currentStory.id);
    setProgress(0);
    setMediaLoaded(false);
  }, [currentStory?.id]);

  const goNext = () => {
    if (storyIndex + 1 < authorStories.length) {
      setStoryIndex((i) => i + 1);
      setProgress(0);
    } else if (authorIndex + 1 < availableAuthors.length) {
      setAuthorIndex((i) => i + 1);
      setStoryIndex(0);
      setProgress(0);
    } else {
      onClose();
    }
  };

  const goPrev = () => {
    if (storyIndex > 0) {
      setStoryIndex((i) => i - 1);
      setProgress(0);
    } else if (authorIndex > 0) {
      setAuthorIndex((i) => i - 1);
      setStoryIndex(0);
      setProgress(0);
    }
  };

  useEffect(() => {
    if (!currentStory || isPaused) return;
    const stepMs = 100;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + (stepMs / STORY_DURATION_MS) * 100;
        if (next >= 100) {
          window.clearInterval(timer);
          goNext();
          return 100;
        }
        return next;
      });
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [currentStory?.id, isPaused, authorIndex, storyIndex, authorStories.length, availableAuthors.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') goNext();
      if (e.key === 'ArrowLeft') goPrev();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!currentStory || !author) return null;

  const isMine = currentUser?.id === author.id;

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reply.trim();
    if (!trimmed || !currentUser || isMine) return;
    const conv = getOrCreateConversation(author.id);
    if (conv) {
      sendMessage(conv.id, `Replied to your story: ${trimmed}`);
      setReply('');
      showToast(`Reply sent to @${author.username}`, 'success');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#05070B]/96 backdrop-blur-lg flex items-center justify-center animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={`${author.displayName}'s story`}
    >
      {/* Desktop prev button */}
      <button
        type="button"
        onClick={goPrev}
        disabled={authorIndex === 0 && storyIndex === 0}
        aria-label="Previous story"
        className="hidden md:flex absolute left-8 w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-25 items-center justify-center text-white transition-all"
      >
        <ChevronLeft className="w-6 h-6" />
      </button>

      <div className="relative w-full h-full md:w-[420px] md:h-[min(88vh,780px)] md:rounded-3xl overflow-hidden bg-[#0E131D] md:border md:border-white/[0.1] shadow-[0_24px_80px_rgba(0,0,0,0.75)] flex flex-col">
        {/* Progress bars */}
        <div className="absolute top-0 left-0 right-0 z-20 px-3 pt-3 pt-safe flex gap-1.5">
          {authorStories.map((s, idx) => (
            <div key={s.id} className="h-[3px] flex-1 rounded-full bg-white/25 overflow-hidden">
              <div
                className="h-full bg-[#3987FF] origin-left transition-[width] duration-100 ease-linear"
                style={{
                  width:
                    idx < storyIndex
                      ? '100%'
                      : idx === storyIndex
                        ? `${Math.min(100, progress)}%`
                        : '0%',
                }}
              />
            </div>
          ))}
        </div>

        {/* Top header */}
        <div className="absolute top-6 left-0 right-0 z-20 px-3.5 pt-safe flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenProfile(author.id);
            }}
            className="flex items-center gap-2.5 min-w-0 text-left group"
          >
            <Avatar user={author} size="sm" ring="unseen" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate drop-shadow group-hover:text-[#60A5FA] transition-colors">
                {author.username}
              </p>
              <p className="text-[11px] text-white/75 tabular-nums">
                {formatRelativeTime(currentStory.createdAt)}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setIsPaused((p) => !p)}
              aria-label={isPaused ? 'Resume story' : 'Pause story'}
              className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-white/90 hover:bg-white/15 transition-colors"
            >
              {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </button>
            {isMine && (
              <button
                type="button"
                onClick={() => {
                  deleteStory(currentStory.id);
                  if (authorStories.length <= 1) onClose();
                }}
                aria-label="Delete story"
                className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-white/90 hover:bg-red-500/30 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close story viewer"
              className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-white/90 hover:bg-white/15 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Top scrim for readability */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/80 via-black/35 to-transparent z-10" />

        {/* Story Media */}
        <div className="relative flex-1 bg-[#080B12] flex items-center justify-center overflow-hidden">
          {!mediaLoaded && (
            <div className="absolute inset-0 skeleton" aria-hidden="true" />
          )}

          {currentStory.mediaKind === 'video' && resolvedMedia ? (
            <video
              src={resolvedMedia}
              className={`w-full h-full object-cover transition-opacity duration-300 ${
                mediaLoaded ? 'opacity-100' : 'opacity-0'
              }`}
              autoPlay
              loop
              muted
              playsInline
              onLoadedData={() => setMediaLoaded(true)}
            />
          ) : (
            <img
              src={resolvedMedia || currentStory.mediaUrl}
              alt={currentStory.caption ?? `${author.username} story`}
              referrerPolicy="no-referrer"
              onLoad={() => setMediaLoaded(true)}
              onError={() => setMediaLoaded(true)}
              className={`w-full h-full object-cover transition-opacity duration-300 ${
                mediaLoaded ? 'opacity-100' : 'opacity-0'
              }`}
            />
          )}

          {/* Left/Right tap navigation zones */}
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous"
            className="absolute inset-y-24 left-0 w-1/3 z-10 focus:outline-none"
          />
          <button
            type="button"
            onClick={goNext}
            aria-label="Next"
            className="absolute inset-y-24 right-0 w-2/3 z-10 focus:outline-none"
          />
        </div>

        {/* Bottom scrim & caption/reply */}
        <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/90 via-black/55 to-transparent pt-20 pb-5 pb-safe px-4">
          {currentStory.caption && (
            <p className="text-sm text-white/95 mb-3 leading-relaxed drop-shadow">
              {currentStory.caption}
            </p>
          )}
          {!isMine && currentUser && (
            <form onSubmit={handleSendReply} className="flex items-center gap-2">
              <input
                type="text"
                value={reply}
                onFocus={() => setIsPaused(true)}
                onBlur={() => setIsPaused(false)}
                onChange={(e) => setReply(e.target.value)}
                placeholder={`Reply to ${author.username}...`}
                className="flex-1 h-11 px-4 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-sm text-white placeholder:text-white/60 focus:border-[#3987FF] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!reply.trim()}
                aria-label="Send reply"
                className="w-11 h-11 rounded-full bg-[#3987FF] hover:bg-[#5398FF] disabled:bg-white/15 disabled:text-white/40 flex items-center justify-center text-white transition-colors shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Desktop next button */}
      <button
        type="button"
        onClick={goNext}
        aria-label="Next story"
        className="hidden md:flex absolute right-8 w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 items-center justify-center text-white transition-colors"
      >
        <ChevronRight className="w-6 h-6" />
      </button>
    </div>
  );
}
