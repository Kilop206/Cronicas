import { ActivatedRoute } from '@angular/router';
import { Workspace, readable } from '../../../../core/workspace';
import { AgentOptions, describeStudy } from '../../../../core/models/agent-guide';
import { DicePanelComponent } from '../../../dice/dice-panel.component';
import { D20RuleRollContext } from '../../rules/d20-rule-roll-context';
import { d20ConditionState, d20Defense, d20Speed, hasD20Conditions } from '../../rules/d20-condition-display';
import { SheetRuleControlsComponent } from '../../components/sheet-rule-controls.component';
import { SheetWeaponListComponent } from '../../components/sheet-weapon-list.component';
import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, TemplateRef, inject, signal, viewChild } from '@angular/core';
import { SheetPins } from '../../components/sheet-pins';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { ApiService, Character, CharacterInput, RpgSystem, SheetCellValue, SheetFieldValue, SystemField, apiError } from '../../../../api';
import { CharacterAbilitiesComponent } from '../../../characters/character-abilities.component';
import { CharacterHistoryPanelComponent } from '../../../characters/character-history.component';
import { CharacterInventoryComponent } from '../../../characters/character-inventory.component';
import { SheetCollectionFieldComponent } from '../../components/sheet-collection-field.component';
import { SystemFieldComponent } from '../../editor/specialized-sheet.component';
import { resourceMaximum, paranormalFieldRoll } from '../../rules/sheet-rules';
import { ParanormalProgressionComponent } from './paranormal-progression.component';
import { ParanormalConsciousnessComponent } from './paranormal-consciousness.component';
import { ParanormalToxicologyComponent } from './paranormal-toxicology.component';
import { ParanormalRitualPanelComponent } from './paranormal-ritual-panel.component';
import { ParanormalCompendiumComponent, CompendiumEntry } from './paranormal-compendium.component';
import { ParanormalSceneToolsComponent } from './paranormal-scene-tools.component';
import { SHEET_TEMPLATES } from '../../../../system-templates';

type SheetMode = 'read' | 'edit' | 'print';
type ResourceKey = 'health' | 'sanity' | 'mana';
type Visibility = 'campaign' | 'private';

@Component({ selector: 'app-paranormal-roll', standalone: true, imports: [CommonModule], template: `
  <button type="button" class="paranormal-roll" [disabled]="busy() || !expression" [attr.aria-label]="'Rolar ' + label" [title]="'Rolar ' + label" (click)="roll()">{{ busy() ? '…' : 'Rolar' }}</button>
`, styles: [`
  .paranormal-roll{min-height:30px;padding:2px 6px;border:1px solid #80595e;background:#3d2831;color:#fff0e8;cursor:pointer;font-size:.71rem}
  .paranormal-roll:hover,.paranormal-roll:focus-visible{background:#633742;outline:2px solid #e6a29c;outline-offset:2px}
  .paranormal-roll:disabled{opacity:.45;cursor:default}
  @media(pointer:coarse){.paranormal-roll{min-height:40px}}
  @media print{.paranormal-roll{display:none}}
`]
})
export class ParanormalRollComponent {
  @Input() campaignId: string | null = null;
  @Input() expression = '';
  @Input() values: Record<string, SheetFieldValue> = {};
  @Input() label = 'teste';
  @Input() visibility: Visibility = 'campaign';
  @Input() circumstance = 0;
  @Input() testAttribute?: string;
  @Output() rolled = new EventEmitter<string>();
  private api = inject(ApiService);
  private context = inject(D20RuleRollContext, { optional: true });
  busy = signal(false);
  roll() {
    if (this.context?.roll(this.expression, this.visibility, this.label, message => this.rolled.emit(message), busy => this.busy.set(busy), this.circumstance, this.testAttribute)) return;
    const base = paranormalFieldRoll(this.expression, this.values);
    const expression = base && this.circumstance ? base + (this.circumstance > 0 ? '+' : '') + this.circumstance : base;
    if (!expression) { this.rolled.emit(`${this.label}: confira os atributos e a expressão da rolagem.`); return; }
    this.busy.set(true);
    this.api.roll(this.campaignId, expression, this.visibility, crypto.randomUUID()).pipe(finalize(() => this.busy.set(false))).subscribe({
      next: result => this.rolled.emit(`${this.label}: ${result.total} · ${result.expression} [${result.rolls.join(', ')}]`),
      error: error => this.rolled.emit(`${this.label}: ${apiError(error)}`)
    });
  }
}

@Component({
  selector: 'app-paranormal-attribute-wheel',
  standalone: true,
  imports: [CommonModule, FormsModule, ParanormalRollComponent],
  templateUrl: './paranormal-attributes.html',
  styleUrl: './paranormal-session-controls.css'
})
export class ParanormalAttributeWheelComponent {
  private readonly context = inject(D20RuleRollContext, {optional:true});
  minimum() { return this.context?.progression()?.negativeAttributes ? -20 : 0; }
  @Input({ required: true }) system!: RpgSystem;
  @Input({ required: true }) draft!: CharacterInput;
  @Input({ required: true }) character!: Character;
  @Input() mode: SheetMode = 'read';
  @Input() isMaster = false;
  @Input() visibility: Visibility = 'campaign';
  @Output() changed = new EventEmitter<void>();
  @Output() rolled = new EventEmitter<string>();
  readonly standalone = { standalone: true };
  readonly attributes = [
    { key: 'agilidade', short: 'AGI', label: 'Agilidade' },
    { key: 'forca', short: 'FOR', label: 'Força' },
    { key: 'intelecto', short: 'INT', label: 'Intelecto' },
    { key: 'presenca', short: 'PRE', label: 'Presença' },
    { key: 'vigor', short: 'VIG', label: 'Vigor' }
  ];
  field(key: string) { return this.system.fields.find(item => item.key === key); }
  value(key: string) { const value = this.draft.fields[key]; return typeof value === 'number' ? value : 0; }
  canEdit(key: string) {
    const field = this.field(key);
    return this.mode === 'edit' && this.character.canEdit && !!field && !field.formula && (field.editRole !== 'gm' || this.isMaster);
  }
  set(key: string, value: number) {
    if (!this.canEdit(key) || !Number.isInteger(value) || value < this.minimum() || value > 20 || value === this.value(key)) return;
    this.draft.fields[key] = value;
    this.changed.emit();
  }
}

@Component({
  selector: 'app-paranormal-resource',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './paranormal-resource.html',
  styleUrl: './paranormal-session-controls.css'
})
export class ParanormalResourceBarComponent {
  @Input({ required: true }) draft!: CharacterInput;
  @Input({ required: true }) key!: ResourceKey;
  @Input() label = '';
  @Input() abbreviation = '';
  @Input() canEdit = false;
  @Input() mode: SheetMode = 'read';
  @Output() changed = new EventEmitter<void>();
  maxKey(): 'maxHealth' | 'maxSanity' | 'maxMana' { return this.key === 'health' ? 'maxHealth' : this.key === 'sanity' ? 'maxSanity' : 'maxMana'; }
  readonly standalone = { standalone: true };
  amount: number | null = 1;
  readonly context = inject(D20RuleRollContext, { optional: true });
  private readonly api = inject(ApiService);
  readonly pending = signal(false);
  editingTemporary = false;
  readonly error = signal('');
  temporary() { return this.context?.settings()['op_temp_' + this.key] ?? 0; }
  manual() { return !!this.context?.settings()['op_temp_' + this.key + '_manual']; }
  record(action: string, value: number) {
    const context = this.context;
    const character = context?.character();
    if (!this.canEdit || !character || !context?.ready() || this.pending() || resourceMaximum(value) !== value) return;
    this.pending.set(true);
    this.error.set('');
    context.working(true);
    this.api.applyCharacterRule(character.id, character.version, { action, amount: value, option: this.key, visibility: 'private' })
      .pipe(finalize(() => { this.pending.set(false); context.working(false); }))
      .subscribe({ next: result => context.applied(result.character), error: err => this.error.set(apiError(err)) });
  }
  percent() {
    const max = this.draft[this.maxKey()];
    return max === 0 ? 0 : Math.max(0, Math.min(100, this.draft[this.key] / max * 100));
  }
  validAmount() { return this.amount !== null && resourceMaximum(this.amount) !== null && this.amount > 0; }
  adjust(direction: number) {
    if (direction < 0 && this.temporary() && this.amount !== null && this.validAmount()) {
      this.record('temporary-adjust', this.amount);
      return;
    }
    if (this.canEdit && this.amount !== null && this.validAmount()) this.setCurrent(this.draft[this.key] + direction * this.amount);
  }
  changeCurrent(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.value.trim() && Number.isInteger(input.valueAsNumber)) this.setCurrent(input.valueAsNumber);
    input.value = String(this.draft[this.key]);
  }
  changeMaximum(event: Event) {
    const input = event.target as HTMLInputElement;
    const max = resourceMaximum(input.value);
    if (this.canEdit && max !== null && max !== this.draft[this.maxKey()]) {
      this.draft[this.maxKey()] = max;
      this.draft[this.key] = Math.min(this.draft[this.key], max);
      this.changed.emit();
    }
    input.value = String(this.draft[this.maxKey()]);
  }
  previous?:{value:number;after:number};
  canUndo(){return this.previous && this.draft[this.key]===this.previous.after && this.previous.value<=this.draft[this.maxKey()];}
  undo(){if(!this.canUndo()||!this.previous||!this.canEdit)return;this.draft[this.key]=this.previous.value;this.previous=undefined;this.changed.emit();}
  private setCurrent(value: number) {
    const current = Math.max(0, Math.min(this.draft[this.maxKey()], value));
    if (!this.canEdit || current === this.draft[this.key]) return;
    this.previous={value:this.draft[this.key],after:current};this.draft[this.key] = current;
    this.changed.emit();
  }
}

@Component({
  selector: 'app-paranormal-skill-table',
  standalone: true,
  imports: [CommonModule, FormsModule, ParanormalRollComponent],
  templateUrl: './paranormal-skills.html',
  styleUrl: './paranormal-session-controls.css'
})
export class ParanormalSkillTableComponent {
  private context = inject(D20RuleRollContext, {optional: true});
  @Input({ required: true }) system!: RpgSystem;
  @Input({ required: true }) draft!: CharacterInput;
  @Input({ required: true }) character!: Character;
  @Input() mode: SheetMode = 'read';
  @Input() isMaster = false;
  @Input() visibility: Visibility = 'campaign';
  @Output() changed = new EventEmitter<void>();
  @Output() rolled = new EventEmitter<string>();
  readonly standalone = { standalone: true };
  readonly attributeOptions = [['agilidade', 'AGI'], ['forca', 'FOR'], ['intelecto', 'INT'], ['presenca', 'PRE'], ['vigor', 'VIG']];
  readonly ranks = ['Destreinada', 'Treinada', 'Veterana', 'Expert'];
  readonly testAttributes: Record<string,string> = {};
  readonly circumstances: Record<string, number | null> = {};
  query = '';
  attributeFilter = '';
  ws=inject(Workspace); favoritesOnly=false; trainedOnly=false;
  skillFavorite(key:string){return this.ws.list('skills.'+this.character.id).includes(key);}
  rankFilter = '';
  sort = 'name';
  skills() {
    const query = this.searchText(this.query.trim());
    return this.system.fields
      .filter(field => field.key.startsWith('per_') && field.type === 'number' && !!field.rollExpression &&
        (!query || this.searchText(field.label).includes(query)) &&
        (!this.attributeFilter || this.attributeKey(field) === this.attributeFilter) &&
        (!this.trainedOnly || this.training(field.key)>=5) && (!this.favoritesOnly || this.skillFavorite(field.key)) && (!this.rankFilter || this.rank(field.key) === this.rankFilter))
      .sort((a, b) => (this.sort === 'rank' ? this.training(b.key) - this.training(a.key) : 0) || a.label.localeCompare(b.label, 'pt-BR'));
  }
  private searchText(text: string) { return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase(); }
  trackSkill(_: number, skill: SystemField) { return skill.key; }
  number(key: string) { const value = this.draft.fields[key]; return typeof value === 'number' ? value : 0; }
  signed(value: number) { return value > 0 ? `+${value}` : `${value}`; }
  attributeKey(skill: SystemField) { return /^\{([a-z][a-z0-9_]*)\}d20/.exec(skill.rollExpression || '')?.[1] || ''; }
  canOverride() { return this.context?.supported(); }
  attributeShort(skill: SystemField) { return ({ agilidade:'AGI', forca:'FOR', intelecto:'INT', presenca:'PRE', vigor:'VIG' } as Record<string,string>)[this.attributeKey(skill)] || '—'; }
  attributeValue(skill: SystemField) { return this.number(this.attributeKey(skill)); }
  skillPreview(skill: SystemField) { const preview = this.context?.checks()[skill.key]; return preview?.error || preview?.expression || ''; }
  skillDiceLabel(skill: SystemField) { const preview = this.mode === 'edit' ? null : this.context?.checks()[skill.key]; if (preview) { if (!preview.expression) return '?'; const match = /^(\d+d20)(kl1|kh1)?/.exec(preview.expression); if (match) return match[1] + (match[2] === 'kl1' ? '\u2193' : ''); } const count = this.attributeValue(skill); return count === 0 ? '2d20↓' : `${count}d20`; }
  private details(): Record<string, SheetCellValue>[] { const value = this.draft.fields['pericias_detalhes']; return Array.isArray(value) && value.every(row => row && typeof row === 'object' && !Array.isArray(row)) ? value as Record<string, SheetCellValue>[] : []; }
  detail(key: string, column: 'treino' | 'outros') { const row = this.details().find(item => item['chave'] === key); return typeof row?.[column] === 'number' ? row[column] as number : 0; }
  training(key: string) {
    const manual = this.detail(key, 'treino');
    const calculated = this.context?.progression()?.training?.ranks.find(rank => rank.key === key)?.bonus;
    return calculated === undefined ? manual : Math.max(manual, calculated);
  }
  rank(key: string) { return this.ranks[this.rankIndex(key)]; }
  rankShort(key: string) { return ['—', 'Tr.', 'Vet.', 'Exp.'][this.rankIndex(key)]; }
  private rankIndex(key: string) { const rank = this.training(key); return rank >= 15 ? 3 : rank >= 10 ? 2 : rank >= 5 ? 1 : 0; }
  bonus(skill: SystemField) {
    const expression = this.context?.checks()[skill.key]?.expression;
    const modifier = expression?.match(/^\d+d20(?:kh1|kl1)?([+-]\d+)$/)?.[1];
    return (modifier === undefined ? this.number(skill.key) + this.training(skill.key) + this.detail(skill.key, 'outros') : Number(modifier)) +
      (this.circumstances[skill.key] ?? 0);
  }
  canEdit(skill: SystemField) { return this.mode === 'edit' && this.character.canEdit && !skill.formula && (skill.editRole !== 'gm' || this.isMaster); }
  canEditDetail() { return this.mode === 'edit' && this.character.canEdit && this.system.fields.some(field => field.key === 'pericias_detalhes' && (field.editRole !== 'gm' || this.isMaster)); }
  setBase(skill: SystemField, value: number) { if (!this.canEdit(skill)) return; this.draft.fields[skill.key] = Number(value) || 0; this.changed.emit(); }
  setDetail(key: string, column: 'treino' | 'outros', value: number) { if (!this.canEditDetail()) return; const rows = this.details().map(row => ({ ...row })); let row = rows.find(item => item['chave'] === key); if (!row) { row = { chave: key, treino: 0, outros: 0 }; rows.push(row); } row[column] = Number(value) || 0; this.draft.fields['pericias_detalhes'] = rows; this.changed.emit(); }
  rollValues(skill: SystemField) { return { ...this.draft.fields, [skill.key]: this.number(skill.key) + this.training(skill.key) + this.detail(skill.key,'outros') }; }
}

@Component({
  selector: 'app-paranormal-sheet',
  standalone: true,
  providers: [D20RuleRollContext, SheetPins],
  imports: [
    CommonModule, FormsModule, DicePanelComponent, SheetRuleControlsComponent, SheetWeaponListComponent, ParanormalRollComponent,
    ParanormalAttributeWheelComponent, ParanormalResourceBarComponent, ParanormalSkillTableComponent,
    SystemFieldComponent, SheetCollectionFieldComponent, CharacterInventoryComponent, CharacterAbilitiesComponent,
    CharacterHistoryPanelComponent, ParanormalProgressionComponent, ParanormalRitualPanelComponent, ParanormalSceneToolsComponent,
    ParanormalConsciousnessComponent, ParanormalToxicologyComponent, ParanormalCompendiumComponent
  ],
  templateUrl: './paranormal-sheet.component.html',
  styleUrl: './paranormal-sheet.component.css'
})
export class ParanormalSheetComponent implements OnChanges {
  readable=readable;
  readonly pins = inject(SheetPins);
  readonly weaponList = viewChild(SheetWeaponListComponent);
  readonly abilityList = viewChild(CharacterAbilitiesComponent);
  readonly ritualPanel = viewChild(ParanormalRitualPanelComponent);
  private readonly routeInfo=inject(ActivatedRoute,{optional:true});
  private readonly navigation=inject(Workspace);
  sessionCompact(){return this.navigation.get('sheet.session.'+this.character.id)==='compact';}
  toggleSession(){this.navigation.set('sheet.session.'+this.character.id,this.sessionCompact()?'comfortable':'compact');}
  private tabPreference() { return 'sheet.tab.'+this.mode+'.'+this.character.id; }
  readonly inventoryPanel = viewChild(CharacterInventoryComponent);
  readonly progressionPanel = viewChild(ParanormalProgressionComponent);
  readonly choices = signal<AgentOptions | undefined>(undefined);
  readonly choiceMessage = signal('');
  readonly choiceBusy = signal(false);
  pd?: number;
  readonly describeStudy = describeStudy;
  readonly balances: Partial<Record<string,number>> = {};
  itemDefense() { return this.ruleContext.progression()?.inventory?.defenseBonus ?? 0; }
  loadCompendium() {
    const id = this.character.id;
    this.api.agentCatalogue(id).subscribe({
      next: options => { if (id === this.character.id) this.choices.set(options); },
      error: error => this.choiceMessage.set(apiError(error))
    });
    this.visited.update(set => new Set([...set, 'inventario', 'rituais', 'progressao']));
  }
  register(action: string, amount: number, option: string | null) {
    if (!this.character.canEdit || !this.rulesReady || this.choiceBusy()) return;
    this.choiceBusy.set(true);
    this.working.emit(true);
    this.api.applyCharacterRule(this.character.id,this.character.version,{action, amount, option, visibility:this.visibility()})
      .pipe(finalize(() => { this.choiceBusy.set(false); this.working.emit(false); })).subscribe({
        next: result => {
          this.choiceMessage.set(result.message);
          if (option) delete this.balances[option];
          if (action === 'determination-set') this.pd = undefined;
          this.restored.emit(result.character);
        },
        error: error => this.choiceMessage.set(apiError(error))
      });
  }
  chooseEntry(row: CompendiumEntry) {
    if (row.action) return this.register(row.action,row.stage ?? 0,row.id);
    if (row.kind === 'Ritual') return this.openRitual(row.id);
    if (!this.character.canEdit) return;
    if (row.kind === 'Origem') {
      this.progressionPanel()?.selectOrigin(row.id);
      this.selectTab('progressao', true);
      return;
    }
    this.inventoryPanel()?.addReference(row.id);
  }
  readonly originBusy = signal(false);
  readonly originError = signal('');
  originAction(action: 'origin-use' | 'custom-roll') {
    const training = this.ruleContext.progression()?.training;
    const origin = training?.origin;
    if (!this.character.canEdit || !this.rulesReady || !origin || this.originBusy()) return;
    const formula = origin.formula?.replace('{agilidade}', String(this.number('agilidade')));
    this.originBusy.set(true);
    this.working.emit(true);
    this.originError.set('');
    this.api.applyCharacterRule(this.character.id, this.character.version, action === 'origin-use'
      ? { action, amount: training.originUsed ? 0 : 1, option: null, visibility: this.visibility() }
      : { action, amount: 0, expression: formula, option: origin.power, visibility: this.visibility() })
      .pipe(finalize(() => { this.originBusy.set(false); this.working.emit(false); })).subscribe({
        next: result => { if (action === 'origin-use') this.restored.emit(result.character); },
        error: error => this.originError.set(apiError(error))
      });
  }
  pinnedRituals() {
    return this.ruleContext.progression()?.rituals?.known.filter(item => this.pins.has('ritual:' + item.id)) ?? [];
  }
  openRitual(id: string) {
    this.selectTab('rituais', true);
    this.ritualPanel()?.chooseKnown(id);
  }
  pinnableFields() {
    return this.system.fields.filter(item => item.type === 'number' && !item.key.startsWith('per_'));
  }
  pinnedFields() { return this.pinnableFields().filter(item => this.pins.has('field:' + item.key)); }
  ngOnChanges(changes: SimpleChanges) {
    const previous = changes['character']?.previousValue as Character | undefined;
    if (changes['character'] && previous?.id !== this.character.id && this.mode !== 'print') {
      this.pins.load(this.api.user()?.id, this.character.id);
      const groups = { combate: 'weapon', habilidades: 'ability', rituais: 'ritual' };
      this.visited.set(new Set(['principal', ...Object.entries(groups)
        .filter(([, group]) => this.pins.includesGroup(group)).map(([tab]) => tab)]));
      const saved=this.navigation.get(this.tabPreference());
      const initial=!this.routeInfo?.snapshot.queryParamMap.has('referencia') && this.baseTabs.some(t=>t.id===saved)?saved:'principal';
      this.active.set(initial);
      this.visited.update(old=>new Set([...old,initial]));
    }
    if (previous && previous.id !== this.character.id) {
      this.choices.set(undefined); this.choiceMessage.set('');
      this.pd = undefined; Object.keys(this.balances).forEach(key => delete this.balances[key]);
      this.manualControls.set(false);
      this.trayOpen.set(false);
      this.lastRoll.set('');
    }
    if (!this.character.campaignId) this.visibility.set('private');
    this.ruleContext.refresh();
  }
  protected ruleContext = inject(D20RuleRollContext);
  private api = inject(ApiService);
  constructor() {
    this.ruleContext.character = () => this.character;
    this.ruleContext.system = () => this.system;
    this.ruleContext.ready = () => this.rulesReady;
    this.ruleContext.applied = character => this.restored.emit(character);
    this.ruleContext.working = busy => this.working.emit(busy);
    this.api.characterRolled.pipe(takeUntilDestroyed()).subscribe(event => {
      if (this.mode !== 'print' && event.characterId === this.character?.id) this.lastRoll.set(event.message);
    });
  }
  effortLimit() { return this.ruleContext.progression()?.effortLimit ?? 0; }
  originDefense() { return this.ruleContext.progression()?.originDefense ?? 0; }
  effectiveDefense() {
    const defense = this.number('defesa') + this.masteryDefense() + this.itemDefense() + this.originDefense();
    return hasD20Conditions(this.system)
      ? d20Defense({ ...this.draft.fields, defesa: defense }, true, false, this.draft.health, undefined, undefined, this.inventoryConditions())
      : defense;
  }
  masteryDefense() { return this.ruleContext.progression()?.mastery?.defenseBonus ?? 0; }
  dodgeDefense() {
    const bonus = this.ruleContext.progression()?.defensiveReactions?.dodgeBonus;
    return bonus == null ? '—' : this.effectiveDefense() + bonus;
  }
  conditionDefense() { return this.effectiveDefense() - this.number('defesa') - this.masteryDefense() - this.itemDefense() - this.originDefense(); }
  conditionLabels() {
    const manual = this.draft.fields['condicoes'];
    const labels = Array.isArray(manual) ? manual.filter((item): item is string => typeof item === 'string') : [];
    const derived = hasD20Conditions(this.system)
      ? [...d20ConditionState(this.draft.fields, this.draft.health, undefined, undefined, this.inventoryConditions())]
        .map(condition => condition.replaceAll('_', ' ').replace(/caido|imovel|vulneravel|indefeso/g,
          term => ({ caido: 'caído', imovel: 'imóvel', vulneravel: 'vulnerável', indefeso: 'indefeso' })[term] ?? term))
      : [];
    return [...new Set([...labels, ...derived])];
  }
  restoreMovement() {
    const reference = this.ruleContext.progression()?.baseMovement;
    if (reference == null || !this.canEditField('deslocamento') || !this.rulesReady) return;
    if (window.confirm('Alterar o deslocamento base de ' + this.number('deslocamento') + ' m para ' + reference + ' m? As condições continuam valendo.'))
      this.setField('deslocamento', reference);
  }
  movementBonus() { return this.ruleContext.progression()?.extraAttributes?.additionalMovement ?? 0; }
  effectiveSpeed() {
    const base = this.number('deslocamento') + this.movementBonus();
    return hasD20Conditions(this.system) ? d20Speed(this.draft, undefined, base, this.inventoryConditions()) : base;
  }
  private inventoryConditions() { return this.ruleContext.progression()?.inventory?.overloaded ? ['sobrecarregado'] : []; }
  inventoryFields() {
    return this.ruleContext.progression()?.inventory ? ['proficiencias'] : ['carga_atual', 'carga_limite', 'proficiencias'];
  }
  @Input() rulesReady = false;
  @Input() sessionTools: TemplateRef<unknown> | null = null;
  @Input() privateNotes: TemplateRef<unknown> | null = null;
  @Output() working = new EventEmitter<boolean>();
  @Input({ required: true }) system!: RpgSystem;
  @Input({ required: true }) draft!: CharacterInput;
  @Input({ required: true }) character!: Character;
  @Input() mode: SheetMode = 'read';
  @Input() isMaster = false;
  @Output() changed = new EventEmitter<void>();
  @Output() restored = new EventEmitter<Character>();
  readonly active = signal('principal');
  readonly visibility = signal<Visibility>('campaign');
  readonly lastRoll = signal('');
  readonly trayOpen = signal(false);
  readonly manualControls = signal(false);
  private readonly visited = signal<ReadonlySet<string>>(new Set(['principal']));
  readonly standalone = { standalone: true };
  readonly identityFields = ['classe', 'origem', 'trilha', 'afinidade'];
  readonly generalFields = ['aparencia', 'idade', 'ocupacao'];
  readonly combatFields = ['deslocamento', 'protecao', 'resistencias', 'vulnerabilidades', 'equip_defesa', 'outros_defesa', 'bloqueio', 'esquiva', 'contra_ataque'];
  private readonly baseTabs = [
    { id: 'principal', label: 'Geral' }, { id: 'pericias', label: 'Perícias' },
    { id: 'combate', label: 'Combate' }, { id: 'habilidades', label: 'Habilidades' },
    { id: 'rituais', label: 'Rituais' }, { id: 'inventario', label: 'Inventário' },
    { id: 'paranormal', label: 'Paranormal' }, { id: 'anotacoes', label: 'Anotações' }, { id: 'progressao', label: 'Progressão' }
  ];
  get tabs() { return this.extraFields().length ? [...this.baseTabs, { id: 'extras', label: 'Campos da mesa' }] : this.baseTabs; }
  loaded(id: string) { return this.mode === 'print' || this.visited().has(id); }
  show(id: string) { return this.mode === 'print' || this.active() === id; }
  tabId(id: string) { return `ordem-tab-${this.character.id}-${id}`; }
  panelId(id: string) { return this.mode === 'print' ? null : `ordem-panel-${this.character.id}-${id}`; }
  panelRole() { return this.mode === 'print' ? null : 'tabpanel'; }
  panelLabel(id: string) { return this.mode === 'print' ? null : this.tabId(id); }
  readonly selectSessionTab = (id: string) => this.selectTab(id, true);
  selectTab(id: string, focus = false) {
    if (!this.visited().has(id)) this.visited.update(visited => new Set([...visited, id]));
    this.active.set(id);
    if(this.mode!=='print')this.navigation.set(this.tabPreference(),id);
    if (focus) {
      const button=document.getElementById(this.tabId(id));
      button?.focus({preventScroll:true});
      button?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
    }
  }
  tabKey(event: KeyboardEvent, current: string) {
    const tabs = this.tabs;
    const index = tabs.findIndex(tab => tab.id === current);
    const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length
      : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length
      : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1;
    if (next === -1) return;
    event.preventDefault();
    this.selectTab(tabs[next].id, true);
  }
  field(key: string) { return this.system.fields.find(item => item.key === key); }
  label(key: string) { return this.field(key)?.label || ({defesa:'Defesa',bloqueio:'Bloqueio',esquiva:'Esquiva'} as Record<string,string>)[key] || key; }
  number(key: string) { const value = this.draft.fields[key]; return typeof value === 'number' ? value : 0; }
  textValue(key: string) { const value = this.draft.fields[key]; return typeof value === 'string' ? value : ''; }
  paranormalFields() { return this.system.fields.filter(item => item.key === 'afinidade' || item.section === 'Paranormal' && item.key !== 'rituais'); }
  noteFields() { return this.system.fields.filter(item => item.key === 'vinculos' || item.section === 'Anotações'); }
  legacyAttacks() {
    const rows = this.draft.fields['ataques'];
    return this.mode === 'edit' || !this.field('ataques_regras') || Array.isArray(rows) && rows.length
      ? this.field('ataques') : undefined;
  }
  hasCombatNotes() { return this.combatFields.some(key => this.field(key)); }
  ruleClassLabel() { return ({ combatente: 'Combatente', especialista: 'Especialista', ocultista: 'Ocultista' } as Record<string, string>)[this.textValue('classe_regra')] || ''; }
  baseResources() {
    if (this.system.rulesetVersion !== '1.3' || !this.field('classe_regra')) return null;
    const progression = this.ruleContext.progression();
    if (progression?.consciousness?.otherName) return progression.consciousness.shared;
    return progression?.baseResources ?? null;
  }
  selectClass(id: string) {
    if (!this.canEditField('classe_regra')) return;
    if (id) this.draft.fields['classe_regra'] = id;
    else delete this.draft.fields['classe_regra'];
    if (this.field('classe')) this.draft.fields['classe'] = this.ruleClassLabel();
    this.changed.emit();
  }
  readonly limits = ['pv', 'pe', 'san'] as const;
  pinned(key: string) { return this.ruleContext.settings()['op_fixo_' + key] === 1; }
  allPinned() { return this.limits.every(key => this.pinned(key)); }
  applyBaseResources() {
    let base = this.baseResources();
    if (!base || !this.rulesReady || this.mode !== 'edit' || !this.character.canEdit || this.allPinned()) return;
    base = {pv: this.pinned('pv') ? this.draft.maxHealth : base.pv,
      pe: this.pinned('pe') ? this.draft.maxMana : base.pe, san: this.pinned('san') ? this.draft.maxSanity : base.san};
    if (!window.confirm('Confirmar PV ' + this.draft.maxHealth + ' → ' + base.pv + ', PE ' + this.draft.maxMana + ' → ' + base.pe + ' e SAN ' + this.draft.maxSanity + ' → ' + base.san + '? Saldos acima dos novos máximos também serão reduzidos.')) return;
    this.draft.health = Math.min(this.draft.health, base.pv);
    this.draft.mana = Math.min(this.draft.mana, base.pe);
    this.draft.sanity = Math.min(this.draft.sanity, base.san);
    Object.assign(this.draft, {maxHealth:base.pv, maxMana:base.pe, maxSanity:base.san});
    this.changed.emit();
  }
  ritualExpression = signal(''); ritualBusy = signal(false); ritualResult = signal(''); ritualError = signal('');
  rollRitual(narrative = false) {
    if (!this.rulesReady || !this.character.canEdit || this.ritualBusy()) return;
    this.ritualBusy.set(true); this.ritualError.set(''); this.ritualResult.set('');
    this.api.applyCharacterRule(this.character.id, this.character.version,
      { action:'ritual-roll', amount:0, option:null, visibility:this.visibility(), expression:this.ritualExpression(), narrative })
      .pipe(finalize(() => this.ritualBusy.set(false))).subscribe({
        next: result => this.ritualResult.set(result.rolls.map(roll => roll.expression + ' [' + roll.rolls.join(', ') + '] = ' + roll.total).join(' · ')),
        error: error => this.ritualError.set(apiError(error))
      });
  }
  signed(value: number) { return value > 0 ? `+${value}` : `${value}`; }
  canEditField(key: string) {
    if (key === 'nex' && this.ruleContext.progression()?.survivorStage) return false;
    if (key === 'trilha' && this.ruleContext.progression()?.benefits?.path ||
      ['classe','classe_regra','origem'].includes(key) && this.ruleContext.progression()?.training?.registered) return false;
    const field = this.field(key); return this.mode === 'edit' && this.character.canEdit && !!field && !field.formula && (field.editRole !== 'gm' || this.isMaster); }
  setField(key: string, value: string | number) {
    if (!this.canEditField(key) || value == null) return;
    this.draft.fields[key] = value;
    this.changed.emit();
  }
  extraFields() { const template = SHEET_TEMPLATES.find(item => item.id === 'ordem_paranormal'); if (!template) return []; const known = new Set(template.fields.map(field => field.key)); return this.system.fields.filter(field => !known.has(field.key)); }
}
