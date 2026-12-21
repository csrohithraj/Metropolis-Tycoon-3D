import { useState } from 'react';
import {
  Activity,
  Award,
  Building2,
  Check,
  Coins,
  Droplets,
  Flame,
  GraduationCap,
  HeartPulse,
  Map as MapIcon,
  Plus,
  Recycle,
  Shield,
  Trash2,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { LOAN_DAILY_INTEREST_RATE, LOAN_INCREMENT, MAX_LOAN_DEBT } from '../game/catalog';
import { DISTRICT_PALETTE, LAND_QUADRANTS, SCENARIOS, STAGES } from '../game/stages';
import { CityHistoryPoint, CityState, District, PolicySettings } from '../game/types';

export type ManagementTab = 'economy' | 'population' | 'utilities' | 'land' | 'stages';

interface ManagementModalProps {
  city: CityState;
  initialTab?: ManagementTab;
  onClose: () => void;
  onUpdatePolicies: (patch: Partial<PolicySettings>) => void;
  onTakeLoan: () => void;
  onRepayLoan: () => void;
  onBuyQuadrant: (quadrantId: string) => void;
  onCreateDistrict: (name: string, color: string) => void;
  onUpdateDistrict: (id: string, patch: Partial<District>) => void;
  onDeleteDistrict: (id: string) => void;
}

const TABS: Array<{ id: ManagementTab; label: string; icon: React.ReactNode }> = [
  { id: 'economy', label: 'Economy', icon: <Coins className="w-3.5 h-3.5" /> },
  { id: 'population', label: 'Demographics', icon: <Users className="w-3.5 h-3.5" /> },
  { id: 'utilities', label: 'Utilities & Services', icon: <Zap className="w-3.5 h-3.5" /> },
  { id: 'land', label: 'Land & Districts', icon: <MapIcon className="w-3.5 h-3.5" /> },
  { id: 'stages', label: 'Milestones', icon: <Award className="w-3.5 h-3.5" /> },
];

export function ManagementModal({
  city,
  initialTab = 'economy',
  onClose,
  onUpdatePolicies,
  onTakeLoan,
  onRepayLoan,
  onBuyQuadrant,
  onCreateDistrict,
  onUpdateDistrict,
  onDeleteDistrict,
}: ManagementModalProps) {
  const [tab, setTab] = useState<ManagementTab>(initialTab);
  const [newDistrictName, setNewDistrictName] = useState('');
  const [newDistrictColor, setNewDistrictColor] = useState(DISTRICT_PALETTE[1]);

  const scenario = city.scenarioId ? SCENARIOS.find((s) => s.id === city.scenarioId) : undefined;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 pointer-events-auto"
      style={{ backgroundColor: 'rgba(5, 10, 18, 0.56)' }}
      role="dialog"
      aria-modal="true"
      aria-label="City Management Dashboard"
      onClick={onClose}
    >
      <div
        className="mt-panel-elevated rounded-2xl w-[min(980px,96vw)] max-h-[88vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-500/20">
          <div>
            <h2 className="text-lg font-bold text-white leading-tight" style={{ fontFamily: 'var(--font-display)' }}>
              {city.cityName} — Civic Management
            </h2>
            <p className="text-xs text-slate-400 tabular-nums">
              Day {city.day} · {city.entities.length} placed structures · City Value ${(city.economy.cityValue || 0).toLocaleString()}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close management dashboard"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-700/60"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 px-4 py-2 border-b border-slate-500/15 overflow-x-auto mt-scroll">
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  active ? 'bg-sky-500/25 text-sky-200 border border-sky-400/40' : 'text-slate-300 hover:bg-slate-800/70 hover:text-white border border-transparent'
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto mt-scroll p-5 space-y-5">
          {tab === 'economy' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <MetricCard
                  label="Treasury"
                  value={city.unlimitedMoney ? 'Unlimited' : `$${city.money.toLocaleString()}`}
                  accent="text-white"
                />
                <MetricCard
                  label="Daily Income"
                  value={`+$${city.economy.totalIncome.toLocaleString()}`}
                  accent="text-emerald-300"
                />
                <MetricCard
                  label="Daily Expenses"
                  value={`-$${city.economy.totalExpenses.toLocaleString()}`}
                  accent="text-rose-300"
                />
                <MetricCard
                  label="Net Balance"
                  value={`${city.economy.netIncome >= 0 ? '+' : '-'}$${Math.abs(city.economy.netIncome).toLocaleString()}/d`}
                  accent={city.economy.netIncome >= 0 ? 'text-emerald-300' : 'text-rose-300'}
                />
              </div>

              {/* Trend Charts */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <SparkChartCard
                  title="Treasury History"
                  data={city.history}
                  accessor={(p) => p.money}
                  color="#58b8ff"
                  formatter={(v) => `$${Math.round(v).toLocaleString()}`}
                />
                <SparkChartCard
                  title="Daily Net Cashflow"
                  data={city.history}
                  accessor={(p) => p.netIncome}
                  color="#52cc8b"
                  formatter={(v) => `${v >= 0 ? '+' : '-'}$${Math.abs(Math.round(v)).toLocaleString()}`}
                />
              </div>

              {/* Breakdown + Taxes */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-xl bg-slate-900/65 border border-slate-700/50 p-4 space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">Daily Ledger</h3>
                  <LedgerRow label="Residential Taxes" value={city.economy.residentialTax} positive />
                  <LedgerRow label="Commercial Taxes" value={city.economy.commercialIncome} positive />
                  <LedgerRow label="Office Taxes" value={city.economy.officeIncome} positive />
                  <LedgerRow label="Industrial Output" value={city.economy.industrialIncome} positive />
                  <LedgerRow label="Tourism & Civic" value={city.economy.tourismIncome} positive />
                  <LedgerRow label="Public Transit Fares" value={city.economy.transitIncome} positive />
                  <div className="border-t border-slate-700/60 my-1" />
                  <LedgerRow label="Utilities Upkeep" value={city.economy.utilityExpenses} />
                  <LedgerRow label="Civic Services" value={city.economy.serviceExpenses} />
                  <LedgerRow label="Road Maintenance" value={city.economy.roadExpenses} />
                  <LedgerRow label="Bond Interest" value={city.economy.loanInterest} />
                </div>

                <div className="rounded-xl bg-slate-900/65 border border-slate-700/50 p-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">Tax Rates</h3>
                  <PolicySlider
                    label="Residential Tax"
                    value={city.policies.taxResidential}
                    min={4}
                    max={18}
                    suffix="%"
                    onChange={(v) => onUpdatePolicies({ taxResidential: v })}
                  />
                  <PolicySlider
                    label="Commercial Tax"
                    value={city.policies.taxCommercial}
                    min={4}
                    max={18}
                    suffix="%"
                    onChange={(v) => onUpdatePolicies({ taxCommercial: v })}
                  />
                  <PolicySlider
                    label="Office Tax"
                    value={city.policies.taxOffice}
                    min={4}
                    max={18}
                    suffix="%"
                    onChange={(v) => onUpdatePolicies({ taxOffice: v })}
                  />
                  <PolicySlider
                    label="Industrial Tax"
                    value={city.policies.taxIndustrial}
                    min={4}
                    max={18}
                    suffix="%"
                    onChange={(v) => onUpdatePolicies({ taxIndustrial: v })}
                  />

                  <div className="pt-2 border-t border-slate-700/60 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300 font-semibold">Municipal Bonds</span>
                      <span className="tabular-nums text-amber-300 font-semibold">
                        Debt: ${city.loanDebt.toLocaleString()} / ${MAX_LOAN_DEBT.toLocaleString()}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      {(LOAN_DAILY_INTEREST_RATE * 100).toFixed(1)}% daily interest on outstanding principal.
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={city.loanDebt >= MAX_LOAN_DEBT || city.unlimitedMoney}
                        onClick={onTakeLoan}
                        className="mt-btn-ghost flex-1 py-2 rounded-lg text-xs font-semibold disabled:opacity-40"
                      >
                        Issue +${LOAN_INCREMENT.toLocaleString()}
                      </button>
                      <button
                        type="button"
                        disabled={city.loanDebt <= 0 || (!city.unlimitedMoney && city.money < Math.min(LOAN_INCREMENT, city.loanDebt))}
                        onClick={onRepayLoan}
                        className="mt-btn-primary flex-1 py-2 rounded-lg text-xs font-semibold disabled:opacity-40"
                      >
                        Repay ${Math.min(LOAN_INCREMENT, city.loanDebt || LOAN_INCREMENT).toLocaleString()}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'population' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <MetricCard label="Population" value={city.population.toLocaleString()} sub={`Cap ${city.housingCapacity.toLocaleString()}`} accent="text-emerald-300" />
                <MetricCard label="Total Jobs" value={city.jobs.toLocaleString()} sub={`${city.demographics.employed.toLocaleString()} filled`} accent="text-sky-300" />
                <MetricCard label="Unemployment" value={`${city.demographics.unemploymentRate}%`} accent={city.demographics.unemploymentRate < 12 ? 'text-emerald-300' : 'text-amber-300'} />
                <MetricCard label="Education" value={`${city.demographics.educationLevel}%`} accent="text-indigo-300" />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <SparkChartCard
                  title="Population Growth"
                  data={city.history}
                  accessor={(p) => p.population}
                  color="#52cc8b"
                  formatter={(v) => Math.round(v).toLocaleString()}
                />
                <SparkChartCard
                  title="Citizen Happiness"
                  data={city.history}
                  accessor={(p) => p.happiness}
                  color="#f2a65a"
                  formatter={(v) => `${Math.round(v)}%`}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl bg-slate-900/65 border border-slate-700/50 p-4 space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">Age Structure</h3>
                  <BarMeter label="Children" value={city.demographics.children} max={Math.max(1, city.population)} color="#7ee0a2" />
                  <BarMeter label="Students" value={city.demographics.students} max={Math.max(1, city.population)} color="#60a5fa" />
                  <BarMeter label="Workers" value={city.demographics.workers} max={Math.max(1, city.population)} color="#f2a65a" />
                  <BarMeter label="Seniors" value={city.demographics.seniors} max={Math.max(1, city.population)} color="#c084fc" />
                </div>

                <div className="rounded-xl bg-slate-900/65 border border-slate-700/50 p-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">Live Zone Demand Drivers</h3>
                  <DemandDriverRow label="Residential" value={city.demand.residential} reason={city.demand.reasons.residential} color="#58c98a" />
                  <DemandDriverRow label="Commercial" value={city.demand.commercial} reason={city.demand.reasons.commercial} color="#5aa7f5" />
                  <DemandDriverRow label="Offices" value={city.demand.office} reason={city.demand.reasons.office} color="#a0b8ff" />
                  <DemandDriverRow label="Industrial" value={city.demand.industrial} reason={city.demand.reasons.industrial} color="#e5a852" />
                </div>
              </div>
            </>
          )}

          {tab === 'utilities' && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <UtilityGaugeCard
                  icon={<Zap className="w-4 h-4 text-amber-300" />}
                  title="Power Grid"
                  used={city.utilities.powerUsed}
                  produced={city.utilities.powerProduced}
                  unit="MW"
                  ratio={city.utilities.powerRatio}
                />
                <UtilityGaugeCard
                  icon={<Droplets className="w-4 h-4 text-sky-300" />}
                  title="Water Supply"
                  used={city.utilities.waterUsed}
                  produced={city.utilities.waterProduced}
                  unit="m³"
                  ratio={city.utilities.waterRatio}
                />
                <UtilityGaugeCard
                  icon={<Recycle className="w-4 h-4 text-emerald-300" />}
                  title="Waste Processing"
                  used={city.utilities.wasteProduced}
                  produced={city.utilities.wasteCapacity}
                  unit="t"
                  ratio={city.utilities.wasteRatio}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-xl bg-slate-900/65 border border-slate-700/50 p-4 space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">Citywide Service Coverage</h3>
                  <BarMeter icon={<HeartPulse className="w-3.5 h-3.5 text-rose-300" />} label="Healthcare" value={city.services.healthcareCoverage} max={100} color="#f07178" suffix="%" />
                  <BarMeter icon={<GraduationCap className="w-3.5 h-3.5 text-indigo-300" />} label="Education" value={city.services.educationCoverage} max={100} color="#818cf8" suffix="%" />
                  <BarMeter icon={<Shield className="w-3.5 h-3.5 text-sky-300" />} label="Public Safety" value={city.services.safetyCoverage} max={100} color="#38bdf8" suffix="%" />
                  <BarMeter icon={<Activity className="w-3.5 h-3.5 text-teal-300" />} label="Public Transit" value={city.services.transitCoverage} max={100} color="#2dd4bf" suffix="%" />
                  <BarMeter icon={<Flame className="w-3.5 h-3.5 text-emerald-300" />} label="Parks & Leisure" value={city.services.parkCoverage} max={100} color="#52cc8b" suffix="%" />
                  <div className="pt-2 border-t border-slate-700/60 flex items-center justify-between text-xs">
                    <span className="text-slate-300">Traffic Flow ({city.services.congestedRoadCount} congested tiles)</span>
                    <span className="tabular-nums font-semibold text-white">{city.services.trafficFlow}%</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">Average Land Value</span>
                    <span className="tabular-nums font-semibold text-sky-300">{city.services.avgLandValue}/100</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">Environmental Pollution Index</span>
                    <span className="tabular-nums font-semibold text-amber-300">{city.services.avgPollution}/100</span>
                  </div>
                </div>

                <div className="rounded-xl bg-slate-900/65 border border-slate-700/50 p-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">Department Budgets</h3>
                  <PolicySlider label="Utilities Funding" value={city.policies.budgetUtilities} min={50} max={150} suffix="%" onChange={(v) => onUpdatePolicies({ budgetUtilities: v })} />
                  <PolicySlider label="Healthcare Funding" value={city.policies.budgetHealth} min={50} max={150} suffix="%" onChange={(v) => onUpdatePolicies({ budgetHealth: v })} />
                  <PolicySlider label="Education Funding" value={city.policies.budgetEducation} min={50} max={150} suffix="%" onChange={(v) => onUpdatePolicies({ budgetEducation: v })} />
                  <PolicySlider label="Safety & Fire Funding" value={city.policies.budgetSafety} min={50} max={150} suffix="%" onChange={(v) => onUpdatePolicies({ budgetSafety: v })} />
                  <PolicySlider label="Transit Operations" value={city.policies.budgetTransit} min={50} max={150} suffix="%" onChange={(v) => onUpdatePolicies({ budgetTransit: v })} />
                </div>
              </div>
            </>
          )}

          {tab === 'land' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Expansion Quadrants */}
              <div className="rounded-xl bg-slate-900/65 border border-slate-700/50 p-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">Map Expansion Sectors (40×40 World)</h3>
                <p className="text-xs text-slate-400">
                  Core plateau (20×20) is unlocked. Purchase surrounding coastal and mountain sectors to expand your metropolis.
                </p>
                <div className="space-y-2">
                  {LAND_QUADRANTS.map((q) => {
                    const owned = city.mode === 'sandbox' || city.unlockedQuadrants.includes(q.id);
                    const canAfford = city.unlimitedMoney || city.money >= q.cost;
                    return (
                      <div
                        key={q.id}
                        className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950/60 border border-slate-700/40"
                      >
                        <div>
                          <div className="text-sm font-semibold text-white">{q.name}</div>
                          <div className="text-[11px] text-slate-400 tabular-nums">
                            Tiles X:{q.xMin}–{q.xMax}, Z:{q.zMin}–{q.zMax}
                          </div>
                        </div>
                        {owned ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">
                            <Check className="w-3.5 h-3.5" /> Owned
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => onBuyQuadrant(q.id)}
                            className="mt-btn-primary px-3.5 py-1.5 rounded-lg text-xs font-semibold tabular-nums disabled:opacity-40"
                          >
                            Buy ${q.cost.toLocaleString()}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Districts Manager */}
              <div className="rounded-xl bg-slate-900/65 border border-slate-700/50 p-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">Neighborhood Districts</h3>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="New district name…"
                    value={newDistrictName}
                    maxLength={22}
                    onChange={(e) => setNewDistrictName(e.target.value)}
                    className="flex-1 rounded-lg px-3 py-1.5 text-xs text-white bg-slate-950/75 border border-slate-700/60 outline-none focus:border-sky-400"
                  />
                  <div className="flex items-center gap-1">
                    {DISTRICT_PALETTE.slice(0, 4).map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Choose color ${hex}`}
                        onClick={() => setNewDistrictColor(hex)}
                        className={`w-5 h-5 rounded-full border ${newDistrictColor === hex ? 'border-white scale-110' : 'border-transparent opacity-70'}`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const trimmed = newDistrictName.trim();
                      if (!trimmed) return;
                      onCreateDistrict(trimmed, newDistrictColor);
                      setNewDistrictName('');
                    }}
                    className="mt-btn-primary px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>

                <div className="space-y-2 max-h-[300px] overflow-y-auto mt-scroll pr-1">
                  {city.districts.map((d) => (
                    <div key={d.id} className="p-3 rounded-xl bg-slate-950/60 border border-slate-700/40 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: d.color }} />
                          <span className="text-xs font-semibold text-white">{d.name}</span>
                        </div>
                        {city.districts.length > 1 && (
                          <button
                            type="button"
                            aria-label={`Delete ${d.name}`}
                            onClick={() => onDeleteDistrict(d.id)}
                            className="p-1 text-slate-400 hover:text-rose-300"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2 text-[11px]">
                        <label className="flex items-center gap-1 text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={d.ecoPolicy}
                            onChange={(e) => onUpdateDistrict(d.id, { ecoPolicy: e.target.checked })}
                            className="accent-emerald-400"
                          />
                          Eco Zoning
                        </label>
                        <label className="flex items-center gap-1 text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={d.highRiseBan}
                            onChange={(e) => onUpdateDistrict(d.id, { highRiseBan: e.target.checked })}
                            className="accent-amber-400"
                          />
                          Height Cap
                        </label>
                        <label className="flex items-center gap-1 text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={d.transitPriority}
                            onChange={(e) => onUpdateDistrict(d.id, { transitPriority: e.target.checked })}
                            className="accent-sky-400"
                          />
                          Transit Priority
                        </label>
                      </div>
                      <PolicySlider
                        label="District Tax Offset"
                        value={d.taxMod}
                        min={-3}
                        max={3}
                        suffix="%"
                        signed
                        onChange={(v) => onUpdateDistrict(d.id, { taxMod: v })}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'stages' && (
            <div className="space-y-4">
              {scenario && (
                <div className="p-4 rounded-xl bg-sky-500/15 border border-sky-400/35 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs uppercase tracking-wider font-bold text-sky-300">Active Scenario · {scenario.difficulty}</div>
                    <div className="text-base font-bold text-white mt-0.5">{scenario.name}</div>
                    <div className="text-xs text-slate-300 mt-0.5">{scenario.goalLabel}</div>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold ${
                      city.scenarioCompleted ? 'bg-emerald-500/25 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {city.scenarioCompleted ? 'Completed' : 'In Progress'}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {STAGES.map((st) => {
                  const unlocked = city.mode === 'sandbox' || city.unlockedStages.includes(st.stage);
                  const buildingCount = city.entities.filter((e) => !e.type.startsWith('road_')).length;
                  return (
                    <div
                      key={st.stage}
                      className={`p-4 rounded-xl border space-y-2 ${
                        unlocked ? 'bg-emerald-500/10 border-emerald-400/30' : 'bg-slate-900/65 border-slate-700/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">Stage {st.stage}</div>
                          <div className="text-sm font-bold text-white">{st.name}</div>
                        </div>
                        {unlocked ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                            <Check className="w-3.5 h-3.5" /> Unlocked
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold text-amber-300 tabular-nums">
                            +${st.bonusGrant.toLocaleString()} Grant
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-300">{st.subtitle}</p>
                      <div className="flex flex-wrap gap-2 text-[10px] tabular-nums text-slate-400">
                        <span className={city.population >= st.minPopulation ? 'text-emerald-300' : ''}>
                          Pop {st.minPopulation}
                        </span>
                        <span className={buildingCount >= st.minBuildings ? 'text-emerald-300' : ''}>
                          Bldgs {st.minBuildings}
                        </span>
                        <span className={city.services.avgHappiness >= st.minHappiness ? 'text-emerald-300' : ''}>
                          Happy {st.minHappiness}%
                        </span>
                        <span className={city.totalRevenue >= st.minCashEarned ? 'text-emerald-300' : ''}>
                          Rev ${st.minCashEarned.toLocaleString()}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-200/85 flex items-center gap-1.5 pt-1 border-t border-slate-700/40">
                        <Building2 className="w-3 h-3 text-sky-300 shrink-0" />
                        <span>{st.unlockSummary}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function MetricCard({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent: string }) {
  return (
    <div className="rounded-xl bg-slate-900/70 border border-slate-700/50 p-3">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{label}</div>
      <div className={`text-lg font-bold tabular-nums mt-0.5 ${accent}`}>{value}</div>
      {sub && <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">{sub}</div>}
    </div>
  );
}

function LedgerRow({ label, value, positive }: { label: string; value: number; positive?: boolean }) {
  return (
    <div className="flex items-center justify-between text-xs">
      <span className="text-slate-300">{label}</span>
      <span className={`tabular-nums font-semibold ${positive ? 'text-emerald-300' : 'text-rose-300'}`}>
        {positive ? '+' : '-'}${Math.abs(Math.round(value)).toLocaleString()}
      </span>
    </div>
  );
}

function PolicySlider({
  label,
  value,
  min,
  max,
  suffix,
  signed,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  suffix: string;
  signed?: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1">
        <span className="text-slate-300">{label}</span>
        <span className="tabular-nums font-semibold text-white">
          {signed && value > 0 ? '+' : ''}
          {value}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-range w-full"
      />
    </div>
  );
}

function BarMeter({
  icon,
  label,
  value,
  max,
  color,
  suffix = '',
}: {
  icon?: React.ReactNode;
  label: string;
  value: number;
  max: number;
  color: string;
  suffix?: string;
}) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="flex items-center gap-1.5 text-slate-300">
          {icon}
          {label}
        </span>
        <span className="tabular-nums font-semibold text-white">
          {Math.round(value).toLocaleString()}
          {suffix}
        </span>
      </div>
      <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
        <div className="h-full rounded-full transition-all duration-300" style={{ width: `${pct}%`, backgroundColor: color }} />
      </div>
    </div>
  );
}

function DemandDriverRow({ label, value, reason, color }: { label: string; value: number; reason: string; color: string }) {
  const pct = Math.max(4, Math.min(100, (value + 100) / 2));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-white">{label}</span>
        <span className="tabular-nums font-semibold" style={{ color }}>
          {value > 0 ? `+${value}` : value}
        </span>
      </div>
      <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
      </div>
      <div className="text-[11px] text-slate-400">{reason}</div>
    </div>
  );
}

function UtilityGaugeCard({
  icon,
  title,
  used,
  produced,
  unit,
  ratio,
}: {
  icon: React.ReactNode;
  title: string;
  used: number;
  produced: number;
  unit: string;
  ratio: number;
}) {
  const healthy = ratio >= 0.99;
  const pct = Math.min(100, Math.round((used / Math.max(1, produced)) * 100));
  return (
    <div className="rounded-xl bg-slate-900/65 border border-slate-700/50 p-4 space-y-2">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-200">
          {icon}
          {title}
        </span>
        <span className={`text-[11px] font-semibold tabular-nums ${healthy ? 'text-emerald-300' : 'text-rose-300'}`}>
          {Math.round(ratio * 100)}% Supplied
        </span>
      </div>
      <div className="text-sm font-bold text-white tabular-nums">
        {Math.round(used).toLocaleString()} / {Math.round(produced).toLocaleString()} {unit}
      </div>
      <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
        <div
          className={`h-full rounded-full ${healthy ? 'bg-emerald-400' : 'bg-rose-400'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function SparkChartCard({
  title,
  data,
  accessor,
  color,
  formatter,
}: {
  title: string;
  data: CityHistoryPoint[];
  accessor: (p: CityHistoryPoint) => number;
  color: string;
  formatter: (val: number) => string;
}) {
  const vals = data.map(accessor);
  const latest = vals.length > 0 ? vals[vals.length - 1] : 0;
  const width = 360;
  const height = 84;

  let pathD = '';
  if (vals.length >= 2) {
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = Math.max(1, max - min);
    pathD = vals
      .map((v, i) => {
        const x = (i / (vals.length - 1)) * width;
        const y = height - 8 - ((v - min) / span) * (height - 16);
        return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }

  return (
    <div className="rounded-xl bg-slate-900/65 border border-slate-700/50 p-4 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-300">{title}</span>
        <span className="text-sm font-bold tabular-nums text-white">{formatter(latest)}</span>
      </div>
      {vals.length >= 2 ? (
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-[84px] overflow-visible">
          <path d={pathD} fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <div className="h-[84px] flex items-center justify-center text-xs text-slate-500">
          Run simulation for 2+ days to plot history
        </div>
      )}
    </div>
  );
}
