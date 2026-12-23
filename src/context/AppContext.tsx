import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile as updateFirebaseAuthProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import { makeId } from '../services/crypto';
import { extractMentions, getInitials } from "../services/format.ts";
import {
  getNotificationPermission,
  registerFcmDeviceToken,
  showLocalNotification,
  subscribeForegroundFcm,
  unregisterFcmDeviceToken,
} from "../services/pushNotifications.ts";
import {
  acceptFollowRequestDoc,
  addCommentDoc,
  blockUserDoc,
  cancelFollowRequestDoc,
  clearAllNotificationsDoc,
  createNotificationDoc,
  createPostDoc,
  createReportDoc,
  createStoryDoc,
  deleteChatMessageDoc,
  deleteCommentDoc,
  deleteNotificationDoc,
  deletePostDoc,
  deleteStoryDoc,
  ensureChatDoc,
  fetchMyBlocks,
  fetchMyFollowRelations,
  fetchMyLikes,
  fetchMyReports,
  fetchMySaves,
  fetchPublicUsers,
  fetchUserById,
  fetchUserFollowRelations,
  getChatId,
  incrementPostShare,
  markAllNotificationsReadDoc,
  markChatReadDoc,
  markNotificationReadDoc,
  sendChatMessageDoc,
  sendFollowRequestDoc,
  setUserPresenceDoc,
  subscribeChatMessages,
  subscribeMyChats,
  subscribeMyFollowRequests,
  subscribeMyNotifications,
  subscribePublicComments,
  subscribePublicPosts,
  subscribePublicStories,
  subscribePublicUsers,
  toggleFollowDoc,
  toggleLikeDoc,
  toggleSaveDoc,
  unblockUserDoc,
  updatePostDoc,
} from from "../services/firestoreService.ts";
import { deleteVideoBlob } from '../services/mediaDb';
import { deleteMediaFromStorage } from '../services/storageUpload';
import {
  createFirebaseUserDocuments,
  DEFAULT_NOTIFICATION_PREFS,
  fetchFirebaseUserData,
  setAccountDeactivated,
  updateFirebaseNotificationPrefs,
  updateFirebasePrivacy,
  updateFirebasePublicProfile,
  type CombinedFirebaseUser,
} from '../services/userProfileService';
import type {
  AppDatabase,
  AppNotification,
  ChatMessage,
  ContentKind,
  Conversation,
  FollowRequest,
  MediaKind,
  MessageNotification,
  NotificationPreferences,
  PostComment,
  PostItem,
  PrivacySettings,
  ReportRecord,
  StoryItem,
  UserAccount,
} from '../types';

interface ToastState {
  id: string;
  message: string;
  tone?: 'info' | 'success' | 'error';
}

interface RegisterInput {
  displayName: string;
  username?: string;
  email: string;
  password: string;
}

interface CreateMediaInput {
  kind: ContentKind;
  mediaKind: MediaKind;
  mediaUrl: string;
  storagePath?: string;
  mediaDbKey?: string;
  caption: string;
  location?: string;
  audioLabel?: string;
  durationSec?: number;
  commentsDisabled?: boolean;
}

interface AuthResult {
  ok: boolean;
  error?: string;
}

interface AppContextValue {
  db: AppDatabase;
  authReady: boolean;
  dataLoading: boolean;
  firebaseUser: FirebaseUser | null;
  currentUser: UserAccount | null;
  toast: ToastState | null;
  messageNotification: MessageNotification | null;
  dismissMessageNotification: () => void;
  setActiveChatScreenOpen: (isOpen: boolean) => void;
  browserNotificationsEnabled: boolean;
  toggleBrowserNotifications: () => Promise<void>;
  notificationPrefs: NotificationPreferences;
  updateNotificationPrefs: (patch: Partial<NotificationPreferences>) => void;
  pushPermission: NotificationPermission | 'unsupported';
  pushStatusMessage: string | null;
  enablePushNotifications: () => Promise<void>;
  disablePushNotifications: () => Promise<void>;
  sendTestNotification: () => Promise<void>;
  showToast: (message: string, tone?: ToastState['tone']) => void;
  getUserById: (id: string) => UserAccount | undefined;
  isBlocked: (userId: string) => boolean;
  isFollowing: (userId: string) => boolean;
  hasPendingFollowRequest: (userId: string) => boolean;
  incomingFollowRequests: FollowRequest[];
  acceptFollowRequest: (fromId: string) => Promise<void>;
  declineFollowRequest: (fromId: string) => Promise<void>;
  unreadMessageCount: number;
  notifications: AppNotification[];
  unreadNotificationCount: number;
  markNotificationRead: (notificationId: string) => void;
  markAllNotificationsRead: () => void;
  deleteNotification: (notificationId: string) => void;
  clearAllNotifications: () => void;
  registerAccount: (input: RegisterInput) => Promise<AuthResult>;
  loginAccount: (email: string, password: string) => Promise<AuthResult>;
  loginWithGoogle: () => Promise<AuthResult>;
  resetPassword: (email: string) => Promise<AuthResult>;
  resendVerificationEmail: () => Promise<AuthResult>;
  refreshAuthUser: () => Promise<void>;
  logout: () => Promise<void>;
  deactivateAccount: () => Promise<{ ok: boolean; error?: string }>;
  reactivateAccount: () => Promise<{ ok: boolean; error?: string }>;
  updateProfile: (
    patch: Partial<Pick<UserAccount, 'displayName' | 'username' | 'bio' | 'avatarUrl'>>
  ) => Promise<{ ok: boolean; error?: string }>;
  updatePrivacy: (patch: Partial<PrivacySettings>) => void;
  toggleFollow: (targetUserId: string) => void;
  loadUserProfile: (userId: string) => Promise<UserAccount | null>;
  loadFollowLists: (userId: string) => Promise<{ followers: UserAccount[]; following: UserAccount[] }>;
  toggleLike: (postId: string) => void;
  toggleSave: (postId: string) => void;
  addComment: (postId: string, text: string) => void;
  deleteComment: (postId: string, commentId: string) => void;
  incrementShare: (postId: string) => void;
  publishContent: (input: CreateMediaInput) => Promise<{ ok: boolean; error?: string; id?: string }>;
  updatePost: (
    postId: string,
    patch: { caption?: string; location?: string; commentsDisabled?: boolean }
  ) => Promise<{ ok: boolean; error?: string }>;
  deletePost: (postId: string) => void;
  markStoryViewed: (storyId: string) => void;
  deleteStory: (storyId: string) => void;
  getOrCreateConversation: (otherUserId: string) => Conversation | null;
  subscribeConversation: (chatId: string | null) => void;
  sendMessage: (
    conversationId: string,
    text: string,
    sharedPostId?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteMessage: (conversationId: string, messageId: string) => Promise<void>;
  markConversationRead: (conversationId: string) => void;
  markAllMessagesRead: () => void;
  blockUser: (targetUserId: string) => void;
  unblockUser: (targetUserId: string) => void;
  submitReport: (input: Omit<ReportRecord, 'id' | 'reporterId' | 'createdAt'>) => void;
  clearLocalCache: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

const VIEWED_STORIES_KEY = 'timepass_viewed_stories_v1';
const BROWSER_NOTIF_KEY = 'timepass_browser_notifications_v1';

function loadViewedStories(): string[] {
  try {
    const raw = localStorage.getItem(VIEWED_STORIES_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function mapFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';

  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 6 characters.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Check your connection and try again.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled yet in Firebase Console (Authentication → Sign-in method). Enable it there or continue with Google.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before finishing.';
    case 'auth/popup-blocked':
      return 'Browser blocked the sign-in popup. Allow popups for this site and try again.';
    default:
      return error instanceof Error
        ? error.message.replace(/^Firebase:\s*/i, '')
        : 'Authentication failed. Please try again.';
  }
}

function combinedToUserAccount(
  combined: CombinedFirebaseUser,
  fbUser: FirebaseUser,
  relations: {
    followers: string[];
    following: string[];
    blockedUserIds: string[];
  }
): UserAccount {
  return {
    id: combined.profile.uid,
    username: combined.profile.username,
    displayName: combined.profile.displayName,
    bio: combined.profile.bio,
    avatarUrl: combined.profile.avatarUrl ?? fbUser.photoURL ?? undefined,
    avatarInitials: combined.profile.avatarInitials,
    avatarTone: combined.profile.avatarTone,
    email: combined.privateInfo.email || fbUser.email || undefined,
    emailVerified: fbUser.emailVerified,
    isFirebaseBacked: true,
    isDemoSeed: false,
    followers: relations.followers,
    following: relations.following,
    followersCount: combined.profile.followersCount,
    followingCount: combined.profile.followingCount,
    postsCount: combined.profile.postsCount,
    blockedUserIds: relations.blockedUserIds,
    privacy: {
      isPrivateAccount: combined.profile.isPrivateAccount,
      whoCanFollow: combined.profile.whoCanFollow,
      showActivityStatus: combined.privateInfo.showActivityStatus,
      allowMessagesFrom: combined.profile.allowMessagesFrom,
      allowComments: combined.profile.allowComments,
      hideLikeCounts: combined.privateInfo.hideLikeCounts,
    },
    isDeactivated: combined.profile.isDeactivated,
    createdAt: combined.profile.createdAt,
  };
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);

  const [usersMap, setUsersMap] = useState<Record<string, UserAccount>>({});
  const [rawPosts, setRawPosts] = useState<PostItem[]>([]);
  const [commentsByPost, setCommentsByPost] = useState<Record<string, PostComment[]>>({});
  const [likedPostIds, setLikedPostIds] = useState<string[]>([]);
  const [savedPostIds, setSavedPostIds] = useState<string[]>([]);
  const [rawStories, setRawStories] = useState<StoryItem[]>([]);
  const [viewedStoryIds, setViewedStoryIds] = useState<string[]>(loadViewedStories);
  const [chatSummaries, setChatSummaries] = useState<
    {
      id: string;
      participantIds: [string, string];
      lastMessageText: string;
      lastMessageSenderId: string;
      unreadBy: string[];
      updatedAt: string;
    }[]
  >([]);
  const [messagesByChat, setMessagesByChat] = useState<Record<string, ChatMessage[]>>({});
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [incomingFollowRequests, setIncomingFollowRequests] = useState<FollowRequest[]>([]);
  const [outgoingFollowRequestIds, setOutgoingFollowRequestIds] = useState<string[]>([]);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [messageNotification, setMessageNotification] = useState<MessageNotification | null>(null);
  const [browserNotificationsEnabled, setBrowserNotificationsEnabled] = useState<boolean>(() => {
    try {
      return (
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted' &&
        localStorage.getItem(BROWSER_NOTIF_KEY) === 'true'
      );
    } catch {
      return false;
    }
  });
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPreferences>({
    ...DEFAULT_NOTIFICATION_PREFS,
  });
  const [pushPermission, setPushPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermission()
  );
  const [pushStatusMessage, setPushStatusMessage] = useState<string | null>(null);

  const missingUserFetchesRef = useRef<Set<string>>(new Set());
  const isChatScreenOpenRef = useRef(false);
  const activeChatIdRef = useRef<string | null>(null);
  const hasLoadedChatsRef = useRef(false);
  const prevChatUpdatedAtRef = useRef<Record<string, string>>({});
  const hasLoadedNotificationsRef = useRef(false);
  const seenNotificationIdsRef = useRef<Set<string>>(new Set());
  const notificationPrefsRef = useRef<NotificationPreferences>(notificationPrefs);
  const usersMapRef = useRef<Record<string, UserAccount>>({});
  const browserNotifRef = useRef(browserNotificationsEnabled);

  useEffect(() => {
    activeChatIdRef.current = activeChatId;
  }, [activeChatId]);

  useEffect(() => {
    usersMapRef.current = usersMap;
  }, [usersMap]);

  useEffect(() => {
    browserNotifRef.current = browserNotificationsEnabled;
  }, [browserNotificationsEnabled]);

  useEffect(() => {
    notificationPrefsRef.current = notificationPrefs;
  }, [notificationPrefs]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!messageNotification) return;
    const timer = window.setTimeout(() => setMessageNotification(null), 6000);
    return () => window.clearTimeout(timer);
  }, [messageNotification]);

  useEffect(() => {
    try {
      localStorage.setItem(VIEWED_STORIES_KEY, JSON.stringify(viewedStoryIds.slice(-200)));
    } catch {
      // Ignore storage errors for local read marker cache
    }
  }, [viewedStoryIds]);

  const showToast = useCallback((message: string, tone: ToastState['tone'] = 'info') => {
    setToast({ id: makeId('toast'), message, tone });
  }, []);

  const dismissMessageNotification = useCallback(() => {
    setMessageNotification(null);
  }, []);

  const setActiveChatScreenOpen = useCallback((isOpen: boolean) => {
    isChatScreenOpenRef.current = isOpen;
  }, []);

  const currentUid = firebaseUser?.uid ?? null;

  const enablePushNotifications = useCallback(async () => {
    if (!currentUid) {
      showToast('Sign in to enable push notifications.', 'info');
      return;
    }
    const result = await registerFcmDeviceToken(currentUid);
    setPushPermission(getNotificationPermission());
    setPushStatusMessage(result.message);
    if (result.ok) {
      setBrowserNotificationsEnabled(true);
      try {
        localStorage.setItem(BROWSER_NOTIF_KEY, 'true');
      } catch {
        // Ignore
      }
      setNotificationPrefs((prev) => {
        const next = { ...prev, enabled: true };
        void updateFirebaseNotificationPrefs(currentUid, next).catch(() => {});
        return next;
      });
      showToast(result.mode === 'fcm' ? 'Push notifications enabled' : 'Notifications enabled', 'success');
    } else {
      showToast(result.message, 'info');
    }
  }, [currentUid, showToast]);

  const disablePushNotifications = useCallback(async () => {
    setBrowserNotificationsEnabled(false);
    setPushStatusMessage('Push notifications turned off for this device.');
    try {
      localStorage.setItem(BROWSER_NOTIF_KEY, 'false');
    } catch {
      // Ignore
    }
    if (currentUid) {
      await unregisterFcmDeviceToken(currentUid);
      setNotificationPrefs((prev) => {
        const next = { ...prev, enabled: false };
        void updateFirebaseNotificationPrefs(currentUid, next).catch(() => {});
        return next;
      });
    }
    showToast('Push notifications disabled', 'info');
  }, [currentUid, showToast]);

  const toggleBrowserNotifications = useCallback(async () => {
    if (browserNotificationsEnabled) {
      await disablePushNotifications();
    } else {
      await enablePushNotifications();
    }
  }, [browserNotificationsEnabled, disablePushNotifications, enablePushNotifications]);

  const updateNotificationPrefs = useCallback(
    (patch: Partial<NotificationPreferences>) => {
      if (!currentUid) return;
      setNotificationPrefs((prev) => {
        const next = { ...prev, ...patch };
        void updateFirebaseNotificationPrefs(currentUid, next)
          .then(() => showToast('Notification preferences saved', 'success'))
          .catch(() => showToast('Could not save notification preferences.', 'error'));
        return next;
      });
    },
    [currentUid, showToast]
  );

  const sendTestNotification = useCallback(async () => {
    const shown = await showLocalNotification({
      title: 'TIME PASS',
      body: 'Push notifications are working on this device.',
      tag: 'timepass-test',
    });
    if (shown) {
      showToast('Test notification sent', 'success');
    } else {
      showToast('Enable notification permission first to test alerts.', 'info');
    }
  }, [showToast]);

  // 1. Auth readiness gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        setUsersMap({});
        setRawPosts([]);
        setCommentsByPost({});
        setLikedPostIds([]);
        setSavedPostIds([]);
        setRawStories([]);
        setChatSummaries([]);
        setMessagesByChat({});
        setActiveChatId(null);
        setReports([]);
        setNotifications([]);
        setNotificationPrefs({ ...DEFAULT_NOTIFICATION_PREFS });
        setMessageNotification(null);
        hasLoadedChatsRef.current = false;
        prevChatUpdatedAtRef.current = {};
        hasLoadedNotificationsRef.current = false;
        seenNotificationIdsRef.current = new Set();
        setAuthReady(true);
        return;
      }

      setDataLoading(true);
      try {
        let combined = await fetchFirebaseUserData(fbUser.uid);
        if (!combined) {
          combined = await createFirebaseUserDocuments({
            uid: fbUser.uid,
            displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'TIME PASS User',
            email: fbUser.email || '',
          });
        }
        setNotificationPrefs(combined.privateInfo.notificationPrefs);

        const [publicUsers, likes, saves, blocks, followRel, myReports] = await Promise.all([
          fetchPublicUsers(),
          fetchMyLikes(fbUser.uid),
          fetchMySaves(fbUser.uid),
          fetchMyBlocks(fbUser.uid),
          fetchMyFollowRelations(fbUser.uid),
          fetchMyReports(fbUser.uid),
        ]);

        const nextUsers: Record<string, UserAccount> = {};
        for (const u of publicUsers) {
          nextUsers[u.id] = u;
        }
        nextUsers[fbUser.uid] = combinedToUserAccount(combined, fbUser, {
          followers: followRel.followerIds,
          following: followRel.followingIds,
          blockedUserIds: blocks,
        });

        setUsersMap(nextUsers);
        setLikedPostIds(likes);
        setSavedPostIds(saves);
        setReports(myReports);
      } catch (err) {
        console.error('Failed to hydrate Firestore user session:', err);
        showToast('Could not load Firestore data. Check rules or network.', 'error');
      } finally {
        setDataLoading(false);
        setAuthReady(true);
      }
    });

    return unsubscribe;
  }, [showToast]);

  // 2. Real-time Firestore listeners (gated strictly on authenticated session)
  useEffect(() => {
    if (!authReady || !currentUid) return;

    const unsubUsers = subscribePublicUsers((users) => {
      setUsersMap((prev) => {
        const next: Record<string, UserAccount> = { ...prev };
        for (const u of users) {
          if (u.id === currentUid && prev[currentUid]) {
            // Preserve owner-only private fields & relation arrays on current user
            next[u.id] = {
              ...prev[currentUid],
              isOnline: u.isOnline,
              lastSeenAt: u.lastSeenAt,
              followersCount: u.followersCount ?? prev[currentUid].followersCount,
              followingCount: u.followingCount ?? prev[currentUid].followingCount,
              postsCount: u.postsCount ?? prev[currentUid].postsCount,
            };
          } else {
            next[u.id] = u;
          }
        }
        return next;
      });
    });

    const unsubPosts = subscribePublicPosts((posts) => {
      setRawPosts(posts);
    });
    const unsubComments = subscribePublicComments((grouped) => {
      setCommentsByPost(grouped);
    });
    const unsubStories = subscribePublicStories((stories) => {
      setRawStories(stories);
    });
    const unsubChats = subscribeMyChats(currentUid, (chats) => {
      if (hasLoadedChatsRef.current) {
        const me = usersMapRef.current[currentUid];
        for (const chat of chats) {
          const prevUpdatedAt = prevChatUpdatedAtRef.current[chat.id];
          const isNewer = !prevUpdatedAt || new Date(chat.updatedAt).getTime() > new Date(prevUpdatedAt).getTime();
          const isFromOther = Boolean(chat.lastMessageSenderId && chat.lastMessageSenderId !== currentUid);
          const isUnread = chat.unreadBy.includes(currentUid);
          const isBlockedSender = Boolean(me?.blockedUserIds.includes(chat.lastMessageSenderId));
          const isViewingThisChat =
            isChatScreenOpenRef.current && activeChatIdRef.current === chat.id;

          if (isNewer && isFromOther && isUnread && !isBlockedSender && !isViewingThisChat) {
            const sender = usersMapRef.current[chat.lastMessageSenderId];
            setMessageNotification({
              id: makeId('notif'),
              chatId: chat.id,
              senderId: chat.lastMessageSenderId,
              text: chat.lastMessageText || 'Sent you a message',
              createdAt: chat.updatedAt,
            });
            if (
              browserNotifRef.current &&
              typeof Notification !== 'undefined' &&
              Notification.permission === 'granted' &&
              document.visibilityState === 'hidden'
            ) {
              try {
                new Notification(sender?.displayName || 'New message on TIME PASS', {
                  body: chat.lastMessageText || 'Sent you a message',
                });
              } catch {
                // Ignore browser notification errors
              }
            }
            break;
          }
        }
      }

      const nextMap: Record<string, string> = {};
      for (const chat of chats) {
        nextMap[chat.id] = chat.updatedAt;
      }
      prevChatUpdatedAtRef.current = nextMap;
      hasLoadedChatsRef.current = true;
      setChatSummaries(chats);
    });

    const unsubNotifications = subscribeMyNotifications(currentUid, (items) => {
      if (hasLoadedNotificationsRef.current) {
        const prefs = notificationPrefsRef.current;
        for (const item of items) {
          if (seenNotificationIdsRef.current.has(item.id) || item.read) continue;
          const allowed =
            prefs.enabled &&
            ((item.type === 'like' && prefs.likes) ||
              (item.type === 'comment' && prefs.comments) ||
              (item.type === 'follow' && prefs.follows) ||
              (item.type === 'message' && prefs.messages) ||
              (item.type === 'mention' && prefs.mentions));
          if (allowed && browserNotifRef.current) {
            const actor = usersMapRef.current[item.actorId];
            const actorHandle = actor ? `@${actor.username}` : 'Someone';
            const headline =
              item.type === 'like'
                ? 'liked your post'
                : item.type === 'comment'
                  ? 'commented on your post'
                  : item.type === 'follow'
                    ? item.text || 'started following you'
                    : item.type === 'mention'
                      ? 'mentioned you'
                      : 'sent you a message';
            void showLocalNotification({
              title: `${actorHandle} ${headline}`,
              body: item.text && item.type !== 'follow' ? item.text : 'Open TIME PASS to view.',
              tag: `tp-${item.id}`,
            });
          }
        }
      }
      seenNotificationIdsRef.current = new Set(items.map((n) => n.id));
      hasLoadedNotificationsRef.current = true;
      setNotifications(items);
    });

    const unsubFollowReqs = subscribeMyFollowRequests(currentUid, ({ incoming, outgoingIds }) => {
      setIncomingFollowRequests(incoming);
      setOutgoingFollowRequestIds(outgoingIds);
    });

    let unsubFcm: (() => void) | null = null;
    void subscribeForegroundFcm((payload) => {
      if (!notificationPrefsRef.current.enabled) return;
      const title = payload.notification?.title || 'TIME PASS';
      const body = payload.notification?.body || 'You have a new notification.';
      showToast(`${title}: ${body}`, 'info');
      if (browserNotifRef.current) {
        void showLocalNotification({
          title,
          body,
          tag: payload.messageId || 'timepass-fcm',
        });
      }
    }).then((fn) => {
      unsubFcm = fn;
    });

    return () => {
      unsubUsers();
      unsubPosts();
      unsubComments();
      unsubStories();
      unsubChats();
      unsubNotifications();
      unsubFollowReqs();
      if (unsubFcm) unsubFcm();
    };
  }, [authReady, currentUid, showToast]);

  // 2b. Real-time Online / Offline presence heartbeat (respects privacy.showActivityStatus)
  const showActivityStatus = currentUid ? (usersMap[currentUid]?.privacy.showActivityStatus ?? true) : false;
  useEffect(() => {
    if (!authReady || !currentUid) return;

    const pushPresence = (online: boolean) => {
      void setUserPresenceDoc(currentUid, online && showActivityStatus);
    };

    pushPresence(document.visibilityState === 'visible');

    const heartbeat = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        pushPresence(true);
      }
    }, 60_000);

    const handleVisibility = () => {
      pushPresence(document.visibilityState === 'visible');
    };
    const handleLeave = () => {
      void setUserPresenceDoc(currentUid, false);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handleLeave);
    window.addEventListener('beforeunload', handleLeave);

    return () => {
      window.clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handleLeave);
      window.removeEventListener('beforeunload', handleLeave);
    };
  }, [authReady, currentUid, showActivityStatus]);

  // 3. Active chat real-time messages listener
  useEffect(() => {
    if (!authReady || !currentUid || !activeChatId) return;
    const unsub = subscribeChatMessages(activeChatId, (messages) => {
      setMessagesByChat((prev) => ({ ...prev, [activeChatId]: messages }));
    });
    return unsub;
  }, [authReady, currentUid, activeChatId]);

  // Lazily resolve any referenced author/participant user profiles not yet in memory
  useEffect(() => {
    if (!authReady || !currentUid) return;
    const needed = new Set<string>();
    for (const p of rawPosts) needed.add(p.authorId);
    for (const s of rawStories) needed.add(s.authorId);
    for (const list of Object.values(commentsByPost)) {
      for (const c of list) needed.add(c.authorId);
    }
    for (const chat of chatSummaries) {
      for (const pid of chat.participantIds) needed.add(pid);
    }
    for (const n of notifications) {
      if (n.actorId) needed.add(n.actorId);
    }
    for (const req of incomingFollowRequests) {
      if (req.fromId) needed.add(req.fromId);
    }

    for (const uid of needed) {
      if (!uid || usersMap[uid] || missingUserFetchesRef.current.has(uid)) continue;
      missingUserFetchesRef.current.add(uid);
      void fetchUserById(uid)
        .then((u) => {
          if (u) {
            setUsersMap((prev) => ({ ...prev, [u.id]: u }));
          }
        })
        .catch(() => {
          // Private profile or removed user
        });
    }
  }, [authReady, currentUid, rawPosts, rawStories, commentsByPost, chatSummaries, notifications, incomingFollowRequests, usersMap]);

  // Compose unified AppDatabase view expected by all existing pages
  // Hide other users' deactivated accounts and their content automatically
  const db = useMemo<AppDatabase>(() => {
    const uid = currentUid ?? '';
    const deactivatedOthers = new Set<string>();
    for (const u of Object.values(usersMap)) {
      if (u.isDeactivated && u.id !== uid) deactivatedOthers.add(u.id);
    }

    const posts: PostItem[] = rawPosts
      .filter((p) => !deactivatedOthers.has(p.authorId))
      .map((p) => {
        const comments = commentsByPost[p.id] ?? [];
        const isLiked = uid ? likedPostIds.includes(p.id) : false;
        const isSaved = uid ? savedPostIds.includes(p.id) : false;
        return {
          ...p,
          likes: isLiked ? [uid] : [],
          savedBy: isSaved ? [uid] : [],
          comments,
          likesCount: Math.max(isLiked ? 1 : 0, p.likesCount ?? 0),
          commentsCount: Math.max(comments.length, p.commentsCount ?? 0),
        };
      });

    const stories: StoryItem[] = rawStories
      .filter((s) => !deactivatedOthers.has(s.authorId))
      .map((s) => ({
        ...s,
        viewedBy: uid && viewedStoryIds.includes(s.id) ? [uid] : [],
      }));

    const conversations: Conversation[] = chatSummaries.map((c) => ({
      id: c.id,
      participantIds: c.participantIds,
      messages: messagesByChat[c.id] ?? [],
      lastMessageText: c.lastMessageText,
      lastMessageSenderId: c.lastMessageSenderId,
      unreadBy: c.unreadBy,
      updatedAt: c.updatedAt,
    }));

    return {
      version: 2,
      users: Object.values(usersMap).filter((u) => !deactivatedOthers.has(u.id)),
      posts,
      stories,
      conversations,
      reports,
      activeUserId: currentUid,
    };
  }, [
    currentUid,
    usersMap,
    rawPosts,
    commentsByPost,
    likedPostIds,
    savedPostIds,
    rawStories,
    viewedStoryIds,
    chatSummaries,
    messagesByChat,
    reports,
  ]);

  const currentUser = currentUid ? usersMap[currentUid] ?? null : null;

  const getUserById = useCallback(
    (id: string) => usersMap[id],
    [usersMap]
  );

  const isBlocked = useCallback(
    (userId: string) => Boolean(currentUser?.blockedUserIds.includes(userId)),
    [currentUser]
  );

  const isFollowing = useCallback(
    (userId: string) => Boolean(currentUser?.following.includes(userId)),
    [currentUser]
  );

  const hasPendingFollowRequest = useCallback(
    (userId: string) => outgoingFollowRequestIds.includes(userId),
    [outgoingFollowRequestIds]
  );

  const unreadMessageCount = useMemo(() => {
    if (!currentUid) return 0;
    return chatSummaries.filter((c) => {
      const otherId = c.participantIds.find((id) => id !== currentUid);
      if (otherId && currentUser?.blockedUserIds.includes(otherId)) return false;
      return c.unreadBy.includes(currentUid);
    }).length;
  }, [chatSummaries, currentUid, currentUser?.blockedUserIds]);

  const unreadNotificationCount = useMemo(() => {
    if (!currentUid) return 0;
    return notifications.filter(
      (n) => !n.read && !currentUser?.blockedUserIds.includes(n.actorId)
    ).length;
  }, [notifications, currentUid, currentUser?.blockedUserIds]);

  const registerAccount = useCallback(
    async ({ displayName, username, email, password }: RegisterInput): Promise<AuthResult> => {
      const cleanName = displayName.trim();
      const cleanEmail = email.trim().toLowerCase();

      if (cleanName.length < 2) {
        return { ok: false, error: 'Enter your full name (at least 2 characters).' };
      }
      if (!cleanEmail.includes('@') || !cleanEmail.includes('.')) {
        return { ok: false, error: 'Enter a valid email address.' };
      }
      if (password.length < 6) {
        return { ok: false, error: 'Password must be at least 6 characters.' };
      }

      try {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await updateFirebaseAuthProfile(cred.user, { displayName: cleanName });

        const combined = await createFirebaseUserDocuments({
          uid: cred.user.uid,
          displayName: cleanName,
          email: cleanEmail,
          preferredUsername: username,
        });

        setUsersMap((prev) => ({
          ...prev,
          [cred.user.uid]: combinedToUserAccount(combined, cred.user, {
            followers: [],
            following: [],
            blockedUserIds: [],
          }),
        }));
        setFirebaseUser(cred.user);

        try {
          await sendEmailVerification(cred.user);
          showToast(`Account created! Verification email sent to ${cleanEmail}`, 'success');
        } catch {
          showToast(`Welcome to TIME PASS, @${combined.profile.username}`, 'success');
        }

        return { ok: true };
      } catch (error) {
        return { ok: false, error: mapFirebaseAuthError(error) };
      }
    },
    [showToast]
  );

  const loginAccount = useCallback(
    async (email: string, password: string): Promise<AuthResult> => {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !password) {
        return { ok: false, error: 'Enter both your email and password.' };
      }
      try {
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
        let combined = await fetchFirebaseUserData(cred.user.uid);
        if (!combined) {
          combined = await createFirebaseUserDocuments({
            uid: cred.user.uid,
            displayName: cred.user.displayName || cleanEmail.split('@')[0],
            email: cred.user.email || cleanEmail,
          });
        }
        setFirebaseUser(cred.user);
        showToast(`Signed in as @${combined.profile.username}`, 'success');
        return { ok: true };
      } catch (error) {
        return { ok: false, error: mapFirebaseAuthError(error) };
      }
    },
    [showToast]
  );

  const loginWithGoogle = useCallback(async (): Promise<AuthResult> => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      let combined = await fetchFirebaseUserData(cred.user.uid);
      if (!combined) {
        combined = await createFirebaseUserDocuments({
          uid: cred.user.uid,
          displayName: cred.user.displayName || cred.user.email?.split('@')[0] || 'TIME PASS User',
          email: cred.user.email || '',
        });
      }
      setFirebaseUser(cred.user);
      showToast(`Signed in as @${combined.profile.username}`, 'success');
      return { ok: true };
    } catch (error) {
      return { ok: false, error: mapFirebaseAuthError(error) };
    }
  }, [showToast]);

  const resetPassword = useCallback(
    async (email: string): Promise<AuthResult> => {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail.includes('@') || !cleanEmail.includes('.')) {
        return { ok: false, error: 'Enter the email address for your account.' };
      }
      try {
        await sendPasswordResetEmail(auth, cleanEmail);
        showToast('Password reset email sent. Check your inbox.', 'success');
        return { ok: true };
      } catch (error) {
        return { ok: false, error: mapFirebaseAuthError(error) };
      }
    },
    [showToast]
  );

  const resendVerificationEmail = useCallback(async (): Promise<AuthResult> => {
    if (!auth.currentUser) return { ok: false, error: 'Sign in first.' };
    try {
      await sendEmailVerification(auth.currentUser);
      showToast('Verification email sent.', 'success');
      return { ok: true };
    } catch (error) {
      return { ok: false, error: mapFirebaseAuthError(error) };
    }
  }, [showToast]);

  const refreshAuthUser = useCallback(async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    const refreshed = auth.currentUser;
    setFirebaseUser(refreshed);
    setUsersMap((prev) =>
      prev[refreshed.uid]
        ? { ...prev, [refreshed.uid]: { ...prev[refreshed.uid], emailVerified: refreshed.emailVerified } }
        : prev
    );
    showToast(
      refreshed.emailVerified ? 'Email verified!' : 'Email not verified yet.',
      refreshed.emailVerified ? 'success' : 'info'
    );
  }, [showToast]);

  const logout = useCallback(async () => {
    try {
      if (currentUid) {
        await setUserPresenceDoc(currentUid, false);
      }
      await signOut(auth);
      showToast('Signed out', 'info');
    } catch (error) {
      showToast(mapFirebaseAuthError(error), 'error');
    }
  }, [currentUid, showToast]);

  const updateProfile = useCallback(
    async (
      patch: Partial<Pick<UserAccount, 'displayName' | 'username' | 'bio' | 'avatarUrl'>>
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!currentUser || !currentUid) return { ok: false, error: 'Sign in required.' };
      let nextUsername = currentUser.username;
      if (patch.username !== undefined) {
        const cleaned = patch.username.trim().toLowerCase().replace(/^@+/, '');
        if (!/^[a-z0-9._]{3,24}$/.test(cleaned)) {
          return { ok: false, error: 'Username must be 3–24 chars (letters, numbers, . or _).' };
        }
        nextUsername = cleaned;
      }
      const nextDisplayName =
        patch.displayName !== undefined
          ? patch.displayName.trim() || currentUser.displayName
          : currentUser.displayName;
      if (nextDisplayName.length < 2) {
        return { ok: false, error: 'Display name must be at least 2 characters.' };
      }
      const nextBio = patch.bio !== undefined ? patch.bio.slice(0, 180) : currentUser.bio;
      const clearingAvatar = patch.avatarUrl === '';
      const nextAvatar = clearingAvatar
        ? undefined
        : patch.avatarUrl !== undefined
          ? patch.avatarUrl
          : currentUser.avatarUrl;

      try {
        const res = await updateFirebasePublicProfile({
          uid: currentUid,
          currentUsername: currentUser.username,
          displayName: nextDisplayName,
          username: nextUsername,
          bio: nextBio,
          avatarUrl: clearingAvatar
            ? ''
            : nextAvatar && nextAvatar.length <= 300000
              ? nextAvatar
              : undefined,
          avatarTone: currentUser.avatarTone,
          isPrivateAccount: currentUser.privacy.isPrivateAccount,
        });

        if (!res.ok) {
          return { ok: false, error: res.error ?? 'Could not update profile.' };
        }

        const resolvedUsername = res.username ?? nextUsername;
        setUsersMap((prev) => ({
          ...prev,
          [currentUid]: {
            ...prev[currentUid],
            displayName: nextDisplayName,
            username: resolvedUsername,
            bio: nextBio,
            avatarUrl: nextAvatar,
            avatarInitials: getInitials(nextDisplayName),
          },
        }));
        if (auth.currentUser && nextDisplayName !== currentUser.displayName) {
          void updateFirebaseAuthProfile(auth.currentUser, { displayName: nextDisplayName }).catch(
            () => {}
          );
        }
        showToast('Profile saved to Firestore', 'success');
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to save profile to Firestore.';
        showToast('Failed to save profile to Firestore.', 'error');
        return { ok: false, error: msg };
      }
    },
    [currentUser, currentUid, showToast]
  );

  const loadUserProfile = useCallback(async (userId: string): Promise<UserAccount | null> => {
    if (!userId) return null;
    try {
      const fetched = await fetchUserById(userId);
      if (fetched) {
        setUsersMap((prev) =>
          prev[fetched.id]
            ? {
                ...prev,
                [fetched.id]: {
                  ...prev[fetched.id],
                  ...fetched,
                  followers: prev[fetched.id].followers,
                  following: prev[fetched.id].following,
                  blockedUserIds: prev[fetched.id].blockedUserIds,
                  privacy: prev[fetched.id].id === currentUid ? prev[fetched.id].privacy : fetched.privacy,
                },
              }
            : { ...prev, [fetched.id]: fetched }
        );
      }
      return fetched;
    } catch {
      return null;
    }
  }, [currentUid]);

  const loadFollowLists = useCallback(
    async (userId: string): Promise<{ followers: UserAccount[]; following: UserAccount[] }> => {
      try {
        const rel = await fetchUserFollowRelations(userId);
        const ids = Array.from(new Set([...rel.followerIds, ...rel.followingIds])).filter(Boolean);
        const missing = ids.filter((id) => !usersMapRef.current[id]);
        if (missing.length > 0) {
          const fetched = await Promise.all(
            missing.map((id) => fetchUserById(id).catch(() => null))
          );
          const added: Record<string, UserAccount> = {};
          for (const u of fetched) {
            if (u) added[u.id] = u;
          }
          if (Object.keys(added).length > 0) {
            setUsersMap((prev) => ({ ...prev, ...added }));
            usersMapRef.current = { ...usersMapRef.current, ...added };
          }
        }
        const followers = rel.followerIds
          .map((id) => usersMapRef.current[id])
          .filter((u): u is UserAccount => Boolean(u));
        const following = rel.followingIds
          .map((id) => usersMapRef.current[id])
          .filter((u): u is UserAccount => Boolean(u));

        setUsersMap((prev) =>
          prev[userId]
            ? {
                ...prev,
                [userId]: {
                  ...prev[userId],
                  followers: rel.followerIds,
                  following: rel.followingIds,
                },
              }
            : prev
        );
        return { followers, following };
      } catch {
        return { followers: [], following: [] };
      }
    },
    []
  );

  const updatePrivacy = useCallback(
    (patch: Partial<PrivacySettings>) => {
      if (!currentUser || !currentUid) return;
      const nextPrivacy: PrivacySettings = { ...currentUser.privacy, ...patch };
      setUsersMap((prev) => ({
        ...prev,
        [currentUid]: { ...prev[currentUid], privacy: nextPrivacy },
      }));

      void updateFirebasePrivacy({
        uid: currentUid,
        email: firebaseUser?.email || currentUser.email || '',
        profileSnapshot: {
          displayName: currentUser.displayName,
          username: currentUser.username,
          bio: currentUser.bio,
          avatarInitials: currentUser.avatarInitials,
          avatarTone: currentUser.avatarTone,
        },
        privacy: nextPrivacy,
      })
        .then(() => showToast('Privacy settings saved', 'success'))
        .catch(() => showToast('Failed to save privacy settings.', 'error'));
    },
    [currentUser, currentUid, firebaseUser, showToast]
  );

  const toggleFollow = useCallback(
    (targetUserId: string) => {
      if (!currentUser || !currentUid || targetUserId === currentUid) return;
      const currentlyFollowing = currentUser.following.includes(targetUserId);
      const pendingRequest = outgoingFollowRequestIds.includes(targetUserId);
      const prevMe = usersMapRef.current[currentUid];
      const prevTarget = usersMapRef.current[targetUserId];

      // Cancel pending outgoing request
      if (!currentlyFollowing && pendingRequest) {
        setOutgoingFollowRequestIds((prev) => prev.filter((id) => id !== targetUserId));
        void cancelFollowRequestDoc(currentUid, targetUserId)
          .then(() => showToast('Follow request canceled', 'info'))
          .catch(() => {
            setOutgoingFollowRequestIds((prev) => Array.from(new Set([...prev, targetUserId])));
            showToast('Could not cancel follow request.', 'error');
          });
        return;
      }

      // Send follow request if target requires approval or is private
      const requiresApproval = Boolean(
        !currentlyFollowing &&
          prevTarget &&
          (prevTarget.privacy.isPrivateAccount || prevTarget.privacy.whoCanFollow === 'approval')
      );
      if (requiresApproval) {
        setOutgoingFollowRequestIds((prev) => Array.from(new Set([...prev, targetUserId])));
        void sendFollowRequestDoc(currentUid, targetUserId)
          .then(() => {
            showToast('Follow request sent', 'success');
            void createNotificationDoc({
              recipientId: targetUserId,
              actorId: currentUid,
              type: 'follow',
              text: 'requested to follow you',
              targetId: currentUid,
            });
          })
          .catch(() => {
            setOutgoingFollowRequestIds((prev) => prev.filter((id) => id !== targetUserId));
            showToast('Could not send follow request.', 'error');
          });
        return;
      }

      // Direct follow / unfollow with optimistic update
      setUsersMap((prev) => {
        const me = prev[currentUid];
        const target = prev[targetUserId];
        if (!me) return prev;
        const nextMe: UserAccount = {
          ...me,
          following: currentlyFollowing
            ? me.following.filter((id) => id !== targetUserId)
            : Array.from(new Set([...me.following, targetUserId])),
          followingCount: Math.max(
            0,
            (me.followingCount ?? me.following.length) + (currentlyFollowing ? -1 : 1)
          ),
        };
        const next: Record<string, UserAccount> = { ...prev, [currentUid]: nextMe };
        if (target) {
          next[targetUserId] = {
            ...target,
            followers: currentlyFollowing
              ? target.followers.filter((id) => id !== currentUid)
              : Array.from(new Set([...target.followers, currentUid])),
            followersCount: Math.max(
              0,
              (target.followersCount ?? target.followers.length) + (currentlyFollowing ? -1 : 1)
            ),
          };
        }
        return next;
      });

      void toggleFollowDoc(currentUid, targetUserId, currentlyFollowing)
        .then(() => {
          if (!currentlyFollowing && targetUserId !== currentUid) {
            void createNotificationDoc({
              recipientId: targetUserId,
              actorId: currentUid,
              type: 'follow',
              text: 'started following you',
              targetId: currentUid,
            });
          }
        })
        .catch(() => {
          setUsersMap((prev) => {
            const restored: Record<string, UserAccount> = { ...prev };
            if (prevMe) restored[currentUid] = prevMe;
            if (prevTarget) restored[targetUserId] = prevTarget;
            return restored;
          });
          showToast('Could not update follow status.', 'error');
        });
    },
    [currentUser, currentUid, outgoingFollowRequestIds, showToast]
  );

  const acceptFollowRequest = useCallback(
    async (fromId: string) => {
      if (!currentUid) return;
      try {
        await acceptFollowRequestDoc(fromId, currentUid);
        setIncomingFollowRequests((prev) => prev.filter((r) => r.fromId !== fromId));
        setUsersMap((prev) => {
          const me = prev[currentUid];
          if (!me) return prev;
          return {
            ...prev,
            [currentUid]: {
              ...me,
              followers: Array.from(new Set([...me.followers, fromId])),
              followersCount: Math.max(0, (me.followersCount ?? me.followers.length) + 1),
            },
          };
        });
        void createNotificationDoc({
          recipientId: fromId,
          actorId: currentUid,
          type: 'follow',
          text: 'accepted your follow request',
          targetId: currentUid,
        });
        showToast('Follow request accepted', 'success');
      } catch {
        showToast('Could not accept follow request.', 'error');
      }
    },
    [currentUid, showToast]
  );

  const declineFollowRequest = useCallback(
    async (fromId: string) => {
      if (!currentUid) return;
      try {
        await cancelFollowRequestDoc(fromId, currentUid);
        setIncomingFollowRequests((prev) => prev.filter((r) => r.fromId !== fromId));
        showToast('Follow request declined', 'info');
      } catch {
        showToast('Could not decline follow request.', 'error');
      }
    },
    [currentUid, showToast]
  );

  const deactivateAccount = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUid) return { ok: false, error: 'Not signed in.' };
    try {
      await setAccountDeactivated({ uid: currentUid, deactivated: true });
      setUsersMap((prev) => {
        const me = prev[currentUid];
        if (!me) return prev;
        return { ...prev, [currentUid]: { ...me, isDeactivated: true, isOnline: false } };
      });
      await signOut(auth);
      showToast('Account deactivated. Sign in anytime to reactivate.', 'info');
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not deactivate account.';
      return { ok: false, error: msg };
    }
  }, [currentUid, showToast]);

  const reactivateAccount = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    if (!currentUid) return { ok: false, error: 'Not signed in.' };
    try {
      await setAccountDeactivated({ uid: currentUid, deactivated: false });
      setUsersMap((prev) => {
        const me = prev[currentUid];
        if (!me) return prev;
        return { ...prev, [currentUid]: { ...me, isDeactivated: false } };
      });
      showToast('Welcome back! Your account is active again.', 'success');
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not reactivate account.';
      return { ok: false, error: msg };
    }
  }, [currentUid, showToast]);

  const toggleLike = useCallback(
    (postId: string) => {
      if (!currentUid) return;
      const currentlyLiked = likedPostIds.includes(postId);
      const targetPost = rawPosts.find((p) => p.id === postId);
      setLikedPostIds((prev) =>
        currentlyLiked ? prev.filter((id) => id !== postId) : [...prev, postId]
      );
      setRawPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, likesCount: Math.max(0, (p.likesCount ?? 0) + (currentlyLiked ? -1 : 1)) }
            : p
        )
      );
      void toggleLikeDoc(postId, currentUid, currentlyLiked)
        .then(() => {
          if (!currentlyLiked && targetPost && targetPost.authorId !== currentUid) {
            const preview =
              targetPost.caption?.trim().slice(0, 80) ||
              (targetPost.kind === 'reel' ? 'your reel' : 'your post');
            void createNotificationDoc({
              recipientId: targetPost.authorId,
              actorId: currentUid,
              type: 'like',
              text: preview,
              targetId: postId,
            });
          }
        })
        .catch(() => {
          showToast('Could not update like.', 'error');
        });
    },
    [currentUid, likedPostIds, rawPosts, showToast]
  );

  const toggleSave = useCallback(
    (postId: string) => {
      if (!currentUid) return;
      const currentlySaved = savedPostIds.includes(postId);
      setSavedPostIds((prev) =>
        currentlySaved ? prev.filter((id) => id !== postId) : [...prev, postId]
      );
      void toggleSaveDoc(currentUid, postId, currentlySaved).catch(() => {
        showToast('Could not update bookmark.', 'error');
      });
    },
    [currentUid, savedPostIds, showToast]
  );

  const addComment = useCallback(
    (postId: string, text: string) => {
      if (!currentUid || !text.trim()) return;
      const post = rawPosts.find((p) => p.id === postId);
      if (!post) return;
      const author = usersMapRef.current[post.authorId];
      if (post.authorId !== currentUid && (post.commentsDisabled || author?.privacy.allowComments === false)) {
        showToast('Comments are turned off for this post.', 'info');
        return;
      }
      void addCommentDoc({
        postId,
        postAuthorId: post.authorId,
        authorId: currentUid,
        text,
      })
        .then(() => {
          if (post.authorId !== currentUid) {
            void createNotificationDoc({
              recipientId: post.authorId,
              actorId: currentUid,
              type: 'comment',
              text: text.trim().slice(0, 140),
              targetId: postId,
            });
          }
          const handles = extractMentions(text);
          if (handles.length > 0) {
            const allUsers = Object.values(usersMapRef.current);
            for (const handle of handles) {
              const mentioned = allUsers.find((u) => u.username.toLowerCase() === handle);
              if (
                mentioned &&
                mentioned.id !== currentUid &&
                mentioned.id !== post.authorId &&
                !currentUser?.blockedUserIds.includes(mentioned.id)
              ) {
                void createNotificationDoc({
                  recipientId: mentioned.id,
                  actorId: currentUid,
                  type: 'mention',
                  text: text.trim().slice(0, 140),
                  targetId: postId,
                });
              }
            }
          }
        })
        .catch(() => {
          showToast('Could not post comment.', 'error');
        });
    },
    [currentUid, currentUser, rawPosts, showToast]
  );

  const deleteComment = useCallback(
    (postId: string, commentId: string) => {
      if (!currentUid) return;
      void deleteCommentDoc(postId, commentId).catch(() => {
        showToast('Could not delete comment.', 'error');
      });
    },
    [currentUid, showToast]
  );

  const incrementShare = useCallback((postId: string) => {
    void incrementPostShare(postId).catch(() => {});
  }, []);

  const publishContent = useCallback(
    async (input: CreateMediaInput): Promise<{ ok: boolean; error?: string; id?: string }> => {
      if (!currentUid) return { ok: false, error: 'Sign in required before publishing.' };

      try {
        if (input.kind === 'story') {
          const id = await createStoryDoc({
            authorId: currentUid,
            mediaKind: input.mediaKind,
            mediaUrl: input.mediaUrl,
            storagePath: input.storagePath,
            mediaDbKey: input.mediaDbKey,
            caption: input.caption,
          });
          showToast('Story published', 'success');
          return { ok: true, id };
        }

        const id = await createPostDoc({
          authorId: currentUid,
          kind: input.kind,
          mediaKind: input.mediaKind,
          mediaUrl: input.mediaUrl,
          storagePath: input.storagePath,
          mediaDbKey: input.mediaDbKey,
          caption: input.caption,
          location: input.location,
          audioLabel: input.audioLabel,
          commentsDisabled: input.commentsDisabled,
        });
        if (input.caption.trim()) {
          const handles = extractMentions(input.caption);
          const allUsers = Object.values(usersMapRef.current);
          for (const handle of handles) {
            const mentioned = allUsers.find((u) => u.username.toLowerCase() === handle);
            if (
              mentioned &&
              mentioned.id !== currentUid &&
              !currentUser?.blockedUserIds.includes(mentioned.id)
            ) {
              void createNotificationDoc({
                recipientId: mentioned.id,
                actorId: currentUid,
                type: 'mention',
                text: input.caption.trim().slice(0, 140),
                targetId: id,
              });
            }
          }
        }
        showToast(
          input.kind === 'reel' ? 'Reel published to your feed' : 'Post published to your feed',
          'success'
        );
        return { ok: true, id };
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Could not save post details to Firestore.';
        showToast('Could not save post to Firestore.', 'error');
        return { ok: false, error: message };
      }
    },
    [currentUid, currentUser, showToast]
  );

  const updatePost = useCallback(
    async (
      postId: string,
      patch: { caption?: string; location?: string; commentsDisabled?: boolean }
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!currentUid) return { ok: false, error: 'Sign in required.' };
      const target = rawPosts.find((p) => p.id === postId);
      if (!target || target.authorId !== currentUid) {
        return { ok: false, error: 'You can only edit your own posts.' };
      }
      try {
        await updatePostDoc(postId, patch);
        setRawPosts((prev) =>
          prev.map((p) => (p.id === postId ? { ...p, ...patch } : p))
        );
        showToast('Post updated', 'success');
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not update post.';
        showToast('Could not update post.', 'error');
        return { ok: false, error: msg };
      }
    },
    [currentUid, rawPosts, showToast]
  );

  const deletePost = useCallback(
    (postId: string) => {
      if (!currentUid) return;
      const target = rawPosts.find((p) => p.id === postId);
      if (!target || target.authorId !== currentUid) return;
      void deletePostDoc(postId, currentUid)
        .then(() => {
          if (target.storagePath) void deleteMediaFromStorage(target.storagePath);
          if (target.mediaDbKey) void deleteVideoBlob(target.mediaDbKey);
          showToast(target.kind === 'reel' ? 'Reel deleted' : 'Post deleted', 'info');
        })
        .catch(() => showToast('Could not delete post.', 'error'));
    },
    [currentUid, rawPosts, showToast]
  );

  const markStoryViewed = useCallback((storyId: string) => {
    setViewedStoryIds((prev) => (prev.includes(storyId) ? prev : [...prev, storyId]));
  }, []);

  const deleteStory = useCallback(
    (storyId: string) => {
      if (!currentUid) return;
      const target = rawStories.find((s) => s.id === storyId);
      if (!target || target.authorId !== currentUid) return;
      void deleteStoryDoc(storyId)
        .then(() => {
          if (target.storagePath) void deleteMediaFromStorage(target.storagePath);
          if (target.mediaDbKey) void deleteVideoBlob(target.mediaDbKey);
          showToast('Story removed', 'info');
        })
        .catch(() => showToast('Could not delete story.', 'error'));
    },
    [currentUid, rawStories, showToast]
  );

  const getOrCreateConversation = useCallback(
    (otherUserId: string): Conversation | null => {
      if (!currentUid || otherUserId === currentUid) return null;
      const chatId = getChatId(currentUid, otherUserId);
      const existing = chatSummaries.find((c) => c.id === chatId);
      setActiveChatId(chatId);
      if (existing) {
        return {
          id: existing.id,
          participantIds: existing.participantIds,
          messages: messagesByChat[existing.id] ?? [],
          lastMessageText: existing.lastMessageText,
          lastMessageSenderId: existing.lastMessageSenderId,
          unreadBy: existing.unreadBy,
          updatedAt: existing.updatedAt,
        };
      }
      const optimistic: Conversation = {
        id: chatId,
        participantIds: [currentUid, otherUserId].sort() as [string, string],
        messages: [],
        lastMessageText: '',
        lastMessageSenderId: '',
        unreadBy: [],
        updatedAt: new Date().toISOString(),
      };
      setChatSummaries((prev) =>
        prev.some((c) => c.id === chatId)
          ? prev
          : [
              {
                id: chatId,
                participantIds: optimistic.participantIds,
                lastMessageText: '',
                lastMessageSenderId: '',
                unreadBy: [],
                updatedAt: optimistic.updatedAt,
              },
              ...prev,
            ]
      );
      void ensureChatDoc(currentUid, otherUserId).catch(() => {
        showToast('Could not start chat.', 'error');
      });
      return optimistic;
    },
    [currentUid, chatSummaries, messagesByChat, showToast]
  );

  const subscribeConversation = useCallback((chatId: string | null) => {
    setActiveChatId(chatId);
  }, []);

  const sendMessage = useCallback(
    async (
      conversationId: string,
      text: string,
      sharedPostId?: string
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!currentUid || (!text.trim() && !sharedPostId)) {
        return { ok: false, error: 'Enter a message first.' };
      }
      const conv = chatSummaries.find((c) => c.id === conversationId);
      const otherId = conv?.participantIds.find((id) => id !== currentUid);
      if (!otherId) {
        return { ok: false, error: 'Recipient not found.' };
      }
      const otherUser = usersMapRef.current[otherId];
      if (currentUser?.blockedUserIds.includes(otherId)) {
        return { ok: false, error: 'Unblock this user to send a message.' };
      }
      if (otherUser?.privacy.allowMessagesFrom === 'nobody') {
        return { ok: false, error: `@${otherUser.username} has turned off messages.` };
      }
      if (
        otherUser?.privacy.allowMessagesFrom === 'followers' &&
        !currentUser?.following.includes(otherId)
      ) {
        return {
          ok: false,
          error: `Only followers can message @${otherUser.username}.`,
        };
      }

      try {
        const realId = await ensureChatDoc(currentUid, otherId);
        await sendChatMessageDoc({
          chatId: realId,
          senderId: currentUid,
          recipientId: otherId,
          text,
          sharedPostId,
        });
        if (otherId !== currentUid) {
          void createNotificationDoc({
            recipientId: otherId,
            actorId: currentUid,
            type: 'message',
            text: (text.trim() || 'Shared a post').slice(0, 140),
            targetId: realId,
          });
        }
        return { ok: true };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Could not send message.';
        showToast('Could not send message.', 'error');
        return { ok: false, error: message };
      }
    },
    [currentUid, currentUser, chatSummaries, showToast]
  );

  const deleteMessage = useCallback(
    async (conversationId: string, messageId: string): Promise<void> => {
      if (!currentUid) return;
      const list = messagesByChat[conversationId] ?? [];
      const targetIdx = list.findIndex((m) => m.id === messageId);
      const isLast = targetIdx !== -1 && targetIdx === list.length - 1;
      const previous = isLast && targetIdx > 0 ? list[targetIdx - 1] : undefined;
      const nextLastMessage = isLast
        ? previous
          ? { text: previous.text || 'Shared a post', senderId: previous.senderId }
          : { text: '', senderId: '' }
        : undefined;

      try {
        await deleteChatMessageDoc(conversationId, messageId, nextLastMessage);
        showToast('Message deleted', 'info');
      } catch {
        showToast('Could not delete message.', 'error');
      }
    },
    [currentUid, messagesByChat, showToast]
  );

  const markConversationRead = useCallback(
    (conversationId: string) => {
      if (!currentUid) return;
      const conv = chatSummaries.find((c) => c.id === conversationId);
      if (!conv || !conv.unreadBy.includes(currentUid)) return;
      void markChatReadDoc(conversationId, conv.unreadBy, currentUid).catch(() => {});
    },
    [currentUid, chatSummaries]
  );

  const markAllMessagesRead = useCallback(() => {
    if (!currentUid) return;
    for (const c of chatSummaries) {
      if (c.unreadBy.includes(currentUid)) {
        void markChatReadDoc(c.id, c.unreadBy, currentUid).catch(() => {});
      }
    }
    showToast('All messages marked read', 'info');
  }, [currentUid, chatSummaries, showToast]);

  const blockUser = useCallback(
    (targetUserId: string) => {
      if (!currentUid || targetUserId === currentUid) return;
      setUsersMap((prev) => {
        const me = prev[currentUid];
        if (!me) return prev;
        return {
          ...prev,
          [currentUid]: {
            ...me,
            blockedUserIds: me.blockedUserIds.includes(targetUserId)
              ? me.blockedUserIds
              : [...me.blockedUserIds, targetUserId],
            following: me.following.filter((id) => id !== targetUserId),
          },
        };
      });
      void blockUserDoc(currentUid, targetUserId)
        .then(() => {
          const target = usersMap[targetUserId];
          showToast(target ? `Blocked @${target.username}` : 'User blocked', 'info');
        })
        .catch(() => showToast('Could not block user.', 'error'));
    },
    [currentUid, usersMap, showToast]
  );

  const unblockUser = useCallback(
    (targetUserId: string) => {
      if (!currentUid) return;
      setUsersMap((prev) => {
        const me = prev[currentUid];
        if (!me) return prev;
        return {
          ...prev,
          [currentUid]: {
            ...me,
            blockedUserIds: me.blockedUserIds.filter((id) => id !== targetUserId),
          },
        };
      });
      void unblockUserDoc(currentUid, targetUserId)
        .then(() => {
          const target = usersMap[targetUserId];
          showToast(target ? `Unblocked @${target.username}` : 'User unblocked', 'success');
        })
        .catch(() => showToast('Could not unblock user.', 'error'));
    },
    [currentUid, usersMap, showToast]
  );

  const submitReport = useCallback(
    (input: Omit<ReportRecord, 'id' | 'reporterId' | 'createdAt'>) => {
      if (!currentUid) return;
      void createReportDoc({
        reporterId: currentUid,
        ...input,
      })
        .then((id) => {
          setReports((prev) => [
            {
              id,
              reporterId: currentUid,
              ...input,
              createdAt: new Date().toISOString(),
            },
            ...prev,
          ]);
          showToast('Report submitted to Firestore', 'info');
        })
        .catch(() => showToast('Could not submit report.', 'error'));
    },
    [currentUid, showToast]
  );

  const markNotificationRead = useCallback(
    (notificationId: string) => {
      if (!currentUid) return;
      const target = notifications.find((n) => n.id === notificationId);
      if (!target || target.read) return;
      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, read: true } : n))
      );
      void markNotificationReadDoc(currentUid, notificationId).catch(() => {});
    },
    [currentUid, notifications]
  );

  const markAllNotificationsRead = useCallback(() => {
    if (!currentUid) return;
    const unreadIds = notifications.filter((n) => !n.read).map((n) => n.id);
    if (unreadIds.length === 0) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    void markAllNotificationsReadDoc(currentUid, unreadIds)
      .then(() => showToast('All notifications marked read', 'success'))
      .catch(() => showToast('Could not mark notifications read.', 'error'));
  }, [currentUid, notifications, showToast]);

  const deleteNotification = useCallback(
    (notificationId: string) => {
      if (!currentUid) return;
      setNotifications((prev) => prev.filter((n) => n.id !== notificationId));
      void deleteNotificationDoc(currentUid, notificationId).catch(() => {
        showToast('Could not remove notification.', 'error');
      });
    },
    [currentUid, showToast]
  );

  const clearAllNotifications = useCallback(() => {
    if (!currentUid || notifications.length === 0) return;
    const ids = notifications.map((n) => n.id);
    setNotifications([]);
    void clearAllNotificationsDoc(currentUid, ids)
      .then(() => showToast('Notifications cleared', 'info'))
      .catch(() => showToast('Could not clear notifications.', 'error'));
  }, [currentUid, notifications, showToast]);

  const clearLocalCache = useCallback(async () => {
    setViewedStoryIds([]);
    localStorage.removeItem(VIEWED_STORIES_KEY);
    showToast('Cleared local story read cache (Firestore data stays intact)', 'info');
  }, [showToast]);

  const value = useMemo<AppContextValue>(
    () => ({
      db,
      authReady,
      dataLoading,
      firebaseUser,
      currentUser,
      toast,
      messageNotification,
      dismissMessageNotification,
      setActiveChatScreenOpen,
      browserNotificationsEnabled,
      toggleBrowserNotifications,
      notificationPrefs,
      updateNotificationPrefs,
      pushPermission,
      pushStatusMessage,
      enablePushNotifications,
      disablePushNotifications,
      sendTestNotification,
      showToast,
      getUserById,
      isBlocked,
      isFollowing,
      hasPendingFollowRequest,
      incomingFollowRequests,
      acceptFollowRequest,
      declineFollowRequest,
      unreadMessageCount,
      notifications,
      unreadNotificationCount,
      markNotificationRead,
      markAllNotificationsRead,
      deleteNotification,
      clearAllNotifications,
      registerAccount,
      loginAccount,
      loginWithGoogle,
      resetPassword,
      resendVerificationEmail,
      refreshAuthUser,
      logout,
      deactivateAccount,
      reactivateAccount,
      updateProfile,
      updatePrivacy,
      toggleFollow,
      loadUserProfile,
      loadFollowLists,
      toggleLike,
      toggleSave,
      addComment,
      deleteComment,
      incrementShare,
      publishContent,
      updatePost,
      deletePost,
      markStoryViewed,
      deleteStory,
      getOrCreateConversation,
      subscribeConversation,
      sendMessage,
      deleteMessage,
      markConversationRead,
      markAllMessagesRead,
      blockUser,
      unblockUser,
      submitReport,
      clearLocalCache,
    }),
    [
      db,
      authReady,
      dataLoading,
      firebaseUser,
      currentUser,
      toast,
      messageNotification,
      dismissMessageNotification,
      setActiveChatScreenOpen,
      browserNotificationsEnabled,
      toggleBrowserNotifications,
      notificationPrefs,
      updateNotificationPrefs,
      pushPermission,
      pushStatusMessage,
      enablePushNotifications,
      disablePushNotifications,
      sendTestNotification,
      showToast,
      getUserById,
      isBlocked,
      isFollowing,
      hasPendingFollowRequest,
      incomingFollowRequests,
      acceptFollowRequest,
      declineFollowRequest,
      unreadMessageCount,
      notifications,
      unreadNotificationCount,
      markNotificationRead,
      markAllNotificationsRead,
      deleteNotification,
      clearAllNotifications,
      registerAccount,
      loginAccount,
      loginWithGoogle,
      resetPassword,
      resendVerificationEmail,
      refreshAuthUser,
      logout,
      deactivateAccount,
      reactivateAccount,
      updateProfile,
      updatePrivacy,
      toggleFollow,
      loadUserProfile,
      loadFollowLists,
      toggleLike,
      toggleSave,
      addComment,
      deleteComment,
      incrementShare,
      publishContent,
      updatePost,
      deletePost,
      markStoryViewed,
      deleteStory,
      getOrCreateConversation,
      subscribeConversation,
      sendMessage,
      deleteMessage,
      markConversationRead,
      markAllMessagesRead,
      blockUser,
      unblockUser,
      submitReport,
      clearLocalCache,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
