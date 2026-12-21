import { Cloud, CloudLightning, CloudRain, FolderOpen, Save, Sun, Trash2, Volume2, X } from 'lucide-react';
import { GameSettings, QualityPreset, SaveSlotSummary, WeatherMode } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  saveSlots: SaveSlotSummary[];
  inGame: boolean;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onSaveSlot: (slotId: string) => void;
  onLoadSlot: (slotId: string) => void;
  onDeleteSlot: (slotId: string) => void;
  onClose: () => void;
}

const WEATHER_OPTIONS: Array<{ id: WeatherMode; label: string; icon: React.ReactNode }> = [
  { id: 'clear', label: 'Clear', icon: <Sun className="w-3.5 h-3.5" /> },
  { id: 'overcast', label: 'Overcast', icon: <Cloud className="w-3.5 h-3.5" /> },
  { id: 'rain', label: 'Rain', icon: <CloudRain className="w-3.5 h-3.5" /> },
  { id: 'storm', label: 'Storm', icon: <CloudLightning className="w-3.5 h-3.5" /> },
];

const QUALITY_OPTIONS: QualityPreset[] = ['low', 'medium', 'high', 'ultra'];

export function SettingsModal({
  settings,
  saveSlots,
  inGame,
  onUpdateSettings,
  onSaveSlot,
  onLoadSlot,
  onDeleteSlot,
  onClose,
}: SettingsModalProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 pointer-events-auto"
      style={{ backgroundColor: 'rgba(5, 10, 18, 0.58)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Game Settings and Saves"
      onClick={onClose}
    >
      <div
        className="mt-panel-elevated rounded-2xl w-[min(700px,95vw)] max-h-[86vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-500/20">
          <h2 className="text-lg font-bold text-white" style={{ fontFamily: 'var(--font-display)' }}>
            Settings & Save Slots
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-700/60"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto mt-scroll p-5 space-y-5">
          {/* Graphics & Atmosphere */}
          <div className="rounded-xl bg-slate-900/65 border border-slate-700/50 p-4 space-y-3.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">Graphics & Environment</h3>

            <div className="flex items-center justify-between gap-3 flex-wrap">
              <span className="text-xs text-slate-300">Render Quality</span>
              <div className="flex items-center gap-1.5">
                {QUALITY_OPTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => onUpdateSettings({ quality: q })}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition-colors ${
                      settings.quality === q ? 'bg-sky-500 text-white' : 'bg-slate-800/80 text-slate-300 hover:text-white'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-slate-300">Time of Day</span>
                <span className="tabular-nums font-semibold text-white">
                  {String(Math.floor(settings.timeOfDay)).padStart(2, '0')}:
                  {String(Math.floor((settings.timeOfDay % 1) * 60)).padStart(2, '0')}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={23.9}
                step={0.1}
                value={settings.timeOfDay}
                onChange={(e) => onUpdateSettings({ timeOfDay: Number(e.target.value), autoDayNight: false })}
                className="mt-range w-full"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {WEATHER_OPTIONS.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => onUpdateSettings({ weather: w.id, autoWeather: false })}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    settings.weather === w.id ? 'bg-sky-500 text-white' : 'bg-slate-800/80 text-slate-300 hover:text-white'
                  }`}
                >
                  {w.icon}
                  {w.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-200">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.autoDayNight}
                  onChange={(e) => onUpdateSettings({ autoDayNight: e.target.checked })}
                  className="accent-sky-400"
                />
                Auto Day/Night Cycle
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.autoWeather}
                  onChange={(e) => onUpdateSettings({ autoWeather: e.target.checked })}
                  className="accent-sky-400"
                />
                Dynamic Weather
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.showGrid}
                  onChange={(e) => onUpdateSettings({ showGrid: e.target.checked })}
                  className="accent-sky-400"
                />
                Show Build Grid
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.autoSave}
                  onChange={(e) => onUpdateSettings({ autoSave: e.target.checked })}
                  className="accent-sky-400"
                />
                Autosave (30s)
              </label>
            </div>
          </div>

          {/* Audio */}
          <div className="rounded-xl bg-slate-900/65 border border-slate-700/50 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5 text-sky-300" />
                Procedural Audio
              </h3>
              <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.soundEnabled}
                  onChange={(e) => onUpdateSettings({ soundEnabled: e.target.checked })}
                  className="accent-sky-400"
                />
                Enabled
              </label>
            </div>
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-slate-300">Effects Volume</span>
                <span className="tabular-nums font-semibold text-white">{Math.round(settings.sfxVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.sfxVolume}
                onChange={(e) => onUpdateSettings({ sfxVolume: Number(e.target.value) })}
                className="mt-range w-full"
              />
            </div>
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-slate-300">Wind & Rain Ambience</span>
                <span className="tabular-nums font-semibold text-white">{Math.round(settings.ambientVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.ambientVolume}
                onChange={(e) => onUpdateSettings({ ambientVolume: Number(e.target.value) })}
                className="mt-range w-full"
              />
            </div>
          </div>

          {/* 3-Slot Local Saves */}
          <div className="rounded-xl bg-slate-900/65 border border-slate-700/50 p-4 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">City Save Slots (Local Storage)</h3>
            <div className="space-y-2">
              {saveSlots.map((slot) => (
                <div
                  key={slot.slotId}
                  className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-950/60 border border-slate-700/40"
                >
                  <div>
                    <div className="text-sm font-semibold text-white">
                      {slot.slotId.replace('slot_', 'Slot ')} · {slot.exists ? slot.cityName : 'Empty'}
                    </div>
                    {slot.exists ? (
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        {slot.mode} · Day {slot.day} · {slot.population.toLocaleString()} pop · ${slot.money.toLocaleString()}
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-500">Available slot</div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {inGame && (
                      <button
                        type="button"
                        onClick={() => onSaveSlot(slot.slotId)}
                        className="mt-btn-primary px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1"
                      >
                        <Save className="w-3 h-3" /> Save
                      </button>
                    )}
                    {slot.exists && (
                      <>
                        <button
                          type="button"
                          onClick={() => onLoadSlot(slot.slotId)}
                          className="mt-btn-ghost px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1"
                        >
                          <FolderOpen className="w-3 h-3" /> Load
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${slot.slotId}`}
                          onClick={() => onDeleteSlot(slot.slotId)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/15"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
