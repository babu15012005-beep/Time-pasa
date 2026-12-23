import { useState } from 'react';
import { Send, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatRelativeTime } from '../services/format';
import { Avatar } from './Avatar';

interface CommentSheetProps {
  postId: string;
  onClose: () => void;
  onOpenProfile: (userId: string) => void;
}

export function CommentSheet({ postId, onClose, onOpenProfile }: CommentSheetProps) {
  const { db, currentUser, getUserById, isBlocked, addComment, deleteComment } = useApp();
  const [text, setText] = useState('');

  const post = db.posts.find((p) => p.id === postId);
  if (!post) return null;

  const visibleComments = post.comments.filter((c) => !isBlocked(c.authorId));
  const postAuthor = getUserById(post.authorId);
  const isOwner = currentUser?.id === post.authorId;
  const commentsBlocked =
    !isOwner && (Boolean(post.commentsDisabled) || postAuthor?.privacy.allowComments === false);
  const commentsNotice = post.commentsDisabled
    ? 'Comments are turned off for this post'
    : postAuthor?.privacy.allowComments === false
      ? `Comments are turned off by @${postAuthor.username}`
      : 'Add a comment...';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || commentsBlocked) return;
    addComment(post.id, text);
    setText('');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end md:items-center justify-center animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Comments"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-lg max-h-[82vh] bg-[#0E131D] border border-white/[0.1] rounded-t-3xl md:rounded-2xl flex flex-col animate-sheet-up overflow-hidden"
      >
        <div className="md:hidden w-10 h-1 bg-white/20 rounded-full mx-auto mt-3" />

        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.08]">
          <h2 className="font-display font-semibold text-base text-white">
            Comments <span className="text-[#6C7689] font-normal tabular-nums">· {visibleComments.length}</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comments"
            className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[#9BA5B7] hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {visibleComments.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm text-[#9BA5B7]">No comments yet.</p>
              <p className="text-xs text-[#6C7689] mt-1">Start the conversation below.</p>
            </div>
          ) : (
            visibleComments.map((comment) => {
              const author = getUserById(comment.authorId);
              if (!author) return null;
              const canDelete =
                currentUser?.id === comment.authorId || currentUser?.id === post.authorId;

              return (
                <div key={comment.id} className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenProfile(author.id);
                    }}
                    className="shrink-0"
                  >
                    <Avatar user={author} size="sm" />
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenProfile(author.id);
                        }}
                        className="text-sm font-semibold text-white hover:text-[#3987FF]"
                      >
                        {author.username}
                      </button>
                      <span className="text-[11px] text-[#6C7689] tabular-nums">
                        {formatRelativeTime(comment.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm text-[#DDE3EE] mt-0.5 leading-relaxed break-words">
                      {comment.text}
                    </p>
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => deleteComment(post.id, comment.id)}
                      aria-label="Delete comment"
                      className="min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center text-[#6C7689] hover:text-red-400 hover:bg-white/[0.05] shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="border-t border-white/[0.08] px-4 py-3 pb-safe flex items-center gap-2.5 bg-[#0E131D]"
        >
          <Avatar user={currentUser ?? undefined} size="sm" />
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={commentsNotice}
            disabled={commentsBlocked}
            maxLength={400}
            className="flex-1 h-11 px-4 rounded-full bg-[#141B29] border border-white/[0.08] text-sm text-white placeholder:text-[#6C7689] focus:border-[#3987FF] focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!text.trim() || commentsBlocked}
            aria-label="Post comment"
            className="w-11 h-11 rounded-full bg-[#3987FF] disabled:bg-white/10 disabled:text-[#6C7689] flex items-center justify-center text-white transition-colors shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
