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
