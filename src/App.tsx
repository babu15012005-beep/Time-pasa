import { useState } from 'react';
import { X } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { AuthModal } from './components/AuthModal';
import { Avatar } from './components/Avatar';
import { BottomNav, DesktopSidebar } from './components/BottomNav';
import { ChatView } from './components/ChatView';
import { CommentSheet } from './components/CommentSheet';
import { CreateView } from './components/CreateView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExploreView } from './components/ExploreView';
import { HomeView } from './components/HomeView';
import { AppSplashLoader } from './components/LoadingSkeleton';
import { NotificationsView } from './components/NotificationsView';
import { PostDetailModal } from './components/PostDetailModal';
import { ProfileView } from './components/ProfileView';
import { ReelsView } from './components/ReelsView';
import { ReportBlockModal } from './components/ReportBlockModal';
import { SettingsModal } from './components/SettingsModal';
import { ShareSheet } from './components/ShareSheet';
import { StoryViewer } from './components/StoryViewer';
import { formatRelativeTime } from './services/format';
import type { AppNotification, ContentKind, NavTab, PostItem } from './types';

interface ReportTarget {
  targetType: 'user' | 'post' | 'reel' | 'story';
  targetId: string;
  targetUserId: string;
  targetUsername: string;
}

function AppShell() {
  const {
    authReady,
    currentUser,
    reactivateAccount,
    logout,
    unreadMessageCount,
    unreadNotificationCount,
    getUserById,
    db,
    toast,
    messageNotification,
    dismissMessageNotification,
  } = useApp();

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [viewedProfileId, setViewedProfileId] = useState<string | null>(null);
  const [createInitialKind, setCreateInitialKind] = useState<ContentKind>('post');
  const [chatTargetUserId, setChatTargetUserId] = useState<string | null>(null);

  const [storyAuthorId, setStoryAuthorId] = useState<string | null>(null);
  const [commentPostId, setCommentPostId] = useState<string | null>(null);
  const [sharePost, setSharePost] = useState<PostItem | null>(null);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [exploreOpen, setExploreOpen] = useState(false);
  const [detailPostId, setDetailPostId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const handleSelectTab = (tab: NavTab) => {
    setNotificationsOpen(false);
    setExploreOpen(false);
    setActiveTab(tab);
    if (tab === 'profile') {
      setViewedProfileId(null);
    }
    if (tab === 'create') {
      setCreateInitialKind('post');
    }
  };

  const handleOpenExplore = () => {
    setNotificationsOpen(false);
    setExploreOpen(true);
  };

  const handleOpenProfile = (userId: string) => {
    setNotificationsOpen(false);
    setExploreOpen(false);
    if (userId === currentUser?.id) {
      setViewedProfileId(null);
    } else {
      setViewedProfileId(userId);
    }
    setActiveTab('profile');
  };

  const handleOpenChatWith = (userId: string) => {
    setNotificationsOpen(false);
    setExploreOpen(false);
    setChatTargetUserId(userId);
    setActiveTab('chat');
  };

  const handleSelectNotification = (n: AppNotification) => {
    setNotificationsOpen(false);
    if (n.type === 'follow') {
      handleOpenProfile(n.actorId);
      return;
    }
    if (n.type === 'message') {
      handleOpenChatWith(n.actorId);
      return;
    }
    const found = db.posts.find((p) => p.id === n.targetId);
    if (found) {
      if (found.kind === 'reel') {
        setActiveTab('reels');
        setCommentPostId(found.id);
      } else {
        setActiveTab('home');
        setCommentPostId(found.id);
      }
      return;
    }
    if (n.type === 'mention') {
      const conv = db.conversations.find((c) => c.id === n.targetId);
      if (conv) {
        handleOpenChatWith(n.actorId);
        return;
      }
    }
    setActiveTab('home');
  };

  const handleOpenReportFromPost = (post: PostItem) => {
    const author = getUserById(post.authorId);
    setReportTarget({
      targetType: post.kind,
      targetId: post.id,
      targetUserId: post.authorId,
      targetUsername: author?.username ?? 'unknown',
    });
  };

  const handleOpenPostFromChat = (postId: string) => {
    const found = db.posts.find((p) => p.id === postId);
    if (!found) return;
    if (found.kind === 'reel') {
      setActiveTab('reels');
    } else {
      setCommentPostId(found.id);
    }
  };

  if (!authReady) {
    return <AppSplashLoader />;
  }

  if (currentUser?.isDeactivated) {
    return (
      <div className="min-h-[100dvh] bg-[#080B12] text-[#F2F5FB] flex items-center justify-center p-6">
        <div className="w-full max-w-sm rounded-2xl bg-[#0E131D] border border-white/[0.1] p-6 text-center space-y-4">
          <span className="w-12 h-12 mx-auto rounded-2xl bg-[#3987FF]/15 text-[#3987FF] flex items-center justify-center font-display font-bold text-base">
            TP
          </span>
          <div className="space-y-1.5">
            <h1 className="font-display font-semibold text-lg text-white">Account deactivated</h1>
            <p className="text-sm text-[#9BA5B7] leading-relaxed">
              Your profile and posts are currently hidden from everyone on TIME PASS. Reactivate anytime to restore your account.
            </p>
          </div>
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={() => void reactivateAccount()}
              className="w-full min-h-[44px] rounded-xl bg-[#3987FF] hover:bg-[#5398FF] text-sm font-semibold text-white transition-colors"
            >
              Reactivate account
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="w-full min-h-[44px] rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-sm font-semibold text-[#CBD5E1] transition-colors"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const showAuthGate = !currentUser;

  return (
    <div className="min-h-[100dvh] bg-[#080B12] text-[#F2F5FB] overflow-x-hidden">
      {/* Desktop Left Sidebar */}
      <DesktopSidebar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        unreadCount={unreadMessageCount}
        notificationCount={unreadNotificationCount}
        notificationsActive={notificationsOpen}
        onOpenNotifications={() => {
          setExploreOpen(false);
          setNotificationsOpen(true);
        }}
        exploreActive={exploreOpen}
        onOpenSearch={handleOpenExplore}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* Main Content Area */}
      <main className="md:pl-[76px] lg:pl-[240px] min-h-[100dvh]">
        <div
          key={notificationsOpen ? 'notifications' : exploreOpen ? 'explore' : activeTab}
          className={activeTab === 'reels' || activeTab === 'chat' ? '' : 'animate-page-enter'}
        >
        {notificationsOpen ? (
          <NotificationsView
            onBack={() => setNotificationsOpen(false)}
            onSelectNotification={handleSelectNotification}
            onOpenProfile={handleOpenProfile}
          />
        ) : exploreOpen ? (
          <ExploreView
            onBack={() => setExploreOpen(false)}
            onOpenProfile={handleOpenProfile}
            onOpenPost={(p) => setDetailPostId(p.id)}
          />
        ) : (
          <>
            {activeTab === 'home' && (
              <HomeView
                onOpenStory={(authorId) => setStoryAuthorId(authorId)}
                onAddStory={() => {
                  setCreateInitialKind('story');
                  setActiveTab('create');
                }}
                onCreatePost={() => {
                  setCreateInitialKind('post');
                  setActiveTab('create');
                }}
                onOpenComments={(p) => setCommentPostId(p.id)}
                onOpenShare={(p) => setSharePost(p)}
                onOpenProfile={handleOpenProfile}
                onOpenReport={handleOpenReportFromPost}
                onOpenSearch={handleOpenExplore}
                onOpenNotifications={() => {
                  setExploreOpen(false);
                  setNotificationsOpen(true);
                }}
                onOpenSettings={() => setSettingsOpen(true)}
                onOpenAuth={() => setAuthModalOpen(true)}
              />
            )}

        {activeTab === 'reels' && (
          <ReelsView
            onOpenComments={(p) => setCommentPostId(p.id)}
            onOpenShare={(p) => setSharePost(p)}
            onOpenProfile={handleOpenProfile}
            onOpenReport={handleOpenReportFromPost}
          />
        )}

        {activeTab === 'create' && (
          <CreateView
            initialKind={createInitialKind}
            onPublished={(kind) => {
              if (kind === 'reel') {
                setActiveTab('reels');
              } else {
                setActiveTab('home');
              }
            }}
          />
        )}

        {activeTab === 'chat' && (
          <ChatView
            initialUserId={chatTargetUserId}
            onClearInitialUser={() => setChatTargetUserId(null)}
            onOpenProfile={handleOpenProfile}
            onOpenPost={handleOpenPostFromChat}
          />
        )}

        {activeTab === 'profile' && currentUser && (
          <ProfileView
            profileUserId={viewedProfileId ?? currentUser.id}
            isSubView={Boolean(viewedProfileId && viewedProfileId !== currentUser.id)}
            onBack={() => {
              setViewedProfileId(null);
              setActiveTab('home');
            }}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenChatWith={handleOpenChatWith}
            onOpenProfile={handleOpenProfile}
            onOpenComments={(p) => setCommentPostId(p.id)}
            onOpenShare={(p) => setSharePost(p)}
            onOpenReport={(t) => setReportTarget(t)}
          />
        )}
          </>
        )}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <BottomNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        unreadCount={unreadMessageCount}
      />

      {/* Interactive Overlays */}
      {storyAuthorId && (
        <StoryViewer
          authorId={storyAuthorId}
          onClose={() => setStoryAuthorId(null)}
          onOpenProfile={handleOpenProfile}
        />
      )}

      {commentPostId && (
        <CommentSheet
          postId={commentPostId}
          onClose={() => setCommentPostId(null)}
          onOpenProfile={handleOpenProfile}
        />
      )}

      {sharePost && (
        <ShareSheet post={sharePost} onClose={() => setSharePost(null)} />
      )}

      {reportTarget && (
        <ReportBlockModal
          {...reportTarget}
          onClose={() => setReportTarget(null)}
        />
      )}

      {detailPostId && (
        <PostDetailModal
          postId={detailPostId}
          onClose={() => setDetailPostId(null)}
          onOpenComments={(p) => setCommentPostId(p.id)}
          onOpenShare={(p) => setSharePost(p)}
          onOpenProfile={handleOpenProfile}
          onOpenReport={handleOpenReportFromPost}
          onOpenInReels={() => {
            setExploreOpen(false);
            setActiveTab('reels');
          }}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          onClose={() => setSettingsOpen(false)}
          onOpenAuth={() => setAuthModalOpen(true)}
        />
      )}

      {(authModalOpen || showAuthGate) && (
        <AuthModal
          dismissible={!showAuthGate}
          onClose={() => setAuthModalOpen(false)}
        />
      )}

      {/* Real-time Incoming Message Notification Banner */}
      {messageNotification && (() => {
        const sender = getUserById(messageNotification.senderId);
        return (
          <div
            role="status"
            aria-live="polite"
            className="fixed top-3 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md rounded-2xl bg-[#111827]/95 backdrop-blur-md border border-[#3987FF]/40 shadow-2xl p-3 flex items-center gap-3 animate-sheet-up"
          >
            <button
              type="button"
              onClick={() => {
                dismissMessageNotification();
                handleOpenChatWith(messageNotification.senderId);
              }}
              className="flex items-center gap-3 flex-1 min-w-0 text-left"
            >
              <Avatar user={sender} size="sm" showStatus isOnline />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-white truncate">
                    {sender?.displayName ?? 'New message'}
                  </p>
                  <span className="text-[10px] text-[#3987FF] tabular-nums shrink-0">
                    {formatRelativeTime(messageNotification.createdAt)}
                  </span>
                </div>
                <p className="text-xs text-[#CBD5E1] truncate mt-0.5">
                  {messageNotification.text}
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={dismissMessageNotification}
              aria-label="Dismiss notification"
              className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-[#9BA5B7] hover:text-white hover:bg-white/[0.06] shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })()}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#141B29] border border-white/[0.12] shadow-2xl text-xs font-medium text-white whitespace-nowrap max-w-[90vw] truncate animate-sheet-up"
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
