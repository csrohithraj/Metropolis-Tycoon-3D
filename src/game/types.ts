export type BuildingCategory =
  | 'roads'
  | 'residential'
  | 'commercial'
  | 'industrial'
  | 'utilities'
  | 'services'
  | 'transit'
  | 'leisure';

export type BuildingTypeId =
  // Roads
  | 'road_street'
  | 'road_two_lane'
  | 'road_avenue'
  | 'road_boulevard'
  | 'road_highway'
  | 'road_pedestrian'
  // Residential
  | 'house_small'
  | 'townhouse'
  | 'res_medium'
  | 'apartment_large'
  | 'luxury_condo'
  // Commercial / Office
  | 'shop_small'
  | 'retail_plaza'
  | 'commercial_block'
  | 'shopping_mall'
  | 'office_block'
  | 'office_tower'
  // Industrial
  | 'warehouse'
  | 'factory_small'
  | 'industrial_plant'
  | 'logistics_hub'
  // Utilities
  | 'solar_array'
  | 'power_plant'
  | 'water_tower'
  | 'water_treatment'
  | 'recycling_center'
  // Services
  | 'school'
  | 'university'
  | 'clinic'
  | 'hospital'
  | 'fire_station'
  | 'police_station'
  // Transit
  | 'bus_depot'
  | 'metro_station'
  | 'rail_terminal'
  // Leisure / Civic
  | 'trees'
  | 'park'
  | 'street_decor'
  | 'museum'
  | 'stadium'
  | 'landmark_tower';

export type OverlayMode =
  | 'none'
  | 'traffic'
  | 'land_value'
  | 'happiness'
  | 'power'
  | 'water'
  | 'pollution'
  | 'healthcare'
  | 'education'
  | 'safety';

export type WeatherMode = 'clear' | 'overcast' | 'rain' | 'storm';
export type QualityPreset = 'low' | 'medium' | 'high' | 'ultra';
export type GameMode = 'career' | 'sandbox' | 'scenario';
export type ScreenState = 'title' | 'playing' | 'paused';
export type CameraPreset = 'overview' | 'downtown' | 'waterfront' | 'street' | 'cinematic';

export type ToolId = 'inspect' | 'bulldoze' | 'upgrade_road' | 'district' | BuildingTypeId;

export type ServiceKind =
  | 'power'
  | 'water'
  | 'waste'
  | 'education'
  | 'healthcare'
  | 'fire'
  | 'police'
  | 'transit'
  | 'park'
  | 'landmark';

export interface BuildingDefinition {
  id: BuildingTypeId;
  name: string;
  shortName: string;
  category: BuildingCategory;
  description: string;
  cost: number;
  upkeep: number;
  unlockStage: number;
  requiresRoad: boolean;
  housing: number;
  jobs: number;
  taxIncome: number; // Base daily tax per capacity / building
  powerDelta: number; // Positive = produces MW, negative = consumes MW
  waterDelta: number; // Positive = produces m3, negative = consumes m3
  wasteDelta: number; // Positive = processes, negative = produces
  happinessBonus: number;
  pollution: number; // Positive = pollutes, negative = cleans air
  landValueBonus: number;
  serviceKind?: ServiceKind;
  serviceRadius?: number; // Tiles
  roadCapacity?: number; // Vehicles/tick capacity for roads
  roadSpeed?: number; // Speed multiplier for vehicles
  roadTier?: number; // 0 = pedestrian, 1 = street, 2 = 2-lane, 3 = avenue, 4 = boulevard, 5 = highway
  isOffice?: boolean;
  tourismValue?: number;
  canUpgrade?: boolean;
  accentHex: string;
}

export interface PlacedEntity {
  id: string;
  type: BuildingTypeId;
  gx: number;
  gz: number;
  rotation: 0 | 1 | 2 | 3;
  variant: number;
  level: 1 | 2 | 3;
  builtDay: number;
  builtAt: number;
  districtId?: string;
}

export interface District {
  id: string;
  name: string;
  color: string;
  taxMod: number; // -3 to +3 percentage points
  ecoPolicy: boolean;
  highRiseBan: boolean;
  transitPriority: boolean;
}

export interface PolicySettings {
  taxResidential: number; // 4..18 (%)
  taxCommercial: number; // 4..18 (%)
  taxIndustrial: number; // 4..18 (%)
  taxOffice: number; // 4..18 (%)
  budgetUtilities: number; // 50..150 (%)
  budgetHealth: number; // 50..150 (%)
  budgetEducation: number; // 50..150 (%)
  budgetSafety: number; // 50..150 (%)
  budgetTransit: number; // 50..150 (%)
}

export interface LandQuadrant {
  id: 'nw' | 'ne' | 'sw' | 'se' | 'north' | 'south' | 'west' | 'east';
  name: string;
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
  cost: number;
}

export interface DemandState {
  residential: number; // -100..100
  commercial: number;
  office: number;
  industrial: number;
  reasons: {
    residential: string;
    commercial: string;
    office: string;
    industrial: string;
  };
}

export interface UtilitiesState {
  powerProduced: number;
  powerUsed: number;
  waterProduced: number;
  waterUsed: number;
  wasteCapacity: number;
  wasteProduced: number;
  powerRatio: number; // 0..1
  waterRatio: number; // 0..1
  wasteRatio: number; // 0..1
}

export interface ServicesState {
  healthcareCoverage: number; // 0..100
  educationCoverage: number; // 0..100
  safetyCoverage: number; // 0..100
  transitCoverage: number; // 0..100
  parkCoverage: number; // 0..100
  avgLandValue: number; // 0..100
  avgPollution: number; // 0..100
  trafficFlow: number; // 0..100 (100 = free flowing)
  congestedRoadCount: number;
  avgHappiness: number; // 0..100
}

export interface DemographicsState {
  children: number;
  students: number;
  workers: number;
  seniors: number;
  employed: number;
  unemploymentRate: number; // 0..100
  educationLevel: number; // 0..100
}

export interface EconomyBreakdown {
  residentialTax: number;
  commercialIncome: number;
  officeIncome: number;
  industrialIncome: number;
  tourismIncome: number;
  transitIncome: number;
  utilityExpenses: number;
  serviceExpenses: number;
  roadExpenses: number;
  loanInterest: number;
  totalIncome: number;
  totalExpenses: number;
  netIncome: number;
  cityValue: number;
}

export interface CityHistoryPoint {
  day: number;
  money: number;
  population: number;
  happiness: number;
  netIncome: number;
  trafficFlow: number;
  landValue: number;
}

export interface CityNotification {
  id: string;
  title: string;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'milestone';
  createdAt: number;
}

export interface GameSettings {
  soundEnabled: boolean;
  sfxVolume: number; // 0..1
  ambientVolume: number; // 0..1
  autoDayNight: boolean;
  timeOfDay: number; // 0..24
  weather: WeatherMode;
  autoWeather: boolean;
  showGrid: boolean;
  quality: QualityPreset;
  autoSave: boolean;
  speed: 0 | 1 | 2 | 4;
}

export interface TileMetrics {
  landValue: number;
  pollution: number;
  happiness: number;
  hasRoad: boolean;
  hasPower: boolean;
  hasWater: boolean;
  healthcare: number;
  education: number;
  safety: number;
  transit: number;
  trafficLoad: number; // 0..1.5
}

export interface ScenarioDefinition {
  id: string;
  name: string;
  subtitle: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  startingMoney: number;
  goalLabel: string;
  goalPopulation: number;
  goalHappiness: number;
  goalNetIncome: number;
  goalTrafficFlow: number;
  unlockAllLand: boolean;
  weather: WeatherMode;
}

export interface StageDefinition {
  stage: number;
  name: string;
  subtitle: string;
  minPopulation: number;
  minBuildings: number;
  minHappiness: number;
  minCashEarned: number;
  bonusGrant: number;
  unlockSummary: string;
}

export interface CityState {
  slotId: string;
  cityName: string;
  mode: GameMode;
  scenarioId?: string;
  unlimitedMoney: boolean;
  day: number;
  money: number;
  loanDebt: number;
  peakMoney: number;
  totalRevenue: number;
  totalExpenses: number;
  population: number;
  housingCapacity: number;
  jobs: number;
  currentStage: number;
  unlockedStages: number[];
  unlockedQuadrants: string[];
  entities: PlacedEntity[];
  districts: District[];
  policies: PolicySettings;
  history: CityHistoryPoint[];
  settings: GameSettings;
  tutorialStep: number; // -1 = completed/dismissed, 0..4 active
  scenarioCompleted: boolean;
  // Derived live metrics
  economy: EconomyBreakdown;
  utilities: UtilitiesState;
  services: ServicesState;
  demographics: DemographicsState;
  demand: DemandState;
  tileMetrics: Record<string, TileMetrics>;
}

export interface SaveSlotSummary {
  slotId: string;
  exists: boolean;
  cityName: string;
  mode: GameMode;
  day: number;
  population: number;
  money: number;
  savedAt: number;
  version: number;
}

export interface SaveDataV2 {
  version: 2;
  savedAt: number;
  slotId: string;
  cityName: string;
  mode: GameMode;
  scenarioId?: string;
  unlimitedMoney: boolean;
  day: number;
  money: number;
  loanDebt: number;
  peakMoney: number;
  totalRevenue: number;
  totalExpenses: number;
  population: number;
  currentStage: number;
  unlockedStages: number[];
  unlockedQuadrants: string[];
  entities: PlacedEntity[];
  districts: District[];
  policies: PolicySettings;
  history: CityHistoryPoint[];
  settings: GameSettings;
  tutorialStep: number;
  scenarioCompleted: boolean;
}

export interface LegacySaveDataV1 {
  version: 1;
  savedAt: number;
  cityName: string;
  day: number;
  money: number;
  peakMoney: number;
  totalRevenue: number;
  totalExpenses: number;
  population: number;
  currentStage: number;
  unlockedStages: number[];
  debtDays: number;
  entities: Array<{
    id: string;
    type: string;
    gx: number;
    gz: number;
    rotation: 0 | 1 | 2 | 3;
    variant: number;
    builtDay: number;
    builtAt: number;
  }>;
  history: Array<{
    day: number;
    money: number;
    population: number;
    happiness: number;
  }>;
  settings: Partial<{
    soundEnabled: boolean;
    soundVolume: number;
    autoDayNight: boolean;
    timeOfDay: number;
    showGrid: boolean;
    quality: 'low' | 'medium' | 'high';
    autoSave: boolean;
  }>;
}
