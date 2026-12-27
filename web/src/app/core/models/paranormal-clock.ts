export interface ParanormalClock {
  id: string;
  name: string;
  visibility: 'public' | 'partial' | 'gm';
  segments: number | null;
  filled: number | null;
  reversible: boolean;
  hint: string;
  trigger: string | null;
  revision: number | null;
}

export interface ParanormalClockInput {
  name: string;
  segments: number;
  reversible: boolean;
  visibility: ParanormalClock['visibility'];
  hint: string;
  trigger: string;
}
