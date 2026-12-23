import { Plus } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { StoryItem } from '../types';
import { Avatar } from './Avatar';

interface StoryStripProps {
  onOpenStory: (authorId: string) => void;
  onAddStory: () => void;
}

export function StoryStrip({ onOpenStory, onAddStory }: StoryStripProps) {
  const { db, currentUser, getUserById, isBlocked } = useApp();

  const groupedByAuthor = new Map<string, StoryItem[]>();
  for (const story of db.stories) {
    if (isBlocked(story.authorId)) continue;
    const list = groupedByAuthor.get(story.authorId) ?? [];
    list.push(story);
    groupedByAuthor.set(story.authorId, list);
  }

  const myStories = currentUser ? groupedByAuthor.get(currentUser.id) ?? [] : [];
  const otherAuthors = Array.from(groupedByAuthor.entries()).filter(
    ([authorId]) => authorId !== currentUser?.id
  );

  // Unseen stories first for immediate attention
  otherAuthors.sort(([, a], [, b]) => {
    const aUnseen = a.some((s) => !currentUser || !s.viewedBy.includes(currentUser.id));
    const bUnseen = b.some((s) => !currentUser || !s.viewedBy.includes(currentUser.id));
    if (aUnseen === bUnseen) return 0;
    return aUnseen ? -1 : 1;
  });

  return (
    <section
      aria-label="Stories"
      className="flex gap-3.5 overflow-x-auto scrollbar-none snap-x snap-mandatory px-4 md:px-0 py-4 border-b border-white/[0.07]"
    >
      {/* Current user story trigger */}
      <div className="flex flex-col items-center gap-1.5 shrink-0 w-[74px] snap-start">
        <div className="relative p-[2px]">
          <button
            type="button"
            onClick={() => {
              if (myStories.length > 0 && currentUser) {
                onOpenStory(currentUser.id);
              } else {
                onAddStory();
              }
            }}
            aria-label={myStories.length > 0 ? 'View your story' : 'Add a story'}
            className="block rounded-full active:scale-95 transition-transform duration-150"
          >
            <Avatar
              user={currentUser ?? undefined}
              size="lg"
              ring={myStories.length > 0 ? 'unseen' : 'none'}
              className={myStories.length > 0 ? 'shadow-[0_0_20px_rgba(57,135,255,0.25)] rounded-full' : ''}
            />
          </button>
          <button
            type="button"
            onClick={onAddStory}
            aria-label="Create new story"
            className="absolute bottom-0 right-0 w-6 h-6 rounded-full bg-gradient-to-br from-[#3987FF] to-[#1D4ED8] border-2 border-[#080B12] flex items-center justify-center text-white hover:brightness-110 active:scale-90 transition-all shadow-md"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2.75} />
          </button>
        </div>
        <span className="text-[11px] font-medium text-[#CBD5E1] truncate w-full text-center">
          Your story
        </span>
      </div>

      {/* Other users' stories */}
      {otherAuthors.map(([authorId, stories]) => {
        const author = getUserById(authorId);
        if (!author) return null;
        const hasUnseen = stories.some(
          (s) => !currentUser || !s.viewedBy.includes(currentUser.id)
        );
        return (
          <button
            key={authorId}
            type="button"
            onClick={() => onOpenStory(authorId)}
            className="flex flex-col items-center gap-1.5 shrink-0 w-[74px] snap-start group active:scale-95 transition-transform duration-150"
          >
            <div className="p-[2px]">
              <Avatar
                user={author}
                size="lg"
                ring={hasUnseen ? 'unseen' : 'seen'}
                className={
                  hasUnseen
                    ? 'rounded-full shadow-[0_0_20px_rgba(57,135,255,0.28)] group-hover:scale-[1.03] transition-transform'
                    : 'opacity-85 group-hover:opacity-100 transition-opacity'
                }
              />
            </div>
            <span
              className={`text-[11px] truncate w-full text-center transition-colors ${
                hasUnseen
                  ? 'text-[#F2F5FB] font-medium'
                  : 'text-[#7C879B] group-hover:text-[#CBD5E1]'
              }`}
            >
              {author.username}
            </span>
          </button>
        );
      })}
    </section>
  );
}
