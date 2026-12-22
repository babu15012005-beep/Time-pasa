import {
  deleteField,
  doc,
  getDoc,
  serverTimestamp,
  writeBatch,
  Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { getInitials } from './format';
import type {
  FollowPolicy,
  MessageAudience,
  NotificationPreferences,
  PrivacySettings,
} from '../types';

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  enabled: true,
  likes: true,
  comments: true,
  follows: true,
  messages: true,
  mentions: true,
};

export interface FirestoreUserProfile {
  uid: string;
  displayName: string;
  username: string;
  bio: string;
  avatarUrl?: string;
  avatarInitials: string;
  avatarTone: string;
  isPrivateAccount: boolean;
  whoCanFollow: FollowPolicy;
  allowMessagesFrom: MessageAudience;
  allowComments: boolean;
  isDeactivated: boolean;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface FirestoreUserPrivateInfo {
  uid: string;
  email: string;
  showActivityStatus: boolean;
  allowMessagesFrom: MessageAudience;
  allowComments: boolean;
  hideLikeCounts: boolean;
  notificationPrefs: NotificationPreferences;
  updatedAt: string;
}

export interface CombinedFirebaseUser {
  profile: FirestoreUserProfile;
  privateInfo: FirestoreUserPrivateInfo;
}

const VALID_USERNAME_REGEX = /^[a-z0-9._]+$/;
const VALID_COLOR_REGEX = /^#[0-9a-fA-F]{3,8}$/;
const AVATAR_TONES = ['#3987FF', '#2563EB', '#0EA5E9', '#4F46E5', '#0284C7'];

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

export function sanitizeUsernameBase(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9._]/g, '.')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+|\.+$/g, '');
  if (cleaned.length >= 3) return cleaned.slice(0, 18);
  return 'user';
}

export function validateUsernameFormat(username: string): boolean {
  return (
    username.length >= 3 &&
    username.length <= 24 &&
    VALID_USERNAME_REGEX.test(username)
  );
}

export async function isUsernameAvailable(username: string): Promise<boolean> {
  const path = `usernames/${username}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', username));
    return !snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function resolveAvailableUsername(rawInput: string): Promise<string> {
  const base = sanitizeUsernameBase(rawInput);
  if (validateUsernameFormat(base) && (await isUsernameAvailable(base))) {
    return base;
  }
  for (let i = 0; i < 6; i += 1) {
    const suffix = Math.floor(100 + Math.random() * 899);
    const candidate = `${base.slice(0, 20)}${suffix}`;
    if (validateUsernameFormat(candidate) && (await isUsernameAvailable(candidate))) {
      return candidate;
    }
  }
  return `${base.slice(0, 15)}${Date.now().toString(36).slice(-6)}`;
}

export async function fetchFirebaseUserData(
  uid: string
): Promise<CombinedFirebaseUser | null> {
  const profilePath = `users/${uid}`;
  const privatePath = `users/${uid}/private/info`;
  try {
    const profileSnap = await getDoc(doc(db, 'users', uid));
    if (!profileSnap.exists()) return null;
    const pData = profileSnap.data();

    const privateSnap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
    const privData = privateSnap.exists() ? privateSnap.data() : null;

    return {
      profile: {
        uid: String(pData.uid ?? uid),
        displayName: String(pData.displayName ?? 'TIME PASS User'),
        username: String(pData.username ?? 'user'),
        bio: String(pData.bio ?? ''),
        avatarUrl: typeof pData.avatarUrl === 'string' && pData.avatarUrl ? pData.avatarUrl : undefined,
        avatarInitials: String(pData.avatarInitials ?? 'TP'),
        avatarTone: String(pData.avatarTone ?? '#3987FF'),
        isPrivateAccount: Boolean(pData.isPrivateAccount),
        whoCanFollow: (pData.whoCanFollow === 'approval' ? 'approval' : 'everyone') as FollowPolicy,
        allowMessagesFrom: (pData.allowMessagesFrom ?? privData?.allowMessagesFrom ?? 'everyone') as MessageAudience,
        allowComments: pData.allowComments !== undefined ? Boolean(pData.allowComments) : (privData?.allowComments ?? true),
        isDeactivated: Boolean(pData.isDeactivated),
        followersCount: Number(pData.followersCount ?? 0),
        followingCount: Number(pData.followingCount ?? 0),
        postsCount: Number(pData.postsCount ?? 0),
        createdAt: timestampToIso(pData.createdAt),
        updatedAt: timestampToIso(pData.updatedAt),
      },
      privateInfo: {
        uid: String(privData?.uid ?? uid),
        email: String(privData?.email ?? ''),
        showActivityStatus: privData?.showActivityStatus ?? true,
        allowMessagesFrom: (privData?.allowMessagesFrom ?? 'everyone') as MessageAudience,
        allowComments: privData?.allowComments ?? true,
        hideLikeCounts: privData?.hideLikeCounts ?? false,
        notificationPrefs: {
          enabled: privData?.notificationPrefs?.enabled ?? true,
          likes: privData?.notificationPrefs?.likes ?? true,
          comments: privData?.notificationPrefs?.comments ?? true,
          follows: privData?.notificationPrefs?.follows ?? true,
          messages: privData?.notificationPrefs?.messages ?? true,
          mentions: privData?.notificationPrefs?.mentions ?? true,
        },
        updatedAt: timestampToIso(privData?.updatedAt),
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${profilePath} | ${privatePath}`);
  }
}

export async function createFirebaseUserDocuments(input: {
  uid: string;
  displayName: string;
  email: string;
  preferredUsername?: string;
}): Promise<CombinedFirebaseUser> {
  const cleanDisplayName = input.displayName.trim().slice(0, 40) || 'TIME PASS User';
  const paddedName = cleanDisplayName.length < 2 ? `${cleanDisplayName}!` : cleanDisplayName;
  const cleanEmail = input.email.trim().toLowerCase().slice(0, 160);
  const usernameSeed = input.preferredUsername || cleanDisplayName || cleanEmail.split('@')[0];
  const username = await resolveAvailableUsername(usernameSeed);
  const avatarInitials = getInitials(paddedName).slice(0, 3);
  const toneIndex = Math.abs(
    input.uid.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0)
  ) % AVATAR_TONES.length;
  const avatarTone = AVATAR_TONES[toneIndex];

  const batch = writeBatch(db);
  batch.set(doc(db, 'usernames', username), {
    uid: input.uid,
    username,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', input.uid), {
    uid: input.uid,
    displayName: paddedName,
    username,
    bio: 'New on TIME PASS.',
    avatarInitials,
    avatarTone: VALID_COLOR_REGEX.test(avatarTone) ? avatarTone : '#3987FF',
    isPrivateAccount: false,
    whoCanFollow: 'everyone',
    allowMessagesFrom: 'everyone',
    allowComments: true,
    isDeactivated: false,
    followersCount: 0,
    followingCount: 0,
    postsCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', input.uid, 'private', 'info'), {
    uid: input.uid,
    email: cleanEmail,
    showActivityStatus: true,
    allowMessagesFrom: 'everyone',
    allowComments: true,
    hideLikeCounts: false,
    notificationPrefs: { ...DEFAULT_NOTIFICATION_PREFS },
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${input.uid}`);
  }

  const nowIso = new Date().toISOString();
  return {
    profile: {
      uid: input.uid,
      displayName: paddedName,
      username,
      bio: 'New on TIME PASS.',
      avatarInitials,
      avatarTone,
      isPrivateAccount: false,
      whoCanFollow: 'everyone',
      allowMessagesFrom: 'everyone',
      allowComments: true,
      isDeactivated: false,
      followersCount: 0,
      followingCount: 0,
      postsCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    privateInfo: {
      uid: input.uid,
      email: cleanEmail,
      showActivityStatus: true,
      allowMessagesFrom: 'everyone',
      allowComments: true,
      hideLikeCounts: false,
      notificationPrefs: { ...DEFAULT_NOTIFICATION_PREFS },
      updatedAt: nowIso,
    },
  };
}

export async function updateFirebasePublicProfile(input: {
  uid: string;
  currentUsername: string;
  displayName: string;
  username: string;
  bio: string;
  avatarUrl?: string;
  avatarTone: string;
  isPrivateAccount: boolean;
}): Promise<{ ok: boolean; error?: string; username?: string }> {
  const cleanName = input.displayName.trim().slice(0, 40);
  if (cleanName.length < 2) {
    return { ok: false, error: 'Display name must be at least 2 characters.' };
  }
  const cleanUsername = input.username.trim().toLowerCase().replace(/^@+/, '');
  if (!validateUsernameFormat(cleanUsername)) {
    return { ok: false, error: 'Username must be 3–24 chars (letters, numbers, . or _).' };
  }
  const cleanBio = input.bio.slice(0, 180);

  const usernameChanged = cleanUsername !== input.currentUsername;
  if (usernameChanged) {
    const available = await isUsernameAvailable(cleanUsername);
    if (!available) {
      return { ok: false, error: 'That username is already taken.' };
    }
  }

  const updatePayload: Record<string, unknown> = {
    displayName: cleanName,
    username: cleanUsername,
    bio: cleanBio,
    avatarInitials: getInitials(cleanName).slice(0, 3),
    avatarTone: VALID_COLOR_REGEX.test(input.avatarTone) ? input.avatarTone : '#3987FF',
    isPrivateAccount: input.isPrivateAccount,
    updatedAt: serverTimestamp(),
  };
  if (input.avatarUrl === '') {
    updatePayload.avatarUrl = deleteField();
  } else if (input.avatarUrl !== undefined && input.avatarUrl.length <= 300000) {
    updatePayload.avatarUrl = input.avatarUrl;
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'users', input.uid), updatePayload);

  if (usernameChanged) {
    batch.set(doc(db, 'usernames', cleanUsername), {
      uid: input.uid,
      username: cleanUsername,
      createdAt: serverTimestamp(),
    });
    if (validateUsernameFormat(input.currentUsername)) {
      batch.delete(doc(db, 'usernames', input.currentUsername));
    }
  }

  try {
    await batch.commit();
    return { ok: true, username: cleanUsername };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${input.uid}`);
  }
}

export async function updateFirebasePrivacy(input: {
  uid: string;
  email: string;
  profileSnapshot: {
    displayName: string;
    username: string;
    bio: string;
    avatarInitials: string;
    avatarTone: string;
  };
  privacy: PrivacySettings;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', input.uid), {
    displayName: input.profileSnapshot.displayName.slice(0, 40),
    username: input.profileSnapshot.username,
    bio: input.profileSnapshot.bio.slice(0, 180),
    avatarInitials: input.profileSnapshot.avatarInitials.slice(0, 3),
    avatarTone: VALID_COLOR_REGEX.test(input.profileSnapshot.avatarTone)
      ? input.profileSnapshot.avatarTone
      : '#3987FF',
    isPrivateAccount: input.privacy.isPrivateAccount,
    whoCanFollow: input.privacy.whoCanFollow,
    allowMessagesFrom: input.privacy.allowMessagesFrom,
    allowComments: input.privacy.allowComments,
    updatedAt: serverTimestamp(),
  });

  const privateRef = doc(db, 'users', input.uid, 'private', 'info');
  const existingPrivate = await getDoc(privateRef);
  if (existingPrivate.exists()) {
    batch.update(privateRef, {
      email: input.email.slice(0, 160),
      showActivityStatus: input.privacy.showActivityStatus,
      allowMessagesFrom: input.privacy.allowMessagesFrom,
      allowComments: input.privacy.allowComments,
      hideLikeCounts: input.privacy.hideLikeCounts,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(privateRef, {
      uid: input.uid,
      email: input.email.slice(0, 160),
      showActivityStatus: input.privacy.showActivityStatus,
      allowMessagesFrom: input.privacy.allowMessagesFrom,
      allowComments: input.privacy.allowComments,
      hideLikeCounts: input.privacy.hideLikeCounts,
      notificationPrefs: { ...DEFAULT_NOTIFICATION_PREFS },
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${input.uid}/private/info`);
  }
}

export async function updateFirebaseNotificationPrefs(
  uid: string,
  prefs: NotificationPreferences
): Promise<void> {
  const sanitizedPrefs: NotificationPreferences = {
    enabled: Boolean(prefs.enabled),
    likes: Boolean(prefs.likes),
    comments: Boolean(prefs.comments),
    follows: Boolean(prefs.follows),
    messages: Boolean(prefs.messages),
    mentions: Boolean(prefs.mentions),
  };

  try {
    const privateRef = doc(db, 'users', uid, 'private', 'info');
    const existingPrivate = await getDoc(privateRef);
    const batch = writeBatch(db);
    if (existingPrivate.exists()) {
      batch.update(privateRef, {
        notificationPrefs: sanitizedPrefs,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(privateRef, {
        uid,
        email: (auth.currentUser?.email || '').slice(0, 160),
        showActivityStatus: true,
        allowMessagesFrom: 'everyone',
        allowComments: true,
        hideLikeCounts: false,
        notificationPrefs: sanitizedPrefs,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/private/info`);
  }
}

export async function setAccountDeactivated(input: {
  uid: string;
  deactivated: boolean;
}): Promise<void> {
  const payload: Record<string, unknown> = {
    isDeactivated: input.deactivated,
    isOnline: false,
    updatedAt: serverTimestamp(),
  };
  if (input.deactivated) {
    payload.deactivatedAt = serverTimestamp();
  } else {
    payload.deactivatedAt = deleteField();
  }
  try {
    await writeBatch(db).update(doc(db, 'users', input.uid), payload).commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${input.uid}`);
  }
}

