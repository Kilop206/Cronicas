export interface PursuitSetup {
  role: 'hunter' | 'prey';
  transport: 'foot' | 'vehicle' | 'mount';
  length: 'standard' | 'short' | 'long' | 'extended';
  difficulty: number;
}

export interface PursuitView {
  setup: PursuitSetup | null;
  successes: number;
  failures: number;
  successGoal: number;
  failureLimit: number;
  extraEfforts: number;
  skill: string | null;
  enabled: boolean;
  closed: boolean;
  moves: { value: string; label: string }[];
  alternatives: { value: string; label: string }[];
}

export interface EngineeringTier {
  level: number;
  name: string;
  difficulty: number;
  successes: number;
  components: number;
  facility: string;
  componentSpaces: number;
}

export interface EngineeringCheck {
  level: number;
  facility: number;
  stage: 'plan' | 'build' | 'validate' | 'repair';
  skill: string;
  successes: number;
  failures: number;
  planConfirmed: boolean;
  viable: boolean;
  alternateApproved: boolean;
  defectConfirmed: boolean;
}
