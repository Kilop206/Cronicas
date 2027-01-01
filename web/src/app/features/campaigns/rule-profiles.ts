import type { ParanormalCampaignRules } from '../../core/models/paranormal-campaign-rules';

export const profileLabels = {
  initialLevel: 'Nível inicial', maximumLevel: 'Nível máximo', initialNex: 'NEX inicial',
  creationNexLimit: 'NEX na criação', maximumNex: 'NEX máximo', initialRank: 'Patente',
  extraParanormalPowers: 'Poderes adicionais', options: 'Regras opcionais', allowedMaterials: 'Livros habilitados'
};
type Key = keyof typeof profileLabels;
export type ProgressionProfile = Pick<ParanormalCampaignRules, Key>;
export interface RuleProfile { format: 'cronicas.ordem-1.3/1'; name: string; rules: ProgressionProfile }
export const profileKeys = Object.keys(profileLabels) as Key[];

export function collectProfile(source: ProgressionProfile): ProgressionProfile {
  const {initialLevel, maximumLevel, initialNex, creationNexLimit, maximumNex, initialRank,
    extraParanormalPowers, options, allowedMaterials} = source;
  return {initialLevel, maximumLevel, initialNex, creationNexLimit, maximumNex, initialRank,
    extraParanormalPowers, options: [...options].sort(), allowedMaterials: [...allowedMaterials].sort()};
}

export function validateProfile(value: RuleProfile, ranks: string[][], options: string[][], materials: string[][]): RuleProfile {
  const invalid = new Error('Perfil de Ordem 1.3 inválido. Confira a versão, os limites e as regras selecionadas.');
  if (value?.format !== 'cronicas.ordem-1.3/1' || typeof value.name !== 'string' || !value.name.trim() ||
      value.name.length > 60 || !value.rules) throw invalid;
  const r = value.rules;
  const validList = (list: string[], allowed: string[][]) => Array.isArray(list) && list.length <= allowed.length &&
    new Set(list).size === list.length && list.every(id => allowed.some(([key]) => key === id));
  const nex = [r.initialNex, r.creationNexLimit, r.maximumNex];
  if (!validList(r.options, options) || !validList(r.allowedMaterials, materials) ||
      !ranks.some(([key]) => key === r.initialRank) ||
      ![...nex, r.initialLevel, r.maximumLevel, r.extraParanormalPowers].every(Number.isInteger) ||
      r.initialLevel < 1 || r.maximumLevel > 20 || r.initialLevel > r.maximumLevel ||
      r.extraParanormalPowers < 0 || r.extraParanormalPowers > 20 ||
      r.initialNex < 0 || r.maximumNex > 99 || r.initialNex > r.creationNexLimit || r.creationNexLimit > r.maximumNex ||
      (!r.options.includes('nex-experiencia') && nex.some(n => n !== 99 && n % 5 !== 0)) ||
      (r.options.includes('aprendizado-lento') && r.options.includes('aprendizado-em-campo'))) throw invalid;
  return { format: value.format, name: value.name.trim(), rules: collectProfile(r) };
}
