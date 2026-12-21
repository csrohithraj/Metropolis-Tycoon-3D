import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { CameraPreset, CityState, OverlayMode, ScreenState, ToolId } from '../game/types';
import { CityViewportEngine, EngineCallbacks } from '../engine/CityViewportEngine';

export interface CityViewportHandle {
  flyToPreset: (preset: CameraPreset) => void;
  focusTile: (gx: number, gz: number) => void;
}

interface CityViewportProps {
  screen: ScreenState;
  cityState: CityState;
  activeTool: ToolId;
  rotation: 0 | 1 | 2 | 3;
  overlay: OverlayMode;
  selectedEntityId: string | null;
  callbacks: EngineCallbacks;
}

export const CityViewport = forwardRef<CityViewportHandle, CityViewportProps>(
  ({ screen, cityState, activeTool, rotation, overlay, selectedEntityId, callbacks }, ref) => {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const engineRef = useRef<CityViewportEngine | null>(null);
    const callbacksRef = useRef<EngineCallbacks>(callbacks);
    callbacksRef.current = callbacks;

    useEffect(() => {
      if (!mountRef.current) return;
      const engine = new CityViewportEngine(mountRef.current, {
        onPlaceBuilding: (...args) => callbacksRef.current.onPlaceBuilding(...args),
        onPlaceRoadLine: (...args) => callbacksRef.current.onPlaceRoadLine(...args),
        onBulldoze: (...args) => callbacksRef.current.onBulldoze(...args),
        onUpgradeRoad: (...args) => callbacksRef.current.onUpgradeRoad(...args),
        onPaintDistrict: (...args) => callbacksRef.current.onPaintDistrict(...args),
        onSelectEntity: (...args) => callbacksRef.current.onSelectEntity(...args),
        onHoverTile: (...args) => callbacksRef.current.onHoverTile(...args),
        onTimeAdvance: (...args) => callbacksRef.current.onTimeAdvance(...args),
      });
      engineRef.current = engine;
      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    }, []);

    useEffect(() => {
      engineRef.current?.syncState(screen, cityState, activeTool, rotation, overlay, selectedEntityId);
    }, [screen, cityState, activeTool, rotation, overlay, selectedEntityId]);

    useImperativeHandle(ref, () => ({
      flyToPreset: (preset) => engineRef.current?.flyToPreset(preset),
      focusTile: (gx, gz) => engineRef.current?.focusTile(gx, gz),
    }));

    return (
      <div
        ref={mountRef}
        data-testid="city-canvas-mount"
        className="fixed inset-0 w-full h-full overflow-hidden"
        aria-label="Metropolis Tycoon 3D city viewport"
      />
    );
  }
);

CityViewport.displayName = 'CityViewport';
