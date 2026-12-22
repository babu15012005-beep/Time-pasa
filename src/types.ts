export type NavTab = 'home' | 'reels' | 'create' | 'chat' | 'profile';

export type MediaKind = 'image' | 'video';

export type ContentKind = 'post' | 'reel' | 'story';

export type MessageAudience = 'everyone' | 'followers' | 'nobody';

export type FollowPolicy = 'everyone' | 'approval';

export interface PrivacySettings {
  isPrivateAccount: boolean;
  whoCanFollow: FollowPolicy;
  showActivityStatus: boolean;
  allowMessagesFrom: MessageAudience;
  allowComments: boolean;
  hideLikeCounts: boolean;
}

export interface UserAccount {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl?: string;
  avatarInitials: string;
  avatarTone: string;
  email?: string;
  emailVerified?: boolean;
  isFirebaseBacked?: boolean;
  passwordHash?: string;
  passwordSalt?: string;
  isDemoSeed: boolean;
  isVerified?: boolean;
  followers: string[];
  following: string[];
  followersCount?: number;
  followingCount?: number;
  postsCount?: number;
  blockedUserIds: string[];
  privacy: PrivacySettings;
  isDeactivated?: boolean;
  deactivatedAt?: string;
  isOnline?: boolean;
  lastSeenAt?: string;
  createdAt: string;
}

export interface FollowRequest {
  id: string;
  fromId: string;
  toId: string;
  createdAt: string;
}

export interface PostComment {
  id: string;
  authorId: string;
  text: string;
  createdAt: string;
}

export interface PostItem {
  id: string;
  authorId: string;
  kind: 'post' | 'reel';
  mediaKind: MediaKind;
  mediaUrl: string;
  storagePath?: string;
  mediaDbKey?: string;
  posterUrl?: string;
  caption: string;
  location?: string;
  audioLabel?: string;
  durationSec?: number;
  likes: string[];
  likesCount?: number;
  comments: PostComment[];
  commentsCount?: number;
  savedBy: string[];
  sharesCount: number;
  commentsDisabled?: boolean;
  createdAt: string;
  isLocalUpload?: boolean;
}

export interface StoryItem {
  id: string;
  authorId: string;
  mediaKind: MediaKind;
  mediaUrl: string;
  storagePath?: string;
  mediaDbKey?: string;
  caption?: string;
  viewedBy: string[];
  createdAt: string;
  isLocalUpload?: boolean;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  text: string;
  sharedPostId?: string;
  createdAt: string;
  readBy: string[];
}

export interface Conversation {
  id: string;
  participantIds: [string, string];
  messages: ChatMessage[];
  lastMessageText?: string;
  lastMessageSenderId?: string;
  unreadBy?: string[];
  updatedAt: string;
}

export interface MessageNotification {
  id: string;
  chatId: string;
  senderId: string;
  text: string;
  createdAt: string;
}

export type NotificationType = 'like' | 'comment' | 'follow' | 'message' | 'mention';

export interface NotificationPreferences {
  enabled: boolean;
  likes: boolean;
  comments: boolean;
  follows: boolean;
  messages: boolean;
  mentions: boolean;
}

export interface AppNotification {
  id: string;
  recipientId: string;
  actorId: string;
  type: NotificationType;
  text: string;
  targetId: string;
  read: boolean;
  createdAt: string;
}

export type SearchHistoryKind = 'query' | 'user' | 'hashtag';

export interface SearchHistoryEntry {
  id: string;
  userId: string;
  kind: SearchHistoryKind;
  term: string;
  targetUserId?: string;
  createdAt: string;
}

export interface ReportRecord {
  id: string;
  reporterId: string;
  targetType: 'user' | 'post' | 'reel' | 'story';
  targetId: string;
  targetUserId: string;
  reason: string;
  details?: string;
  createdAt: string;
}

export interface BackendCapability {
  id: string;
  label: string;
  mode: 'firebase-live' | 'local-demo' | 'backend-required';
  detail: string;
}

export interface AppDatabase {
  version: number;
  users: UserAccount[];
  posts: PostItem[];
  stories: StoryItem[];
  conversations: Conversation[];
  reports: ReportRecord[];
  activeUserId: string | null;
}
