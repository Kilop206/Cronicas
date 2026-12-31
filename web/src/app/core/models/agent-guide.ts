import type { ParanormalEquipmentEntry } from './paranormal-campaign-rules';
import type { RitualDefinition } from './paranormal-rituals';
import type { CharacterInput } from '../contracts/api-models';
import type { ParanormalProgression } from '../../features/sheets/rules/d20-rule-roll-context';

interface Entry { id: string; name: string; material: string; page?: number }
export interface Path extends Entry { milestones: number[]; classId: string; skills: string[] }
export interface Power extends Entry { group: string; requirement: string; paranormal: boolean }
export interface StudyReference {
  counter: string; limit?: number | null; overloadDifficulty?: number | null; masterOnly: boolean;
  id: string; module: string; kind: string; name: string; health?: number | null; stats: Record<string,string | number>;
}
export const describeStudy = (entry: StudyReference) => Object.entries(entry.stats).map(([key,value]) => key+' '+value).join(' · ');
export interface AgentOptions { origins?: NonNullable<ParanormalProgression['training']>['origins']; studies: StudyReference[]; paths: Path[]; powers: Power[] }
export interface Benefits {
  canTranscend: boolean; path?: Path; slots: number[]; freeRemaining: number; determinationCurrent?: number;
  skills: {name: string; level: number; source: string}[];
  powers: {power: Power; level: number; free: boolean; transcended: boolean}[];
}
export interface GuideOptions {
  personalChoices: { value:string; label:string }[]; ranks: {value:string;label:string}[];
  revision: number; rulesRevision: number; initialNex: number; rank: string; limit: number; master: boolean;
  free: boolean; options: string[]; materials: string[]; classes: {value: string; label: string}[];
  choices: AgentOptions; equipment: ParanormalEquipmentEntry[];
  rituals: Pick<RitualDefinition, 'id'|'name'|'circle'|'element'|'material'>[];
}
export interface PickAt { id: string; stage: number }
export interface Draft {
  personal?: { options:string[]; level:number; rank:string };
  name: string; portraitUrl: string; appearance: string; classId: string; nex: number; attributes: Record<string, number>;
  training: { originId: string; origin: string[]; class: string[]; choices: string[] };
  path: string; powers: PickAt[]; rituals: PickAt[]; equipment: string[]; requisitioned?: boolean; equipWeapons?: boolean; affinity: string; increases: string[]; studies: string[];
}
export interface GuideRequest { campaignId: string | null; systemId: string; rulesRevision: number; revision: number; draft: Draft }
export interface Proposal {
  sheet: CharacterInput; progression: ParanormalProgression; training: NonNullable<ParanormalProgression['training']>;
  milestones: number[]; load: number; capacity: number; conflicts: string[];
}
export const searchKey = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
export function matchesClass(power: Power, id: string) {
  return power.paranormal || !power.group || power.group.split('|').includes(id);
}
export function requirement(power: Power) {
  return power.requirement.replace(/per_/g, 'Treino em ').replace(/_/g, ' ').replace(/-/g,' ').replace(/,/g, ' · ');
}
