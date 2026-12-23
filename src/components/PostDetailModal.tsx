import { useEffect } from 'react';
import { Clapperboard, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { PostItem } from '../types';
import { PostCard } from './PostCard';

interface PostDetailModalProps {
  postId: string;
  onClose: () => void;
  onOpenComments: (post: PostItem) => void;
  onOpenShare: (post: PostItem) => void;
  onOpenProfile: (userId: string) => void;
  onOpenReport: (post: PostItem) => void;
  onOpenInReels?: (post: PostItem) => void;
}

export function PostDetailModal({
  postId,
  onClose,
  onOpenComments,
  onOpenShare,
  onOpenProfile,
  onOpenReport,
  onOpenInReels,
}: PostDetailModalProps) {
  const { db } = useApp();
  const post = db.posts.find((p) => p.id === postId);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (!post) onClose();
  }, [post, onClose]);

  if (!post) return null;

  return (
    <div
      className="fixed inset-0 z-40 bg-black/80 backdrop-blur-sm flex items-end md:items-center justify-center md:p-6 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={post.kind === 'reel' ? 'Reel details' : 'Post details'}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-[560px] max-h-[92dvh] bg-[#080B12] border border-white/[0.1] rounded-t-3xl md:rounded-2xl flex flex-col overflow-hidden animate-sheet-up"
      >
        <div className="md:hidden w-10 h-1 bg-white/20 rounded-full mx-auto mt-3 shrink-0" />

        <header className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08] shrink-0">
          <div className="flex items-center gap-2">
            <h2 className="font-display font-semibold text-sm text-white">
              {post.kind === 'reel' ? 'Reel' : 'Post'}
            </h2>
            {post.kind === 'reel' && onOpenInReels && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenInReels(post);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#3987FF]/15 text-[#3987FF] text-[11px] font-semibold hover:bg-[#3987FF]/25 transition-colors"
              >
                <Clapperboard className="w-3 h-3" />
                Watch full screen
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close post"
            className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[#9BA5B7] hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto pb-safe">
          <PostCard
            post={post}
            onOpenComments={onOpenComments}
            onOpenShare={onOpenShare}
            onOpenProfile={(uid) => {
              onClose();
              onOpenProfile(uid);
            }}
            onOpenReport={onOpenReport}
          />
        </div>
      </div>
    </div>
  );
}
