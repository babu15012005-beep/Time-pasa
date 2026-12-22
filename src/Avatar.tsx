import { useState } from 'react';
import type { UserAccount } from '../types';

interface AvatarProps {
  user?: Pick<
    UserAccount,
    'displayName' | 'username' | 'avatarUrl' | 'avatarInitials' | 'avatarTone'
  >;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  ring?: 'none' | 'unseen' | 'seen' | 'accent';
  showStatus?: boolean;
  isOnline?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-7 h-7 text-[10px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-2xl',
};

const DOT_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-2 h-2 border',
  sm: 'w-2.5 h-2.5 border-[1.5px]',
  md: 'w-3 h-3 border-2',
  lg: 'w-3.5 h-3.5 border-2',
  xl: 'w-4 h-4 border-2',
};

export function Avatar({
  user,
  size = 'md',
  ring = 'none',
  showStatus = false,
  isOnline = false,
  className = '',
}: AvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const ringClass =
    ring === 'unseen'
      ? 'p-[2.5px] bg-gradient-to-tr from-[#1D4ED8] via-[#3987FF] to-[#7DD3FC]'
      : ring === 'seen'
        ? 'p-[2px] bg-white/15'
        : ring === 'accent'
          ? 'p-[2.5px] bg-gradient-to-tr from-[#2563EB] to-[#60A5FA]'
          : '';

  const showImg = Boolean(user?.avatarUrl && !imgFailed);
  const bg = user?.avatarTone ?? '#1D4ED8';
  const initials = user?.avatarInitials ?? 'TP';

  const inner = showImg ? (
    <img
      src={user!.avatarUrl}
      alt={user!.displayName}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className="w-full h-full rounded-full object-cover bg-[#141B29]"
    />
  ) : (
    <div
      className="w-full h-full rounded-full flex items-center justify-center font-display font-semibold text-white tracking-tight select-none"
      style={{
        background: `linear-gradient(135deg, ${bg} 0%, #0E1729 125%)`,
      }}
    >
      {initials}
    </div>
  );

  const statusDot = showStatus ? (
    <span
      aria-label={isOnline ? 'Online' : 'Offline'}
      className={`absolute bottom-0 right-0 rounded-full border-[#080B12] ${DOT_CLASSES[size]} ${
        isOnline ? 'bg-emerald-400' : 'bg-[#566275]'
      }`}
    />
  ) : null;

  if (ring === 'none') {
    return (
      <div className={`relative ${SIZE_CLASSES[size]} shrink-0 ${className}`}>
        <div className="w-full h-full rounded-full overflow-hidden">{inner}</div>
        {statusDot}
      </div>
    );
  }

  return (
    <div className={`relative ${SIZE_CLASSES[size]} ${ringClass} rounded-full shrink-0 ${className}`}>
      <div className="w-full h-full rounded-full p-[2px] bg-[#080B12]">{inner}</div>
      {statusDot}
    </div>
  );
}
