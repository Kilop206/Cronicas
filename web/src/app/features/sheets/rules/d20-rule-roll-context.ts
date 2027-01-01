import { Injectable, OnDestroy, inject, signal } from '@angular/core';
import { Subscription, finalize } from 'rxjs';
import { ApiService, Character, RpgSystem, apiError } from '../../../api';
import type { ParanormalInventoryView } from '../../../core/models/paranormal-campaign-rules';
import type { ParanormalRitualView } from '../../../core/models/paranormal-rituals';
import type { EngineeringTier, PursuitView } from '../../../core/models/paranormal-scene-rules';

type Checks = Record<string, {expression: string | null; error: string | null}>;
type RuleChoice = { value: string; label: string };
export interface EstudosOrigin {
  first: string; second: string;
  id: string; name: string; power: string; effort: number; limit: string | null;
  context: string; bonus: number; skills: string[]; formula: string | null;
}
export type Advancement = Pick<ParanormalProgression,'survivorStage'|'level'|'nex'|'baseResources'|'benefits'|'determination'|'attributeProgression'|'rituals'> & {
  version: number; campaignRulesRevision: number; action: string; target: number;
  option: string | null; message: string; maxHealth: number; maxMana: number; maxSanity: number;
  training?: {level:number;budget:number;used:number}[];
};
export type ParanormalProgression = {
  baseMovement?: number;
  baseResources?: { pv: number; pe: number; san: number } | null;
  benefits?: import('../../../core/models/agent-guide').Benefits;
  determination?: number | null; negativeAttributes?: boolean;
  studyLimits?: {load:number|null; instability:number|null; limit:number; difficulty:number|null};
  studies?: {status?:string;entry:import('../../../core/models/agent-guide').StudyReference;amount:number}[];
  toxicology?: import('../../../core/models/paranormal-scene-rules').ToxicologyView | null;
  consciousness?: import('../renderers/paranormal/paranormal-consciousness.component').Consciousness | null;
  specialTraining?: RuleChoice[]; formerStage?: number; survivorStage?: number; effortLimit?: number; originDefense?: number;
  level: number; nex: number; independentNex: boolean; exposureEffort?: number;
  extraAttributes?: { additionalMovement: number; strengthDie?: string | null } | null;
  attributeProgression?: { initial: Record<string, number> | null; availableLevels: number[] } | null;
  training?: {
    registered: boolean; initialChoices: number; classSkills: RuleChoice[][]; skills: RuleChoice[];
    stages: { level: number; budget: number; used: number; eligible: RuleChoice[] }[];
    ranks: { key: string; label: string; bonus: number }[];
    origins: { value: string; label: string; material: string; slots: RuleChoice[][]; masterOnly: boolean; baseAbility?: { id:string; name:string; page:number }; details?: EstudosOrigin | null }[];
    origin?: EstudosOrigin | null; originUsed?: boolean;
    manualOrigin: boolean;
  } | null;
  mastery?: {
    defenseBonus: number; pushSquares: number | null; extraMoveMetres: number | null; advancedAllies: number | null;
    intellectSkill: string | null; intellectChoices: RuleChoice[];
  } | null;
  narrativeCombat?: boolean;
  damageSteps?: boolean;
  countAmmo?: boolean;
  defensiveReactions?: { blockReduction: number | null; dodgeBonus: number | null; counterattack: boolean };
  inventory?: ParanormalInventoryView | null;
  rituals?: ParanormalRitualView | null;
  pursuit?: PursuitView | null;
  engineering?: EngineeringTier[] | null;
  languages?: {
    budget: number; spent: number;
    entries: { nome: string; familia: string; pagos: number; estudados: number; nativo: boolean; sucessos: number }[];
  } | null;
};

@Injectable()
export class D20RuleRollContext implements OnDestroy {
  character: () => Character | null = () => null;
  system: () => RpgSystem | null = () => null;
  ready: () => boolean = () => false;
  applied: (character: Character) => void = () => undefined;
  working: (busy: boolean) => void = () => undefined;
  private api = inject(ApiService);
  private request?: Subscription;
  private version = '';
  private scope = '';
  readonly checks = signal<Checks>({});
  readonly settings = signal<Record<string, number>>({});
  readonly progression = signal<ParanormalProgression | null>(null);
  refresh(force = false) {
    const character = this.character();
    const scope = `${character?.id}:${this.system()?.id}:${this.system()?.revision}`;
    const version = `${scope}:${character?.version}`;
    if (!force && this.version === version) return;
    this.version = version;
    this.request?.unsubscribe();
    if (scope !== this.scope) {
      this.scope = scope;
      this.checks.set({});
      this.settings.set({});
      this.progression.set(null);
    }
    if (!character || !this.supported()) return;
    this.request = this.api.characterRules(character.id).subscribe({ next: result => {
      if (!result.supported) return;
      const view = result.rules as { checks?: Checks; state?: Record<string, number>; progression?: ParanormalProgression };
      this.checks.set(view.checks ?? {});
      this.settings.set(view.state ?? {});
      this.progression.set(view.progression ?? null);
    }, error: () => { this.checks.set({}); this.settings.set({}); this.progression.set(null); } });
  }
  ngOnDestroy() { this.request?.unsubscribe(); }
  supported() {
    const system = this.system();
    return !!system && system.fields.some(f => f.key === 'estado_regras') && (
      system.templateId === 'ordem_paranormal' && [6, 7, 8].includes(system.templateVersion) && system.rulesetVersion === '1.3' ||
      system.templateId === 'tormenta20' && [3, 4].includes(system.templateVersion) && system.rulesetVersion === 'jogo-do-ano-2024-v1.3');
  }
  roll(expression: string, visibility: 'campaign' | 'private', label: string, message: (text: string) => void, busy: (value: boolean) => void, circumstance = 0, testAttribute?: string) {
    if (!this.supported()) return false;
    const references = [...expression.matchAll(/\{([a-z][a-z0-9_]*)\}/g)].map(match => match[1]);
    const key = references.find(value => value.startsWith('per_')) || references[0];
    if (!key || !this.system()?.fields.some(field => field.key === key && field.rollExpression === expression)) {
      message(`${label}: a rolagem precisa corresponder a um campo do sistema.`); return true;
    }
    const character = this.character();
    if (!character || !this.ready()) { message(`${label}: aguarde o salvamento das alterações.`); return true; }
    busy(true); this.working(true);
    this.api.applyCharacterRule(character.id, character.version, { action: 'test', amount: 0, option: key, visibility, circumstance, testAttribute })
      .pipe(finalize(() => { busy(false); this.working(false); })).subscribe({ next: result => { message(result.message); this.applied(result.character); }, error: error => message(`${label}: ${apiError(error)}`) });
    return true;
  }
}
