import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Info, Sparkles, TriangleAlert, X } from 'lucide-react';
import { BuildDock } from './components/BuildDock';
import { BuildingInspector } from './components/BuildingInspector';
import { CityViewport, CityViewportHandle } from './components/CityViewport';
import { LiveTranslatorDrawer } from './components/LiveTranslatorDrawer';
import { ManagementModal, ManagementTab } from './components/ManagementModal';
import { PauseMenu } from './components/PauseMenu';
import { SettingsModal } from './components/SettingsModal';
import { TitleScreen } from './components/TitleScreen';
import { TopHud } from './components/TopHud';
import { cityAudio } from './game/audio';
import {
  AUTO_SAVE_INTERVAL_MS,
  BUILDING_CATALOG,
  LOAN_INCREMENT,
  MAX_LOAN_DEBT,
  REFUND_RATE,
  SIMULATION_TICK_MS,
  isRoadType,
} from './game/catalog';
import { isTileUnlocked } from './game/grid';
import {
  deleteSaveSlot,
  getMostRecentSaveSlot,
  listSaveSlots,
  loadCityFromSlot,
  saveCityToSlot,
} from './game/saves';
import {
  advanceSimulationDay,
  createInitialCityState,
  recomputeCityMetrics,
} from './game/simulation';
import { LAND_QUADRANTS, getStageDefinition } from './game/stages';
import {
  BuildingCategory,
  BuildingTypeId,
  CameraPreset,
  CityNotification,
  CityState,
  District,
  GameSettings,
  OverlayMode,
  PolicySettings,
  SaveSlotSummary,
  ScenarioDefinition,
  ScreenState,
  ToolId,
} from './game/types';

const ROAD_UPGRADE_CHAIN: BuildingTypeId[] = [
  'road_street',
  'road_two_lane',
  'road_avenue',
  'road_boulevard',
  'road_highway',
];

const TUTORIAL_STEPS = [
  'Drag with the mouse to orbit, scroll to zoom, and use WASD / Arrow keys to pan across the bay.',
  'Select Roads → 2-Lane and drag on the plateau to connect a new neighborhood street.',
  'Place a House or Townhouse and a Small Shop adjacent to your road to welcome citizens.',
  'Add a Solar Array and a Water Tower so your growing district stays powered and supplied.',
  'Open Manage to fine-tune taxes, inspect traffic/utility layers, or unlock new coastal sectors.',
];

let nextEntityNonce = 1;
function makeEntityId(prefix = 'b'): string {
  nextEntityNonce += 1;
  return `${prefix}_${Date.now().toString(36)}_${nextEntityNonce.toString(36)}`;
}

let nextToastNonce = 1;

export default function App() {
  const viewportRef = useRef<CityViewportHandle | null>(null);
  const lastTimeUpdateRef = useRef<number>(0);

  const [city, setCity] = useState<CityState>(() => createInitialCityState({ slotId: 'slot_1' }));
  const [screen, setScreen] = useState<ScreenState>('title');
  const [activeCategory, setActiveCategory] = useState<BuildingCategory>('roads');
  const [activeTool, setActiveTool] = useState<ToolId>('inspect');
  const [rotation, setRotation] = useState<0 | 1 | 2 | 3>(0);
  const [overlay, setOverlay] = useState<OverlayMode>('none');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{
    gx: number;
    gz: number;
    valid: boolean;
    cost?: number;
    dragCount?: number;
    locked?: boolean;
  } | null>(null);

  const [managementOpen, setManagementOpen] = useState(false);
  const [managementTab, setManagementTab] = useState<ManagementTab>('economy');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [translatorOpen, setTranslatorOpen] = useState(false);
  const [saveSlots, setSaveSlots] = useState<SaveSlotSummary[]>(() => listSaveSlots());
  const [toasts, setToasts] = useState<CityNotification[]>([]);

  const pushToast = useCallback(
    (title: string, message: string, tone: CityNotification['tone'] = 'info') => {
      const id = `toast_${nextToastNonce++}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, message, tone, createdAt: Date.now() }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, tone === 'milestone' ? 6200 : 3800);
    },
    []
  );

  const refreshSaveSlots = useCallback(() => {
    setSaveSlots(listSaveSlots());
  }, []);

  const recentSave = useMemo(() => {
    const existing = saveSlots.filter((s) => s.exists);
    if (existing.length === 0) return null;
    existing.sort((a, b) => b.savedAt - a.savedAt);
    return existing[0];
  }, [saveSlots]);

  // Sync body state for clean CSS hooks & E2E verification
  useEffect(() => {
    document.body.dataset.state = screen;
  }, [screen]);

  // Support ?autostart=1 for instant entry into gameplay
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const fresh = createInitialCityState({ slotId: 'slot_1', cityName: 'New Harbor', mode: 'career' });
      setCity(fresh);
      setScreen('playing');
      setActiveTool('road_two_lane');
      setActiveCategory('roads');
      window.setTimeout(() => viewportRef.current?.flyToPreset('overview'), 60);
    }
  }, []);

  // Configure procedural audio whenever audio/weather settings change
  useEffect(() => {
    cityAudio.configure(
      city.settings.soundEnabled,
      city.settings.sfxVolume,
      city.settings.ambientVolume,
      city.settings.weather
    );
  }, [
    city.settings.soundEnabled,
    city.settings.sfxVolume,
    city.settings.ambientVolume,
    city.settings.weather,
  ]);

  // Simulation tick loop
  useEffect(() => {
    if (screen !== 'playing' || city.settings.speed === 0) return;
    const intervalMs = Math.max(850, Math.round(SIMULATION_TICK_MS / city.settings.speed));
    const timer = window.setInterval(() => {
      setCity((prev) => {
        const result = advanceSimulationDay(prev);
        if (result.stageUnlocked) {
          const st = getStageDefinition(result.stageUnlocked);
          cityAudio.playMilestone();
          pushToast(
            `Stage ${st.stage} Unlocked: ${st.name}`,
            `+$${st.bonusGrant.toLocaleString()} grant awarded! ${st.unlockSummary}`,
            'milestone'
          );
        } else if (result.scenarioWon) {
          cityAudio.playMilestone();
          pushToast('Scenario Complete!', `Congratulations Mayor — ${prev.cityName} met all goals.`, 'milestone');
        } else if (result.upgradedCount > 0) {
          pushToast(
            'District Upgraded',
            `${result.upgradedCount} building${result.upgradedCount > 1 ? 's' : ''} evolved to a higher level.`,
            'success'
          );
        }
        return result.state;
      });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [screen, city.settings.speed, pushToast]);

  // Autosave interval
  useEffect(() => {
    if (screen !== 'playing' || !city.settings.autoSave) return;
    const timer = window.setInterval(() => {
      setCity((current) => {
        const res = saveCityToSlot(current, current.slotId);
        if (res.ok) refreshSaveSlots();
        return current;
      });
    }, AUTO_SAVE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [screen, city.settings.autoSave, refreshSaveSlots]);

  const startNewCareer = useCallback(
    (cityName: string) => {
      cityAudio.playClick();
      const fresh = createInitialCityState({
        slotId: 'slot_1',
        cityName,
        mode: 'career',
        settings: city.settings,
      });
      setCity(fresh);
      setSelectedEntityId(null);
      setOverlay('none');
      setActiveCategory('roads');
      setActiveTool('inspect');
      setManagementOpen(false);
      setSettingsOpen(false);
      setScreen('playing');
      window.setTimeout(() => viewportRef.current?.flyToPreset('overview'), 50);
    },
    [city.settings]
  );

  const startSandbox = useCallback(
    (cityName: string, unlimitedMoney: boolean) => {
      cityAudio.playClick();
      const fresh = createInitialCityState({
        slotId: 'slot_2',
        cityName,
        mode: 'sandbox',
        unlimitedMoney,
        settings: city.settings,
      });
      setCity(fresh);
      setSelectedEntityId(null);
      setOverlay('none');
      setActiveCategory('roads');
      setActiveTool('inspect');
      setManagementOpen(false);
      setSettingsOpen(false);
      setScreen('playing');
      window.setTimeout(() => viewportRef.current?.flyToPreset('overview'), 50);
    },
    [city.settings]
  );

  const startScenario = useCallback(
    (scenario: ScenarioDefinition) => {
      cityAudio.playClick();
      const fresh = createInitialCityState({
        slotId: 'slot_3',
        cityName: scenario.name,
        mode: 'scenario',
        scenarioId: scenario.id,
        settings: city.settings,
      });
      setCity(fresh);
      setSelectedEntityId(null);
      setOverlay('none');
      setActiveCategory('roads');
      setActiveTool('inspect');
      setManagementOpen(false);
      setSettingsOpen(false);
      setScreen('playing');
      pushToast(`Scenario: ${scenario.name}`, scenario.goalLabel, 'info');
      window.setTimeout(() => viewportRef.current?.flyToPreset('overview'), 50);
    },
    [city.settings, pushToast]
  );

  const handleLoadSlot = useCallback(
    (slotId: string) => {
      const loaded = loadCityFromSlot(slotId);
      if (loaded.state) {
        cityAudio.playClick();
        setCity(loaded.state);
        setSelectedEntityId(null);
        setOverlay('none');
        setSettingsOpen(false);
        setManagementOpen(false);
        setScreen('playing');
        window.setTimeout(() => viewportRef.current?.flyToPreset('overview'), 50);
        if (loaded.migratedFromV1) {
          pushToast('Legacy City Migrated', 'Your V1 city was expanded onto the 40×40 coastal plateau.', 'success');
        } else {
          pushToast('City Loaded', `Welcome back to ${loaded.state.cityName}.`, 'success');
        }
      } else if (loaded.corrupted) {
        cityAudio.playError();
        pushToast('Save Unreadable', 'That save slot could not be parsed cleanly.', 'warning');
      } else {
        pushToast('Slot Empty', 'No saved city found in that slot.', 'warning');
      }
    },
    [pushToast]
  );

  const handleSaveSlot = useCallback(
    (slotId = city.slotId) => {
      const result = saveCityToSlot(city, slotId);
      if (result.ok) {
        cityAudio.playClick();
        setCity((prev) => (prev.slotId === slotId ? prev : { ...prev, slotId }));
        refreshSaveSlots();
        pushToast('City Saved', `${city.cityName} saved to ${slotId.replace('slot_', 'Slot ')}.`, 'success');
      } else {
        cityAudio.playError();
        pushToast('Save Failed', result.error || 'Browser storage unavailable.', 'warning');
      }
    },
    [city, refreshSaveSlots, pushToast]
  );

  const handleDeleteSlot = useCallback(
    (slotId: string) => {
      deleteSaveSlot(slotId);
      refreshSaveSlots();
      pushToast('Slot Cleared', `Removed ${slotId.replace('slot_', 'Slot ')}.`, 'info');
    },
    [refreshSaveSlots, pushToast]
  );

  const handleUpdateSettings = useCallback((patch: Partial<GameSettings>) => {
    setCity((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const handleUpdatePolicies = useCallback((patch: Partial<PolicySettings>) => {
    setCity((prev) => recomputeCityMetrics({ ...prev, policies: { ...prev.policies, ...patch } }));
  }, []);

  const handlePlaceBuilding = useCallback(
    (gx: number, gz: number, type: BuildingTypeId, rot: 0 | 1 | 2 | 3) => {
      const def = BUILDING_CATALOG[type];
      if (!def) return;
      setCity((prev) => {
        const unlockedStage = prev.mode === 'sandbox' || prev.unlockedStages.includes(def.unlockStage);
        if (!unlockedStage) {
          cityAudio.playError();
          pushToast('Locked Structure', `Reach Stage ${def.unlockStage} to construct ${def.name}.`, 'warning');
          return prev;
        }
        if (prev.mode !== 'sandbox' && !isTileUnlocked(gx, gz, prev.unlockedQuadrants)) {
          cityAudio.playError();
          pushToast('Sector Locked', 'Expand into this sector via Manage → Land.', 'warning');
          return prev;
        }
        if (prev.entities.some((e) => e.gx === gx && e.gz === gz)) {
          cityAudio.playError();
          return prev;
        }
        if (!prev.unlimitedMoney && prev.money < def.cost) {
          cityAudio.playError();
          pushToast('Insufficient Funds', `${def.name} requires $${def.cost.toLocaleString()}.`, 'warning');
          return prev;
        }

        cityAudio.playBuild();
        const nextEntity = {
          id: makeEntityId(),
          type,
          gx,
          gz,
          rotation: rot,
          variant: (gx * 7 + gz * 13 + prev.entities.length) % 4,
          level: 1 as const,
          builtDay: prev.day,
          builtAt: Date.now(),
        };

        let nextTutorial = prev.tutorialStep;
        if (nextTutorial === 2 && (def.category === 'residential' || def.category === 'commercial')) {
          nextTutorial = 3;
        } else if (nextTutorial === 3 && def.category === 'utilities') {
          nextTutorial = 4;
        }

        return recomputeCityMetrics({
          ...prev,
          money: prev.unlimitedMoney ? prev.money : prev.money - def.cost,
          totalExpenses: prev.totalExpenses + (prev.unlimitedMoney ? 0 : def.cost),
          entities: [...prev.entities, nextEntity],
          tutorialStep: nextTutorial,
        });
      });
    },
    [pushToast]
  );

  const handlePlaceRoadLine = useCallback(
    (tiles: Array<{ gx: number; gz: number }>, type: BuildingTypeId) => {
      const def = BUILDING_CATALOG[type];
      if (!def || tiles.length === 0) return;

      setCity((prev) => {
        const unlockedStage = prev.mode === 'sandbox' || prev.unlockedStages.includes(def.unlockStage);
        if (!unlockedStage) {
          cityAudio.playError();
          pushToast('Locked Road', `Reach Stage ${def.unlockStage} for ${def.name}.`, 'warning');
          return prev;
        }

        const existingMap = new Map(prev.entities.map((e) => [`${e.gx},${e.gz}`, e]));
        const nextEntities = [...prev.entities];
        let spend = 0;
        let placed = 0;

        for (const t of tiles) {
          if (prev.mode !== 'sandbox' && !isTileUnlocked(t.gx, t.gz, prev.unlockedQuadrants)) continue;
          const key = `${t.gx},${t.gz}`;
          const existing = existingMap.get(key);
          if (existing) {
            if (isRoadType(existing.type) && existing.type !== type) {
              const exDef = BUILDING_CATALOG[existing.type];
              if ((def.roadTier ?? 0) > (exDef.roadTier ?? 0)) {
                const delta = Math.max(0, def.cost - exDef.cost);
                if (!prev.unlimitedMoney && spend + delta > prev.money) continue;
                const idx = nextEntities.findIndex((e) => e.id === existing.id);
                if (idx >= 0) {
                  nextEntities[idx] = { ...existing, type };
                  spend += delta;
                  placed += 1;
                }
              }
            }
            continue;
          }
          if (!prev.unlimitedMoney && spend + def.cost > prev.money) break;
          const newRoad = {
            id: makeEntityId('r'),
            type,
            gx: t.gx,
            gz: t.gz,
            rotation: 0 as const,
            variant: (t.gx + t.gz) % 4,
            level: 1 as const,
            builtDay: prev.day,
            builtAt: Date.now(),
          };
          nextEntities.push(newRoad);
          existingMap.set(key, newRoad);
          spend += def.cost;
          placed += 1;
        }

        if (placed === 0) {
          cityAudio.playError();
          return prev;
        }

        cityAudio.playRoadSnap();
        const nextTutorial = prev.tutorialStep === 1 ? 2 : prev.tutorialStep;
        return recomputeCityMetrics({
          ...prev,
          money: prev.unlimitedMoney ? prev.money : prev.money - spend,
          totalExpenses: prev.totalExpenses + (prev.unlimitedMoney ? 0 : spend),
          entities: nextEntities,
          tutorialStep: nextTutorial,
        });
      });
    },
    [pushToast]
  );

  const handleBulldoze = useCallback((gx: number, gz: number) => {
    setCity((prev) => {
      const idx = prev.entities.findIndex((e) => e.gx === gx && e.gz === gz);
      if (idx < 0) return prev;
      const target = prev.entities[idx];
      const refund = Math.round(BUILDING_CATALOG[target.type].cost * REFUND_RATE);
      const nextEntities = prev.entities.filter((_, i) => i !== idx);
      cityAudio.playDemolish();
      return recomputeCityMetrics({
        ...prev,
        money: prev.unlimitedMoney ? prev.money : prev.money + refund,
        entities: nextEntities,
      });
    });
  }, []);

  const handleUpgradeRoad = useCallback(
    (gx: number, gz: number) => {
      setCity((prev) => {
        const idx = prev.entities.findIndex((e) => e.gx === gx && e.gz === gz);
        if (idx < 0) return prev;
        const target = prev.entities[idx];
        if (!isRoadType(target.type)) return prev;
        const chainIdx = ROAD_UPGRADE_CHAIN.indexOf(target.type);
        if (chainIdx < 0 || chainIdx >= ROAD_UPGRADE_CHAIN.length - 1) {
          pushToast('Max Road Tier', 'This road is already at highway grade.', 'info');
          return prev;
        }
        const nextType = ROAD_UPGRADE_CHAIN[chainIdx + 1];
        const nextDef = BUILDING_CATALOG[nextType];
        const curDef = BUILDING_CATALOG[target.type];
        if (prev.mode !== 'sandbox' && !prev.unlockedStages.includes(nextDef.unlockStage)) {
          cityAudio.playError();
          pushToast('Road Tier Locked', `Unlock Stage ${nextDef.unlockStage} for ${nextDef.name}.`, 'warning');
          return prev;
        }
        const costDelta = Math.max(20, nextDef.cost - curDef.cost);
        if (!prev.unlimitedMoney && prev.money < costDelta) {
          cityAudio.playError();
          pushToast('Insufficient Funds', `Upgrading requires $${costDelta.toLocaleString()}.`, 'warning');
          return prev;
        }
        cityAudio.playRoadSnap();
        const nextEntities = [...prev.entities];
        nextEntities[idx] = { ...target, type: nextType };
        return recomputeCityMetrics({
          ...prev,
          money: prev.unlimitedMoney ? prev.money : prev.money - costDelta,
          entities: nextEntities,
        });
      });
    },
    [pushToast]
  );

  const handleAssignDistrict = useCallback((entityId: string, districtId: string) => {
    setCity((prev) =>
      recomputeCityMetrics({
        ...prev,
        entities: prev.entities.map((e) =>
          e.id === entityId ? { ...e, districtId: districtId || undefined } : e
        ),
      })
    );
  }, []);

  const handlePaintDistrict = useCallback(
    (gx: number, gz: number) => {
      setCity((prev) => {
        const idx = prev.entities.findIndex((e) => e.gx === gx && e.gz === gz);
        if (idx < 0 || prev.districts.length === 0) return prev;
        const target = prev.entities[idx];
        const activeDist = prev.districts[prev.districts.length - 1];
        cityAudio.playClick();
        const nextEntities = [...prev.entities];
        nextEntities[idx] = { ...target, districtId: activeDist.id };
        pushToast('Assigned District', `${BUILDING_CATALOG[target.type].shortName} → ${activeDist.name}`, 'info');
        return recomputeCityMetrics({ ...prev, entities: nextEntities });
      });
    },
    [pushToast]
  );

  const handleBuyQuadrant = useCallback(
    (quadrantId: string) => {
      const q = LAND_QUADRANTS.find((item) => item.id === quadrantId);
      if (!q) return;
      setCity((prev) => {
        if (prev.unlockedQuadrants.includes(q.id)) return prev;
        if (!prev.unlimitedMoney && prev.money < q.cost) {
          cityAudio.playError();
          pushToast('Insufficient Funds', `${q.name} costs $${q.cost.toLocaleString()}.`, 'warning');
          return prev;
        }
        cityAudio.playMilestone();
        pushToast('Sector Expanded', `${q.name} is now open for development!`, 'success');
        return {
          ...prev,
          money: prev.unlimitedMoney ? prev.money : prev.money - q.cost,
          unlockedQuadrants: [...prev.unlockedQuadrants, q.id],
        };
      });
    },
    [pushToast]
  );

  const handleTakeLoan = useCallback(() => {
    setCity((prev) => {
      if (prev.loanDebt >= MAX_LOAN_DEBT) return prev;
      const amount = Math.min(LOAN_INCREMENT, MAX_LOAN_DEBT - prev.loanDebt);
      cityAudio.playClick();
      pushToast('Bond Issued', `+$${amount.toLocaleString()} added to treasury.`, 'info');
      return recomputeCityMetrics({
        ...prev,
        money: prev.money + amount,
        loanDebt: prev.loanDebt + amount,
      });
    });
  }, [pushToast]);

  const handleRepayLoan = useCallback(() => {
    setCity((prev) => {
      if (prev.loanDebt <= 0) return prev;
      const amount = Math.min(LOAN_INCREMENT, prev.loanDebt);
      if (!prev.unlimitedMoney && prev.money < amount) return prev;
      cityAudio.playClick();
      pushToast('Bond Repaid', `Paid down $${amount.toLocaleString()} principal.`, 'success');
      return recomputeCityMetrics({
        ...prev,
        money: prev.unlimitedMoney ? prev.money : prev.money - amount,
        loanDebt: prev.loanDebt - amount,
      });
    });
  }, [pushToast]);

  const handleCreateDistrict = useCallback((name: string, color: string) => {
    cityAudio.playClick();
    setCity((prev) => ({
      ...prev,
      districts: [
        ...prev.districts,
        {
          id: `dist_${Date.now().toString(36)}`,
          name,
          color,
          taxMod: 0,
          ecoPolicy: false,
          highRiseBan: false,
          transitPriority: false,
        },
      ],
    }));
  }, []);

  const handleUpdateDistrict = useCallback((id: string, patch: Partial<District>) => {
    setCity((prev) =>
      recomputeCityMetrics({
        ...prev,
        districts: prev.districts.map((d) => (d.id === id ? { ...d, ...patch } : d)),
      })
    );
  }, []);

  const handleDeleteDistrict = useCallback((id: string) => {
    setCity((prev) =>
      recomputeCityMetrics({
        ...prev,
        districts: prev.districts.filter((d) => d.id !== id),
        entities: prev.entities.map((e) => (e.districtId === id ? { ...e, districtId: undefined } : e)),
      })
    );
  }, []);

  const handleTimeAdvance = useCallback((newTime: number) => {
    const now = performance.now();
    if (now - lastTimeUpdateRef.current < 650) return;
    lastTimeUpdateRef.current = now;
    setCity((prev) => ({
      ...prev,
      settings: { ...prev.settings, timeOfDay: newTime },
    }));
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      if (screen === 'title') {
        if (!inInput && !settingsOpen && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          startNewCareer('New Harbor');
        }
        return;
      }

      if (inInput) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        if (managementOpen) {
          setManagementOpen(false);
        } else if (settingsOpen) {
          setSettingsOpen(false);
        } else if (translatorOpen) {
          setTranslatorOpen(false);
        } else if (selectedEntityId) {
          setSelectedEntityId(null);
        } else {
          setScreen((prev) => (prev === 'playing' ? 'paused' : 'playing'));
        }
      } else if (e.key === 'p' || e.key === 'P') {
        setScreen((prev) => (prev === 'playing' ? 'paused' : 'playing'));
      } else if (e.key === 'r' || e.key === 'R') {
        setRotation((prev) => ((prev + 1) % 4) as 0 | 1 | 2 | 3);
      } else if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'm' || e.key === 'M') {
        setCity((prev) => ({
          ...prev,
          settings: { ...prev.settings, soundEnabled: !prev.settings.soundEnabled },
        }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, settingsOpen, managementOpen, translatorOpen, selectedEntityId, startNewCareer]);

  const viewportCallbacks = useMemo(
    () => ({
      onPlaceBuilding: handlePlaceBuilding,
      onPlaceRoadLine: handlePlaceRoadLine,
      onBulldoze: handleBulldoze,
      onUpgradeRoad: handleUpgradeRoad,
      onPaintDistrict: handlePaintDistrict,
      onSelectEntity: (id: string | null) => setSelectedEntityId(id),
      onHoverTile: setHoverInfo,
      onTimeAdvance: handleTimeAdvance,
    }),
    [
      handlePlaceBuilding,
      handlePlaceRoadLine,
      handleBulldoze,
      handleUpgradeRoad,
      handlePaintDistrict,
      handleTimeAdvance,
    ]
  );

  // Sync tutorial advance on return to camera/inspect? Handled gently via Next/Dismiss buttons
  const currentTip = city.tutorialStep >= 0 && city.tutorialStep < TUTORIAL_STEPS.length
    ? TUTORIAL_STEPS[city.tutorialStep]
    : null;

  return (
    <div className="relative w-screen h-screen overflow-hidden select-none bg-[#0b1624]">
      {/* Persistent Full-Viewport 3D Coastal City Engine */}
      <CityViewport
        ref={viewportRef}
        screen={screen}
        cityState={city}
        activeTool={activeTool}
        rotation={rotation}
        overlay={overlay}
        selectedEntityId={selectedEntityId}
        callbacks={viewportCallbacks}
      />

      {/* Title Screen Overlay */}
      {screen === 'title' && (
        <TitleScreen
          recentSave={recentSave}
          onStartNewCareer={startNewCareer}
          onContinue={(slotId) => handleLoadSlot(slotId || getMostRecentSaveSlot() || 'slot_1')}
          onStartSandbox={startSandbox}
          onStartScenario={startScenario}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {/* Active Gameplay HUD */}
      {screen !== 'title' && (
        <>
          <TopHud
            city={city}
            overlay={overlay}
            onChangeOverlay={(mode) => {
              cityAudio.playClick();
              setOverlay(mode);
            }}
            onSelectCameraPreset={(preset: CameraPreset) => {
              cityAudio.playClick();
              viewportRef.current?.flyToPreset(preset);
            }}
            onSetSpeed={(speed) => {
              cityAudio.playClick();
              handleUpdateSettings({ speed });
            }}
            onToggleMute={() =>
              handleUpdateSettings({ soundEnabled: !city.settings.soundEnabled })
            }
            onOpenDashboard={() => {
              cityAudio.playClick();
              setManagementTab('economy');
              setManagementOpen(true);
            }}
            onOpenTranslator={() => {
              cityAudio.playClick();
              setTranslatorOpen((prev) => !prev);
            }}
            onSaveNow={() => handleSaveSlot(city.slotId)}
            onOpenPause={() => {
              cityAudio.playClick();
              setScreen('paused');
            }}
          />

          <BuildDock
            city={city}
            activeCategory={activeCategory}
            onChangeCategory={(cat) => {
              cityAudio.playClick();
              setActiveCategory(cat);
            }}
            activeTool={activeTool}
            onSelectTool={(tool) => {
              cityAudio.playClick();
              setActiveTool(tool);
              if (tool !== 'inspect') setSelectedEntityId(null);
            }}
            rotation={rotation}
            onRotate={() => {
              cityAudio.playClick();
              setRotation((prev) => ((prev + 1) % 4) as 0 | 1 | 2 | 3);
            }}
            collapsed={dockCollapsed}
            onToggleCollapse={() => setDockCollapsed((prev) => !prev)}
            hoverInfo={hoverInfo}
          />

          {/* Compact non-blocking Mayor's Tip card (top-left below TopHud) */}
          {currentTip && screen === 'playing' && !managementOpen && !settingsOpen && (
            <div className="fixed left-3 top-[74px] sm:left-4 z-10 w-[min(300px,88vw)] mt-panel rounded-xl p-3 pointer-events-auto">
              <div className="flex items-start justify-between gap-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                  Mayor Guide · {city.tutorialStep + 1}/{TUTORIAL_STEPS.length}
                </div>
                <button
                  type="button"
                  aria-label="Dismiss guide"
                  onClick={() => setCity((prev) => ({ ...prev, tutorialStep: -1 }))}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[11px] text-slate-200 leading-snug mt-1">{currentTip}</p>
              <div className="flex items-center justify-end gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => setCity((prev) => ({ ...prev, tutorialStep: -1 }))}
                  className="text-[10px] font-semibold text-slate-400 hover:text-white"
                >
                  Skip
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCity((prev) => ({
                      ...prev,
                      tutorialStep: prev.tutorialStep + 1 >= TUTORIAL_STEPS.length ? -1 : prev.tutorialStep + 1,
                    }))
                  }
                  className="px-2 py-0.5 rounded bg-sky-500/25 text-sky-200 text-[10px] font-semibold hover:bg-sky-500/40"
                >
                  {city.tutorialStep + 1 >= TUTORIAL_STEPS.length ? 'Got it' : 'Next tip'}
                </button>
              </div>
            </div>
          )}

          {/* Contextual Building Inspector */}
          {selectedEntityId && screen === 'playing' && (
            <BuildingInspector
              city={city}
              entityId={selectedEntityId}
              onClose={() => setSelectedEntityId(null)}
              onFocus={(gx, gz) => viewportRef.current?.focusTile(gx, gz)}
              onBulldoze={handleBulldoze}
              onAssignDistrict={handleAssignDistrict}
            />
          )}
        </>
      )}

      {/* Notification Toasts */}
      {toasts.length > 0 && (
        <div className="fixed right-3 bottom-32 sm:right-4 sm:bottom-36 z-30 flex flex-col gap-2 w-[min(320px,90vw)] pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="mt-panel-elevated rounded-xl p-3 flex items-start gap-2.5 pointer-events-auto"
            >
              {t.tone === 'milestone' ? (
                <Sparkles className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              ) : t.tone === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
              ) : t.tone === 'warning' ? (
                <TriangleAlert className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
              ) : (
                <Info className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
              )}
              <div className="flex-1 min-w-0">
                <div className="text-xs font-bold text-white leading-tight">{t.title}</div>
                <div className="text-[11px] text-slate-300 leading-snug mt-0.5">{t.message}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modals & Drawers */}
      {managementOpen && (
        <ManagementModal
          city={city}
          initialTab={managementTab}
          onClose={() => setManagementOpen(false)}
          onUpdatePolicies={handleUpdatePolicies}
          onTakeLoan={handleTakeLoan}
          onRepayLoan={handleRepayLoan}
          onBuyQuadrant={handleBuyQuadrant}
          onCreateDistrict={handleCreateDistrict}
          onUpdateDistrict={handleUpdateDistrict}
          onDeleteDistrict={handleDeleteDistrict}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          settings={city.settings}
          saveSlots={saveSlots}
          inGame={screen !== 'title'}
          onUpdateSettings={handleUpdateSettings}
          onSaveSlot={handleSaveSlot}
          onLoadSlot={handleLoadSlot}
          onDeleteSlot={handleDeleteSlot}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {translatorOpen && screen !== 'title' && (
        <LiveTranslatorDrawer onClose={() => setTranslatorOpen(false)} />
      )}

      {screen === 'paused' && !managementOpen && !settingsOpen && (
        <PauseMenu
          cityName={city.cityName}
          day={city.day}
          population={city.population}
          onResume={() => setScreen('playing')}
          onSave={() => handleSaveSlot(city.slotId)}
          onOpenSettings={() => setSettingsOpen(true)}
          onReturnToTitle={() => {
            setTranslatorOpen(false);
            setSelectedEntityId(null);
            setScreen('title');
          }}
        />
      )}
    </div>
  );
}
