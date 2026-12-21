import * as THREE from 'three';
import { ProceduralTexturePack } from './textures';

export interface CityMaterialLibrary {
  concreteLight: THREE.MeshStandardMaterial;
  concreteDark: THREE.MeshStandardMaterial;
  plazaStone: THREE.MeshStandardMaterial;
  steel: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  copperAccent: THREE.MeshStandardMaterial;
  glassOffice: THREE.MeshPhysicalMaterial;
  glassOfficeDark: THREE.MeshPhysicalMaterial;
  glassAqua: THREE.MeshPhysicalMaterial;
  apartmentLight: THREE.MeshStandardMaterial;
  apartmentWarm: THREE.MeshStandardMaterial;
  brick: THREE.MeshStandardMaterial;
  stuccoCream: THREE.MeshStandardMaterial;
  stuccoSage: THREE.MeshStandardMaterial;
  stuccoSlate: THREE.MeshStandardMaterial;
  roofTerracotta: THREE.MeshStandardMaterial;
  roofSlate: THREE.MeshStandardMaterial;
  roofMetal: THREE.MeshStandardMaterial;
  retailFacade: THREE.MeshStandardMaterial;
  awningRed: THREE.MeshStandardMaterial;
  awningTeal: THREE.MeshStandardMaterial;
  awningGold: THREE.MeshStandardMaterial;
  industrialWall: THREE.MeshStandardMaterial;
  solarPanel: THREE.MeshStandardMaterial;
  waterPool: THREE.MeshStandardMaterial;
  lawn: THREE.MeshStandardMaterial;
  bark: THREE.MeshStandardMaterial;
  foliagePine: THREE.MeshStandardMaterial;
  foliageLeaf: THREE.MeshStandardMaterial;
  foliageBlossom: THREE.MeshStandardMaterial;
  lampBulb: THREE.MeshStandardMaterial;
  beaconRed: THREE.MeshStandardMaterial;
  medicalRed: THREE.MeshStandardMaterial;
  headlight: THREE.MeshStandardMaterial;
  taillight: THREE.MeshStandardMaterial;
  windowWarmSolid: THREE.MeshStandardMaterial;
  setNightIntensity: (nightFactor: number) => void;
  dispose: () => void;
}

export function createCityMaterials(tex: ProceduralTexturePack): CityMaterialLibrary {
  const glassOffice = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: tex.glassOfficeMap,
    emissive: new THREE.Color(0xffe1a8),
    emissiveMap: tex.glassOfficeEmissive,
    emissiveIntensity: 0.08,
    roughness: 0.16,
    metalness: 0.62,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });

  const glassOfficeDark = new THREE.MeshPhysicalMaterial({
    color: 0xd0deee,
    map: tex.glassOfficeMap,
    emissive: new THREE.Color(0xcde6ff),
    emissiveMap: tex.glassOfficeEmissive,
    emissiveIntensity: 0.08,
    roughness: 0.14,
    metalness: 0.72,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
  });

  const glassAqua = new THREE.MeshPhysicalMaterial({
    color: 0xbde8f0,
    map: tex.glassOfficeMap,
    emissive: new THREE.Color(0xffe5b8),
    emissiveMap: tex.glassOfficeEmissive,
    emissiveIntensity: 0.08,
    roughness: 0.12,
    metalness: 0.52,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const apartmentLight = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.apartmentMap,
    emissive: new THREE.Color(0xffd288),
    emissiveMap: tex.apartmentEmissive,
    emissiveIntensity: 0.06,
    roughness: 0.72,
    metalness: 0.06,
  });

  const apartmentWarm = new THREE.MeshStandardMaterial({
    color: 0xead8c6,
    map: tex.apartmentMap,
    emissive: new THREE.Color(0xffcc7c),
    emissiveMap: tex.apartmentEmissive,
    emissiveIntensity: 0.06,
    roughness: 0.76,
    metalness: 0.04,
  });

  const brick = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.brickMap,
    emissive: new THREE.Color(0xffcf82),
    emissiveMap: tex.brickEmissive,
    emissiveIntensity: 0.06,
    roughness: 0.86,
    metalness: 0.02,
  });

  const retailFacade = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.retailMap,
    emissive: new THREE.Color(0xffe2a0),
    emissiveMap: tex.retailEmissive,
    emissiveIntensity: 0.12,
    roughness: 0.42,
    metalness: 0.18,
  });

  const windowWarmSolid = new THREE.MeshStandardMaterial({
    color: 0x45607a,
    emissive: new THREE.Color(0xffd27a),
    emissiveIntensity: 0.08,
    roughness: 0.18,
    metalness: 0.45,
  });

  const lampBulb = new THREE.MeshStandardMaterial({
    color: 0xfff5dc,
    emissive: new THREE.Color(0xffdb94),
    emissiveIntensity: 0.35,
    roughness: 0.2,
    metalness: 0.0,
  });

  const beaconRed = new THREE.MeshStandardMaterial({
    color: 0xff4c4c,
    emissive: new THREE.Color(0xff2e2e),
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  const headlight = new THREE.MeshStandardMaterial({
    color: 0xfffbe8,
    emissive: new THREE.Color(0xfff1c4),
    emissiveIntensity: 0.25,
    roughness: 0.2,
  });

  const taillight = new THREE.MeshStandardMaterial({
    color: 0xd93838,
    emissive: new THREE.Color(0xff2a2a),
    emissiveIntensity: 0.65,
    roughness: 0.2,
  });

  const lib: CityMaterialLibrary = {
    concreteLight: new THREE.MeshStandardMaterial({ color: 0xcbd0d6, roughness: 0.88, metalness: 0.04 }),
    concreteDark: new THREE.MeshStandardMaterial({ color: 0x5c6672, roughness: 0.86, metalness: 0.08 }),
    plazaStone: new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex.plazaMap, roughness: 0.82, metalness: 0.05 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x9aa6b4, roughness: 0.28, metalness: 0.86 }),
    darkSteel: new THREE.MeshStandardMaterial({ color: 0x3b444f, roughness: 0.36, metalness: 0.82 }),
    copperAccent: new THREE.MeshStandardMaterial({ color: 0xc58d58, roughness: 0.32, metalness: 0.78 }),
    glassOffice,
    glassOfficeDark,
    glassAqua,
    apartmentLight,
    apartmentWarm,
    brick,
    stuccoCream: new THREE.MeshStandardMaterial({ color: 0xe9e1d3, roughness: 0.85, metalness: 0.02 }),
    stuccoSage: new THREE.MeshStandardMaterial({ color: 0xc2cfc1, roughness: 0.86, metalness: 0.02 }),
    stuccoSlate: new THREE.MeshStandardMaterial({ color: 0xaab6c2, roughness: 0.82, metalness: 0.05 }),
    roofTerracotta: new THREE.MeshStandardMaterial({ color: 0xa8553b, roughness: 0.82, metalness: 0.04 }),
    roofSlate: new THREE.MeshStandardMaterial({ color: 0x3c4552, roughness: 0.78, metalness: 0.14 }),
    roofMetal: new THREE.MeshStandardMaterial({ color: 0x697888, roughness: 0.42, metalness: 0.65 }),
    retailFacade,
    awningRed: new THREE.MeshStandardMaterial({ color: 0xb84646, roughness: 0.76, metalness: 0.05 }),
    awningTeal: new THREE.MeshStandardMaterial({ color: 0x2f858b, roughness: 0.76, metalness: 0.05 }),
    awningGold: new THREE.MeshStandardMaterial({ color: 0xc4913a, roughness: 0.72, metalness: 0.08 }),
    industrialWall: new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex.industrialMap, roughness: 0.62, metalness: 0.44 }),
    solarPanel: new THREE.MeshStandardMaterial({ color: 0x1b3a66, roughness: 0.18, metalness: 0.78 }),
    waterPool: new THREE.MeshStandardMaterial({ color: 0x2b8ec4, roughness: 0.12, metalness: 0.25 }),
    lawn: new THREE.MeshStandardMaterial({ color: 0x3b6e39, roughness: 0.95, metalness: 0.0 }),
    bark: new THREE.MeshStandardMaterial({ color: 0x543f30, roughness: 0.92, metalness: 0.0 }),
    foliagePine: new THREE.MeshStandardMaterial({ color: 0x255231, roughness: 0.9, metalness: 0.0 }),
    foliageLeaf: new THREE.MeshStandardMaterial({ color: 0x3f7a3c, roughness: 0.88, metalness: 0.0 }),
    foliageBlossom: new THREE.MeshStandardMaterial({ color: 0xd98fa6, roughness: 0.85, metalness: 0.0 }),
    lampBulb,
    beaconRed,
    medicalRed: new THREE.MeshStandardMaterial({ color: 0xd94343, roughness: 0.45, metalness: 0.1 }),
    headlight,
    taillight,
    windowWarmSolid,
    setNightIntensity: (nightFactor: number) => {
      const f = Math.max(0, Math.min(1, nightFactor));
      glassOffice.emissiveIntensity = 0.04 + f * 1.45;
      glassOfficeDark.emissiveIntensity = 0.04 + f * 1.5;
      glassAqua.emissiveIntensity = 0.04 + f * 1.35;
      apartmentLight.emissiveIntensity = 0.03 + f * 1.25;
      apartmentWarm.emissiveIntensity = 0.03 + f * 1.25;
      brick.emissiveIntensity = 0.03 + f * 1.15;
      retailFacade.emissiveIntensity = 0.08 + f * 1.55;
      windowWarmSolid.emissiveIntensity = 0.05 + f * 1.5;
      lampBulb.emissiveIntensity = 0.25 + f * 2.6;
      headlight.emissiveIntensity = 0.2 + f * 2.8;
    },
    dispose: () => {
      Object.values(lib).forEach((v) => {
        if (v instanceof THREE.Material) v.dispose();
      });
    },
  };

  return lib;
}
