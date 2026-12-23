export function extractMentions(text: string): string[] {
  return [...new Set(text.match(/@[\w]+/g) || [])];
}

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map(part => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}
export function formatRelativeTime(date: string | Date): string {
  const time = new Date(date).getTime();
  const diff = Date.now() - time;

  const minutes = Math.floor(diff / 60000);

  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}
