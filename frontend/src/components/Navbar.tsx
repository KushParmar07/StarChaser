import type { ViewId } from '../types';

interface NavbarProps {
  activeView: ViewId;
  setupCompleted: boolean;
  onNavigate: (view: ViewId) => void;
}

export function Navbar({ activeView, setupCompleted, onNavigate }: NavbarProps) {
  const tabClass = (view: ViewId, disabled = false) => {
    if (view === activeView) {
      return 'px-2 sm:px-2.5 py-1 transition-colors border-b border-brass text-silver cursor-pointer';
    }
    if (disabled) {
      return 'px-2 sm:px-2.5 py-1 transition-colors border-b border-transparent text-slateviolet/35 cursor-not-allowed';
    }
    return 'px-2 sm:px-2.5 py-1 transition-colors border-b border-transparent text-slateviolet hover:text-silver cursor-pointer';
  };

  return (
    <nav className="sticky top-0 z-[1000] h-11 w-full bg-obsidian/95 backdrop-blur-md hairline-b px-4 sm:px-6 flex items-center justify-between shrink-0">
      <button
        type="button"
        onClick={() => onNavigate('landing')}
        className="flex items-center gap-2.5 cursor-pointer bg-transparent border-0 p-0"
      >
        <span className="h-1.5 w-1.5 bg-brass inline-block" />
        <span className="font-mono text-[11px] tracking-[0.18em] uppercase text-silver/90">
          StarChaser
        </span>
      </button>

      <div className="flex items-center gap-1 sm:gap-2 font-mono text-[11px]">
        <button
          type="button"
          onClick={() => onNavigate('landing')}
          className={tabClass('landing')}
        >
          01 Landing
        </button>
        <span className="text-slateviolet/30">·</span>
        <button
          type="button"
          onClick={() => onNavigate('setup')}
          className={tabClass('setup')}
        >
          02 Setup
        </button>
        <span className="text-slateviolet/30">·</span>
        <button
          type="button"
          onClick={() => onNavigate('results')}
          disabled={!setupCompleted}
          title={!setupCompleted ? 'Complete Setup first' : undefined}
          className={tabClass('results', !setupCompleted)}
        >
          03 Results
        </button>
      </div>
    </nav>
  );
}
