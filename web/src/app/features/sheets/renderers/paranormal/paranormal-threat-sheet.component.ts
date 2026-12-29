import {CommonModule} from '@angular/common';
import {Component,EventEmitter,Input,OnChanges,OnDestroy,Output,inject,signal} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {Subscription,finalize} from 'rxjs';
import {ApiService,Npc,SheetFieldValue,apiError} from '../../../../api';
import {d20ConditionState,d20Defense,d20Speed} from '../../rules/d20-condition-display';
import {ThreatCommand,THREAT_ACTIONS,THREAT_ATTRIBUTES,THREAT_CONDITIONS,THREAT_DAMAGE_TYPES,THREAT_ELEMENTS,THREAT_SIZES,THREAT_IMMUNITY_GROUPS,THREAT_EFFECT_SOURCES,threatImmunities} from './paranormal-threat';
import {ThreatSensoryContext,blankSensoryContext} from './paranormal-threat';
import {threatPerception} from './paranormal-threat-perception';
import {ParanormalThreatContextComponent} from './paranormal-threat-context.component';
import {ParanormalThreatDevelopmentComponent} from './paranormal-threat-development.component';
import type { ThreatGuideRecommendation } from '../../../../core/models/paranormal-campaign-rules';

@Component({selector:'app-paranormal-threat-sheet',standalone:true,imports:[CommonModule,FormsModule,ParanormalThreatContextComponent,ParanormalThreatDevelopmentComponent],templateUrl:'./paranormal-threat-sheet.component.html',styleUrls:['./paranormal-threat.css']})
export class ParanormalThreatSheetComponent implements OnChanges,OnDestroy {
  @Input({required:true})npc!:Npc;@Input()instance=false;@Output()applied=new EventEmitter<Npc>();@Output()working=new EventEmitter<boolean>();
  private api=inject(ApiService);private command?:Subscription;private currentId='';
  private campaignRules?: Subscription;
  private currentCampaign = '';
  readonly narrativeAvailable = signal(false);
  readonly bossAvailable = signal(false);
  readonly adaptationsAvailable = signal(false);
  readonly bossLimits = signal<ThreatGuideRecommendation['soloBoss'] | null>(null);
  private bossQuery?: Subscription;
  readonly bossLoading = signal(false);
  bossTurns = 1;
  bossReactions = 0;
  bossAction = 'move';
  hordeAttackers = 0;
  readonly bossActions = [
    { value: 'move', label: 'Deslocar', cost: 1 }, { value: 'interact', label: 'Interagir', cost: 1 },
    { value: 'prepare', label: 'Preparar', cost: 1 }, { value: 'attack', label: 'Ataque simples', cost: 2 },
    { value: 'moderate-condition', label: 'Condição moderada', cost: 2 }, { value: 'special', label: 'Habilidade especial', cost: 3 }
  ];
  narrative = false;
  attributes=THREAT_ATTRIBUTES;types=THREAT_DAMAGE_TYPES;conditions=THREAT_CONDITIONS;standalone={standalone:true};
  effectSources=THREAT_EFFECT_SOURCES;conditionSource='manual';
  busy=signal(false);error=signal('');message=signal('');rolls=signal<{expression:string;rolls:number[];total:number}[]>([]);
  revisions=signal<{version:number;savedAt:string;name:string}[]>([]);
  visibility:'gm'|'private'|'campaign'='gm';circumstance=0;checkDifficulty=0;amount=1;health=0;effort=0;damageType='impacto';half=false;ignoreResistance=false;source='normal';critical=false;normalAmount=0;sneakDamage=0;
  condition='caido';rounds=0;persistent=false;additionalCreatures=0;revision=0;
  contextDraft=blankSensoryContext();contextDirty=false;
  get sheet(){return this.npc.sheet!;}
  ngOnChanges(){
    const changed = this.currentId !== this.npc.id;
    if (changed || !this.contextDirty) {
      this.contextDraft = structuredClone(this.sheet.sensoryContext || blankSensoryContext());
      this.contextDirty = false;
    }
    this.health = this.npc.health; this.effort = this.sheet.effort;
    this.hordeAttackers = this.npc.horde?.capableAttackers ?? 0;
    if (this.currentCampaign !== this.npc.campaignId) {
      this.campaignRules?.unsubscribe();
      this.currentCampaign = this.npc.campaignId;
      this.narrative = false; this.narrativeAvailable.set(false);
      this.bossAvailable.set(false);
      this.adaptationsAvailable.set(false);
      this.campaignRules = this.api.paranormalCampaignRules(this.currentCampaign).subscribe({
        next: doc => {
          this.narrativeAvailable.set(doc.settings?.options?.includes('combate-narrativo') === true);
          this.bossAvailable.set(doc.settings?.options?.includes('guia-ameacas') === true);
          this.adaptationsAvailable.set(doc.settings.options.includes('estudos-criaturas-adaptativas') ||
            doc.settings.options.includes('estudos-todas'));
        },
        error: () => { this.narrativeAvailable.set(false); this.bossAvailable.set(false); }
      });
    }
    if (!changed) return;
    this.bossQuery?.unsubscribe(); this.bossLimits.set(null); this.bossAction = 'move';
    this.currentId = this.npc.id; this.message.set(''); this.error.set(''); this.rolls.set([]); this.revisions.set([]);
  }
  label(key:string){return this.types.find(t=>t.value===key)?.label || key.replaceAll('_',' ');}
  actionLabel(key:string){return THREAT_ACTIONS.find(a=>a.value===key)?.label || key;}
  elementLabel(){return THREAT_ELEMENTS.find(e=>e.value===this.sheet.element)?.label || '';}
  sizeLabel(){return THREAT_SIZES.find(s=>s.value===this.sheet.size)?.label || '';}
  fields():Record<string,SheetFieldValue>{return {defesa:this.sheet.defense,deslocamento:this.sheet.speed + (this.npc.threatDevelopment?.movementBonus ?? 0),estado_regras:Object.entries(this.sheet.state).map(([chave,valor])=>({chave,valor}))};}
  perception(){return threatPerception(this.sheet,this.npc.health);}
  sensoryLabels(){const a=this.sheet.sensoryAbilities;return a?[a.scent?'Faro · 9m':'',a.blindsightRange?'Percepção às Cegas · '+a.blindsightRange+'m':'',a.lowLightVision?'Visão na Penumbra · 9m':'',a.darkvision?'Visão no Escuro · 18m':''].filter(Boolean).join(' / '):'';}
  changeContext(value:ThreatSensoryContext){this.contextDraft=value;this.contextDirty=true;}
  discardContext(){this.contextDraft=structuredClone(this.sheet.sensoryContext||blankSensoryContext());this.contextDirty=false;}
  saveContext(){this.execute({action:'perception-context',perceptionContext:this.contextDraft});}
  activeConditions(){const p=this.perception();return [...d20ConditionState(this.fields(),this.npc.health,threatImmunities(this.sheet),p.relationExemptions,p.contextConditions)];}
  immunityLabels(){return [...THREAT_IMMUNITY_GROUPS.filter(g=>(this.sheet.conditionImmunityGroups||[]).includes(g.value)).map(g=>g.label),...this.sheet.conditionImmunities.map(c=>c.replaceAll('_',' '))].join(' · ');}
  explicitCondition(key:string){return this.sheet.state[key==='sangrando'?'sangrando':'cond_'+key]!==undefined;}
  defense(ranged=false){const p=this.perception();return d20Defense(this.fields(),true,ranged,this.npc.health,threatImmunities(this.sheet),p.relationExemptions,p.contextConditions);}
  speed(){return d20Speed({name:this.npc.name,portraitUrl:null,backgroundUrl:null,health:this.npc.health,maxHealth:this.npc.maxHealth,sanity:0,maxSanity:0,mana:0,maxMana:0,fields:this.fields(),version:this.npc.version},threatImmunities(this.sheet));}
  percent(){return 100*this.npc.health/this.npc.maxHealth;}
  narrativeActive() { return this.narrativeAvailable() && this.narrative; }
  loadBossLimits() {
    if (this.bossLoading()) return;
    this.bossLoading.set(true); this.error.set('');
    this.bossQuery = this.api.threatGuide(this.npc.campaignId, this.sheet.challenge, 'none', this.sheet.kind)
      .pipe(finalize(() => this.bossLoading.set(false))).subscribe({
        next: result => {
          this.bossLimits.set(result.soloBoss);
          this.bossTurns = result.soloBoss.turns.minimum;
          this.bossReactions = result.soloBoss.reactions.minimum;
        },
        error: error => this.error.set(apiError(error))
      });
  }
  startBossRound() {
    const limits = this.bossLimits();
    if (!limits || !Number.isInteger(this.bossTurns) || !Number.isInteger(this.bossReactions) ||
        this.bossTurns < limits.turns.minimum || this.bossTurns > limits.turns.maximum ||
        this.bossReactions < limits.reactions.minimum || this.bossReactions > limits.reactions.maximum) return;
    this.execute({ action: 'boss-start', boss: { turns: this.bossTurns, reactions: this.bossReactions } });
  }
  run(action:string,option:string|null=null,amount=0){if(this.contextDirty&&(action==='attack'||action==='check')){this.error.set('Aplique ou descarte a edição do contexto antes de rolar.');return;}this.execute({action,option,amount,circumstance:this.circumstance,narrative:this.narrativeActive() && (action==='attack-damage'||action==='attack-critical')});}
  damage(){this.execute({action:'damage-preview',amount:this.amount,option:this.damageType,half:this.half,ignoreResistance:this.ignoreResistance,source:this.source,critical:this.critical,normalAmount:this.critical&&(this.sheet.criticalImmune||!!this.sheet.fortification)?this.normalAmount:null,sneakDamage:this.sneakDamage});}
  applyCondition(){this.execute({action:this.persistent?'condition-persistent':'condition',option:this.condition,amount:this.rounds,source:this.conditionSource});}
  private started(){this.busy.set(true);this.working.emit(true);this.error.set('');this.message.set('');this.rolls.set([]);}
  private finished(){this.busy.set(false);this.working.emit(false);}
  private result(result:{npc:Npc;message:string;rolls:{expression:string;rolls:number[];total:number}[]}){this.message.set(result.message);this.rolls.set(result.rolls);this.applied.emit(result.npc);}
  execute(command:ThreatCommand){if(this.busy())return;this.started();this.command=this.api.npcRule(this.npc.id,this.npc.version,{...command,visibility:this.visibility},this.instance).pipe(finalize(()=>this.finished())).subscribe({next:r=>{if(command.action==='perception-context'||command.action==='scene'){this.contextDirty=false;this.contextDraft=structuredClone(r.npc.sheet?.sensoryContext||blankSensoryContext());}this.result(r);},error:e=>this.error.set(apiError(e))});}
  loadHistory(){this.api.npcRevisions(this.npc.id).subscribe({next:r=>{this.revisions.set(r);this.revision=r[0]?.version||0;},error:e=>this.error.set(apiError(e))});}
  restore(){if(this.busy()||!this.revision)return;this.started();this.command=this.api.restoreNpc(this.npc.id,this.revision,this.npc.version).pipe(finalize(()=>this.finished())).subscribe({next:n=>{this.applied.emit(n);this.message.set('Versão anterior restaurada; a versão substituída permanece no histórico.');this.loadHistory();},error:e=>this.error.set(apiError(e))});}
  ngOnDestroy(){this.command?.unsubscribe();this.campaignRules?.unsubscribe();this.bossQuery?.unsubscribe();}
}
