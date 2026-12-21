import { LandQuadrant, ScenarioDefinition, StageDefinition } from './types';

export const STAGES: StageDefinition[] = [
  {
    stage: 1,
    name: 'Coastal Settlement',
    subtitle: 'Lay the first roads and welcome pioneering residents.',
    minPopulation: 0,
    minBuildings: 0,
    minHappiness: 0,
    minCashEarned: 0,
    bonusGrant: 0,
    unlockSummary: 'Streets, Houses, Townhouses, Shops, Solar, Water Tower & School',
  },
  {
    stage: 2,
    name: 'Growing Village',
    subtitle: 'Expand avenues, commerce, healthcare, and transit.',
    minPopulation: 60,
    minBuildings: 10,
    minHappiness: 56,
    minCashEarned: 1500,
    bonusGrant: 18000,
    unlockSummary: 'Avenues, Apartments, Retail, Power Station, Clinics & Bus Depot',
  },
  {
    stage: 3,
    name: 'Thriving Town',
    subtitle: 'Balance offices, heavy industry, safety, and culture.',
    minPopulation: 200,
    minBuildings: 22,
    minHappiness: 62,
    minCashEarned: 8000,
    bonusGrant: 32000,
    unlockSummary: 'Malls, Mid-Rise Offices, Heavy Plant, Police, Treatment & Museum',
  },
  {
    stage: 4,
    name: 'Modern City',
    subtitle: 'Build skyward with towers, universities, and metro transit.',
    minPopulation: 480,
    minBuildings: 38,
    minHappiness: 68,
    minCashEarned: 28000,
    bonusGrant: 55000,
    unlockSummary: 'High-Rises, Skyscrapers, Boulevards, Highways, Hospital & Metro',
  },
  {
    stage: 5,
    name: 'Regional Hub',
    subtitle: 'Connect districts with rail, smart logistics, and luxury living.',
    minPopulation: 950,
    minBuildings: 56,
    minHappiness: 73,
    minCashEarned: 75000,
    bonusGrant: 95000,
    unlockSummary: 'Luxury Condos, Logistics Hub, Rail Terminal & Stadium',
  },
  {
    stage: 6,
    name: 'Grand Metropolis',
    subtitle: 'Crown the skyline with the iconic Metropolis Spire.',
    minPopulation: 1800,
    minBuildings: 78,
    minHappiness: 78,
    minCashEarned: 180000,
    bonusGrant: 160000,
    unlockSummary: 'Metropolis Spire & Master Mayor Honor',
  },
];

export function getStageDefinition(stage: number): StageDefinition {
  return STAGES[Math.max(0, Math.min(STAGES.length - 1, stage - 1))];
}

// Core unlocked area is x: [10..29], z: [10..29] (20x20 = 400 tiles).
// Expanding unlocks the 4 flanking coastal & hillside sectors across the full 40x40 world!
export const LAND_QUADRANTS: LandQuadrant[] = [
  { id: 'north', name: 'North Ridge', xMin: 10, xMax: 29, zMin: 0, zMax: 9, cost: 22000 },
  { id: 'south', name: 'Harborfront', xMin: 10, xMax: 29, zMin: 30, zMax: 39, cost: 26000 },
  { id: 'west', name: 'West Valley', xMin: 0, xMax: 9, zMin: 0, zMax: 39, cost: 34000 },
  { id: 'east', name: 'East Peninsula', xMin: 30, xMax: 39, zMin: 0, zMax: 39, cost: 36000 },
];

export const SCENARIOS: ScenarioDefinition[] = [
  {
    id: 'coastal_gateway',
    name: 'Coastal Gateway',
    subtitle: 'Turn a small starter hamlet on the bay into a prosperous harbor town.',
    difficulty: 'Easy',
    startingMoney: 95000,
    goalLabel: 'Reach 350 residents with 68%+ happiness',
    goalPopulation: 350,
    goalHappiness: 68,
    goalNetIncome: 500,
    goalTrafficFlow: 70,
    unlockAllLand: false,
    weather: 'clear',
  },
  {
    id: 'gridlock_rescue',
    name: 'Gridlock Rescue',
    subtitle: 'Untangle a dense commercial district by upgrading roads and adding transit.',
    difficulty: 'Medium',
    startingMoney: 65000,
    goalLabel: 'Restore 82%+ traffic flow & +$1,200/day net income',
    goalPopulation: 400,
    goalHappiness: 70,
    goalNetIncome: 1200,
    goalTrafficFlow: 82,
    unlockAllLand: true,
    weather: 'overcast',
  },
  {
    id: 'green_horizon',
    name: 'Green Horizon',
    subtitle: 'Build a thriving eco-city through heavy coastal rain with zero reliance on coal.',
    difficulty: 'Hard',
    startingMoney: 75000,
    goalLabel: 'Reach 600 residents & 78%+ happiness',
    goalPopulation: 600,
    goalHappiness: 78,
    goalNetIncome: 1500,
    goalTrafficFlow: 78,
    unlockAllLand: true,
    weather: 'rain',
  },
];

export const DISTRICT_PALETTE = [
  '#4fa8ff',
  '#52cc8b',
  '#f2a65a',
  '#c084fc',
  '#4dd0e1',
  '#f07178',
];
