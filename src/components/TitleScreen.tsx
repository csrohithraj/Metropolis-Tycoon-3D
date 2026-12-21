import { useState } from 'react';
import { Play, Compass, Sparkles, FolderOpen, Settings2, ArrowRight, X } from 'lucide-react';
import { SCENARIOS } from '../game/stages';
import { SaveSlotSummary, ScenarioDefinition } from '../game/types';

interface TitleScreenProps {
  recentSave: SaveSlotSummary | null;
  onStartNewCareer: (cityName: string) => void;
  onContinue: (slotId: string) => void;
  onStartSandbox: (cityName: string, unlimitedMoney: boolean) => void;
  onStartScenario: (scenario: ScenarioDefinition) => void;
  onOpenSettings: () => void;
}

export function TitleScreen({
  recentSave,
  onStartNewCareer,
  onContinue,
  onStartSandbox,
  onStartScenario,
  onOpenSettings,
}: TitleScreenProps) {
  const [cityName, setCityName] = useState('New Harbor');
  const [panel, setPanel] = useState<'none' | 'sandbox' | 'scenarios'>('none');
  const [unlimited, setUnlimited] = useState(true);

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-7 sm:p-11">
      {/* Subtle left-side radial vignette strictly for crisp typography contrast over the live 3D bay */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(105deg, rgba(8,15,25,0.82) 0%, rgba(8,15,25,0.42) 38%, rgba(8,15,25,0.08) 70%, rgba(8,15,25,0.22) 100%)',
        }}
      />

      {/* Top row: Brand Lockup */}
      <div className="relative z-10 max-w-lg mt-4 sm:mt-8 pointer-events-auto">
        <div className="flex items-center gap-3.5 mb-3">
          <svg
            viewBox="0 0 64 64"
            className="w-12 h-12 shrink-0"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="mtSpire" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#9ad0ff" />
                <stop offset="100%" stopColor="#2f7ae5" />
              </linearGradient>
            </defs>
            <rect x="4" y="4" width="56" height="56" rx="14" fill="rgba(12,24,38,0.88)" stroke="rgba(154,208,255,0.35)" strokeWidth="1.5" />
            <path d="M14 48V34h7v14M23 48V24h8v24M33 48V15l4-5 4 5v33M43 48V29h7v19" fill="url(#mtSpire)" />
            <path d="M10 48h44" stroke="#9ad0ff" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="37" cy="9" r="1.8" fill="#ffd98a" />
          </svg>
          <div>
            <h1
              className="text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[0.98]"
              style={{ fontFamily: 'var(--font-display)', textShadow: '0 4px 24px rgba(0,0,0,0.55)' }}
            >
              METROPOLIS
            </h1>
            <div
              className="text-sm sm:text-base font-semibold tracking-[0.28em] text-sky-300 mt-0.5"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              TYCOON 3D
            </div>
          </div>
        </div>

        {/* City name input + Primary CTA cluster */}
        {panel === 'none' && (
          <div className="mt-7 space-y-3.5 max-w-sm">
            <div>
              <label htmlFor="city-name-input" className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-300/90 mb-1.5">
                City Charter Name
              </label>
              <input
                id="city-name-input"
                type="text"
                value={cityName}
                maxLength={28}
                onChange={(e) => setCityName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg text-sm font-medium text-white outline-none focus:ring-2 focus:ring-sky-400/70"
                style={{
                  background: 'rgba(10,19,31,0.82)',
                  border: '1px solid rgba(162,198,232,0.28)',
                }}
              />
            </div>

            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onStartNewCareer(cityName.trim() || 'New Harbor');
                }}
                className="mt-btn-primary w-full flex items-center justify-between px-5 py-3.5 rounded-lg text-sm font-semibold tracking-wide"
              >
                <span className="flex items-center gap-2.5">
                  <Play className="w-4 h-4 fill-current" />
                  Start Career City
                </span>
                <ArrowRight className="w-4 h-4 opacity-85" />
              </button>

              {recentSave && (
                <button
                  type="button"
                  onClick={() => onContinue(recentSave.slotId)}
                  className="mt-btn-ghost w-full flex items-center justify-between px-4 py-3 rounded-lg text-left"
                >
                  <span className="flex items-center gap-2.5">
                    <FolderOpen className="w-4 h-4 text-sky-300 shrink-0" />
                    <span>
                      <span className="block text-sm font-semibold text-white leading-tight">
                        Continue · {recentSave.cityName}
                      </span>
                      <span className="block text-[11px] text-slate-300/80 tabular-nums mt-0.5">
                        Day {recentSave.day} · {recentSave.population.toLocaleString()} pop · ${recentSave.money.toLocaleString()}
                      </span>
                    </span>
                  </span>
                  <ArrowRight className="w-4 h-4 opacity-70" />
                </button>
              )}

              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPanel('sandbox')}
                  className="mt-btn-ghost flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-xs font-semibold"
                >
                  <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
                  Sandbox
                </button>
                <button
                  type="button"
                  onClick={() => setPanel('scenarios')}
                  className="mt-btn-ghost flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-xs font-semibold"
                >
                  <Compass className="w-3.5 h-3.5 text-amber-300" />
                  Scenarios
                </button>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="mt-btn-ghost flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-xs font-semibold"
                >
                  <Settings2 className="w-3.5 h-3.5 text-sky-300" />
                  Settings
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Sandbox setup card */}
        {panel === 'sandbox' && (
          <div className="mt-6 mt-panel-elevated rounded-xl p-5 max-w-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white" style={{ fontFamily: 'var(--font-display)' }}>
                Sandbox Mode
              </h2>
              <button
                type="button"
                aria-label="Close sandbox options"
                onClick={() => setPanel('none')}
                className="p-1 text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Every building tier, skyscraper, transit hub, and all 4 expansion sectors are unlocked from day one.
            </p>
            <label className="flex items-center justify-between gap-3 py-2 px-3 rounded-lg bg-slate-900/60 border border-slate-700/60 cursor-pointer">
              <span className="text-sm text-slate-100">Unlimited Treasury</span>
              <input
                type="checkbox"
                checked={unlimited}
                onChange={(e) => setUnlimited(e.target.checked)}
                className="w-4 h-4 accent-sky-500"
              />
            </label>
            <button
              type="button"
              onClick={() => onStartSandbox(cityName.trim() || 'Sandbox Bay', unlimited)}
              className="mt-btn-primary w-full py-3 rounded-lg text-sm font-semibold"
            >
              Launch Sandbox City
            </button>
          </div>
        )}

        {/* Scenarios selector */}
        {panel === 'scenarios' && (
          <div className="mt-6 mt-panel-elevated rounded-xl p-5 max-w-md space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white" style={{ fontFamily: 'var(--font-display)' }}>
                Challenge Scenarios
              </h2>
              <button
                type="button"
                aria-label="Close scenarios list"
                onClick={() => setPanel('none')}
                className="p-1 text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2">
              {SCENARIOS.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => onStartScenario(sc)}
                  className="w-full text-left p-3 rounded-lg mt-btn-ghost flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-white">{sc.name}</span>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                      {sc.difficulty}
                    </span>
                  </div>
                  <span className="text-xs text-slate-300/90">{sc.subtitle}</span>
                  <span className="text-[11px] text-sky-300 font-medium mt-0.5">Goal: {sc.goalLabel}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom flat control hint line */}
      <div className="relative z-10 flex items-center justify-center sm:justify-start">
        <span
          className="text-xs tracking-wide text-slate-100/90 px-3 py-1.5 rounded-lg"
          style={{
            background: 'rgba(8, 15, 25, 0.56)',
            textShadow: '0 1px 6px rgba(0,0,0,0.65)',
          }}
        >
          Enter Start · WASD Pan · Drag Orbit · Scroll Zoom · R Rotate · Esc Pause
        </span>
      </div>
    </div>
  );
}
