export interface ParanormalCampaignRules {
  schemaVersion: number;
  options: string[];
  initialLevel: number;
  maximumLevel: number;
  initialNex: number;
  maximumNex: number;
  creationNexLimit: number;
  initialRank: string;
  extraParanormalPowers: number;
  allowedOrigins: string[];
  allowedPaths: string[];
  allowedMaterials: string[];
  approvalRequired: string[];
  customRules: string;
}

export interface ParanormalCampaignRuleDocument {
  revision: number;
  settings: ParanormalCampaignRules;
}

interface Range { minimum: number; maximum: number; }
interface ThreatBaseline {
  vd: number; health: number; defense: number; attackDice: number; attackBonus: number;
  difficulty: number; damagePerRound: number;
}

export interface ThreatGuideRecommendation {
  baseline: ThreatBaseline;
  reference: ThreatBaseline;
  attributes: { total: Range; maximum: number; weakSave: number; averageSave: number; strongSave: number };
  protections: { mundaneReduction: Range; elementalReduction: Range; regeneration: Range; slowSpeed: number; normalSpeed: number; fastSpeed: number };
  presence: { difficulty: number; damage: string; immuneNex: number | null } | null;
  soloBoss: { turns: Range; threatPoints: number; reactions: Range };
  repertoire: { passives: Range; actions: Range; reactions: Range; phases: Range };
  classification: string;
  encounterMechanic: string;
  realityReductionSource: string | null;
}

export interface HordeRecommendation { health: number; vd: number; active: number; damageMultiplier: number; presenceDice: number; }
export interface ThreatEncounterBudget { groupVd: number; difficultyFactor: number; capacityFactor: number; recommendedVd: number; }
export interface ThreatAccuracy { hitProbability: number; narrativeInitiative: number; }
export interface ParanormalEquipmentEntry { id: string; label: string; material: string; page: number; tier: number; spaces: number; carried: boolean; }
export interface ParanormalInventoryView {
  spaces: number; unclassified: number; capacity: number; maximum: number; overloaded: boolean; overMaximum: boolean;
  rank: { id: string; name: string; prestige: number; credit: string; limits: number[] };
  requisitioned: number[]; catalogue: ParanormalEquipmentEntry[];
}
export interface ThreatControlBudget {
  percent: Range; minimumCost: number; maximumCost: number;
  remainingAtMinimum: number; remainingAtMaximum: number; needsAdjustment: boolean;
}
