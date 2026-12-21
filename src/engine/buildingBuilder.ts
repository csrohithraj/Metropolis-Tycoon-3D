import * as THREE from 'three';
import { BUILDING_CATALOG, TILE_SIZE } from '../game/catalog';
import { RoadMask } from '../game/grid';
import { PlacedEntity } from '../game/types';
import { CityMaterialLibrary } from './materials';
import { ProceduralTexturePack, getOrCreateRoadTexture } from './textures';

// Shared primitive geometries (disposed on scene teardown)
class SharedGeoCache {
  public readonly box = new THREE.BoxGeometry(1, 1, 1);
  public readonly cyl = new THREE.CylinderGeometry(1, 1, 1, 12);
  public readonly cylLow = new THREE.CylinderGeometry(1, 1, 1, 6);
  public readonly cone = new THREE.ConeGeometry(1, 1, 7);
  public readonly sphere = new THREE.SphereGeometry(1, 10, 8);
  public readonly plane = new THREE.PlaneGeometry(1, 1);
  public readonly torus = new THREE.TorusGeometry(1, 0.14, 8, 24);
  public readonly pyramidRoof = new THREE.ConeGeometry(0.72, 1, 4);

  public dispose(): void {
    this.box.dispose();
    this.cyl.dispose();
    this.cylLow.dispose();
    this.cone.dispose();
    this.sphere.dispose();
    this.plane.dispose();
    this.torus.dispose();
    this.pyramidRoof.dispose();
  }
}

export const sharedGeo = new SharedGeoCache();

function addBox(
  group: THREE.Group,
  mat: THREE.Material,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  cast = true
): THREE.Mesh {
  const m = new THREE.Mesh(sharedGeo.box, mat);
  m.scale.set(w, h, d);
  m.position.set(x, y + h / 2, z);
  m.castShadow = cast;
  m.receiveShadow = true;
  group.add(m);
  return m;
}

function addCyl(
  group: THREE.Group,
  mat: THREE.Material,
  rTop: number,
  rBot: number,
  h: number,
  x: number,
  y: number,
  z: number,
  cast = true
): THREE.Mesh {
  const geo = rTop === rBot ? sharedGeo.cyl : sharedGeo.cone;
  const m = new THREE.Mesh(rTop === rBot ? sharedGeo.cyl : rTop === 0 ? sharedGeo.cone : sharedGeo.cyl, mat);
  if (rTop === rBot) {
    m.scale.set(rTop, h, rTop);
  } else if (rTop === 0) {
    m.scale.set(rBot, h, rBot);
  } else {
    m.scale.set(rBot, h, rBot);
  }
  m.position.set(x, y + h / 2, z);
  m.castShadow = cast;
  m.receiveShadow = true;
  void geo;
  group.add(m);
  return m;
}

function addTree(group: THREE.Group, mats: CityMaterialLibrary, x: number, y: number, z: number, scale = 1, pine = true): void {
  addCyl(group, mats.bark, 0.045 * scale, 0.055 * scale, 0.28 * scale, x, y, z, false);
  if (pine) {
    const c1 = new THREE.Mesh(sharedGeo.cone, mats.foliagePine);
    c1.scale.set(0.24 * scale, 0.5 * scale, 0.24 * scale);
    c1.position.set(x, y + 0.44 * scale, z);
    c1.castShadow = true;
    group.add(c1);
    const c2 = new THREE.Mesh(sharedGeo.cone, mats.foliagePine);
    c2.scale.set(0.18 * scale, 0.4 * scale, 0.18 * scale);
    c2.position.set(x, y + 0.68 * scale, z);
    c2.castShadow = true;
    group.add(c2);
  } else {
    const s = new THREE.Mesh(sharedGeo.sphere, mats.foliageLeaf);
    s.scale.set(0.24 * scale, 0.22 * scale, 0.24 * scale);
    s.position.set(x, y + 0.42 * scale, z);
    s.castShadow = true;
    group.add(s);
  }
}

function addBasePad(group: THREE.Group, mat: THREE.Material, size = TILE_SIZE * 0.96, h = 0.06): void {
  addBox(group, mat, size, h, size, 0, 0, 0, false);
}

/**
 * Builds detailed multi-part composite procedural 3D architecture for every building type.
 * All structures pivot cleanly at bottom-center (y=0) and respond visibly to level (1..3) and variant (0..3).
 */
export function buildStructureMesh(
  entity: PlacedEntity,
  mats: CityMaterialLibrary,
  tex: ProceduralTexturePack,
  roadMask: RoadMask | null,
  anisotropy: number
): THREE.Group {
  const group = new THREE.Group();
  const def = BUILDING_CATALOG[entity.type];
  const v = entity.variant % 4;
  const lvl = entity.level;
  const lvlScale = 1 + (lvl - 1) * 0.28;

  if (def.category === 'roads' && roadMask) {
    const tier = def.roadTier ?? 2;
    const roadTex = getOrCreateRoadTexture(tex, tier, roadMask, anisotropy);
    const roadMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: roadTex,
      roughness: tier === 0 ? 0.85 : 0.78,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const slab = new THREE.Mesh(sharedGeo.plane, roadMat);
    slab.rotation.x = -Math.PI / 2;
    slab.scale.set(TILE_SIZE + 0.01, TILE_SIZE + 0.01, 1);
    slab.position.y = 0.025;
    slab.receiveShadow = true;
    slab.userData.disposeMaterial = true;
    group.add(slab);

    // Streetlights at road edges & intersections
    if (tier >= 1 && (roadMask.count >= 3 || ((entity.gx + entity.gz) % 2 === 0 && tier >= 2))) {
      const lampOffsets: Array<[number, number]> =
        roadMask.count >= 3
          ? [
              [-TILE_SIZE * 0.42, -TILE_SIZE * 0.42],
              [TILE_SIZE * 0.42, TILE_SIZE * 0.42],
            ]
          : [[TILE_SIZE * 0.42, 0]];
      for (const [lx, lz] of lampOffsets) {
        addCyl(group, mats.darkSteel, 0.028, 0.032, 0.68, lx, 0.02, lz, false);
        const bulb = addBox(group, mats.lampBulb, 0.12, 0.045, 0.08, lx + (lx > 0 ? -0.05 : 0.05), 0.68, lz, false);
        bulb.receiveShadow = false;
      }
    }

    // Boulevard median planters
    if (tier === 4 && roadMask.count <= 2) {
      addTree(group, mats, 0, 0.03, 0, 0.48, false);
    }

    // Pedestrian promenade planters & warm bollard lamps
    if (tier === 0) {
      addBox(group, mats.concreteLight, 0.28, 0.12, 0.28, -0.78, 0.02, 0.6, false);
      addTree(group, mats, -0.78, 0.14, 0.6, 0.55, false);
      addBox(group, mats.concreteLight, 0.28, 0.12, 0.28, 0.78, 0.02, -0.6, false);
      addTree(group, mats, 0.78, 0.14, -0.6, 0.55, false);
    }

    return group;
  }

  switch (entity.type) {
    case 'house_small': {
      addBasePad(group, mats.lawn, TILE_SIZE * 0.94, 0.04);
      // Driveway & front walk
      addBox(group, mats.concreteLight, 0.48, 0.02, 0.85, 0.52, 0.04, 0.58, false);
      addBox(group, mats.plazaStone, 0.34, 0.02, 0.65, -0.1, 0.04, 0.68, false);
      const wallMat = v === 0 ? mats.stuccoCream : v === 1 ? mats.stuccoSage : v === 2 ? mats.stuccoSlate : mats.brick;
      const bodyH = 0.75 * (1 + (lvl - 1) * 0.22);
      // Main volume + garage wing
      addBox(group, wallMat, 1.15, bodyH, 0.92, -0.12, 0.04, -0.1);
      addBox(group, wallMat, 0.58, bodyH * 0.76, 0.68, 0.56, 0.04, 0.08);
      // Glowing windows + front door
      addBox(group, mats.windowWarmSolid, 0.24, 0.22, 0.04, -0.35, 0.34, 0.36, false);
      addBox(group, mats.windowWarmSolid, 0.24, 0.22, 0.04, 0.18, 0.34, 0.36, false);
      addBox(group, mats.darkSteel, 0.18, 0.34, 0.04, -0.08, 0.04, 0.36, false);
      addBox(group, mats.concreteDark, 0.4, 0.38, 0.04, 0.56, 0.04, 0.42, false);
      // Pitched roof + chimney
      const roof = new THREE.Mesh(sharedGeo.pyramidRoof, v % 2 === 0 ? mats.roofTerracotta : mats.roofSlate);
      roof.scale.set(1.22, 0.58, 1.0);
      roof.rotation.y = Math.PI / 4;
      roof.position.set(-0.12, 0.04 + bodyH + 0.28, -0.1);
      roof.castShadow = true;
      group.add(roof);
      addBox(group, mats.brick, 0.16, 0.38, 0.16, -0.45, bodyH + 0.1, -0.25);
      // Garden tree
      addTree(group, mats, -0.78, 0.04, 0.62, 0.75, false);
      break;
    }

    case 'townhouse': {
      addBasePad(group, mats.plazaStone, TILE_SIZE * 0.94, 0.05);
      const colors = [mats.brick, mats.stuccoCream, mats.stuccoSlate];
      const hBase = 1.45 * (1 + (lvl - 1) * 0.2);
      for (let i = 0; i < 3; i++) {
        const tx = -0.62 + i * 0.62;
        const th = hBase + (i === 1 ? 0.24 : 0);
        addBox(group, colors[(i + v) % 3], 0.58, th, 1.38, tx, 0.05, -0.05);
        // Cornice lip
        addBox(group, mats.concreteLight, 0.62, 0.08, 1.44, tx, 0.05 + th, -0.05, false);
        // Stoop steps
        addBox(group, mats.concreteDark, 0.28, 0.12, 0.28, tx, 0.05, 0.7, false);
      }
      addTree(group, mats, -0.82, 0.05, 0.85, 0.45, false);
      addTree(group, mats, 0.82, 0.05, 0.85, 0.45, false);
      break;
    }

    case 'res_medium': {
      addBasePad(group, mats.plazaStone, TILE_SIZE * 0.96, 0.06);
      const mat = v % 2 === 0 ? mats.apartmentLight : mats.apartmentWarm;
      const h = 2.6 * lvlScale;
      addBox(group, mats.concreteDark, 1.72, 0.36, 1.56, 0, 0.06, 0);
      addBox(group, mat, 1.62, h, 1.36, 0, 0.42, 0);
      // Horizontal balcony bands
      const floors = Math.min(5, 2 + lvl);
      for (let f = 1; f <= floors; f++) {
        const by = 0.42 + (f / (floors + 1)) * h;
        addBox(group, mats.concreteLight, 1.72, 0.06, 1.48, 0, by, 0.06, false);
      }
      // Rooftop terrace & HVAC
      addBox(group, mats.concreteLight, 1.68, 0.08, 1.42, 0, 0.42 + h, 0, false);
      addBox(group, mats.concreteDark, 0.56, 0.32, 0.52, -0.3, 0.5 + h, -0.18);
      addBox(group, mats.steel, 0.34, 0.2, 0.34, 0.36, 0.5 + h, 0.18);
      addTree(group, mats, -0.85, 0.06, 0.82, 0.5, false);
      addTree(group, mats, 0.85, 0.06, 0.82, 0.5, false);
      break;
    }

    case 'apartment_large': {
      addBasePad(group, mats.plazaStone, TILE_SIZE * 0.96, 0.07);
      // Podium
      addBox(group, mats.concreteLight, 1.88, 0.45, 1.82, 0, 0.07, 0);
      const towerH = 4.6 * lvlScale;
      const mat = v % 2 === 0 ? mats.apartmentLight : mats.glassAqua;
      addBox(group, mat, 1.36, towerH, 1.24, 0, 0.52, -0.04);
      // Vertical architectural fins
      addBox(group, mats.concreteLight, 0.12, towerH + 0.18, 1.34, -0.52, 0.52, -0.04, false);
      addBox(group, mats.concreteLight, 0.12, towerH + 0.18, 1.34, 0.52, 0.52, -0.04, false);
      // Crown penthouse
      addBox(group, mats.glassOfficeDark, 0.94, 0.65, 0.86, 0, 0.52 + towerH, -0.04);
      addBox(group, mats.concreteLight, 1.04, 0.1, 0.96, 0, 1.17 + towerH, -0.04, false);
      addBox(group, mats.beaconRed, 0.08, 0.08, 0.08, 0, 1.27 + towerH, -0.04, false);
      addTree(group, mats, -0.82, 0.07, 0.8, 0.48, false);
      break;
    }

    case 'luxury_condo': {
      addBasePad(group, mats.plazaStone, TILE_SIZE * 0.97, 0.08);
      // Reflecting pool at entrance
      addBox(group, mats.waterPool, 0.92, 0.04, 0.36, 0, 0.08, 0.78, false);
      addBox(group, mats.concreteLight, 1.9, 0.42, 1.66, 0, 0.08, -0.08);
      const h1 = 5.4 * lvlScale;
      addBox(group, mats.glassAqua, 1.32, h1, 1.18, 0, 0.5, -0.1);
      // Stepped sky terraces
      addBox(group, mats.glassOffice, 0.96, 1.8 * lvlScale, 0.92, 0.12, 0.5 + h1, -0.14);
      addBox(group, mats.copperAccent, 1.04, 0.08, 0.98, 0.12, 0.5 + h1, -0.14, false);
      addBox(group, mats.copperAccent, 1.4, 0.08, 1.24, 0, 0.5 + h1 * 0.45, -0.1, false);
      addCyl(group, mats.steel, 0.03, 0.05, 1.2, 0.12, 0.5 + h1 + 1.8 * lvlScale, -0.14, false);
      addBox(group, mats.beaconRed, 0.09, 0.09, 0.09, 0.12, 1.7 + h1 + 1.8 * lvlScale, -0.14, false);
      break;
    }

    case 'shop_small': {
      addBasePad(group, mats.plazaStone, TILE_SIZE * 0.95, 0.05);
      const h = 1.05 * (1 + (lvl - 1) * 0.25);
      addBox(group, mats.retailFacade, 1.56, h, 1.28, 0, 0.05, -0.08);
      addBox(group, mats.concreteLight, 1.64, 0.1, 1.36, 0, 0.05 + h, -0.08, false);
      // Striped shop awning
      const awningMat = v === 0 ? mats.awningRed : v === 1 ? mats.awningTeal : mats.awningGold;
      const awn = addBox(group, awningMat, 1.5, 0.08, 0.42, 0, 0.48, 0.62, false);
      awn.rotation.x = 0.28;
      // Rooftop HVAC box
      addBox(group, mats.steel, 0.36, 0.2, 0.32, 0.3, 0.15 + h, -0.15, false);
      break;
    }

    case 'retail_plaza': {
      addBasePad(group, mats.plazaStone, TILE_SIZE * 0.96, 0.06);
      const h = 1.68 * (1 + (lvl - 1) * 0.2);
      addBox(group, mats.retailFacade, 1.82, h, 1.48, 0, 0.06, -0.08);
      addBox(group, v % 2 === 0 ? mats.awningTeal : mats.awningRed, 1.88, 0.12, 1.58, 0, 0.62, -0.04, false);
      addBox(group, mats.glassOffice, 1.4, h * 0.35, 1.05, -0.1, 0.06 + h, -0.1);
      addBox(group, mats.concreteLight, 1.48, 0.08, 1.12, -0.1, 0.06 + h * 1.35, -0.1, false);
      addTree(group, mats, 0.82, 0.06, 0.8, 0.45, false);
      break;
    }

    case 'commercial_block': {
      addBasePad(group, mats.plazaStone, TILE_SIZE * 0.96, 0.06);
      const h = 2.85 * lvlScale;
      addBox(group, mats.retailFacade, 1.86, 0.56, 1.72, 0, 0.06, 0);
      addBox(group, v % 2 === 0 ? mats.glassOffice : mats.glassOfficeDark, 1.68, h, 1.48, 0, 0.62, 0);
      // Glowing accent band + parapet
      addBox(group, mats.lampBulb, 1.74, 0.06, 1.54, 0, 0.62 + h - 0.18, 0, false);
      addBox(group, mats.concreteDark, 1.76, 0.14, 1.56, 0, 0.62 + h, 0, false);
      addBox(group, mats.steel, 0.55, 0.28, 0.45, -0.35, 0.76 + h, -0.2);
      break;
    }

    case 'shopping_mall': {
      addBasePad(group, mats.plazaStone, TILE_SIZE * 0.98, 0.07);
      const h = 1.95 * (1 + (lvl - 1) * 0.18);
      addBox(group, mats.retailFacade, 2.08, h, 1.92, 0, 0.07, 0);
      // Skylight barrel atrium glass
      const atrium = addCyl(group, mats.glassAqua, 0.56, 0.56, 1.85, 0, 0.07 + h, 0, false);
      atrium.rotation.z = Math.PI / 2;
      addBox(group, mats.copperAccent, 2.12, 0.1, 1.96, 0, 0.07 + h, 0, false);
      addBox(group, mats.awningGold, 0.95, 0.14, 0.36, 0, 0.72, 0.98, false);
      break;
    }

    case 'office_block': {
      addBasePad(group, mats.plazaStone, TILE_SIZE * 0.96, 0.07);
      const h = 4.2 * lvlScale;
      addBox(group, mats.concreteDark, 1.82, 0.42, 1.66, 0, 0.07, 0);
      addBox(group, v % 2 === 0 ? mats.glassOfficeDark : mats.glassOffice, 1.58, h, 1.38, 0, 0.49, 0);
      // Recessed roof mechanical core
      addBox(group, mats.concreteDark, 0.95, 0.45, 0.8, 0, 0.49 + h, 0);
      addBox(group, mats.steel, 1.64, 0.08, 1.44, 0, 0.49 + h, 0, false);
      break;
    }

    case 'office_tower': {
      addBasePad(group, mats.plazaStone, TILE_SIZE * 0.97, 0.08);
      addBox(group, mats.concreteDark, 1.94, 0.55, 1.86, 0, 0.08, 0);
      const h1 = 6.2 * lvlScale;
      const h2 = 2.4 * lvlScale;
      const gMat = v % 3 === 0 ? mats.glassOfficeDark : v % 3 === 1 ? mats.glassAqua : mats.glassOffice;
      addBox(group, gMat, 1.52, h1, 1.44, 0, 0.63, 0);
      // Setback upper shaft
      addBox(group, gMat, 1.12, h2, 1.04, 0, 0.63 + h1, 0);
      addBox(group, mats.steel, 1.58, 0.1, 1.5, 0, 0.63 + h1, 0, false);
      // Crown spire & beacon
      addBox(group, mats.lampBulb, 1.16, 0.08, 1.08, 0, 0.63 + h1 + h2 - 0.12, 0, false);
      addBox(group, mats.steel, 0.72, 0.55, 0.66, 0, 0.63 + h1 + h2, 0);
      addCyl(group, mats.steel, 0.025, 0.06, 2.2, 0, 1.18 + h1 + h2, 0, false);
      addBox(group, mats.beaconRed, 0.11, 0.11, 0.11, 0, 3.38 + h1 + h2, 0, false);
      break;
    }

    case 'warehouse': {
      addBasePad(group, mats.concreteDark, TILE_SIZE * 0.96, 0.05);
      const h = 1.05 * (1 + (lvl - 1) * 0.18);
      addBox(group, mats.industrialWall, 1.96, h, 1.52, 0, 0.05, -0.1);
      addBox(group, mats.roofMetal, 2.02, 0.1, 1.58, 0, 0.05 + h, -0.1, false);
      // Loading dock roll-up doors
      for (const dx of [-0.55, 0, 0.55]) {
        addBox(group, mats.darkSteel, 0.36, 0.52, 0.05, dx, 0.05, 0.68, false);
      }
      break;
    }

    case 'factory_small': {
      addBasePad(group, mats.concreteDark, TILE_SIZE * 0.96, 0.06);
      const h = 1.35 * (1 + (lvl - 1) * 0.18);
      addBox(group, mats.industrialWall, 1.88, h, 1.58, -0.05, 0.06, 0);
      // Sawtooth roof bays
      for (const rz of [-0.45, 0.15]) {
        const ridge = addBox(group, mats.roofSlate, 1.84, 0.28, 0.42, -0.05, 0.06 + h, rz, false);
        ridge.rotation.x = 0.32;
      }
      // Smokestack
      addCyl(group, mats.concreteDark, 0.12, 0.18, 2.4, 0.68, 0.06, -0.45);
      addCyl(group, mats.awningRed, 0.14, 0.14, 0.22, 0.68, 2.1, -0.45, false);
      break;
    }

    case 'industrial_plant': {
      addBasePad(group, mats.concreteDark, TILE_SIZE * 0.98, 0.07);
      addBox(group, mats.industrialWall, 1.6, 1.65 * lvlScale, 1.4, -0.22, 0.07, -0.1);
      // Twin silos
      addCyl(group, mats.steel, 0.3, 0.3, 2.2, 0.62, 0.07, 0.38);
      addCyl(group, mats.steel, 0.3, 0.3, 2.2, 0.62, 0.07, -0.32);
      // Tall twin stacks
      addCyl(group, mats.concreteDark, 0.13, 0.2, 3.6, -0.68, 0.07, -0.58);
      addCyl(group, mats.concreteDark, 0.13, 0.2, 3.2, -0.22, 0.07, -0.58);
      addBox(group, mats.awningGold, 1.9, 0.06, 0.25, 0, 1.25, 0.68, false);
      break;
    }

    case 'logistics_hub': {
      addBasePad(group, mats.concreteDark, TILE_SIZE * 0.98, 0.06);
      addBox(group, mats.stuccoSlate, 2.04, 1.2 * lvlScale, 1.68, 0, 0.06, -0.08);
      addBox(group, mats.glassAqua, 1.2, 0.52, 0.6, -0.3, 1.26 * lvlScale, -0.12);
      addBox(group, mats.awningTeal, 2.08, 0.1, 1.72, 0, 1.2 * lvlScale, -0.08, false);
      addBox(group, mats.solarPanel, 0.85, 0.05, 0.72, 0.5, 1.32 * lvlScale, -0.12, false);
      break;
    }

    case 'solar_array': {
      addBasePad(group, mats.lawn, TILE_SIZE * 0.96, 0.04);
      for (const rz of [-0.55, 0.1, 0.7]) {
        for (const rx of [-0.52, 0.52]) {
          addCyl(group, mats.steel, 0.03, 0.04, 0.26, rx, 0.04, rz, false);
          const panel = addBox(group, mats.solarPanel, 0.86, 0.04, 0.48, rx, 0.3, rz, false);
          panel.rotation.x = 0.42;
        }
      }
      addBox(group, mats.concreteLight, 0.28, 0.26, 0.24, 0, 0.04, -0.82, false);
      break;
    }

    case 'power_plant': {
      addBasePad(group, mats.concreteDark, TILE_SIZE * 0.98, 0.08);
      addBox(group, mats.concreteLight, 1.35, 1.35, 1.35, -0.3, 0.08, -0.05);
      // Cooling tower
      addCyl(group, mats.concreteLight, 0.36, 0.52, 2.8, 0.58, 0.08, -0.15);
      addCyl(group, mats.darkSteel, 0.33, 0.33, 0.18, 0.58, 2.8, -0.15, false);
      // Tall flue stack
      addCyl(group, mats.awningRed, 0.1, 0.16, 3.6, -0.68, 0.08, -0.58);
      addBox(group, mats.copperAccent, 0.5, 0.25, 0.45, -0.3, 1.43, 0.12, false);
      break;
    }

    case 'water_tower': {
      addBasePad(group, mats.lawn, TILE_SIZE * 0.92, 0.04);
      // Four steel support legs
      for (const [lx, lz] of [[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36]]) {
        addCyl(group, mats.darkSteel, 0.045, 0.055, 1.65, lx, 0.04, lz);
      }
      addCyl(group, mats.waterPool, 0.62, 0.58, 0.85, 0, 1.65, 0);
      const cap = new THREE.Mesh(sharedGeo.cone, mats.steel);
      cap.scale.set(0.66, 0.48, 0.66);
      cap.position.set(0, 2.74, 0);
      cap.castShadow = true;
      group.add(cap);
      addBox(group, mats.beaconRed, 0.07, 0.07, 0.07, 0, 2.98, 0, false);
      break;
    }

    case 'water_treatment': {
      addBasePad(group, mats.concreteLight, TILE_SIZE * 0.98, 0.06);
      addCyl(group, mats.concreteDark, 0.52, 0.52, 0.28, -0.45, 0.06, -0.32);
      addCyl(group, mats.waterPool, 0.46, 0.46, 0.24, -0.45, 0.12, -0.32, false);
      addCyl(group, mats.concreteDark, 0.52, 0.52, 0.28, -0.45, 0.06, 0.52);
      addCyl(group, mats.waterPool, 0.46, 0.46, 0.24, -0.45, 0.12, 0.52, false);
      addBox(group, mats.stuccoSlate, 0.78, 0.95, 1.62, 0.58, 0.06, 0);
      addBox(group, mats.glassAqua, 0.82, 0.22, 1.2, 0.58, 0.52, 0, false);
      break;
    }

    case 'recycling_center': {
      addBasePad(group, mats.plazaStone, TILE_SIZE * 0.96, 0.06);
      addBox(group, mats.stuccoSage, 1.78, 1.05, 1.28, 0, 0.06, -0.18);
      addBox(group, mats.foliageLeaf, 1.84, 0.12, 1.34, 0, 1.11, -0.18, false);
      addBox(group, mats.solarPanel, 0.92, 0.06, 0.62, -0.25, 1.25, -0.2, false);
      addTree(group, mats, -0.78, 0.06, 0.72, 0.55, false);
      addTree(group, mats, 0.78, 0.06, 0.72, 0.55, false);
      break;
    }

    case 'school': {
      addBasePad(group, mats.lawn, TILE_SIZE * 0.96, 0.05);
      addBox(group, mats.brick, 1.84, 1.1, 1.12, 0, 0.05, -0.25);
      addBox(group, mats.roofSlate, 1.9, 0.14, 1.18, 0, 1.15, -0.25, false);
      // Clock tower
      addBox(group, mats.stuccoCream, 0.48, 0.95, 0.48, 0, 1.15, -0.25);
      addBox(group, mats.lampBulb, 0.24, 0.24, 0.5, 0, 1.62, -0.25, false);
      const spire = new THREE.Mesh(sharedGeo.pyramidRoof, mats.roofSlate);
      spire.scale.set(0.55, 0.55, 0.55);
      spire.rotation.y = Math.PI / 4;
      spire.position.set(0, 2.36, -0.25);
      group.add(spire);
      // Courtyard lawn
      addBox(group, mats.plazaStone, 1.2, 0.03, 0.55, 0, 0.05, 0.6, false);
      addTree(group, mats, -0.82, 0.05, 0.68, 0.52, false);
      addTree(group, mats, 0.82, 0.05, 0.68, 0.52, false);
      break;
    }

    case 'university': {
      addBasePad(group, mats.lawn, TILE_SIZE * 0.98, 0.06);
      addBox(group, mats.plazaStone, 1.96, 0.06, 1.96, 0, 0.06, 0, false);
      addBox(group, mats.stuccoCream, 1.82, 1.45, 0.86, 0, 0.12, -0.45);
      addBox(group, mats.stuccoCream, 0.56, 1.25, 1.05, -0.64, 0.12, 0.25);
      addBox(group, mats.stuccoCream, 0.56, 1.25, 1.05, 0.64, 0.12, 0.25);
      const dome = new THREE.Mesh(sharedGeo.sphere, mats.copperAccent);
      dome.scale.set(0.46, 0.42, 0.46);
      dome.position.set(0, 1.62, -0.45);
      dome.castShadow = true;
      group.add(dome);
      addTree(group, mats, 0, 0.12, 0.55, 0.55, false);
      break;
    }

    case 'clinic': {
      addBasePad(group, mats.plazaStone, TILE_SIZE * 0.95, 0.06);
      addBox(group, mats.stuccoCream, 1.66, 1.35, 1.32, 0, 0.06, 0);
      addBox(group, mats.glassAqua, 1.3, 0.52, 0.06, 0, 0.55, 0.67, false);
      // Red cross badge
      addBox(group, mats.medicalRed, 0.38, 0.12, 0.08, 0, 1.08, 0.68, false);
      addBox(group, mats.medicalRed, 0.12, 0.38, 0.08, 0, 0.95, 0.68, false);
      break;
    }

    case 'hospital': {
      addBasePad(group, mats.plazaStone, TILE_SIZE * 0.98, 0.07);
      addBox(group, mats.stuccoCream, 1.98, 1.2, 1.72, 0, 0.07, 0);
      addBox(group, mats.stuccoCream, 1.4, 2.8, 1.12, -0.18, 1.27, -0.12);
      addBox(group, mats.glassAqua, 1.44, 0.25, 1.16, -0.18, 2.6, -0.12, false);
      // Rooftop helipad
      addCyl(group, mats.concreteDark, 0.42, 0.42, 0.06, 0.56, 1.28, 0.32, false);
      addBox(group, mats.awningGold, 0.34, 0.03, 0.08, 0.56, 1.34, 0.32, false);
      // Red medical cross
      addBox(group, mats.medicalRed, 0.44, 0.14, 0.09, -0.18, 3.62, 0.46, false);
      addBox(group, mats.medicalRed, 0.14, 0.44, 0.09, -0.18, 3.47, 0.46, false);
      break;
    }

    case 'fire_station': {
      addBasePad(group, mats.concreteLight, TILE_SIZE * 0.95, 0.06);
      addBox(group, mats.brick, 1.72, 1.2, 1.32, 0, 0.06, -0.12);
      // Red bay doors
      addBox(group, mats.awningRed, 0.46, 0.65, 0.06, -0.42, 0.06, 0.56, false);
      addBox(group, mats.awningRed, 0.46, 0.65, 0.06, 0.42, 0.06, 0.56, false);
      // Hose tower
      addBox(group, mats.brick, 0.45, 2.25, 0.45, 0.58, 0.06, -0.45);
      addBox(group, mats.beaconRed, 0.12, 0.12, 0.12, 0.58, 2.31, -0.45, false);
      break;
    }

    case 'police_station': {
      addBasePad(group, mats.plazaStone, TILE_SIZE * 0.95, 0.06);
      addBox(group, mats.stuccoSlate, 1.76, 1.48, 1.42, 0, 0.06, 0);
      addBox(group, mats.glassOfficeDark, 1.56, 0.46, 1.46, 0, 0.72, 0, false);
      addBox(group, mats.concreteDark, 1.84, 0.14, 1.48, 0, 1.54, 0, false);
      // Blue precinct emblem light
      const badge = new THREE.Mesh(sharedGeo.box, mats.glassOffice);
      badge.scale.set(0.38, 0.18, 0.1);
      badge.position.set(0, 1.42, 0.74);
      group.add(badge);
      break;
    }

    case 'bus_depot': {
      addBasePad(group, mats.concreteDark, TILE_SIZE * 0.96, 0.05);
      addBox(group, mats.concreteLight, 1.82, 0.85, 0.92, 0, 0.05, -0.35);
      addBox(group, mats.awningTeal, 1.9, 0.12, 1.4, 0, 0.86, 0.15, false);
      addBox(group, mats.glassAqua, 1.4, 0.42, 0.06, 0, 0.28, 0.12, false);
      break;
    }

    case 'metro_station': {
      addBasePad(group, mats.plazaStone, TILE_SIZE * 0.96, 0.07);
      // Sculpted glass canopy arch
      const dome = new THREE.Mesh(sharedGeo.cyl, mats.glassAqua);
      dome.scale.set(0.72, 1.55, 0.56);
      dome.rotation.z = Math.PI / 2;
      dome.position.set(0, 0.58, 0);
      dome.castShadow = true;
      group.add(dome);
      addBox(group, mats.darkSteel, 1.62, 0.1, 1.18, 0, 0.07, 0, false);
      addBox(group, mats.awningTeal, 0.18, 1.28, 0.18, -0.82, 0.07, 0.65);
      addBox(group, mats.lampBulb, 0.28, 0.28, 0.28, -0.82, 1.35, 0.65, false);
      break;
    }

    case 'rail_terminal': {
      addBasePad(group, mats.plazaStone, TILE_SIZE * 0.98, 0.07);
      // Grand arched concourse
      addBox(group, mats.stuccoCream, 2.08, 1.32, 1.45, 0, 0.07, 0);
      const vault = addCyl(group, mats.glassAqua, 0.65, 0.65, 2.0, 0, 1.35, 0, false);
      vault.rotation.z = Math.PI / 2;
      // Clock tower
      addBox(group, mats.stuccoCream, 0.52, 2.65, 0.52, -0.78, 0.07, 0.42);
      addBox(group, mats.copperAccent, 0.56, 0.24, 0.56, -0.78, 2.72, 0.42);
      addBox(group, mats.lampBulb, 0.26, 0.26, 0.54, -0.78, 2.25, 0.42, false);
      break;
    }

    case 'trees': {
      addTree(group, mats, -0.55, 0, -0.45, 1.08, true);
      addTree(group, mats, 0.48, 0, -0.35, 0.94, true);
      addTree(group, mats, -0.2, 0, 0.48, 1.18, true);
      addTree(group, mats, 0.62, 0, 0.52, 0.84, false);
      break;
    }

    case 'park': {
      addBasePad(group, mats.lawn, TILE_SIZE * 0.96, 0.04);
      // Crossed gravel footpaths
      addBox(group, mats.plazaStone, TILE_SIZE * 0.96, 0.02, 0.34, 0, 0.04, 0, false);
      addBox(group, mats.plazaStone, 0.34, 0.02, TILE_SIZE * 0.96, 0, 0.04, 0, false);
      // Gazebo center
      addCyl(group, mats.stuccoCream, 0.26, 0.28, 0.1, 0, 0.06, 0, false);
      const gazeboRoof = new THREE.Mesh(sharedGeo.cone, mats.copperAccent);
      gazeboRoof.scale.set(0.32, 0.28, 0.32);
      gazeboRoof.position.set(0, 0.55, 0);
      group.add(gazeboRoof);
      addTree(group, mats, -0.68, 0.04, -0.65, 0.92, false);
      addTree(group, mats, 0.68, 0.04, -0.62, 0.82, true);
      addTree(group, mats, -0.65, 0.04, 0.65, 0.78, false);
      addTree(group, mats, 0.66, 0.04, 0.62, 0.9, false);
      break;
    }

    case 'street_decor': {
      addBasePad(group, mats.plazaStone, TILE_SIZE * 0.98, 0.06);
      // Tiered fountain basin
      addCyl(group, mats.concreteLight, 0.72, 0.76, 0.18, 0, 0.06, 0);
      addCyl(group, mats.waterPool, 0.62, 0.62, 0.16, 0, 0.09, 0, false);
      addCyl(group, mats.concreteLight, 0.28, 0.34, 0.36, 0, 0.18, 0);
      addCyl(group, mats.waterPool, 0.22, 0.22, 0.08, 0, 0.52, 0, false);
      addCyl(group, mats.steel, 0.05, 0.08, 0.42, 0, 0.54, 0, false);
      addTree(group, mats, -0.82, 0.06, -0.82, 0.6, false);
      addTree(group, mats, 0.82, 0.06, 0.82, 0.6, false);
      break;
    }

    case 'museum': {
      addBasePad(group, mats.plazaStone, TILE_SIZE * 0.98, 0.08);
      addBox(group, mats.stuccoCream, 1.94, 0.24, 1.72, 0, 0.08, 0);
      addBox(group, mats.stuccoCream, 1.68, 1.25, 1.28, 0, 0.32, -0.1);
      // Classical columns
      for (let cx = -0.68; cx <= 0.69; cx += 0.34) {
        addCyl(group, mats.stuccoCream, 0.06, 0.07, 1.15, cx, 0.32, 0.62);
      }
      // Pediment & dome
      addBox(group, mats.concreteLight, 1.78, 0.16, 1.46, 0, 1.47, 0);
      const dome = new THREE.Mesh(sharedGeo.sphere, mats.copperAccent);
      dome.scale.set(0.58, 0.48, 0.58);
      dome.position.set(0, 1.72, -0.1);
      dome.castShadow = true;
      group.add(dome);
      break;
    }

    case 'stadium': {
      addBasePad(group, mats.plazaStone, TILE_SIZE * 0.99, 0.07);
      // Outer architectural bowl ring
      const bowl = addCyl(group, mats.concreteLight, 1.05, 0.92, 1.28, 0, 0.07, 0);
      bowl.scale.set(1.06, 1.28, 0.94);
      // Green turf field inside
      const pitch = addCyl(group, mats.lawn, 0.68, 0.68, 0.1, 0, 1.05, 0, false);
      pitch.scale.set(0.72, 0.1, 0.62);
      // Cantilever roof halo
      const ring = new THREE.Mesh(sharedGeo.torus, mats.steel);
      ring.rotation.x = Math.PI / 2;
      ring.scale.set(0.95, 0.85, 0.9);
      ring.position.y = 1.42;
      ring.castShadow = true;
      group.add(ring);
      // 4 Floodlight pylons
      for (const [fx, fz] of [[-0.82, -0.72], [0.82, -0.72], [-0.82, 0.72], [0.82, 0.72]]) {
        addCyl(group, mats.darkSteel, 0.035, 0.045, 2.05, fx, 0.07, fz, false);
        addBox(group, mats.lampBulb, 0.22, 0.14, 0.08, fx, 2.05, fz, false);
      }
      break;
    }

    case 'landmark_tower': {
      addBasePad(group, mats.plazaStone, TILE_SIZE * 0.99, 0.1);
      addBox(group, mats.waterPool, 1.72, 0.04, 1.72, 0, 0.1, 0, false);
      // Sculptural crystalline tiers
      addBox(group, mats.glassAqua, 1.24, 3.8, 1.24, 0, 0.14, 0);
      addBox(group, mats.steel, 1.32, 0.14, 1.32, 0, 3.94, 0, false);
      const t2 = addBox(group, mats.glassOfficeDark, 0.9, 3.6, 0.9, 0, 4.08, 0);
      t2.rotation.y = Math.PI / 4;
      // Observation ring deck
      const deck = new THREE.Mesh(sharedGeo.torus, mats.copperAccent);
      deck.rotation.x = Math.PI / 2;
      deck.scale.set(0.72, 0.72, 1.2);
      deck.position.y = 7.85;
      group.add(deck);
      addCyl(group, mats.glassAqua, 0.14, 0.42, 2.8, 0, 7.68, 0);
      // Glowing skyline needle
      addCyl(group, mats.steel, 0.02, 0.09, 4.4, 0, 10.48, 0, false);
      addBox(group, mats.lampBulb, 0.18, 0.18, 0.18, 0, 14.88, 0, false);
      addBox(group, mats.beaconRed, 0.14, 0.14, 0.14, 0, 15.12, 0, false);
      break;
    }

    default: {
      addBasePad(group, mats.concreteLight);
      addBox(group, mats.glassOffice, 1.4, 2.2, 1.4, 0, 0.06, 0);
      break;
    }
  }

  return group;
}

/**
 * Builds composite multi-part vehicles (car, taxi, bus, truck) oriented along +Z.
 */
export function buildVehicleMesh(
  kind: 'sedan' | 'taxi' | 'bus' | 'truck',
  colorHex: number,
  mats: CityMaterialLibrary
): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.34,
    metalness: 0.48,
  });
  const tireMat = mats.darkSteel;

  if (kind === 'bus') {
    addBox(g, bodyMat, 0.42, 0.38, 1.15, 0, 0.08, 0);
    addBox(g, mats.glassOfficeDark, 0.44, 0.14, 0.96, 0, 0.25, 0.04, false);
    addBox(g, mats.headlight, 0.1, 0.05, 0.04, -0.14, 0.14, 0.58, false);
    addBox(g, mats.headlight, 0.1, 0.05, 0.04, 0.14, 0.14, 0.58, false);
    addBox(g, mats.taillight, 0.1, 0.05, 0.04, -0.14, 0.14, -0.58, false);
    addBox(g, mats.taillight, 0.1, 0.05, 0.04, 0.14, 0.14, -0.58, false);
    for (const [wx, wz] of [[-0.2, -0.34], [0.2, -0.34], [-0.2, 0.34], [0.2, 0.34]]) {
      const w = addCyl(g, tireMat, 0.08, 0.08, 0.07, wx, 0, wz, false);
      w.rotation.z = Math.PI / 2;
    }
  } else if (kind === 'truck') {
    addBox(g, bodyMat, 0.36, 0.26, 0.32, 0, 0.08, 0.34);
    addBox(g, mats.concreteLight, 0.4, 0.42, 0.66, 0, 0.1, -0.18);
    addBox(g, mats.glassOfficeDark, 0.34, 0.12, 0.08, 0, 0.24, 0.48, false);
    addBox(g, mats.headlight, 0.08, 0.04, 0.04, -0.12, 0.14, 0.5, false);
    addBox(g, mats.headlight, 0.08, 0.04, 0.04, 0.12, 0.14, 0.5, false);
    addBox(g, mats.taillight, 0.08, 0.04, 0.04, -0.12, 0.14, -0.52, false);
    addBox(g, mats.taillight, 0.08, 0.04, 0.04, 0.12, 0.14, -0.52, false);
    for (const [wx, wz] of [[-0.19, -0.3], [0.19, -0.3], [-0.19, 0.32], [0.19, 0.32]]) {
      const w = addCyl(g, tireMat, 0.075, 0.075, 0.06, wx, 0, wz, false);
      w.rotation.z = Math.PI / 2;
    }
  } else {
    // Sedan or Taxi
    addBox(g, bodyMat, 0.32, 0.14, 0.62, 0, 0.06, 0);
    addBox(g, mats.glassOfficeDark, 0.28, 0.12, 0.32, 0, 0.2, -0.02, false);
    if (kind === 'taxi') {
      addBox(g, mats.lampBulb, 0.12, 0.04, 0.06, 0, 0.32, -0.02, false);
    }
    addBox(g, mats.headlight, 0.07, 0.04, 0.03, -0.11, 0.11, 0.31, false);
    addBox(g, mats.headlight, 0.07, 0.04, 0.03, 0.11, 0.11, 0.31, false);
    addBox(g, mats.taillight, 0.07, 0.04, 0.03, -0.11, 0.11, -0.31, false);
    addBox(g, mats.taillight, 0.07, 0.04, 0.03, 0.11, 0.11, -0.31, false);
    for (const [wx, wz] of [[-0.16, -0.19], [0.16, -0.19], [-0.16, 0.19], [0.16, 0.19]]) {
      const w = addCyl(g, tireMat, 0.055, 0.055, 0.05, wx, 0, wz, false);
      w.rotation.z = Math.PI / 2;
    }
  }

  return g;
}
