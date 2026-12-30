export interface RitualSecondary {
  formula: string;
  kind: string;
  label: string;
}

export interface RitualVariant {
  secondary?: RitualSecondary | null;
  extraEffort: number;
  minimumCircle: number;
  affinity: boolean;
  formula?: string | null;
}

export interface RitualDefinition {
  secondary?: RitualSecondary | null;
  baseEffort: number;
  id: string;
  name: string;
  material: string;
  page: number;
  element: string;
  circle: number;
  execution?: string | null;
  range?: string | null;
  duration?: string | null;
  resistance?: string | null;
  target?: string | null;
  area?: string | null;
  effect?: string | null;
  discente?: RitualVariant | null;
  verdadeiro?: RitualVariant | null;
  requiredPath?: string | null;
  formula?: string | null;
  formulaKind?: string | null;
}

export interface ParanormalRitualView {
  known: { id: string; name: string; element: string; circle: number; acquisition: number }[];
  classSlots: { level: number; remaining: number; maximumCircle: number }[];
  maximumCircle: number;
  powerSlots: number;
  powerCircle: number;
  fieldStudy: boolean;
  unknownAllowed: boolean;
}

export interface RitualCommand {
  secondary?: boolean;
  variant: 'base' | 'discente' | 'verdadeiro';
  source?: 'class' | 'power' | 'study' | 'granted';
  stage?: number;
  confirmed?: boolean;
  actualEffort?: number | null;
}
