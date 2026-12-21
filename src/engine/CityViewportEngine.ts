import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BUILDING_CATALOG, GRID_SIZE, TILE_SIZE, WORLD_HALF, isRoadType } from '../game/catalog';
import {
  buildEntityMap,
  computeRoadDragLine,
  getRoadMask,
  gridToWorld,
  isInsideGrid,
  isTileUnlocked,
  terrainHeightAt,
  tileKey,
  worldToGrid,
} from '../game/grid';
import { RoadGraph, buildRoadGraph, findRoadPath } from '../game/roadGraph';
import { createShowcaseCityEntities } from '../game/simulation';
import {
  BuildingTypeId,
  CameraPreset,
  CityState,
  OverlayMode,
  PlacedEntity,
  QualityPreset,
  ScreenState,
  ToolId,
  WeatherMode,
} from '../game/types';
import { buildStructureMesh, buildVehicleMesh, sharedGeo } from './buildingBuilder';
import { CityMaterialLibrary, createCityMaterials } from './materials';
import { ProceduralTexturePack, createProceduralTexturePack } from './textures';

export interface EngineCallbacks {
  onPlaceBuilding: (gx: number, gz: number, type: BuildingTypeId, rotation: 0 | 1 | 2 | 3) => void;
  onPlaceRoadLine: (tiles: Array<{ gx: number; gz: number }>, type: BuildingTypeId) => void;
  onBulldoze: (gx: number, gz: number) => void;
  onUpgradeRoad: (gx: number, gz: number) => void;
  onPaintDistrict: (gx: number, gz: number) => void;
  onSelectEntity: (entityId: string | null) => void;
  onHoverTile: (info: { gx: number; gz: number; valid: boolean; cost?: number; dragCount?: number; locked?: boolean } | null) => void;
  onTimeAdvance: (newTimeOfDay: number) => void;
}

interface VehicleAgent {
  mesh: THREE.Group;
  path: string[];
  segIdx: number;
  segT: number;
  speed: number;
  laneOffset: number;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
}

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _color = new THREE.Color();
const _daySky = new THREE.Color(0x88b8e0);
const _sunsetSky = new THREE.Color(0xe6956a);
const _nightSky = new THREE.Color(0x060f1e);
const _stormSky = new THREE.Color(0x1f2b3a);
const _sunColorDay = new THREE.Color(0xfff4dc);
const _sunColorSunset = new THREE.Color(0xff9f5a);
const _sunColorNight = new THREE.Color(0x6b93d6);

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererStr = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return true;
  }
}

export class CityViewportEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private texPack: ProceduralTexturePack;
  private mats: CityMaterialLibrary;
  private isSoftwareGl: boolean;
  private maxAniso: number;
  private callbacks: EngineCallbacks;

  private entitiesGroup = new THREE.Group();
  private showcaseGroup = new THREE.Group();
  private overlayGroup = new THREE.Group();
  private previewGroup = new THREE.Group();
  private trafficGroup = new THREE.Group();
  private lockBordersGroup = new THREE.Group();
  private gridLines: THREE.LineSegments | null = null;
  private oceanMesh: THREE.Mesh | null = null;
  private cloudsMesh: THREE.InstancedMesh | null = null;
  private cloudData: Array<{ x: number; y: number; z: number; sx: number; sz: number; speed: number }> = [];
  private starsPoints: THREE.Points | null = null;
  private rainLines: THREE.LineSegments | null = null;
  private rainPos: Float32Array | null = null;
  private selectionRing: THREE.Mesh;

  // Particle ring buffer
  private particles: Particle[] = [];
  private particleMesh: THREE.InstancedMesh;
  private particleCursor = 0;

  // Entity meshes mapped by id + signature to minimize rebuilds
  private entityMeshes = new Map<string, { group: THREE.Group; sig: string; spawnTime: number }>();
  private vehicles: VehicleAgent[] = [];
  private showcaseVehicles: VehicleAgent[] = [];
  private roadGraph: RoadGraph = { nodes: new Map(), keys: [] };
  private showcaseGraph: RoadGraph = { nodes: new Map(), keys: [] };

  // State mirror (never drives React renders at 60Hz)
  private screen: ScreenState = 'title';
  private activeTool: ToolId = 'inspect';
  private rotation: 0 | 1 | 2 | 3 = 0;
  private overlay: OverlayMode = 'none';
  private cityState: CityState | null = null;
  private selectedEntityId: string | null = null;
  private timeOfDay = 10.2;
  private weather: WeatherMode = 'clear';
  private lastQuality: QualityPreset = 'high';
  private lastTimeEmit = 0;

  // Input / Raycast state
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private pointerNDC = new THREE.Vector2();
  private hoverTile: { gx: number; gz: number } | null = null;
  private isDraggingRoad = false;
  private dragStartTile: { gx: number; gz: number } | null = null;
  private lastPreviewKey = '';
  private pointerDownPos = { x: 0, y: 0 };
  private heldKeys = new Set<string>();
  private cameraTargetGoal: THREE.Vector3 | null = null;
  private cameraPosGoal: THREE.Vector3 | null = null;
  private cinematicActive = false;

  // Loop management
  private frameId = 0;
  private disposed = false;
  private lastFrameMs = performance.now();
  private elapsedSec = 0;
  private resizeObserver: ResizeObserver;
  private showcaseEntities: PlacedEntity[] = [];

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = _daySky.clone();
    this.scene.fog = new THREE.FogExp2(0x9bc4e6, 0.0042);

    // Zero-dependency procedural studio reflection environment
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.5, 520);
    this.camera.position.set(42, 34, 58);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI * 0.46;
    this.controls.minPolarAngle = 0.18;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 148;
    this.controls.target.set(0, 0, 8);
    this.controls.addEventListener('start', () => {
      this.cameraPosGoal = null;
      this.cameraTargetGoal = null;
      this.cinematicActive = false;
    });

    // Three-point outdoor warm/cool lighting rig (1 shadow caster)
    this.hemiLight = new THREE.HemisphereLight(0xaad2f5, 0x56644a, 0.92);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4dc, 2.25);
    this.sunLight.position.set(54, 72, 40);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 220;
    const d = 62;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Subtle cool rim light opposite sun
    const rimLight = new THREE.DirectionalLight(0x7fb4e8, 0.45);
    rimLight.position.set(-55, 28, -45);
    this.scene.add(rimLight);

    this.texPack = createProceduralTexturePack(this.maxAniso);
    this.mats = createCityMaterials(this.texPack);

    // Build natural coastal world, terrain, ocean, forests, clouds, stars, rain
    this.buildWorldTerrain();
    this.buildOcean();
    this.buildSurroundingForest();
    this.buildClouds();
    this.buildStars();
    this.buildRain();
    this.buildGridLines();

    // Selection indicator ring
    const selGeo = new THREE.RingGeometry(TILE_SIZE * 0.48, TILE_SIZE * 0.56, 4);
    selGeo.rotateX(-Math.PI / 2);
    selGeo.rotateY(Math.PI / 4);
    const selMat = new THREE.MeshBasicMaterial({
      color: 0x5cb3ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.selectionRing = new THREE.Mesh(selGeo, selMat);
    this.selectionRing.position.y = 0.14;
    this.selectionRing.visible = false;
    this.scene.add(this.selectionRing);

    // Pooled particle burst system (construction dust / demolition debris)
    const maxParticles = 96;
    const pMat = new THREE.MeshBasicMaterial({ color: 0xebe6dc, transparent: true, opacity: 0.72 });
    this.particleMesh = new THREE.InstancedMesh(sharedGeo.box, pMat, maxParticles);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < maxParticles; i++) {
      this.particles.push({ x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, size: 0 });
      _mat4.makeTranslation(0, -50, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
    }
    this.scene.add(this.particleMesh);

    this.scene.add(this.lockBordersGroup);
    this.scene.add(this.entitiesGroup);
    this.scene.add(this.showcaseGroup);
    this.scene.add(this.overlayGroup);
    this.scene.add(this.previewGroup);
    this.scene.add(this.trafficGroup);

    // Build Showcase City for Title Screen flyover
    this.buildShowcaseCity();

    // Event bindings
    this.bindEvents();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.applyLightingAndWeather();
    this.tick();
  }

  private buildWorldTerrain(): void {
    const size = 280;
    const segs = 96;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cMeadow = new THREE.Color(0x5e8a4e);
    const cPlateau = new THREE.Color(0x699457);
    const cSand = new THREE.Color(0xd1c19c);
    const cRock = new THREE.Color(0x6d757c);
    const cPeak = new THREE.Color(0x9eaab2);
    const cForestFloor = new THREE.Color(0x466d40);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = terrainHeightAt(x, z);
      pos.setY(i, y);

      if (Math.abs(x) <= WORLD_HALF + 0.5 && Math.abs(z) <= WORLD_HALF + 0.5) {
        tmp.copy(cPlateau);
      } else if (y < -0.25) {
        tmp.copy(cSand);
      } else if (y < 1.2) {
        tmp.lerpColors(cSand, cMeadow, Math.max(0, (y + 0.25) / 1.45));
      } else if (y < 6.5) {
        tmp.lerpColors(cMeadow, cForestFloor, (y - 1.2) / 5.3);
      } else if (y < 13.5) {
        tmp.lerpColors(cForestFloor, cRock, (y - 6.5) / 7.0);
      } else {
        tmp.lerpColors(cRock, cPeak, Math.min(1, (y - 13.5) / 7.0));
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: this.texPack.grassMap,
      bumpMap: this.texPack.grassBump,
      bumpScale: 0.12,
      roughness: 0.94,
      metalness: 0.0,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.scene.add(mesh);

    // Subtle stone seawall promenade rim along southern coastline edge (+Z)
    const wallMat = this.mats.concreteLight;
    const wall = new THREE.Mesh(sharedGeo.box, wallMat);
    wall.scale.set(WORLD_HALF * 2 + 2, 1.4, 1.6);
    wall.position.set(0, -0.58, WORLD_HALF + 0.9);
    wall.receiveShadow = true;
    this.scene.add(wall);
  }

  private buildOcean(): void {
    const geo = new THREE.PlaneGeometry(520, 520, 24, 24);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0x1c6999,
      roughness: 0.16,
      metalness: 0.25,
      clearcoat: 0.9,
      clearcoatRoughness: 0.14,
      transparent: true,
      opacity: 0.92,
    });
    const water = new THREE.Mesh(geo, mat);
    water.position.y = -1.65;
    water.receiveShadow = true;
    this.scene.add(water);
    this.oceanMesh = water;
  }

  private buildSurroundingForest(): void {
    const positions: Array<{ x: number; y: number; z: number; s: number; rot: number; tint: number }> = [];
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 420; i++) {
      const x = (rand() - 0.5) * 210;
      const z = (rand() - 0.5) * 210;
      // Keep buildable plateau clear
      if (Math.abs(x) < WORLD_HALF + 4.5 && Math.abs(z) < WORLD_HALF + 4.5) continue;
      // Keep highway entrance corridor clear
      if (z < -WORLD_HALF && Math.abs(x - (-TILE_SIZE * 0.5)) < 6) continue;
      const y = terrainHeightAt(x, z);
      if (y < 0.25 || y > 11.5) continue;
      positions.push({ x, y, z, s: 0.78 + rand() * 0.82, rot: rand() * Math.PI * 2, tint: rand() });
    }

    const trunkMesh = new THREE.InstancedMesh(sharedGeo.cylLow, this.mats.bark, positions.length);
    const canopyMesh = new THREE.InstancedMesh(sharedGeo.cone, this.mats.foliagePine, positions.length);
    const canopyTop = new THREE.InstancedMesh(sharedGeo.cone, this.mats.foliagePine, positions.length);
    const dummy = new THREE.Object3D();

    positions.forEach((p, idx) => {
      dummy.position.set(p.x, p.y + 0.55 * p.s, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.set(0.18 * p.s, 1.1 * p.s, 0.18 * p.s);
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, p.y + 1.65 * p.s, p.z);
      dummy.scale.set(0.95 * p.s, 2.0 * p.s, 0.95 * p.s);
      dummy.updateMatrix();
      canopyMesh.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, p.y + 2.55 * p.s, p.z);
      dummy.scale.set(0.68 * p.s, 1.55 * p.s, 0.68 * p.s);
      dummy.updateMatrix();
      canopyTop.setMatrixAt(idx, dummy.matrix);

      _color.setHSL(0.32 + p.tint * 0.06, 0.36, 0.26 + p.tint * 0.12);
      canopyMesh.setColorAt(idx, _color);
      canopyTop.setColorAt(idx, _color.offsetHSL(0, 0, 0.04));
    });

    trunkMesh.computeBoundingSphere();
    canopyMesh.computeBoundingSphere();
    canopyTop.computeBoundingSphere();
    this.scene.add(trunkMesh, canopyMesh, canopyTop);
  }

  private buildClouds(): void {
    const count = 20;
    const mat = new THREE.MeshStandardMaterial({
      color: 0xf4f7fb,
      roughness: 0.96,
      metalness: 0.0,
      transparent: true,
      opacity: 0.72,
    });
    const inst = new THREE.InstancedMesh(sharedGeo.sphere, mat, count);
    inst.frustumCulled = false;
    for (let i = 0; i < count; i++) {
      this.cloudData.push({
        x: (Math.random() - 0.5) * 240,
        y: 36 + Math.random() * 14,
        z: (Math.random() - 0.5) * 200 - 15,
        sx: 7 + Math.random() * 9,
        sz: 4.5 + Math.random() * 5,
        speed: 0.9 + Math.random() * 1.4,
      });
    }
    this.cloudsMesh = inst;
    this.scene.add(inst);
  }

  private buildStars(): void {
    const count = 380;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 185 + Math.random() * 60;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.42;
      pos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      pos[i * 3 + 1] = Math.cos(phi) * r;
      pos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xe8f1ff, size: 1.4, transparent: true, opacity: 0, fog: false });
    this.starsPoints = new THREE.Points(geo, mat);
    this.scene.add(this.starsPoints);
  }

  private buildRain(): void {
    const drops = 500;
    const arr = new Float32Array(drops * 6);
    for (let i = 0; i < drops; i++) {
      const x = (Math.random() - 0.5) * 115;
      const y = Math.random() * 44;
      const z = (Math.random() - 0.5) * 115;
      arr[i * 6] = x;
      arr[i * 6 + 1] = y;
      arr[i * 6 + 2] = z;
      arr[i * 6 + 3] = x - 0.35;
      arr[i * 6 + 4] = y - 1.9;
      arr[i * 6 + 5] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xc2ddf5, transparent: true, opacity: 0.42 });
    this.rainLines = new THREE.LineSegments(geo, mat);
    this.rainLines.visible = false;
    this.rainPos = arr;
    this.scene.add(this.rainLines);
  }

  private buildGridLines(): void {
    const verts: number[] = [];
    for (let i = 0; i <= GRID_SIZE; i++) {
      const p = -WORLD_HALF + i * TILE_SIZE;
      verts.push(-WORLD_HALF, 0.015, p, WORLD_HALF, 0.015, p);
      verts.push(p, 0.015, -WORLD_HALF, p, 0.015, WORLD_HALF);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xdcebf8, transparent: true, opacity: 0.14 });
    this.gridLines = new THREE.LineSegments(geo, mat);
    this.scene.add(this.gridLines);
  }

  private buildShowcaseCity(): void {
    this.showcaseEntities = createShowcaseCityEntities();
    const map = buildEntityMap(this.showcaseEntities);
    this.showcaseGraph = buildRoadGraph(this.showcaseEntities);
    for (const ent of this.showcaseEntities) {
      const mask = isRoadType(ent.type) ? getRoadMask(ent.gx, ent.gz, map) : null;
      const g = buildStructureMesh(ent, this.mats, this.texPack, mask, this.maxAniso);
      const wp = gridToWorld(ent.gx, ent.gz);
      g.position.set(wp.x, 0, wp.z);
      g.rotation.y = ent.rotation * (Math.PI / 2);
      this.showcaseGroup.add(g);
    }
    this.rebuildVehicles(this.showcaseGraph, this.showcaseVehicles, 26);
  }

  private rebuildVehicles(graph: RoadGraph, bucket: VehicleAgent[], targetCount: number): void {
    // Clear existing
    for (const v of bucket) {
      this.trafficGroup.remove(v.mesh);
    }
    bucket.length = 0;

    if (graph.keys.length < 3) return;
    const count = Math.min(targetCount, Math.max(4, Math.floor(graph.keys.length * 0.45)));
    const palette = [0xd94848, 0xf2f4f7, 0x3b72b5, 0x2a8c76, 0x5c6875, 0xe8a838, 0x9b5de5];
    const kinds: Array<'sedan' | 'taxi' | 'bus' | 'truck'> = ['sedan', 'sedan', 'sedan', 'taxi', 'bus', 'truck'];

    for (let i = 0; i < count; i++) {
      const kind = kinds[i % kinds.length];
      const color = kind === 'taxi' ? 0xf2c12e : kind === 'bus' ? 0x2f86c7 : palette[i % palette.length];
      const startKey = graph.keys[(i * 7) % graph.keys.length];
      const endKey = graph.keys[(i * 13 + 5) % graph.keys.length];
      const path = findRoadPath(graph, startKey, endKey);
      if (path.length < 2) continue;

      const mesh = buildVehicleMesh(kind, color, this.mats);
      this.trafficGroup.add(mesh);
      bucket.push({
        mesh,
        path,
        segIdx: 0,
        segT: Math.random(),
        speed: kind === 'bus' ? 2.8 : kind === 'truck' ? 2.5 : 3.6 + Math.random() * 1.1,
        laneOffset: 0.36,
      });
    }
  }

  private spawnBurst(worldX: number, worldZ: number, colorHex: number, count = 14): void {
    const pMat = this.particleMesh.material as THREE.MeshBasicMaterial;
    pMat.color.setHex(colorHex);
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particles.length;
      const angle = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 3.8;
      p.x = worldX + (Math.random() - 0.5) * 1.2;
      p.y = 0.25 + Math.random() * 0.6;
      p.z = worldZ + (Math.random() - 0.5) * 1.2;
      p.vx = Math.cos(angle) * spd;
      p.vy = 2.4 + Math.random() * 3.2;
      p.vz = Math.sin(angle) * spd;
      p.life = 0.45 + Math.random() * 0.35;
      p.maxLife = p.life;
      p.size = 0.14 + Math.random() * 0.16;
    }
  }

  public syncState(
    screen: ScreenState,
    city: CityState,
    tool: ToolId,
    rotation: 0 | 1 | 2 | 3,
    overlay: OverlayMode,
    selectedEntityId: string | null
  ): void {
    const screenChanged = screen !== this.screen;
    this.screen = screen;
    this.activeTool = tool;
    this.rotation = rotation;
    this.overlay = overlay;
    this.selectedEntityId = selectedEntityId;
    this.timeOfDay = city.settings.timeOfDay;
    this.weather = city.settings.weather;

    const showShowcase = screen === 'title';
    this.showcaseGroup.visible = showShowcase;
    this.entitiesGroup.visible = !showShowcase;
    this.lockBordersGroup.visible = !showShowcase;

    if (this.gridLines) {
      this.gridLines.visible = !showShowcase && city.settings.showGrid;
    }

    if (city.settings.quality !== this.lastQuality) {
      this.lastQuality = city.settings.quality;
      this.applyQualityPreset(city.settings.quality);
    }

    if (screenChanged && screen === 'playing') {
      this.cinematicActive = false;
      this.flyToPreset('overview');
    }

    // Reconcile live city building meshes
    const prevEntities = this.cityState?.entities ?? [];
    this.cityState = city;

    if (!showShowcase) {
      this.reconcileCityMeshes(city);
      this.rebuildLockBorders(city);
      this.rebuildOverlayVisuals(city);
      this.updateSelectionRing(city, selectedEntityId);

      // Rebuild road graph + traffic only if entity count changed
      if (prevEntities.length !== city.entities.length || this.roadGraph.keys.length === 0) {
        this.roadGraph = buildRoadGraph(city.entities);
        const targetCars = Math.min(34, Math.max(4, Math.floor(city.population / 18) + 4));
        this.rebuildVehicles(this.roadGraph, this.vehicles, targetCars);
      }
      // Show active city traffic vs showcase traffic
      for (const v of this.showcaseVehicles) v.mesh.visible = false;
      for (const v of this.vehicles) v.mesh.visible = true;
    } else {
      for (const v of this.showcaseVehicles) v.mesh.visible = true;
      for (const v of this.vehicles) v.mesh.visible = false;
    }

    this.applyLightingAndWeather();
  }

  private applyQualityPreset(q: QualityPreset): void {
    if (this.isSoftwareGl) return;
    if (q === 'low') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
    } else if (q === 'medium') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
      this.renderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
    } else if (q === 'high') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
      this.renderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.renderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
    }
  }

  private reconcileCityMeshes(city: CityState): void {
    const entityMap = buildEntityMap(city.entities);
    const keepIds = new Set<string>();

    for (const ent of city.entities) {
      keepIds.add(ent.id);
      const isRoad = isRoadType(ent.type);
      const mask = isRoad ? getRoadMask(ent.gx, ent.gz, entityMap) : null;
      const sig = isRoad && mask
        ? `${ent.type}_${ent.level}_${Number(mask.n)}${Number(mask.e)}${Number(mask.s)}${Number(mask.w)}`
        : `${ent.type}_${ent.level}_${ent.rotation}_${ent.variant}`;

      const existing = this.entityMeshes.get(ent.id);
      if (existing && existing.sig === sig) continue;

      if (existing) {
        this.disposeObject(existing.group);
        this.entitiesGroup.remove(existing.group);
      }

      const g = buildStructureMesh(ent, this.mats, this.texPack, mask, this.maxAniso);
      const wp = gridToWorld(ent.gx, ent.gz);
      g.position.set(wp.x, 0, wp.z);
      if (!isRoad) {
        g.rotation.y = ent.rotation * (Math.PI / 2);
      }
      const isFresh = existing ? existing.sig.split('_')[1] !== String(ent.level) : ent.builtAt > 0;
      if (isFresh) {
        g.scale.set(1, 0.2, 1);
        this.spawnBurst(wp.x, wp.z, isRoad ? 0x9aa6b4 : 0xe8e0d2, isRoad ? 6 : 12);
      }
      this.entitiesGroup.add(g);
      this.entityMeshes.set(ent.id, { group: g, sig, spawnTime: isFresh ? this.elapsedSec : -10 });
    }

    for (const [id, rec] of this.entityMeshes.entries()) {
      if (!keepIds.has(id)) {
        this.spawnBurst(rec.group.position.x, rec.group.position.z, 0xd9a87c, 12);
        this.disposeObject(rec.group);
        this.entitiesGroup.remove(rec.group);
        this.entityMeshes.delete(id);
      }
    }
  }

  private rebuildLockBorders(city: CityState): void {
    while (this.lockBordersGroup.children.length > 0) {
      const c = this.lockBordersGroup.children.pop()!;
      this.disposeObject(c);
    }

    // Subtle shaded overlay over locked outer expansion sectors
    const sectors = [
      { id: 'north', xMin: 10, xMax: 29, zMin: 0, zMax: 9 },
      { id: 'south', xMin: 10, xMax: 29, zMin: 30, zMax: 39 },
      { id: 'west', xMin: 0, xMax: 9, zMin: 0, zMax: 39 },
      { id: 'east', xMin: 30, xMax: 39, zMin: 0, zMax: 39 },
    ];
    for (const s of sectors) {
      if (city.unlockedQuadrants.includes(s.id)) continue;
      const w = (s.xMax - s.xMin + 1) * TILE_SIZE;
      const d = (s.zMax - s.zMin + 1) * TILE_SIZE;
      const cx = -WORLD_HALF + (s.xMin + (s.xMax - s.xMin + 1) / 2) * TILE_SIZE;
      const cz = -WORLD_HALF + (s.zMin + (s.zMax - s.zMin + 1) / 2) * TILE_SIZE;
      const mat = new THREE.MeshBasicMaterial({
        color: 0x0e1d2f,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      });
      const plane = new THREE.Mesh(sharedGeo.plane, mat);
      plane.rotation.x = -Math.PI / 2;
      plane.scale.set(w, d, 1);
      plane.position.set(cx, 0.04, cz);
      plane.userData.disposeMaterial = true;
      this.lockBordersGroup.add(plane);
    }
  }

  private rebuildOverlayVisuals(city: CityState): void {
    while (this.overlayGroup.children.length > 0) {
      const c = this.overlayGroup.children.pop()!;
      this.disposeObject(c);
    }
    if (this.overlay === 'none') return;

    for (const ent of city.entities) {
      const key = tileKey(ent.gx, ent.gz);
      const m = city.tileMetrics[key];
      if (!m) continue;
      let val = -1;
      let col = 0x4caf50;

      if (this.overlay === 'traffic' && isRoadType(ent.type)) {
        val = Math.min(1, m.trafficLoad);
        col = val < 0.45 ? 0x3ad17e : val < 0.8 ? 0xf2b84b : 0xf05252;
      } else if (this.overlay === 'land_value') {
        val = m.landValue / 100;
        col = val > 0.65 ? 0x32d1c4 : val > 0.42 ? 0x5aa7f5 : 0x7b8ea3;
      } else if (this.overlay === 'happiness') {
        val = m.happiness / 100;
        col = val > 0.68 ? 0x47d484 : val > 0.45 ? 0xf2c14e : 0xf05252;
      } else if (this.overlay === 'power') {
        col = m.hasPower ? 0xf5dc56 : 0xe54848;
        val = 1;
      } else if (this.overlay === 'water') {
        col = m.hasWater ? 0x3db9ff : 0xe54848;
        val = 1;
      } else if (this.overlay === 'pollution') {
        if (m.pollution < 4) continue;
        val = Math.min(1, m.pollution / 70);
        col = val > 0.55 ? 0xb55733 : 0xdca549;
      } else if (this.overlay === 'healthcare') {
        col = m.healthcare > 30 ? 0xf06e6e : 0x485666;
        val = m.healthcare / 100;
      } else if (this.overlay === 'education') {
        col = m.education > 30 ? 0xf5b942 : 0x485666;
        val = m.education / 100;
      } else if (this.overlay === 'safety') {
        col = m.safety > 30 ? 0x5c8dff : 0x485666;
        val = m.safety / 100;
      } else {
        continue;
      }

      const mat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.45 + Math.max(0, Math.min(0.32, val * 0.25)),
        depthWrite: false,
      });
      const tile = new THREE.Mesh(sharedGeo.plane, mat);
      tile.rotation.x = -Math.PI / 2;
      tile.scale.set(TILE_SIZE * 0.96, TILE_SIZE * 0.96, 1);
      const wp = gridToWorld(ent.gx, ent.gz);
      tile.position.set(wp.x, isRoadType(ent.type) ? 0.08 : 0.14, wp.z);
      tile.userData.disposeMaterial = true;
      this.overlayGroup.add(tile);
    }
  }

  private updateSelectionRing(city: CityState, id: string | null): void {
    if (!id) {
      this.selectionRing.visible = false;
      return;
    }
    const ent = city.entities.find((e) => e.id === id);
    if (!ent) {
      this.selectionRing.visible = false;
      return;
    }
    const wp = gridToWorld(ent.gx, ent.gz);
    this.selectionRing.position.set(wp.x, 0.14, wp.z);
    this.selectionRing.visible = true;
  }

  public flyToPreset(preset: CameraPreset): void {
    if (preset === 'cinematic') {
      this.cinematicActive = true;
      return;
    }
    this.cinematicActive = false;
    if (preset === 'overview') {
      this.cameraTargetGoal = new THREE.Vector3(0, 0, 2);
      this.cameraPosGoal = new THREE.Vector3(34, 34, 46);
    } else if (preset === 'downtown') {
      this.cameraTargetGoal = new THREE.Vector3(0, 2, -2);
      this.cameraPosGoal = new THREE.Vector3(20, 14, 24);
    } else if (preset === 'waterfront') {
      this.cameraTargetGoal = new THREE.Vector3(0, 0, 22);
      this.cameraPosGoal = new THREE.Vector3(28, 12, 54);
    } else if (preset === 'street') {
      this.cameraTargetGoal = new THREE.Vector3(0, 1.5, 4);
      this.cameraPosGoal = new THREE.Vector3(10, 4.5, 18);
    }
  }

  public focusTile(gx: number, gz: number): void {
    const wp = gridToWorld(gx, gz);
    this.cinematicActive = false;
    this.cameraTargetGoal = new THREE.Vector3(wp.x, 1, wp.z);
    this.cameraPosGoal = new THREE.Vector3(wp.x + 14, 12, wp.z + 18);
  }

  private applyLightingAndWeather(): void {
    const t = ((this.timeOfDay % 24) + 24) % 24;
    // Sun elevation arc (peaks at 12:00)
    const angle = ((t - 6) / 12) * Math.PI;
    const sunElev = Math.sin(angle);
    const sunX = Math.cos(angle) * 78;
    const sunY = Math.max(-18, sunElev * 78);
    const sunZ = 42;
    this.sunLight.position.set(sunX, sunY, sunZ);

    const dayFactor = THREE.MathUtils.clamp((sunElev + 0.14) / 0.55, 0, 1);
    const sunsetFactor = THREE.MathUtils.clamp(1 - Math.abs(sunElev - 0.06) / 0.28, 0, 1);
    const nightFactor = 1 - dayFactor;

    const overcastFactor =
      this.weather === 'storm' ? 0.85 : this.weather === 'rain' ? 0.65 : this.weather === 'overcast' ? 0.45 : 0;

    // Sky & fog color blend
    _color.copy(_nightSky).lerp(_daySky, dayFactor).lerp(_sunsetSky, sunsetFactor * 0.65);
    if (overcastFactor > 0) _color.lerp(_stormSky, overcastFactor * (0.45 + 0.5 * dayFactor));
    this.scene.background = _color.clone();
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(_color);
      this.scene.fog.density = 0.0036 + overcastFactor * 0.0052 + nightFactor * 0.0012;
    }

    // Light colors & intensities
    this.sunLight.color.copy(_sunColorNight).lerp(_sunColorDay, dayFactor).lerp(_sunColorSunset, sunsetFactor * 0.72);
    this.sunLight.intensity = (0.2 + dayFactor * 2.05) * (1 - overcastFactor * 0.56);
    this.hemiLight.intensity = (0.11 + dayFactor * 0.74) * (1 - overcastFactor * 0.25);
    this.scene.environmentIntensity = (0.14 + dayFactor * 0.72) * (1 - overcastFactor * 0.22);

    // Night emissive windows, lamps, stars
    this.mats.setNightIntensity(nightFactor + overcastFactor * 0.25);
    if (this.starsPoints) {
      (this.starsPoints.material as THREE.PointsMaterial).opacity = Math.max(0, nightFactor - overcastFactor) * 0.9;
    }
    if (this.rainLines) {
      this.rainLines.visible = this.weather === 'rain' || this.weather === 'storm';
    }
    if (this.cloudsMesh) {
      const cMat = this.cloudsMesh.material as THREE.MeshStandardMaterial;
      cMat.color.setHex(overcastFactor > 0.3 ? 0x9aa8b8 : dayFactor > 0.4 ? 0xf5f8fc : 0x384961);
      cMat.opacity = 0.58 + overcastFactor * 0.32;
    }
  }

  private updatePreview(): void {
    while (this.previewGroup.children.length > 0) {
      const c = this.previewGroup.children.pop()!;
      this.disposeObject(c);
    }
    if (this.screen !== 'playing' || !this.cityState || !this.hoverTile) {
      this.callbacks.onHoverTile(null);
      return;
    }

    const { gx, gz } = this.hoverTile;
    if (!isInsideGrid(gx, gz)) {
      this.callbacks.onHoverTile(null);
      return;
    }

    const unlocked = isTileUnlocked(gx, gz, this.cityState.unlockedQuadrants);
    const entityMap = buildEntityMap(this.cityState.entities);

    if (this.activeTool === 'inspect' || this.activeTool === 'bulldoze' || this.activeTool === 'upgrade_road' || this.activeTool === 'district') {
      const col = this.activeTool === 'bulldoze' ? 0xf05252 : this.activeTool === 'district' ? 0xc084fc : 0x5aa7f5;
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      const marker = new THREE.Mesh(sharedGeo.plane, mat);
      marker.rotation.x = -Math.PI / 2;
      marker.scale.set(TILE_SIZE * 0.96, TILE_SIZE * 0.96, 1);
      const wp = gridToWorld(gx, gz);
      marker.position.set(wp.x, 0.16, wp.z);
      marker.userData.disposeMaterial = true;
      this.previewGroup.add(marker);
      this.callbacks.onHoverTile({ gx, gz, valid: unlocked, locked: !unlocked });
      return;
    }

    const def = BUILDING_CATALOG[this.activeTool];
    if (!def) return;

    // Click-and-drag road line preview
    if (def.category === 'roads' && this.isDraggingRoad && this.dragStartTile) {
      const line = computeRoadDragLine(this.dragStartTile.gx, this.dragStartTile.gz, gx, gz);
      let buildableCount = 0;
      for (const tile of line) {
        const tUnlocked = isTileUnlocked(tile.gx, tile.gz, this.cityState.unlockedQuadrants);
        const occupied = entityMap.has(tileKey(tile.gx, tile.gz));
        const ok = tUnlocked && !occupied;
        if (ok) buildableCount++;
        const mat = new THREE.MeshBasicMaterial({
          color: ok ? 0x43d988 : 0xf05252,
          transparent: true,
          opacity: 0.52,
          depthWrite: false,
        });
        const slab = new THREE.Mesh(sharedGeo.plane, mat);
        slab.rotation.x = -Math.PI / 2;
        slab.scale.set(TILE_SIZE * 0.96, TILE_SIZE * 0.96, 1);
        const wp = gridToWorld(tile.gx, tile.gz);
        slab.position.set(wp.x, 0.14, wp.z);
        slab.userData.disposeMaterial = true;
        this.previewGroup.add(slab);
      }
      const totalCost = buildableCount * def.cost;
      const afford = this.cityState.unlimitedMoney || this.cityState.money >= totalCost;
      this.callbacks.onHoverTile({ gx, gz, valid: afford && buildableCount > 0, cost: totalCost, dragCount: buildableCount });
      return;
    }

    const occupied = entityMap.has(tileKey(gx, gz));
    const afford = this.cityState.unlimitedMoney || this.cityState.money >= def.cost;
    const valid = unlocked && !occupied && afford;

    const padMat = new THREE.MeshBasicMaterial({
      color: valid ? 0x43d988 : 0xf05252,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    const pad = new THREE.Mesh(sharedGeo.plane, padMat);
    pad.rotation.x = -Math.PI / 2;
    pad.scale.set(TILE_SIZE * 0.98, TILE_SIZE * 0.98, 1);
    const wp = gridToWorld(gx, gz);
    pad.position.set(wp.x, 0.14, wp.z);
    pad.userData.disposeMaterial = true;
    this.previewGroup.add(pad);

    // Service radius ring preview for utilities/services/parks
    if (def.serviceRadius && def.serviceRadius > 0) {
      const rGeo = new THREE.RingGeometry(def.serviceRadius * TILE_SIZE - 0.18, def.serviceRadius * TILE_SIZE, 48);
      rGeo.rotateX(-Math.PI / 2);
      const rMat = new THREE.MeshBasicMaterial({
        color: valid ? 0x5aa7f5 : 0xf05252,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(rGeo, rMat);
      ring.position.set(wp.x, 0.18, wp.z);
      ring.userData.disposeGeo = true;
      ring.userData.disposeMaterial = true;
      this.previewGroup.add(ring);
    }

    this.callbacks.onHoverTile({ gx, gz, valid, cost: def.cost, locked: !unlocked });
  }

  private getTileFromPointer(clientX: number, clientY: number): { gx: number; gz: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.groundPlane, _vecA);
    if (!hit) return null;
    const tile = worldToGrid(hit.x, hit.z);
    return isInsideGrid(tile.gx, tile.gz) ? tile : null;
  }

  private onPointerMove = (e: PointerEvent) => {
    if (this.screen !== 'playing') return;
    const tile = this.getTileFromPointer(e.clientX, e.clientY);
    this.hoverTile = tile;
    const pk = tile
      ? `${tile.gx},${tile.gz},${this.activeTool},${this.isDraggingRoad},${this.dragStartTile?.gx ?? -1}`
      : 'none';
    if (pk !== this.lastPreviewKey) {
      this.lastPreviewKey = pk;
      this.updatePreview();
    }
  };

  private onPointerDown = (e: PointerEvent) => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    if (this.screen !== 'playing' || e.button !== 0) return;
    if (this.activeTool !== 'inspect' && this.activeTool !== 'bulldoze' && this.activeTool !== 'upgrade_road' && this.activeTool !== 'district') {
      const def = BUILDING_CATALOG[this.activeTool];
      if (def?.category === 'roads') {
        const tile = this.getTileFromPointer(e.clientX, e.clientY);
        if (tile) {
          this.isDraggingRoad = true;
          this.dragStartTile = tile;
          this.controls.enabled = false;
          this.updatePreview();
        }
      }
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (this.screen !== 'playing' || e.button !== 0) return;
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    const endTile = this.getTileFromPointer(e.clientX, e.clientY);

    if (this.isDraggingRoad && this.dragStartTile && endTile) {
      const line = computeRoadDragLine(this.dragStartTile.gx, this.dragStartTile.gz, endTile.gx, endTile.gz);
      this.callbacks.onPlaceRoadLine(line, this.activeTool as BuildingTypeId);
      this.isDraggingRoad = false;
      this.dragStartTile = null;
      this.controls.enabled = true;
      this.lastPreviewKey = '';
      this.updatePreview();
      return;
    }
    this.isDraggingRoad = false;
    this.dragStartTile = null;
    this.controls.enabled = true;

    // Ignore drag-orbit camera releases
    if (dist > 6 || !endTile || !this.cityState) return;

    if (this.activeTool === 'inspect') {
      const ent = this.cityState.entities.find((x) => x.gx === endTile.gx && x.gz === endTile.gz);
      this.callbacks.onSelectEntity(ent ? ent.id : null);
    } else if (this.activeTool === 'bulldoze') {
      this.callbacks.onBulldoze(endTile.gx, endTile.gz);
    } else if (this.activeTool === 'upgrade_road') {
      this.callbacks.onUpgradeRoad(endTile.gx, endTile.gz);
    } else if (this.activeTool === 'district') {
      this.callbacks.onPaintDistrict(endTile.gx, endTile.gz);
    } else {
      this.callbacks.onPlaceBuilding(endTile.gx, endTile.gz, this.activeTool, this.rotation);
    }
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) {
      return;
    }
    this.heldKeys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.heldKeys.delete(e.code);
  };

  private onBlur = () => {
    this.heldKeys.clear();
    this.isDraggingRoad = false;
    this.dragStartTile = null;
    this.controls.enabled = true;
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private updateTraffic(bucket: VehicleAgent[], graph: RoadGraph, dt: number): void {
    const rainMul = this.weather === 'storm' ? 0.65 : this.weather === 'rain' ? 0.82 : 1.0;
    for (const v of bucket) {
      if (v.path.length < 2) continue;
      v.segT += dt * v.speed * rainMul * 0.42;
      while (v.segT >= 1) {
        v.segT -= 1;
        v.segIdx++;
        if (v.segIdx >= v.path.length - 1) {
          // Pick a fresh destination connected along road network
          const curKey = v.path[v.path.length - 1];
          const destKey = graph.keys[Math.floor(Math.random() * graph.keys.length)];
          const next = findRoadPath(graph, curKey, destKey, 160);
          if (next.length >= 2) {
            v.path = next;
          } else {
            v.path.reverse();
          }
          v.segIdx = 0;
        }
      }
      const nA = graph.nodes.get(v.path[v.segIdx]);
      const nB = graph.nodes.get(v.path[v.segIdx + 1]);
      if (!nA || !nB) continue;
      const pA = gridToWorld(nA.gx, nA.gz);
      const pB = gridToWorld(nB.gx, nB.gz);
      const dx = pB.x - pA.x;
      const dz = pB.z - pA.z;
      const len = Math.hypot(dx, dz) || 1;
      const rightX = -dz / len;
      const rightZ = dx / len;
      v.mesh.position.set(
        pA.x + dx * v.segT + rightX * v.laneOffset,
        0.04,
        pA.z + dz * v.segT + rightZ * v.laneOffset
      );
      v.mesh.rotation.y = Math.atan2(dx, dz);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 90);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;
    this.elapsedSec += dt;

    // Gentle auto day/night progression
    if (this.screen === 'playing' && this.cityState?.settings.autoDayNight && (this.cityState.settings.speed ?? 1) > 0) {
      this.timeOfDay = (this.timeOfDay + dt * 0.14 * this.cityState.settings.speed) % 24;
      this.applyLightingAndWeather();
      if (now - this.lastTimeEmit > 1200) {
        this.lastTimeEmit = now;
        this.callbacks.onTimeAdvance(this.timeOfDay);
      }
    }

    // Showcase live camera tour on Title Screen or Cinematic Camera mode
    if (this.screen === 'title' || this.cinematicActive) {
      const radius = this.screen === 'title' ? 54 : 44;
      const speed = this.screen === 'title' ? 0.08 : 0.14;
      const ang = this.elapsedSec * speed + 1.15;
      this.camera.position.set(
        Math.cos(ang) * radius,
        22 + Math.sin(this.elapsedSec * 0.22) * 3,
        Math.sin(ang) * radius + 12
      );
      this.controls.target.set(0, 2.5, 4);
      this.controls.update();
    } else if (this.screen === 'playing') {
      // Smooth preset camera transitions
      if (this.cameraPosGoal && this.cameraTargetGoal) {
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.cameraPosGoal.x, 4.5, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.cameraPosGoal.y, 4.5, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.cameraPosGoal.z, 4.5, dt);
        this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.cameraTargetGoal.x, 5.0, dt);
        this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.cameraTargetGoal.y, 5.0, dt);
        this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.cameraTargetGoal.z, 5.0, dt);
        if (this.camera.position.distanceTo(this.cameraPosGoal) < 0.35) {
          this.cameraPosGoal = null;
          this.cameraTargetGoal = null;
        }
      }

      // WASD / Arrow camera panning
      const panSpeed = 28 * dt;
      let moveX = 0;
      let moveZ = 0;
      if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) moveZ -= 1;
      if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) moveZ += 1;
      if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) moveX -= 1;
      if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) moveX += 1;
      if (moveX !== 0 || moveZ !== 0) {
        this.cameraPosGoal = null;
        this.cameraTargetGoal = null;
        this.camera.getWorldDirection(_vecA);
        _vecA.y = 0;
        _vecA.normalize();
        _vecB.crossVectors(_vecA, THREE.Object3D.DEFAULT_UP).normalize();
        const stepX = (_vecB.x * moveX - _vecA.x * moveZ) * panSpeed;
        const stepZ = (_vecB.z * moveX - _vecA.z * moveZ) * panSpeed;
        this.camera.position.x += stepX;
        this.camera.position.z += stepZ;
        this.controls.target.x += stepX;
        this.controls.target.z += stepZ;
      }
      this.controls.update();
    }

    // Pop-in building bounce animation
    for (const rec of this.entityMeshes.values()) {
      if (rec.group.scale.y < 0.999) {
        rec.group.scale.y = THREE.MathUtils.damp(rec.group.scale.y, 1, 10, dt);
        if (Math.abs(rec.group.scale.y - 1) < 0.005) rec.group.scale.y = 1;
      }
    }

    // Vehicles
    if (this.screen === 'title') {
      this.updateTraffic(this.showcaseVehicles, this.showcaseGraph, dt);
    } else if (this.screen === 'playing' && (this.cityState?.settings.speed ?? 1) > 0) {
      this.updateTraffic(this.vehicles, this.roadGraph, dt * Math.min(2, this.cityState?.settings.speed ?? 1));
    }

    // Gentle ocean bob
    if (this.oceanMesh) {
      this.oceanMesh.position.y = -1.65 + Math.sin(this.elapsedSec * 0.85) * 0.08;
    }

    // Drifting clouds
    if (this.cloudsMesh) {
      for (let i = 0; i < this.cloudData.length; i++) {
        const c = this.cloudData[i];
        c.x += c.speed * dt;
        if (c.x > 130) c.x = -130;
        _mat4.makeScale(c.sx, 2.2, c.sz);
        _mat4.setPosition(c.x, c.y, c.z);
        this.cloudsMesh.setMatrixAt(i, _mat4);
      }
      this.cloudsMesh.instanceMatrix.needsUpdate = true;
    }

    // Rain streaks update
    if (this.rainLines && this.rainLines.visible && this.rainPos) {
      const fall = this.weather === 'storm' ? 46 : 30;
      const wind = this.weather === 'storm' ? -9 : -3;
      for (let i = 0; i < this.rainPos.length; i += 6) {
        this.rainPos[i] += wind * dt;
        this.rainPos[i + 1] -= fall * dt;
        this.rainPos[i + 3] = this.rainPos[i] + wind * 0.04;
        this.rainPos[i + 4] = this.rainPos[i + 1] - 1.9;
        if (this.rainPos[i + 1] < 0) {
          this.rainPos[i + 1] = 42;
          this.rainPos[i] = (Math.random() - 0.5) * 115;
          this.rainPos[i + 2] = (Math.random() - 0.5) * 115;
          this.rainPos[i + 3] = this.rainPos[i] + wind * 0.04;
          this.rainPos[i + 4] = 40.1;
          this.rainPos[i + 5] = this.rainPos[i + 2];
        }
      }
      (this.rainLines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // Pooled dust particles
    let anyParticle = false;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (p.life <= 0) continue;
      anyParticle = true;
      p.life -= dt;
      p.vy -= 9.8 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.05) {
        p.y = 0.05;
        p.vy *= -0.25;
      }
      const s = p.life > 0 ? p.size * (p.life / p.maxLife) : 0;
      _mat4.makeScale(s, s, s);
      _mat4.setPosition(p.x, p.life > 0 ? p.y : -50, p.z);
      this.particleMesh.setMatrixAt(i, _mat4);
    }
    if (anyParticle) this.particleMesh.instanceMatrix.needsUpdate = true;

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private disposeObject(obj: THREE.Object3D): void {
    obj.traverse((child) => {
      if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) {
        if (child.userData.disposeGeo && child.geometry) {
          child.geometry.dispose();
        }
        if (child.userData.disposeMaterial) {
          if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
          else child.material.dispose();
        }
      }
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.controls.dispose();
    this.disposeObject(this.scene);
    this.texPack.dispose();
    this.mats.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
