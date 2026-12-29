import React, { useState } from 'react';
import {
  BarChart3,
  Briefcase,
  Calendar,
  Camera,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  Compass,
  DollarSign,
  Droplets,
  Grid,
  HelpCircle,
  Layers,
  Menu,
  Moon,
  Pause,
  Play,
  Save,
  Settings,
  Smile,
  SlidersHorizontal,
  Sun,
  TrendingDown,
  TrendingUp,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Zap,
  EyeOff,
} from 'lucide-react';
import { useGame } from '../app/GameContext';
import { evaluateStageProgress } from '../systems/progression';
import { getCalendarDate } from '../systems/weather';
import { CameraPreset, ManagementTab, OverlayMode, SimulationSpeed } from '../types/game';

interface TopHudProps {
  onToggleInterface: () => void;
}

function formatClock(hours: number): string {
  const n = ((hours % 24) + 24) % 24;
  return `${String(Math.floor(n)).padStart(2, '0')}:${String(Math.floor((n - Math.floor(n)) * 60)).padStart(2, '0')}`;
}

const OVERLAY_OPTIONS: Array<{ id: OverlayMode; label: string }> = [
  { id: 'none', label: 'Normal View' },
  { id: 'traffic', label: 'Traffic Flow' },
  { id: 'zoning', label: 'Zoning' },
  { id: 'districts', label: 'Districts' },
  { id: 'electricity', label: 'Electricity' },
  { id: 'water', label: 'Water Supply' },
  { id: 'pollution', label: 'Pollution' },
  { id: 'land_value', label: 'Land Value' },
  { id: 'services', label: 'Services' },
  { id: 'happiness', label: 'Happiness' },
  { id: 'transport', label: 'Transit' },
];

const CAMERA_OPTIONS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'aerial', label: 'Aerial' },
  { id: 'district', label: 'District' },
  { id: 'street', label: 'Street' },
  { id: 'cinematic', label: 'Orbit' },
  { id: 'follow', label: 'Follow Car' },
];

export const TopHud: React.FC<TopHudProps> = ({ onToggleInterface }) => {
  const { state, dispatch, saveGame, setSpeed, updateSettings, resetCamera } = useGame();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const { metrics } = state;
  const net = metrics.economy.netIncome;
  const stageInfo = evaluateStageProgress(state.currentStage, metrics, state.totalRevenue, state.money);
  const cal = getCalendarDate(state.day);
  const isNight = state.settings.timeOfDay < 6.5 || state.settings.timeOfDay >= 19.5;
  const isUnlimited = state.mode === 'sandbox' && state.sandboxOptions.unlimitedMoney;
  const happinessClass = metrics.happiness >= 72 ? 'good' : metrics.happiness >= 48 ? 'warn' : 'bad';
  const utilityAlert = metrics.utilities.blackout || metrics.utilities.waterShortage;

  const speeds: Array<{ value: SimulationSpeed; label: string; icon: React.ReactNode }> = [
    { value: 0, label: 'Pause', icon: <Pause size={12} /> },
    { value: 1, label: '1x', icon: <Play size={12} /> },
    { value: 2, label: '2x', icon: <span className="speed-txt">2x</span> },
    { value: 4, label: '4x', icon: <span className="speed-txt">4x</span> },
  ];

  const weatherIcon =
    state.settings.weather === 'rain' ? (
      <CloudRain size={13} color="#7dd3fc" />
    ) : state.settings.weather === 'storm' ? (
      <CloudLightning size={13} color="#fde047" />
    ) : state.settings.weather === 'fog' ? (
      <CloudFog size={13} color="#cbd5e1" />
    ) : state.settings.weather === 'cloudy' ? (
      <Cloud size={13} color="#cbd5e1" />
    ) : isNight ? (
      <Moon size={13} color="#93c5fd" />
    ) : (
      <Sun size={13} color="#fde047" />
    );

  const demandBar = (label: string, val: number, color: string, reason: string) => {
    const pct = Math.max(8, Math.min(100, Math.round((val + 80) / 1.8)));
    return (
      <div className="demand-col" title={`${label} Demand: ${val > 0 ? '+' : ''}${val} — ${reason}`}>
        <div className="demand-track">
          <div className="demand-fill" style={{ height: `${pct}%`, background: color }} />
        </div>
        <span>{label}</span>
      </div>
    );
  };

  const openManagement = (tab?: ManagementTab) =>
    dispatch({ type: 'TOGGLE_MANAGEMENT', open: true, tab });

  return (
    <header className={`top-hud${detailsOpen ? ' details-open' : ''}`}>
      <div className="top-hud-main">
        <div className="top-hud-leading">
          <div className="hud-city-badge">
            <span className="hud-city-name">{state.cityName}</span>
            <span className="hud-mode-tag">{state.mode}</span>
          </div>

          <div className="hud-stats-group">
            <div className={`hud-stat ${state.money < 0 ? 'stat-danger' : ''}`} title="Treasury and daily net income">
              <DollarSign size={14} className="stat-icon money" />
              <div className="stat-body">
                <span className="stat-value">{isUnlimited ? '∞' : `$${state.money.toLocaleString()}`}</span>
                <span className={`stat-sub ${net >= 0 ? 'pos' : 'neg'}`}>
                  {net >= 0 ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                  {net >= 0 ? '+' : ''}${net.toLocaleString()}/d
                </span>
              </div>
            </div>

            <div className="hud-stat" title={`Population / Housing Capacity: ${metrics.population} / ${metrics.housingCapacity}`}>
              <Users size={14} className="stat-icon pop" />
              <div className="stat-body">
                <span className="stat-value">{metrics.population.toLocaleString()}</span>
                <span className="stat-sub">/{metrics.housingCapacity}</span>
              </div>
            </div>
          </div>

          {utilityAlert && (
            <div className="utility-pills" aria-label="Utility alerts">
              {metrics.utilities.blackout && (
                <button
                  className="util-pill alert"
                  onClick={() => openManagement('utilities')}
                  title={`Power shortage: ${metrics.utilities.powerProduced}/${metrics.utilities.powerDemand} MW`}
                  aria-label="Open utilities: power shortage"
                >
                  <Zap size={13} />
                  <span>Power</span>
                </button>
              )}
              {metrics.utilities.waterShortage && (
                <button
                  className="util-pill alert"
                  onClick={() => openManagement('utilities')}
                  title={`Water shortage: ${metrics.utilities.waterProduced}/${metrics.utilities.waterDemand} m³`}
                  aria-label="Open utilities: water shortage"
                >
                  <Droplets size={13} />
                  <span>Water</span>
                </button>
              )}
            </div>
          )}
        </div>

        <div className="hud-right-group top-hud-controls">
          <div
            className="hud-clock"
            title={`${cal.label} (${cal.season}) • ${state.environment.temperatureC}°C • Wind ${state.environment.windSpeed.toFixed(1)}× • Event: ${state.environment.eventLabel}${state.environment.waterSurgeOffset !== 0 ? ` • Tide ${state.environment.waterSurgeOffset >= 0 ? '+' : ''}${state.environment.waterSurgeOffset.toFixed(2)}m` : ''}`}
          >
            <Calendar size={13} />
            <span className="clock-date">{cal.label}</span>
            <span className="clock-sep">|</span>
            {weatherIcon}
            <span>{formatClock(state.settings.timeOfDay)}</span>
            <span className="clock-temperature">{Math.round(state.environment.temperatureC)}°C</span>
            {state.environment.activeEvent !== 'none' && (
              <span className="env-event-pill">{state.environment.eventLabel}</span>
            )}
          </div>

          <div className="speed-controls" role="group" aria-label="Simulation speed">
            {speeds.map((speed) => (
              <button
                key={speed.value}
                className={`speed-btn ${state.speed === speed.value ? 'active' : ''}`}
                onClick={() => setSpeed(speed.value)}
                title={speed.label}
                aria-label={speed.label}
                aria-pressed={state.speed === speed.value}
              >
                {speed.icon}
              </button>
            ))}
          </div>

          <div className="hud-actions">
            <button
              className={`icon-btn ${state.managementOpen ? 'active' : ''}`}
              onClick={() => dispatch({ type: 'TOGGLE_MANAGEMENT' })}
              title="City management dashboard (M)"
              aria-label="Management dashboard"
            >
              <BarChart3 size={15} />
            </button>
            <button
              className={`icon-btn ${detailsOpen ? 'active' : ''}`}
              onClick={() => setDetailsOpen((open) => !open)}
              title="City details and controls"
              aria-label={detailsOpen ? 'Hide city details and controls' : 'Show city details and controls'}
              aria-expanded={detailsOpen}
              aria-controls="city-details-panel"
            >
              <SlidersHorizontal size={15} />
            </button>
            <button
              className="icon-btn"
              onClick={onToggleInterface}
              title="Hide interface"
              aria-label="Hide interface"
            >
              <EyeOff size={15} />
            </button>
          </div>
        </div>
      </div>

      {detailsOpen && (
        <section className="hud-details-panel" id="city-details-panel" aria-label="City details and controls">
          <div className="city-details-grid">
            <div className="city-details-summary">
              <div className="city-details-heading">
                <strong>City overview</strong>
                <span>{cal.season} · {Math.round(state.environment.temperatureC)}°C · {state.environment.eventLabel}</span>
              </div>

              <div className="city-detail-stats">
                <div className="city-detail-stat">
                  <Briefcase size={14} className="stat-icon jobs" />
                  <div><span>Jobs / traffic flow</span><strong>{metrics.jobs.toLocaleString()} · {metrics.traffic.avgFlow}%</strong></div>
                </div>
                <div className="city-detail-stat">
                  <Smile size={14} className={`stat-icon hap-${happinessClass}`} />
                  <div><span>Happiness / road access</span><strong>{metrics.happiness}% · {metrics.roadConnectedRatio}%</strong></div>
                </div>
                <div className="city-detail-stat">
                  <Zap size={14} className={metrics.utilities.blackout ? 'neg' : 'stat-icon money'} />
                  <div><span>Power</span><strong>{metrics.utilities.powerProduced}/{metrics.utilities.powerDemand} MW</strong></div>
                </div>
                <div className="city-detail-stat">
                  <Droplets size={14} className={metrics.utilities.waterShortage ? 'neg' : 'jobs'} />
                  <div><span>Water</span><strong>{metrics.utilities.waterProduced}/{metrics.utilities.waterDemand} m³</strong></div>
                </div>
              </div>

              <div className="city-details-bottom">
                <div className="demand-bars" title="Zone demand — hover each bar for details">
                  {demandBar('R', metrics.demand.residential, '#4ade80', metrics.demand.reasons.residential)}
                  {demandBar('C', metrics.demand.commercial, '#38bdf8', metrics.demand.reasons.commercial)}
                  {demandBar('I', metrics.demand.industrial, '#fb923c', metrics.demand.reasons.industrial)}
                  {demandBar('O', metrics.demand.office, '#818cf8', metrics.demand.reasons.office)}
                </div>
                <button
                  className="hud-stage-btn"
                  onClick={() => openManagement('missions')}
                  title="Stage progress and missions"
                >
                  <Trophy size={14} className="stat-icon stage" />
                  <div className="stage-btn-text">
                    <div className="stage-btn-top">
                      <span>Lv{state.currentStage}</span>
                      <span className="stage-btn-name">{stageInfo.currentStage.name}</span>
                    </div>
                    <div className="mini-progress">
                      <div className="mini-progress-fill" style={{ width: `${stageInfo.progressPercent}%` }} />
                    </div>
                  </div>
                </button>
              </div>
            </div>

            <div className="city-details-controls">
              <div className="hud-detail-selectors">
                <label className="hud-select-wrap">
                  <Layers size={13} />
                  <span>Overlay</span>
                  <select
                    className="hud-select"
                    aria-label="Information overlay"
                    value={state.overlayMode}
                    onChange={(event) => dispatch({ type: 'SET_OVERLAY', overlay: event.target.value as OverlayMode })}
                  >
                    {OVERLAY_OPTIONS.map((option) => (
                      <option key={option.id} value={option.id}>{option.label}</option>
                    ))}
                  </select>
                </label>
                <label className="hud-select-wrap">
                  <Camera size={13} />
                  <span>Camera</span>
                  <select
                    className="hud-select"
                    aria-label="Camera view preset"
                    value={state.cameraPreset}
                    onChange={(event) => {
                      const preset = event.target.value as CameraPreset;
                      dispatch({
                        type: 'SET_CAMERA_PRESET',
                        preset,
                        followVehicleId: preset === 'follow' ? 0 : null,
                      });
                    }}
                  >
                    {CAMERA_OPTIONS.map((option) => (
                      <option key={option.id} value={option.id}>{option.label}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="hud-action-grid" aria-label="City controls">
                <button
                  className={`icon-btn ${state.settings.showGrid ? 'active' : ''}`}
                  onClick={() => updateSettings({ showGrid: !state.settings.showGrid })}
                  title="Toggle grid (G)"
                  aria-label="Toggle grid"
                >
                  <Grid size={15} />
                </button>
                <button className="icon-btn" onClick={resetCamera} title="Reset camera (C)" aria-label="Reset camera">
                  <Compass size={15} />
                </button>
                <button
                  className="icon-btn"
                  onClick={() => updateSettings({ soundEnabled: !state.settings.soundEnabled })}
                  title="Toggle audio"
                  aria-label="Toggle audio"
                >
                  {state.settings.soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
                </button>
                <button className="icon-btn" onClick={() => saveGame(false)} title="Save (Ctrl+S)" aria-label="Save">
                  <Save size={15} />
                </button>
                <button
                  className="icon-btn"
                  onClick={() => dispatch({ type: 'TOGGLE_SETTINGS', open: true })}
                  title="Settings"
                  aria-label="Settings"
                >
                  <Settings size={15} />
                </button>
                <button
                  className="icon-btn"
                  onClick={() => dispatch({ type: 'TOGGLE_HELP', open: true })}
                  title="How to play"
                  aria-label="How to play"
                >
                  <HelpCircle size={15} />
                </button>
                <button
                  className="icon-btn"
                  onClick={() => dispatch({ type: 'TOGGLE_PAUSE_MENU', open: true })}
                  title="Menu (Esc)"
                  aria-label="Menu"
                >
                  <Menu size={15} />
                </button>
              </div>
            </div>
          </div>
        </section>
      )}
    </header>
  );
};
