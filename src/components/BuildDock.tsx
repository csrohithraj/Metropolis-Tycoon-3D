import {
  ArrowUpCircle,
  ChevronDown,
  ChevronUp,
  Hammer,
  Lock,
  MapPin,
  MousePointerClick,
  RotateCw,
} from 'lucide-react';
import { BUILDING_CATALOG, CATEGORY_META } from '../game/catalog';
import { BuildingCategory, CityState, ToolId } from '../game/types';

interface BuildDockProps {
  city: CityState;
  activeCategory: BuildingCategory;
  onChangeCategory: (cat: BuildingCategory) => void;
  activeTool: ToolId;
  onSelectTool: (tool: ToolId) => void;
  rotation: 0 | 1 | 2 | 3;
  onRotate: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  hoverInfo: { gx: number; gz: number; valid: boolean; cost?: number; dragCount?: number; locked?: boolean } | null;
}

export function BuildDock({
  city,
  activeCategory,
  onChangeCategory,
  activeTool,
  onSelectTool,
  rotation,
  onRotate,
  collapsed,
  onToggleCollapse,
  hoverInfo,
}: BuildDockProps) {
  const items = Object.values(BUILDING_CATALOG).filter((b) => b.category === activeCategory);

  return (
    <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-20 w-[min(1160px,96vw)] pointer-events-none flex flex-col items-center">
      {/* Live placement tooltip just above dock */}
      {hoverInfo && activeTool !== 'inspect' && (
        <div className="mb-1.5 px-3 py-1 rounded-full mt-chip text-[11px] font-semibold tabular-nums flex items-center gap-2 pointer-events-none">
          <span className="text-slate-400">
            ({hoverInfo.gx},{hoverInfo.gz})
          </span>
          {hoverInfo.locked ? (
            <span className="text-rose-300">Locked Sector — Expand in Manage → Land</span>
          ) : typeof hoverInfo.cost === 'number' ? (
            <span className={hoverInfo.valid ? 'text-emerald-300' : 'text-rose-300'}>
              {hoverInfo.dragCount && hoverInfo.dragCount > 1 ? `${hoverInfo.dragCount} tiles · ` : ''}
              ${hoverInfo.cost.toLocaleString()}
            </span>
          ) : (
            <span className="text-sky-200">{activeTool === 'bulldoze' ? 'Click to demolish (+55% refund)' : activeTool}</span>
          )}
        </div>
      )}

      {/* Collapse / Zen Mode Toggle */}
      <button
        type="button"
        onClick={onToggleCollapse}
        className="pointer-events-auto mb-1 flex items-center gap-1 px-3 py-1 rounded-t-lg text-[10px] font-semibold uppercase tracking-wider text-slate-300 hover:text-white mt-panel border-b-0"
        style={{ borderBottom: 'none' }}
        aria-label={collapsed ? 'Expand build toolbar' : 'Collapse build toolbar'}
      >
        {collapsed ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        {collapsed ? 'Build Bar [H]' : 'Hide Bar [H]'}
      </button>

      {!collapsed && (
        <div className="mt-panel rounded-2xl w-full p-2 pointer-events-auto space-y-1.5">
          {/* Top row: Category tabs + core editing tools */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto mt-scroll pb-0.5" role="tablist" aria-label="Construction categories">
              {CATEGORY_META.map((cat) => {
                const isActive = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => onChangeCategory(cat.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors flex items-center gap-1.5 shrink-0 ${
                      isActive ? 'bg-slate-700/90 text-white' : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                    {cat.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1 pl-2 border-l border-slate-500/25 shrink-0">
              <ToolButton
                active={activeTool === 'inspect'}
                label="Inspect"
                onClick={() => onSelectTool('inspect')}
                icon={<MousePointerClick className="w-3.5 h-3.5" />}
              />
              <ToolButton
                active={activeTool === 'upgrade_road'}
                label="Up Rd"
                onClick={() => onSelectTool('upgrade_road')}
                icon={<ArrowUpCircle className="w-3.5 h-3.5 text-sky-300" />}
              />
              <ToolButton
                active={activeTool === 'district'}
                label="District"
                onClick={() => onSelectTool('district')}
                icon={<MapPin className="w-3.5 h-3.5 text-violet-300" />}
              />
              <ToolButton
                active={activeTool === 'bulldoze'}
                label="Demolish"
                onClick={() => onSelectTool('bulldoze')}
                icon={<Hammer className="w-3.5 h-3.5 text-rose-300" />}
              />
              <button
                type="button"
                onClick={onRotate}
                title={`Rotate building (${rotation * 90}°)`}
                aria-label="Rotate building"
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold text-slate-300 hover:bg-slate-700/70 hover:text-white"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span className="tabular-nums hidden sm:inline">{rotation * 90}°</span>
              </button>
            </div>
          </div>

          {/* Bottom row: Building / Road cards in selected category */}
          <div className="flex items-stretch gap-1.5 overflow-x-auto mt-scroll pb-0.5">
            {items.map((def) => {
              const unlocked = city.mode === 'sandbox' || city.unlockedStages.includes(def.unlockStage);
              const canAfford = city.unlimitedMoney || city.money >= def.cost;
              const selected = activeTool === def.id;

              return (
                <button
                  key={def.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => onSelectTool(def.id)}
                  title={`${def.name}: ${def.description}`}
                  className={`relative shrink-0 w-[108px] text-left rounded-xl px-2.5 py-2 border transition-all ${
                    selected
                      ? 'bg-sky-600/35 border-sky-400 text-white'
                      : unlocked
                        ? 'bg-slate-900/75 border-slate-600/30 hover:border-slate-400/50 text-slate-100'
                        : 'bg-slate-950/60 border-slate-800/60 text-slate-500 opacity-65'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: def.accentHex }} />
                    {!unlocked && (
                      <span className="flex items-center gap-0.5 text-[9px] font-semibold uppercase text-amber-300">
                        <Lock className="w-2.5 h-2.5" />S{def.unlockStage}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-semibold leading-tight truncate">{def.shortName}</div>
                  <div
                    className={`text-[10px] tabular-nums font-semibold mt-0.5 ${
                      !unlocked ? 'text-slate-500' : canAfford ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    ${def.cost.toLocaleString()}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function ToolButton({
  active,
  label,
  icon,
  onClick,
}: {
  active: boolean;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
        active ? 'bg-sky-500/30 text-white border border-sky-400/50' : 'text-slate-300 hover:bg-slate-700/70 hover:text-white border border-transparent'
      }`}
    >
      {icon}
      <span className="hidden md:inline">{label}</span>
    </button>
  );
}
