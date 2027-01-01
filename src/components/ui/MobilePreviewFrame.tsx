import { useEffect, useState, type ReactNode } from 'react';
import { Maximize2, Smartphone } from 'lucide-react';
import { PAGE_SCROLLER_ID } from '@/hooks/pageScroller';

const PRESETS = [
  { id: 'android', label: 'Android 412×915', width: 412, height: 915 },
  { id: 'compact', label: 'Compact 390×844', width: 390, height: 844 },
  { id: 'large', label: 'Large 430×932', width: 430, height: 932 },
] as const;

const STORAGE_KEY = 'joule_desktop_phone_frame';

interface MobilePreviewFrameProps {
  children: ReactNode;
}

/**
 * Desktop-only phone viewport preview wrapper.
 * Zero effect on mobile devices (<768px). Uses CSS `transform: translateZ(0)`
 * so fixed bottom navs and bottom sheets stay cleanly contained inside the phone frame.
 */
export function MobilePreviewFrame({ children }: MobilePreviewFrameProps) {
  const [isDesktop, setIsDesktop] = useState(false);
  const [enabled, setEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    if (params.get('phone') === '1') return true;
    const saved = window.localStorage.getItem(STORAGE_KEY);
    // Default to Phone View on desktop so it feels like a phone immediately
    return saved === null ? true : saved === '1';
  });
  const [presetId, setPresetId] = useState<(typeof PRESETS)[number]['id']>('android');

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const toggle = () => {
    setEnabled((prev) => {
      const next = !prev;
      window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
      return next;
    });
  };

  if (!isDesktop) {
    return <>{children}</>;
  }

  const preset = PRESETS.find((p) => p.id === presetId) ?? PRESETS[0];

  if (!enabled) {
    return (
      <>
        <button
          type="button"
          onClick={toggle}
          title="Switch to Phone Resolution Preview"
          className="fixed top-3 right-4 z-50 flex items-center gap-1.5 rounded-full border border-white/15 bg-[#12151A]/90 px-3 py-1.5 text-xs font-medium text-zinc-200 shadow-lg backdrop-blur-md transition hover:border-emerald-500/50 hover:text-white"
        >
          <Smartphone className="h-3.5 w-3.5 text-[#5B8DEF]" />
          <span>Phone View</span>
        </button>
        {children}
      </>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#050608] px-4 py-5">
      {/* Subtle desktop preview toolbar */}
      <div className="mb-3 flex items-center gap-2 rounded-full border border-white/10 bg-[#0D1014] px-2.5 py-1.5 text-xs shadow-lg">
        <Smartphone className="ml-1 h-3.5 w-3.5 text-[#5B8DEF]" />
        <div className="flex items-center gap-1">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPresetId(p.id)}
              className={`rounded-full px-2.5 py-1 text-[0.76rem] font-medium transition ${
                presetId === p.id
                  ? 'bg-[#5B8DEF]/20 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="h-3.5 w-px bg-white/10" />
        <button
          type="button"
          onClick={toggle}
          className="flex items-center gap-1 rounded-full px-2 py-1 text-[0.76rem] text-zinc-400 transition hover:text-white"
        >
          <Maximize2 className="h-3 w-3" />
          <span>Full</span>
        </button>
      </div>

      {/* Contained Phone Viewport Frame */}
      <div
        id="joule-portal-root"
        style={{
          width: preset.width,
          height: `min(${preset.height}px, calc(100dvh - 84px))`,
          transform: 'translateZ(0)',
        }}
        className="relative overflow-hidden rounded-[40px] border-[6px] border-zinc-800 bg-[#161A25] shadow-[0_24px_80px_rgba(0,0,0,0.85)] ring-1 ring-white/10"
      >
        <div
          id={PAGE_SCROLLER_ID}
          className="h-full w-full overflow-y-auto overflow-x-hidden no-scrollbar [--page-height:100%]"
        >
          {children}
        </div>
      </div>
    </div>
  );
}
