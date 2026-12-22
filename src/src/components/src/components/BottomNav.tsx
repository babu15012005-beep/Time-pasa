import {
  Bell,
  Clapperboard,
  Home,
  MessageCircle,
  PlusSquare,
  Search,
  Shield,
  User,
} from 'lucide-react';
import type { NavTab } from '../types';

interface NavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  unreadCount: number;
  notificationCount?: number;
  notificationsActive?: boolean;
  onOpenNotifications?: () => void;
  exploreActive?: boolean;
  onOpenSearch: () => void;
  onOpenSettings: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'reels', label: 'Reels', icon: Clapperboard },
  { id: 'create', label: 'Create', icon: PlusSquare },
  { id: 'chat', label: 'Chat', icon: MessageCircle },
  { id: 'profile', label: 'Profile', icon: User },
];

export function BottomNav({
  activeTab,
  onSelectTab,
  unreadCount,
}: Pick<NavProps, 'activeTab' | 'onSelectTab' | 'unreadCount'>) {
  return (
    <nav
      aria-label="Primary navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 tp-glass border-t border-white/[0.08] pb-safe"
    >
      <div className="grid grid-cols-5 h-[60px] items-center max-w-lg mx-auto">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center min-h-[44px] h-full gap-0.5 active:scale-95 transition-all duration-150 ${
                isActive ? 'text-[#3987FF]' : 'text-[#7C879B] hover:text-white'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 w-7 h-[2.5px] rounded-b-full bg-[#3987FF]"
                />
              )}
              <span className="relative flex items-center justify-center">
                <Icon className="w-[22px] h-[22px]" strokeWidth={isActive ? 2.4 : 1.85} />
                {id === 'chat' && unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#3987FF] ring-2 ring-[#080B12] text-white text-[10px] font-bold flex items-center justify-center tabular-nums leading-none">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </span>
              <span
                className={`text-[10px] leading-tight tracking-tight ${
                  isActive ? 'font-semibold' : 'font-medium'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export function DesktopSidebar({
  activeTab,
  onSelectTab,
  unreadCount,
  notificationCount = 0,
  notificationsActive = false,
  onOpenNotifications,
  exploreActive = false,
  onOpenSearch,
  onOpenSettings,
}: NavProps) {
  return (
    <aside className="hidden md:flex flex-col fixed top-0 left-0 bottom-0 w-[76px] lg:w-[240px] z-30 bg-[#080B12] border-r border-white/[0.07] px-3 lg:px-5 py-6">
      <button
        type="button"
        onClick={() => onSelectTab('home')}
        className="flex items-center justify-center lg:justify-start gap-2.5 mb-9 min-h-[44px] text-left group"
      >
        <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#3987FF] to-[#1D4ED8] flex items-center justify-center font-display font-bold text-sm text-white shrink-0 shadow-[0_6px_20px_rgba(57,135,255,0.28)] group-hover:scale-[1.03] transition-transform">
          TP
        </span>
        <span className="hidden lg:inline font-display font-bold text-[19px] tracking-tight text-white whitespace-nowrap">
          TIME PASS
        </span>
      </button>

      <nav aria-label="Sidebar navigation" className="flex flex-col gap-1 flex-1">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id && !notificationsActive && !exploreActive;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex items-center justify-center lg:justify-start gap-3.5 px-3 min-h-[46px] rounded-xl active:scale-[0.98] transition-all duration-150 ${
                isActive
                  ? 'bg-[#3987FF]/12 text-[#3987FF] font-semibold'
                  : 'text-[#9BA5B7] hover:bg-white/[0.05] hover:text-white font-medium'
              }`}
            >
              <span className="relative flex items-center justify-center shrink-0">
                <Icon className="w-[21px] h-[21px]" strokeWidth={isActive ? 2.4 : 1.85} />
                {id === 'chat' && unreadCount > 0 && (
                  <span className="lg:hidden absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-[#3987FF] ring-2 ring-[#080B12] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </span>
              <span className="hidden lg:inline text-[15px] whitespace-nowrap flex-1 text-left">
                {label}
              </span>
              {id === 'chat' && unreadCount > 0 && (
                <span className="hidden lg:flex min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#3987FF] text-white text-[11px] font-bold items-center justify-center tabular-nums">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
          );
        })}

        <div className="my-2 border-t border-white/[0.06]" />

        {onOpenNotifications && (
          <button
            type="button"
            onClick={onOpenNotifications}
            aria-current={notificationsActive ? 'page' : undefined}
            className={`relative flex items-center justify-center lg:justify-start gap-3.5 px-3 min-h-[46px] rounded-xl active:scale-[0.98] transition-all duration-150 ${
              notificationsActive
                ? 'bg-[#3987FF]/12 text-[#3987FF] font-semibold'
                : 'text-[#9BA5B7] hover:bg-white/[0.05] hover:text-white font-medium'
            }`}
          >
            <span className="relative flex items-center justify-center shrink-0">
              <Bell className="w-[21px] h-[21px]" strokeWidth={notificationsActive ? 2.4 : 1.85} />
              {notificationCount > 0 && (
                <span className="lg:hidden absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-[#3987FF] ring-2 ring-[#080B12] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {notificationCount > 9 ? '9+' : notificationCount}
                </span>
              )}
            </span>
            <span className="hidden lg:inline text-[15px] whitespace-nowrap flex-1 text-left">
              Notifications
            </span>
            {notificationCount > 0 && (
              <span className="hidden lg:flex min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#3987FF] text-white text-[11px] font-bold items-center justify-center tabular-nums">
                {notificationCount > 9 ? '9+' : notificationCount}
              </span>
            )}
          </button>
        )}

        <button
          type="button"
          onClick={onOpenSearch}
          aria-current={exploreActive ? 'page' : undefined}
          className={`flex items-center justify-center lg:justify-start gap-3.5 px-3 min-h-[46px] rounded-xl active:scale-[0.98] transition-all duration-150 ${
            exploreActive
              ? 'bg-[#3987FF]/12 text-[#3987FF] font-semibold'
              : 'text-[#9BA5B7] hover:bg-white/[0.05] hover:text-white font-medium'
          }`}
        >
          <Search className="w-[21px] h-[21px] shrink-0" strokeWidth={exploreActive ? 2.4 : 1.85} />
          <span className="hidden lg:inline text-[15px] whitespace-nowrap">Explore</span>
        </button>
      </nav>

      <div className="pt-4 border-t border-white/[0.07]">
        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full flex items-center justify-center lg:justify-start gap-3.5 px-3 min-h-[44px] rounded-xl text-[#9BA5B7] hover:bg-white/[0.05] hover:text-white text-sm font-medium transition-colors"
        >
          <Shield className="w-[20px] h-[20px] shrink-0" strokeWidth={1.85} />
          <span className="hidden lg:inline whitespace-nowrap">Privacy &amp; Settings</span>
        </button>
      </div>
    </aside>
  );
}
