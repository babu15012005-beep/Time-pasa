import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { makeId } from './crypto';
import type {
  AppNotification,
  ChatMessage,
  Conversation,
  FollowPolicy,
  FollowRequest,
  MediaKind,
  MessageAudience,
  NotificationType,
  PostComment,
  PostItem,
  PrivacySettings,
  ReportRecord,
  SearchHistoryEntry,
  SearchHistoryKind,
  StoryItem,
  UserAccount,
} from '../types';

const DEFAULT_PRIVACY: PrivacySettings = {
  isPrivateAccount: false,
  whoCanFollow: 'everyone',
  showActivityStatus: true,
  allowMessagesFrom: 'everyone',
  allowComments: true,
  hideLikeCounts: false,
};

function toIso(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

export function getChatId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('__');
}

export function docToUserAccount(data: Record<string, unknown>, id: string): UserAccount {
  return {
    id: String(data.uid ?? id),
    username: String(data.username ?? 'user'),
    displayName: String(data.displayName ?? 'TIME PASS User'),
    bio: String(data.bio ?? ''),
    avatarUrl: typeof data.avatarUrl === 'string' && data.avatarUrl ? data.avatarUrl : undefined,
    avatarInitials: String(data.avatarInitials ?? 'TP'),
    avatarTone: String(data.avatarTone ?? '#3987FF'),
    isFirebaseBacked: true,
    isDemoSeed: false,
    followers: [],
    following: [],
    blockedUserIds: [],
    privacy: {
      ...DEFAULT_PRIVACY,
      isPrivateAccount: Boolean(data.isPrivateAccount),
      whoCanFollow: (data.whoCanFollow === 'approval' ? 'approval' : 'everyone') as FollowPolicy,
      allowMessagesFrom:
        data.allowMessagesFrom === 'followers' || data.allowMessagesFrom === 'nobody'
          ? (data.allowMessagesFrom as MessageAudience)
          : 'everyone',
      allowComments: data.allowComments !== undefined ? Boolean(data.allowComments) : true,
    },
    isDeactivated: Boolean(data.isDeactivated),
    deactivatedAt:
      data.deactivatedAt instanceof Timestamp
        ? data.deactivatedAt.toDate().toISOString()
        : typeof data.deactivatedAt === 'string' && data.deactivatedAt
          ? data.deactivatedAt
          : undefined,
    isOnline: data.isOnline === true,
    lastSeenAt:
      data.lastSeenAt instanceof Timestamp
        ? data.lastSeenAt.toDate().toISOString()
        : typeof data.lastSeenAt === 'string' && data.lastSeenAt
          ? data.lastSeenAt
          : undefined,
    createdAt: toIso(data.createdAt),
  };
}

// ---- Public Users (Search & Directory) ----
export async function fetchPublicUsers(): Promise<UserAccount[]> {
  try {
    const q = query(
      collection(db, 'users'),
      where('isPrivateAccount', '==', false),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => docToUserAccount(d.data(), d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export function subscribePublicUsers(
  onData: (users: UserAccount[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'users'),
    where('isPrivateAccount', '==', false),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => docToUserAccount(d.data(), d.id)));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'users')
  );
}

export async function setUserPresenceDoc(
  userId: string,
  isOnline: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', userId), {
      isOnline,
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    // Presence updates are best-effort; avoid crashing UI on transient network blips
    console.warn('Could not update presence:', error);
  }
}

export async function fetchUserById(uid: string): Promise<UserAccount | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return docToUserAccount(snap.data(), snap.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }
}

// ---- Posts & Reels Collection ----
export function subscribePublicPosts(
  onData: (posts: PostItem[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'posts'),
    where('isPublic', '==', true),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: PostItem[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          authorId: String(data.authorId ?? ''),
          kind: data.kind === 'reel' ? 'reel' : 'post',
          mediaKind: data.mediaKind === 'video' ? 'video' : 'image',
          mediaUrl: String(data.mediaUrl ?? ''),
          storagePath: typeof data.storagePath === 'string' && data.storagePath ? data.storagePath : undefined,
          mediaDbKey: typeof data.mediaDbKey === 'string' && data.mediaDbKey ? data.mediaDbKey : undefined,
          posterUrl: data.mediaKind === 'image' ? String(data.mediaUrl ?? '') : undefined,
          caption: String(data.caption ?? ''),
          location: typeof data.location === 'string' && data.location ? data.location : undefined,
          audioLabel: typeof data.audioLabel === 'string' && data.audioLabel ? data.audioLabel : undefined,
          commentsDisabled: Boolean(data.commentsDisabled),
          likes: [],
          comments: [],
          savedBy: [],
          sharesCount: Number(data.sharesCount ?? 0),
          // Preserve server-side counts using numeric helper fields on PostItem via likesCount/commentsCount metadata
          createdAt: toIso(data.createdAt),
          isLocalUpload: Boolean(data.mediaDbKey && !data.storagePath),
        };
      });
      // Attach numeric counts cleanly
      const enriched = items.map((item, idx) => {
        const raw = snap.docs[idx].data();
        return Object.assign(item, {
          likesCount: Number(raw.likesCount ?? 0),
          commentsCount: Number(raw.commentsCount ?? 0),
        });
      });
      enriched.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      onData(enriched);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'posts')
  );
}

export async function createPostDoc(input: {
  authorId: string;
  kind: 'post' | 'reel';
  mediaKind: MediaKind;
  mediaUrl: string;
  storagePath?: string;
  mediaDbKey?: string;
  caption: string;
  location?: string;
  audioLabel?: string;
  commentsDisabled?: boolean;
}): Promise<string> {
  const id = makeId(input.kind === 'reel' ? 'r' : 'p');
  const payload: Record<string, unknown> = {
    authorId: input.authorId,
    kind: input.kind,
    mediaKind: input.mediaKind,
    mediaUrl: input.mediaUrl.slice(0, 350000),
    caption: input.caption.trim().slice(0, 500),
    commentsDisabled: Boolean(input.commentsDisabled),
    likesCount: 0,
    commentsCount: 0,
    sharesCount: 0,
    isPublic: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.storagePath) payload.storagePath = input.storagePath.slice(0, 240);
  if (input.mediaDbKey) payload.mediaDbKey = input.mediaDbKey.slice(0, 128);
  if (input.location?.trim()) payload.location = input.location.trim().slice(0, 60);
  if (input.audioLabel?.trim()) payload.audioLabel = input.audioLabel.trim().slice(0, 60);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'posts', id), payload);
    batch.update(doc(db, 'users', input.authorId), {
      postsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `posts/${id}`);
  }
}

export async function updatePostDoc(
  postId: string,
  patch: { caption?: string; location?: string; commentsDisabled?: boolean }
): Promise<void> {
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.caption !== undefined) payload.caption = patch.caption.trim().slice(0, 500);
  if (patch.location !== undefined) payload.location = patch.location.trim().slice(0, 60);
  if (patch.commentsDisabled !== undefined) payload.commentsDisabled = patch.commentsDisabled;
  try {
    await updateDoc(doc(db, 'posts', postId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `posts/${postId}`);
  }
}

export async function deletePostDoc(postId: string, authorId: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'posts', postId));
    batch.update(doc(db, 'users', authorId), {
      postsCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `posts/${postId}`);
  }
}

export async function incrementPostShare(postId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'posts', postId), {
      sharesCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `posts/${postId}`);
  }
}

// ---- Likes Collection ({postId}_{userId}) ----
export async function fetchMyLikes(userId: string): Promise<string[]> {
  try {
    const q = query(
      collection(db, 'likes'),
      where('userId', '==', userId),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => String(d.data().postId ?? ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'likes');
  }
}

export async function toggleLikeDoc(
  postId: string,
  userId: string,
  currentlyLiked: boolean
): Promise<void> {
  const likeId = `${postId}_${userId}`;
  const batch = writeBatch(db);
  if (currentlyLiked) {
    batch.delete(doc(db, 'likes', likeId));
    batch.update(doc(db, 'posts', postId), {
      likesCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(doc(db, 'likes', likeId), {
      postId,
      userId,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'posts', postId), {
      likesCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `likes/${likeId}`);
  }
}

// ---- Saves Subcollection (users/{uid}/saves/{postId}) ----
export async function fetchMySaves(userId: string): Promise<string[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users', userId, 'saves'), limit(200)));
    return snap.docs.map((d) => d.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${userId}/saves`);
  }
}

export async function toggleSaveDoc(
  userId: string,
  postId: string,
  currentlySaved: boolean
): Promise<void> {
  const ref = doc(db, 'users', userId, 'saves', postId);
  try {
    if (currentlySaved) {
      await deleteDoc(ref);
    } else {
      await setDoc(ref, {
        userId,
        postId,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${userId}/saves/${postId}`);
  }
}

// ---- Comments Collection ----
export function subscribePublicComments(
  onData: (byPost: Record<string, PostComment[]>) => void
): Unsubscribe {
  const q = query(
    collection(db, 'comments'),
    where('isPublic', '==', true),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const grouped: Record<string, PostComment[]> = {};
      for (const d of snap.docs) {
        const data = d.data();
        const postId = String(data.postId ?? '');
        if (!postId) continue;
        if (!grouped[postId]) grouped[postId] = [];
        grouped[postId].push({
          id: d.id,
          authorId: String(data.authorId ?? ''),
          text: String(data.text ?? ''),
          createdAt: toIso(data.createdAt),
        });
      }
      for (const key of Object.keys(grouped)) {
        grouped[key].sort(
          (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        );
      }
      onData(grouped);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'comments')
  );
}

export async function addCommentDoc(input: {
  postId: string;
  postAuthorId: string;
  authorId: string;
  text: string;
}): Promise<string> {
  const commentId = makeId('c');
  const batch = writeBatch(db);
  batch.set(doc(db, 'comments', commentId), {
    postId: input.postId,
    postAuthorId: input.postAuthorId,
    authorId: input.authorId,
    text: input.text.trim().slice(0, 400),
    isPublic: true,
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'posts', input.postId), {
    commentsCount: increment(1),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    return commentId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `comments/${commentId}`);
  }
}

export async function deleteCommentDoc(postId: string, commentId: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'comments', commentId));
  batch.update(doc(db, 'posts', postId), {
    commentsCount: increment(-1),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `comments/${commentId}`);
  }
}

// ---- Followers Collection ({followerId}_{followingId}) ----
export async function fetchMyFollowRelations(userId: string): Promise<{
  followingIds: string[];
  followerIds: string[];
}> {
  try {
    const [followingSnap, followersSnap] = await Promise.all([
      getDocs(
        query(collection(db, 'followers'), where('followerId', '==', userId), limit(200))
      ),
      getDocs(
        query(collection(db, 'followers'), where('followingId', '==', userId), limit(200))
      ),
    ]);
    return {
      followingIds: followingSnap.docs.map((d) => String(d.data().followingId ?? '')),
      followerIds: followersSnap.docs.map((d) => String(d.data().followerId ?? '')),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'followers');
  }
}

export const fetchUserFollowRelations = fetchMyFollowRelations;

export async function toggleFollowDoc(
  followerId: string,
  followingId: string,
  currentlyFollowing: boolean
): Promise<void> {
  const followId = `${followerId}_${followingId}`;
  const batch = writeBatch(db);
  if (currentlyFollowing) {
    batch.delete(doc(db, 'followers', followId));
    batch.update(doc(db, 'users', followerId), {
      followingCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', followingId), {
      followersCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(doc(db, 'followers', followId), {
      followerId,
      followingId,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', followerId), {
      followingCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', followingId), {
      followersCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `followers/${followId}`);
  }
}

// ---- Stories Collection ----
export function subscribePublicStories(onData: (stories: StoryItem[]) => void): Unsubscribe {
  const q = query(
    collection(db, 'stories'),
    where('isPublic', '==', true),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: StoryItem[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          authorId: String(data.authorId ?? ''),
          mediaKind: data.mediaKind === 'video' ? 'video' : 'image',
          mediaUrl: String(data.mediaUrl ?? ''),
          storagePath: typeof data.storagePath === 'string' && data.storagePath ? data.storagePath : undefined,
          mediaDbKey: typeof data.mediaDbKey === 'string' && data.mediaDbKey ? data.mediaDbKey : undefined,
          caption: typeof data.caption === 'string' && data.caption ? data.caption : undefined,
          viewedBy: [],
          createdAt: toIso(data.createdAt),
          isLocalUpload: Boolean(data.mediaDbKey && !data.storagePath),
        };
      });
      items.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'stories')
  );
}

export async function createStoryDoc(input: {
  authorId: string;
  mediaKind: MediaKind;
  mediaUrl: string;
  storagePath?: string;
  mediaDbKey?: string;
  caption?: string;
}): Promise<string> {
  const id = makeId('s');
  const payload: Record<string, unknown> = {
    authorId: input.authorId,
    mediaKind: input.mediaKind,
    mediaUrl: input.mediaUrl.slice(0, 350000),
    caption: (input.caption ?? '').trim().slice(0, 200),
    isPublic: true,
    createdAt: serverTimestamp(),
  };
  if (input.storagePath) payload.storagePath = input.storagePath.slice(0, 240);
  if (input.mediaDbKey) payload.mediaDbKey = input.mediaDbKey.slice(0, 128);
  try {
    await setDoc(doc(db, 'stories', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `stories/${id}`);
  }
}

export async function deleteStoryDoc(storyId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'stories', storyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `stories/${storyId}`);
  }
}

export interface ChatSummary {
  id: string;
  participantIds: [string, string];
  lastMessageText: string;
  lastMessageSenderId: string;
  unreadBy: string[];
  updatedAt: string;
}

// ---- Chats & Messages Collections ----
export function subscribeMyChats(
  userId: string,
  onData: (chats: ChatSummary[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'chats'),
    where('participantIds', 'array-contains', userId),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data();
        const ids = Array.isArray(data.participantIds)
          ? (data.participantIds.map(String) as [string, string])
          : ([userId, userId] as [string, string]);
        return {
          id: d.id,
          participantIds: ids,
          lastMessageText: String(data.lastMessageText ?? ''),
          lastMessageSenderId: String(data.lastMessageSenderId ?? ''),
          unreadBy: Array.isArray(data.unreadBy) ? data.unreadBy.map(String) : [],
          updatedAt: toIso(data.updatedAt),
        };
      });
      list.sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'chats')
  );
}

export function subscribeChatMessages(
  chatId: string,
  onData: (messages: ChatMessage[]) => void
): Unsubscribe {
  const q = query(collection(db, 'chats', chatId, 'messages'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const msgs: ChatMessage[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          senderId: String(data.senderId ?? ''),
          text: String(data.text ?? ''),
          sharedPostId:
            typeof data.sharedPostId === 'string' && data.sharedPostId
              ? data.sharedPostId
              : undefined,
          createdAt: toIso(data.createdAt),
          readBy: [String(data.senderId ?? '')],
        };
      });
      msgs.sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
      onData(msgs);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, `chats/${chatId}/messages`)
  );
}

export async function ensureChatDoc(uidA: string, uidB: string): Promise<string> {
  const chatId = getChatId(uidA, uidB);
  const ref = doc(db, 'chats', chatId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        participantIds: [uidA, uidB].sort(),
        lastMessageText: '',
        lastMessageSenderId: '',
        unreadBy: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return chatId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `chats/${chatId}`);
  }
}

export async function sendChatMessageDoc(input: {
  chatId: string;
  senderId: string;
  recipientId: string;
  text: string;
  sharedPostId?: string;
}): Promise<string> {
  const messageId = makeId('m');
  const trimmed = input.text.trim().slice(0, 800);
  const msgData: Record<string, unknown> = {
    senderId: input.senderId,
    text: trimmed,
    createdAt: serverTimestamp(),
  };
  if (input.sharedPostId) {
    msgData.sharedPostId = input.sharedPostId.slice(0, 128);
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'chats', input.chatId, 'messages', messageId), msgData);
  batch.update(doc(db, 'chats', input.chatId), {
    lastMessageText: (trimmed || 'Shared a post').slice(0, 500),
    lastMessageSenderId: input.senderId,
    unreadBy: [input.recipientId],
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    return messageId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `chats/${input.chatId}/messages/${messageId}`);
  }
}

export async function markChatReadDoc(chatId: string, unreadBy: string[], userId: string): Promise<void> {
  if (!unreadBy.includes(userId)) return;
  try {
    await updateDoc(doc(db, 'chats', chatId), {
      unreadBy: unreadBy.filter((id) => id !== userId),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chatId}`);
  }
}

export async function deleteChatMessageDoc(
  chatId: string,
  messageId: string,
  nextLastMessage?: { text: string; senderId: string }
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'chats', chatId, 'messages', messageId));
    if (nextLastMessage) {
      batch.update(doc(db, 'chats', chatId), {
        lastMessageText: nextLastMessage.text.slice(0, 500),
        lastMessageSenderId: nextLastMessage.senderId.slice(0, 128),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `chats/${chatId}/messages/${messageId}`);
  }
}

// ---- Blocks Subcollection ----
export async function fetchMyBlocks(userId: string): Promise<string[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users', userId, 'blocks'), limit(100)));
    return snap.docs.map((d) => d.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${userId}/blocks`);
  }
}

export async function blockUserDoc(blockerId: string, blockedId: string): Promise<void> {
  try {
    await setDoc(doc(db, 'users', blockerId, 'blocks', blockedId), {
      blockerId,
      blockedId,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${blockerId}/blocks/${blockedId}`);
  }
}

export async function unblockUserDoc(blockerId: string, blockedId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', blockerId, 'blocks', blockedId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${blockerId}/blocks/${blockedId}`);
  }
}

// ---- Reports Collection ----
export async function fetchMyReports(userId: string): Promise<ReportRecord[]> {
  try {
    const q = query(
      collection(db, 'reports'),
      where('reporterId', '==', userId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        reporterId: String(data.reporterId ?? userId),
        targetType: (data.targetType ?? 'post') as ReportRecord['targetType'],
        targetId: String(data.targetId ?? ''),
        targetUserId: String(data.targetUserId ?? ''),
        reason: String(data.reason ?? ''),
        details: typeof data.details === 'string' && data.details ? data.details : undefined,
        createdAt: toIso(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reports');
  }
}

export async function createReportDoc(input: {
  reporterId: string;
  targetType: ReportRecord['targetType'];
  targetId: string;
  targetUserId: string;
  reason: string;
  details?: string;
}): Promise<string> {
  const id = makeId('rep');
  try {
    await setDoc(doc(db, 'reports', id), {
      reporterId: input.reporterId,
      targetType: input.targetType,
      targetId: input.targetId,
      targetUserId: input.targetUserId,
      reason: input.reason.slice(0, 120),
      details: (input.details ?? '').slice(0, 300),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${id}`);
  }
}

// ---- Notifications Subcollection (users/{recipientId}/notifications/{id}) ----
export function subscribeMyNotifications(
  userId: string,
  onData: (items: AppNotification[]) => void
): Unsubscribe {
  const q = query(collection(db, 'users', userId, 'notifications'), limit(80));
  return onSnapshot(
    q,
    (snap) => {
      const items: AppNotification[] = snap.docs.map((d) => {
        const data = d.data();
        const type = data.type;
        const validType: NotificationType =
          type === 'like' ||
          type === 'comment' ||
          type === 'follow' ||
          type === 'message' ||
          type === 'mention'
            ? type
            : 'like';
        return {
          id: d.id,
          recipientId: String(data.recipientId ?? userId),
          actorId: String(data.actorId ?? ''),
          type: validType,
          text: String(data.text ?? ''),
          targetId: String(data.targetId ?? ''),
          read: Boolean(data.read),
          createdAt: toIso(data.createdAt),
        };
      });
      items.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, `users/${userId}/notifications`)
  );
}

export async function createNotificationDoc(input: {
  recipientId: string;
  actorId: string;
  type: NotificationType;
  text: string;
  targetId: string;
}): Promise<void> {
  if (!input.recipientId || !input.actorId || input.recipientId === input.actorId) return;
  const id = makeId('n');
  try {
    await setDoc(doc(db, 'users', input.recipientId, 'notifications', id), {
      recipientId: input.recipientId,
      actorId: input.actorId,
      type: input.type,
      text: input.text.trim().slice(0, 200),
      targetId: input.targetId.slice(0, 160),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    // Notification writes are best-effort so core social actions still succeed
    console.warn('Could not create notification:', error);
  }
}

export async function markNotificationReadDoc(
  userId: string,
  notificationId: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', userId, 'notifications', notificationId), {
      read: true,
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `users/${userId}/notifications/${notificationId}`
    );
  }
}

export async function markAllNotificationsReadDoc(
  userId: string,
  notificationIds: string[]
): Promise<void> {
  if (notificationIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const id of notificationIds) {
      batch.update(doc(db, 'users', userId, 'notifications', id), { read: true });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${userId}/notifications`);
  }
}

export async function deleteNotificationDoc(
  userId: string,
  notificationId: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', userId, 'notifications', notificationId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `users/${userId}/notifications/${notificationId}`
    );
  }
}

export async function clearAllNotificationsDoc(
  userId: string,
  notificationIds: string[]
): Promise<void> {
  if (notificationIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const id of notificationIds) {
      batch.delete(doc(db, 'users', userId, 'notifications', id));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${userId}/notifications`);
  }
}

// ---- Search History Subcollection (users/{userId}/searchHistory/{entryId}) ----
function makeSearchHistoryId(kind: SearchHistoryKind, term: string, targetUserId?: string): string {
  if (kind === 'user' && targetUserId) {
    const safeUid = targetUserId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
    return `user_${safeUid}`;
  }
  const normalized = term
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
  const prefix = kind === 'hashtag' ? 'tag_' : 'q_';
  return `${prefix}${normalized || 'item'}`;
}

export function subscribeMySearchHistory(
  userId: string,
  onData: (items: SearchHistoryEntry[]) => void
): Unsubscribe {
  const q = query(collection(db, 'users', userId, 'searchHistory'), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const items: SearchHistoryEntry[] = snap.docs.map((d) => {
        const data = d.data();
        const rawKind = data.kind;
        const kind: SearchHistoryKind =
          rawKind === 'user' || rawKind === 'hashtag' ? rawKind : 'query';
        return {
          id: d.id,
          userId: String(data.userId ?? userId),
          kind,
          term: String(data.term ?? ''),
          targetUserId: typeof data.targetUserId === 'string' ? data.targetUserId : undefined,
          createdAt: toIso(data.createdAt),
        };
      });
      items.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, `users/${userId}/searchHistory`)
  );
}

export async function upsertSearchHistoryDoc(input: {
  userId: string;
  kind: SearchHistoryKind;
  term: string;
  targetUserId?: string;
}): Promise<void> {
  const cleanTerm = input.term.trim().slice(0, 80);
  if (!input.userId || !cleanTerm) return;
  const entryId = makeSearchHistoryId(input.kind, cleanTerm, input.targetUserId);
  const payload: Record<string, unknown> = {
    userId: input.userId,
    kind: input.kind,
    term: cleanTerm,
    createdAt: serverTimestamp(),
  };
  if (input.targetUserId) {
    payload.targetUserId = input.targetUserId;
  }
  try {
    await setDoc(doc(db, 'users', input.userId, 'searchHistory', entryId), payload);
  } catch (error) {
    console.warn('Could not save search history entry:', error);
  }
}

export async function deleteSearchHistoryEntryDoc(
  userId: string,
  entryId: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', userId, 'searchHistory', entryId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `users/${userId}/searchHistory/${entryId}`
    );
  }
}

export async function clearSearchHistoryDoc(
  userId: string,
  entryIds: string[]
): Promise<void> {
  if (entryIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const id of entryIds) {
      batch.delete(doc(db, 'users', userId, 'searchHistory', id));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${userId}/searchHistory`);
  }
}

// ---- Follow Requests Collection (followRequests/{fromId}_{toId}) ----
export function subscribeMyFollowRequests(
  userId: string,
  onData: (data: { incoming: FollowRequest[]; outgoingIds: string[] }) => void
): Unsubscribe {
  let incoming: FollowRequest[] = [];
  let outgoingIds: string[] = [];

  const emit = () => {
    onData({ incoming, outgoingIds });
  };

  const qIn = query(
    collection(db, 'followRequests'),
    where('toId', '==', userId),
    limit(60)
  );
  const qOut = query(
    collection(db, 'followRequests'),
    where('fromId', '==', userId),
    limit(60)
  );

  const unsubIn = onSnapshot(
    qIn,
    (snap) => {
      incoming = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            fromId: String(data.fromId ?? ''),
            toId: String(data.toId ?? userId),
            createdAt: toIso(data.createdAt),
          };
        })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      emit();
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'followRequests')
  );

  const unsubOut = onSnapshot(
    qOut,
    (snap) => {
      outgoingIds = snap.docs.map((d) => String(d.data().toId ?? '')).filter(Boolean);
      emit();
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'followRequests')
  );

  return () => {
    unsubIn();
    unsubOut();
  };
}

export async function sendFollowRequestDoc(fromId: string, toId: string): Promise<void> {
  if (!fromId || !toId || fromId === toId) return;
  const reqId = `${fromId}_${toId}`;
  try {
    await setDoc(doc(db, 'followRequests', reqId), {
      fromId,
      toId,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `followRequests/${reqId}`);
  }
}

export async function cancelFollowRequestDoc(fromId: string, toId: string): Promise<void> {
  const reqId = `${fromId}_${toId}`;
  try {
    await deleteDoc(doc(db, 'followRequests', reqId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `followRequests/${reqId}`);
  }
}

export async function acceptFollowRequestDoc(fromId: string, toId: string): Promise<void> {
  const reqId = `${fromId}_${toId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'followers', reqId), {
      followerId: fromId,
      followingId: toId,
      createdAt: serverTimestamp(),
    });
    batch.delete(doc(db, 'followRequests', reqId));
    batch.update(doc(db, 'users', toId), {
      followersCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', fromId), {
      followingCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `followers/${reqId}`);
  }
}


