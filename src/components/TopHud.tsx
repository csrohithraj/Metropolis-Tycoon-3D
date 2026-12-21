import {
  BarChart3,
  Camera,
  CloudRain,
  CloudSun,
  Layers,
  Languages,
  Pause,
  Play,
  Save,
  Sun,
  Moon,
  Volume2,
  VolumeX,
  FastForward,
  Menu,
} from 'lucide-react';
import { getStageDefinition } from '../game/stages';
import { CameraPreset, CityState, OverlayMode } from '../game/types';
import { useState } from 'react';

interface TopHudProps {
  city: CityState;
  overlay: OverlayMode;
  onChangeOverlay: (mode: OverlayMode) => void;
  onSelectCameraPreset: (preset: CameraPreset) => void;
  onSetSpeed: (speed: 0 | 1 | 2 | 4) => void;
  onToggleMute: () => void;
  onOpenDashboard: () => void;
  onOpenTranslator: () => void;
  onSaveNow: () => void;
  onOpenPause: () => void;
}

const OVERLAY_OPTIONS: Array<{ id: OverlayMode; label: string }> = [
  { id: 'none', label: 'Standard View' },
  { id: 'traffic', label: 'Traffic Flow' },
  { id: 'land_value', label: 'Land Value' },
  { id: 'happiness', label: 'Happiness' },
  { id: 'power', label: 'Power Grid' },
  { id: 'water', label: 'Water Supply' },
  { id: 'pollution', label: 'Pollution' },
  { id: 'healthcare', label: 'Healthcare' },
  { id: 'education', label: 'Education' },
  { id: 'safety', label: 'Public Safety' },
];

const CAMERA_OPTIONS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'overview', label: 'Aerial Overview' },
  { id: 'downtown', label: 'Downtown Close-up' },
  { id: 'waterfront', label: 'Waterfront Bay' },
  { id: 'street', label: 'Street Level' },
  { id: 'cinematic', label: 'Cinematic Orbit' },
];

function formatClock(hour: number): string {
  const h = Math.floor(((hour % 24) + 24) % 24);
  const m = Math.floor((((hour % 1) + 1) % 1) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function TopHud({
  city,
  overlay,
  onChangeOverlay,
  onSelectCameraPreset,
  onSetSpeed,
  onToggleMute,
  onOpenDashboard,
  onOpenTranslator,
  onSaveNow,
  onOpenPause,
}: TopHudProps) {
  const [openMenu, setOpenMenu] = useState<'none' | 'overlay' | 'camera'>('none');
  const stage = getStageDefinition(city.currentStage);
  const isNight = city.settings.timeOfDay < 6 || city.settings.timeOfDay >= 19.5;
  const netPos = city.economy.netIncome >= 0;

  return (
    <div className="fixed top-0 left-0 right-0 z-20 pointer-events-none px-3 pt-3 sm:px-4 flex flex-wrap items-start justify-between gap-2">
      {/* Left: Primary City Stats Bar */}
      <div className="mt-panel rounded-xl px-3.5 py-2 flex items-center gap-3 sm:gap-4 pointer-events-auto">
        <div className="pr-3 border-r border-slate-400/20">
          <div
            className="text-sm font-bold text-white leading-tight truncate max-w-[140px]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {city.cityName}
          </div>
          <div className="text-[10px] uppercase tracking-wider text-sky-300/90 font-semibold leading-tight mt-0.5">
            {city.mode === 'sandbox' ? 'Sandbox' : `Stage ${stage.stage} · ${stage.name}`}
          </div>
        </div>

        <StatReadout label="Pop" value={city.population.toLocaleString()} accent="text-emerald-300" testId="hud-population" />
        <StatReadout
          label="Treasury"
          value={city.unlimitedMoney ? '∞' : `$${city.money.toLocaleString()}`}
          sub={
            city.unlimitedMoney
              ? undefined
              : `${netPos ? '+' : '-'}$${Math.abs(city.economy.netIncome).toLocaleString()}/d`
          }
          subTone={netPos ? 'text-emerald-300' : 'text-rose-300'}
          accent="text-white"
          testId="hud-money"
        />
        <StatReadout
          label="Happy"
          value={`${city.services.avgHappiness}%`}
          accent={city.services.avgHappiness >= 65 ? 'text-emerald-300' : city.services.avgHappiness >= 45 ? 'text-amber-300' : 'text-rose-300'}
          testId="hud-happiness"
        />

        {/* Compact R/C/O/I Demand Bars */}
        <div className="hidden md:flex items-end gap-1.5 pl-3 border-l border-slate-400/20 h-8" title="Zone Demand: Residential / Commercial / Office / Industrial">
          <DemandBar label="R" value={city.demand.residential} color="#58c98a" />
          <DemandBar label="C" value={city.demand.commercial} color="#5aa7f5" />
          <DemandBar label="O" value={city.demand.office} color="#a0b8ff" />
          <DemandBar label="I" value={city.demand.industrial} color="#e5a852" />
        </div>
      </div>

      {/* Right: Time, Speed & Utility Controls */}
      <div className="flex items-center gap-2 pointer-events-auto flex-wrap">
        {/* Day/Clock + Speed */}
        <div className="mt-panel rounded-xl px-2.5 py-1.5 flex items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs text-slate-200 pr-2 border-r border-slate-400/20">
            {city.settings.weather === 'rain' || city.settings.weather === 'storm' ? (
              <CloudRain className="w-3.5 h-3.5 text-sky-300" />
            ) : city.settings.weather === 'overcast' ? (
              <CloudSun className="w-3.5 h-3.5 text-slate-300" />
            ) : isNight ? (
              <Moon className="w-3.5 h-3.5 text-indigo-300" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-amber-300" />
            )}
            <span className="tabular-nums font-semibold">Day {city.day}</span>
            <span className="tabular-nums text-slate-400 hidden sm:inline">{formatClock(city.settings.timeOfDay)}</span>
          </div>

          <div className="flex items-center gap-1" role="group" aria-label="Simulation speed">
            {([0, 1, 2, 4] as const).map((spd) => {
              const active = city.settings.speed === spd;
              return (
                <button
                  key={spd}
                  type="button"
                  aria-label={spd === 0 ? 'Pause simulation' : `Speed ${spd}x`}
                  onClick={() => onSetSpeed(spd)}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold tabular-nums transition-colors ${
                    active ? 'bg-sky-500 text-white' : 'text-slate-300 hover:bg-slate-700/60 hover:text-white'
                  }`}
                >
                  {spd === 0 ? <Pause className="w-3 h-3" /> : spd === 4 ? <FastForward className="w-3 h-3" /> : spd === 1 ? <Play className="w-3 h-3" /> : '2×'}
                </button>
              );
            })}
          </div>
        </div>

        {/* Utility buttons */}
        <div className="mt-panel rounded-xl p-1 flex items-center gap-1 relative">
          <button
            type="button"
            onClick={onOpenDashboard}
            aria-label="Open City Management Dashboard"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-100 hover:bg-sky-500/20 hover:text-sky-200 transition-colors"
          >
            <BarChart3 className="w-3.5 h-3.5 text-sky-300" />
            <span className="hidden lg:inline">Manage</span>
          </button>

          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'overlay' ? 'none' : 'overlay')}
            aria-label="Data Overlays"
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              overlay !== 'none' ? 'bg-sky-500/25 text-sky-200' : 'text-slate-100 hover:bg-slate-700/50'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-emerald-300" />
            <span className="hidden lg:inline">{overlay === 'none' ? 'Layers' : OVERLAY_OPTIONS.find((o) => o.id === overlay)?.label}</span>
          </button>

          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'camera' ? 'none' : 'camera')}
            aria-label="Camera Presets"
            className="p-1.5 rounded-lg text-slate-200 hover:bg-slate-700/50 hover:text-white transition-colors"
            title="Camera Presets"
          >
            <Camera className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenTranslator}
            aria-label="Live Voice Translator"
            className="p-1.5 rounded-lg text-slate-200 hover:bg-slate-700/50 hover:text-sky-300 transition-colors"
            title="Live Voice Translator"
          >
            <Languages className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={city.settings.soundEnabled ? 'Mute Audio' : 'Unmute Audio'}
            className="p-1.5 rounded-lg text-slate-200 hover:bg-slate-700/50 hover:text-white transition-colors"
            title="Mute / Unmute"
          >
            {city.settings.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-rose-300" />}
          </button>

          <button
            type="button"
            onClick={onSaveNow}
            aria-label="Save City"
            className="p-1.5 rounded-lg text-slate-200 hover:bg-slate-700/50 hover:text-emerald-300 transition-colors"
            title="Save City"
          >
            <Save className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenPause}
            aria-label="Pause Menu"
            className="p-1.5 rounded-lg text-slate-200 hover:bg-slate-700/50 hover:text-white transition-colors"
            title="Menu (Esc)"
          >
            <Menu className="w-4 h-4" />
          </button>

          {openMenu === 'overlay' && (
            <div className="absolute right-0 top-full mt-2 w-48 mt-panel-elevated rounded-xl p-1.5 z-30">
              {OVERLAY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onChangeOverlay(opt.id);
                    setOpenMenu('none');
                  }}
                  className={`w-full text-left px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    overlay === opt.id ? 'bg-sky-500 text-white' : 'text-slate-200 hover:bg-slate-700/60'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {openMenu === 'camera' && (
            <div className="absolute right-0 top-full mt-2 w-48 mt-panel-elevated rounded-xl p-1.5 z-30">
              {CAMERA_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onSelectCameraPreset(opt.id);
                    setOpenMenu('none');
                  }}
                  className="w-full text-left px-3 py-1.5 rounded-lg text-xs font-medium text-slate-200 hover:bg-slate-700/60 transition-colors"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatReadout({
  label,
  value,
  sub,
  subTone,
  accent,
  testId,
}: {
  label: string;
  value: string;
  sub?: string;
  subTone?: string;
  accent: string;
  testId: string;
}) {
  return (
    <div className="min-w-[54px]">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 leading-none">
        {label}
      </div>
      <div className="flex items-baseline gap-1.5 mt-0.5">
        <span data-testid={testId} className={`text-base font-bold tabular-nums leading-none ${accent}`}>
          {value}
        </span>
        {sub && <span className={`text-[10px] font-semibold tabular-nums leading-none ${subTone}`}>{sub}</span>}
      </div>
    </div>
  );
}

function DemandBar({ label, value, color }: { label: string; value: number; color: string }) {
  const pct = Math.max(8, Math.min(100, Math.round((value + 100) / 2)));
  return (
    <div className="flex flex-col items-center gap-0.5">
      <div className="w-2.5 h-5 rounded-sm bg-slate-800/90 overflow-hidden flex items-end border border-slate-500/20">
        <div className="w-full transition-all duration-300" style={{ height: `${pct}%`, backgroundColor: color }} />
      </div>
      <span className="text-[9px] font-bold text-slate-400 leading-none">{label}</span>
    </div>
  );
}
