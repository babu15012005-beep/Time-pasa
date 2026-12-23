export function AppSplashLoader() {
  return (
    <div
      className="min-h-[100dvh] bg-[#080B12] flex flex-col items-center justify-center gap-5 px-6"
      role="status"
      aria-label="Loading TIME PASS"
    >
      <div className="flex flex-col items-center gap-3">
        <span className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#3987FF] to-[#1D4ED8] flex items-center justify-center font-display font-bold text-xl text-white shadow-[0_12px_40px_rgba(57,135,255,0.28)]">
          TP
        </span>
        <span className="font-display font-bold text-lg tracking-tight text-white">
          TIME PASS
        </span>
      </div>
      <div className="w-36 h-[3px] rounded-full bg-white/[0.08] overflow-hidden">
        <div className="w-16 h-full rounded-full bg-gradient-to-r from-[#3987FF] to-[#60A5FA] animate-splash-bar" />
      </div>
    </div>
  );
}

export function FeedSkeleton({ count = 2 }: { count?: number }) {
  return (
    <div className="divide-y divide-white/[0.06]" aria-busy="true" aria-label="Loading posts">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="py-4 md:py-5 space-y-3">
          <div className="flex items-center justify-between px-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full skeleton" />
              <div className="space-y-1.5">
                <div className="h-3 w-28 rounded-md skeleton" />
                <div className="h-2.5 w-20 rounded-md skeleton" />
              </div>
            </div>
            <div className="w-8 h-8 rounded-full skeleton" />
          </div>
          <div className="w-full md:mx-4 md:w-[calc(100%-2rem)] aspect-[4/3] md:rounded-2xl skeleton" />
          <div className="px-4 flex items-center gap-3 pt-1">
            <div className="w-7 h-7 rounded-full skeleton" />
            <div className="w-7 h-7 rounded-full skeleton" />
            <div className="w-7 h-7 rounded-full skeleton" />
          </div>
          <div className="px-4 space-y-2">
            <div className="h-3 w-20 rounded-md skeleton" />
            <div className="h-3 w-3/4 rounded-md skeleton" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div className="w-full max-w-3xl mx-auto px-4 md:px-6 pt-6 md:pt-10 pb-24 space-y-6" aria-busy="true" aria-label="Loading profile">
      <div className="flex items-center gap-3">
        <div className="h-6 w-36 rounded-lg skeleton" />
      </div>
      <div className="flex items-center gap-6">
        <div className="w-20 h-20 md:w-24 md:h-24 rounded-full skeleton shrink-0" />
        <div className="flex-1 grid grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-2">
              <div className="h-5 w-12 rounded-md skeleton mx-auto md:mx-0" />
              <div className="h-3 w-16 rounded-md skeleton mx-auto md:mx-0" />
            </div>
          ))}
        </div>
      </div>
      <div className="space-y-2">
        <div className="h-4 w-32 rounded-md skeleton" />
        <div className="h-3 w-64 rounded-md skeleton" />
      </div>
      <div className="flex gap-2.5">
        <div className="flex-1 h-11 rounded-xl skeleton" />
        <div className="flex-1 h-11 rounded-xl skeleton" />
      </div>
      <div className="grid grid-cols-3 gap-1.5 pt-2">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="aspect-square rounded-lg skeleton" />
        ))}
      </div>
    </div>
  );
}

export function ExploreGridSkeleton() {
  return (
    <div className="grid grid-cols-3 gap-1 sm:gap-1.5 -mx-4 md:mx-0" aria-busy="true" aria-label="Loading explore posts">
      {Array.from({ length: 9 }).map((_, idx) => (
        <div
          key={idx}
          className={`skeleton ${idx === 0 ? 'col-span-2 row-span-2 aspect-square' : 'aspect-square'}`}
        />
      ))}
    </div>
  );
}
