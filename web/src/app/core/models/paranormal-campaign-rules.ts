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
  requireRequisitionApproval?: boolean;
  allowMasterOverload?: boolean;
  allowFreeCreation: boolean;
  allowedClasses: string[];
  allowedEquipment: string[];
  allowedOrigins: string[];
  allowedPaths: string[];
  allowedMaterials: string[];
  approvalRequired: string[];
  approvedReleases: string[];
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
export interface ThreatDurability { effectiveHealth: number; rounds: number; expected: Range; comparison: string; }
export interface ParanormalWeaponProfile {
  style: 'melee' | 'thrown' | 'projectile' | 'firearm';
  proficiency: 'simple' | 'tactical' | 'heavy';
  grip: 'light' | 'one' | 'two';
  damage: string;
  damageType: string;
  margin: number;
  multiplier: number;
  range?: string | null;
  ammunition?: string | null;
  twoHandedDamage?: string | null;
  addsStrength: boolean;
}
export interface ParanormalEquipmentEntry {
  id: string;
  label: string;
  material: string;
  page: number;
  tier: number;
  spaces: number;
  carried: boolean;
  weapon?: ParanormalWeaponProfile | null;
  magazine?: number | null;
  ammoUse?: string | null;
  module?: string | null;
  element?: string | null;
  curseOptions?: {id:string; name:string; element:string; required:string}[] | null;
  modificationOptions?: WeaponModification[];
}
export interface WeaponModification { id: string; label: string; spacesReduction: number; }
export interface ParanormalInventoryView {
  defenseBonus: number; spaces: number; unclassified: number; capacity: number; maximum: number; overloaded: boolean; overMaximum: boolean;
  rank: { id: string; name: string; prestige: number; credit: string; limits: number[] };
  equipped?: {value:string;label:string}[];
  requisitioned: number[]; catalogue: ParanormalEquipmentEntry[];
}
export interface ThreatControlBudget {
  percent: Range; minimumCost: number; maximumCost: number;
  remainingAtMinimum: number; remainingAtMaximum: number; needsAdjustment: boolean;
}
