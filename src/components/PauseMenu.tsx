import { Home, Play, Save, Settings2 } from 'lucide-react';

interface PauseMenuProps {
  cityName: string;
  day: number;
  population: number;
  onResume: () => void;
  onSave: () => void;
  onOpenSettings: () => void;
  onReturnToTitle: () => void;
}

export function PauseMenu({
  cityName,
  day,
  population,
  onResume,
  onSave,
  onOpenSettings,
  onReturnToTitle,
}: PauseMenuProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 pointer-events-auto"
      style={{ backgroundColor: 'rgba(6, 12, 22, 0.6)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Game Paused"
      onClick={onResume}
    >
      <div
        className="mt-panel-elevated rounded-2xl w-[min(360px,92vw)] p-6 space-y-4 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[0.22em] text-sky-300">Paused</div>
          <h2 className="text-2xl font-bold text-white mt-1" style={{ fontFamily: 'var(--font-display)' }}>
            {cityName}
          </h2>
          <p className="text-xs text-slate-400 tabular-nums mt-0.5">
            Day {day} · {population.toLocaleString()} Residents
          </p>
        </div>

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={onResume}
            className="mt-btn-primary w-full py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> Resume City
          </button>
          <button
            type="button"
            onClick={onSave}
            className="mt-btn-ghost w-full py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2"
          >
            <Save className="w-4 h-4 text-emerald-300" /> Save Progress
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="mt-btn-ghost w-full py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2"
          >
            <Settings2 className="w-4 h-4 text-sky-300" /> Settings & Slots
          </button>
          <button
            type="button"
            onClick={onReturnToTitle}
            className="mt-btn-ghost w-full py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 text-slate-300"
          >
            <Home className="w-4 h-4" /> Return to Title
          </button>
        </div>
      </div>
    </div>
  );
}
