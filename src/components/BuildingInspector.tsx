import { Crosshair, Trash2, X, Zap, Droplets, Route } from 'lucide-react';
import { BUILDING_CATALOG, REFUND_RATE } from '../game/catalog';
import { tileKey } from '../game/grid';
import { computeLevelMultiplier } from '../game/simulation';
import { CityState } from '../game/types';

interface BuildingInspectorProps {
  city: CityState;
  entityId: string;
  onClose: () => void;
  onFocus: (gx: number, gz: number) => void;
  onBulldoze: (gx: number, gz: number) => void;
  onAssignDistrict: (entityId: string, districtId: string) => void;
}

export function BuildingInspector({
  city,
  entityId,
  onClose,
  onFocus,
  onBulldoze,
  onAssignDistrict,
}: BuildingInspectorProps) {
  const ent = city.entities.find((e) => e.id === entityId);
  if (!ent) return null;
  const def = BUILDING_CATALOG[ent.type];
  const m = city.tileMetrics[tileKey(ent.gx, ent.gz)];
  const lvlMul = computeLevelMultiplier(ent.level);
  const refund = Math.round(def.cost * REFUND_RATE);

  return (
    <div className="fixed left-3 bottom-32 sm:left-4 sm:bottom-36 z-20 w-[280px] mt-panel-elevated rounded-2xl p-4 pointer-events-auto space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: def.accentHex }} />
            <h3 className="text-sm font-bold text-white leading-tight" style={{ fontFamily: 'var(--font-display)' }}>
              {def.name}
            </h3>
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
            Level {ent.level} · Tile ({ent.gx}, {ent.gz}) · Built Day {ent.builtDay}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector"
          className="p-1 text-slate-400 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <p className="text-xs text-slate-300 leading-relaxed">{def.description}</p>

      {/* Utility Status Chips */}
      {m && (
        <div className="flex items-center gap-1.5 flex-wrap">
          <StatusBadge icon={<Route className="w-3 h-3" />} ok={m.hasRoad} label="Road" />
          <StatusBadge icon={<Zap className="w-3 h-3" />} ok={m.hasPower} label="Power" />
          <StatusBadge icon={<Droplets className="w-3 h-3" />} ok={m.hasWater} label="Water" />
        </div>
      )}

      {/* Key metrics grid */}
      <div className="grid grid-cols-2 gap-1.5 text-[11px]">
        {def.housing > 0 && (
          <StatTile label="Housing" value={`${Math.round(def.housing * lvlMul)} residents`} />
        )}
        {def.jobs > 0 && (
          <StatTile label="Jobs" value={`${Math.round(def.jobs * lvlMul)} slots`} />
        )}
        {def.upkeep > 0 && <StatTile label="Upkeep" value={`-$${def.upkeep}/day`} />}
        {m && <StatTile label="Land Value" value={`${m.landValue}/100`} />}
        {m && <StatTile label="Happiness" value={`${m.happiness}%`} />}
        {m && def.category === 'roads' && (
          <StatTile label="Congestion" value={`${Math.round(m.trafficLoad * 100)}%`} />
        )}
      </div>

      {/* District assignment */}
      {city.districts.length > 0 && def.category !== 'roads' && (
        <div>
          <label htmlFor="inspector-district" className="block text-[10px] uppercase tracking-wider text-slate-400 font-semibold mb-1">
            District
          </label>
          <select
            id="inspector-district"
            value={ent.districtId || ''}
            onChange={(e) => onAssignDistrict(ent.id, e.target.value)}
            className="w-full rounded-lg px-2.5 py-1.5 text-xs text-white bg-slate-900 border border-slate-600/50 outline-none"
          >
            <option value="">Unassigned</option>
            {city.districts.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => onFocus(ent.gx, ent.gz)}
          className="mt-btn-ghost flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold"
        >
          <Crosshair className="w-3.5 h-3.5" />
          Focus
        </button>
        <button
          type="button"
          onClick={() => {
            onBulldoze(ent.gx, ent.gz);
            onClose();
          }}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold bg-rose-500/20 border border-rose-400/40 text-rose-200 hover:bg-rose-500/35 transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
          +${refund.toLocaleString()}
        </button>
      </div>
    </div>
  );
}

function StatusBadge({ icon, ok, label }: { icon: React.ReactNode; ok: boolean; label: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold ${
        ok ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/25 text-rose-300'
      }`}
    >
      {icon}
      {label}
    </span>
  );
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-2.5 py-1.5 rounded-lg bg-slate-900/70 border border-slate-700/40">
      <div className="text-[10px] text-slate-400 uppercase tracking-wider">{label}</div>
      <div className="text-xs font-semibold text-white tabular-nums mt-0.5">{value}</div>
    </div>
  );
}
