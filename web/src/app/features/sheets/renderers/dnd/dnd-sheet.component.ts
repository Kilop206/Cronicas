import { DndCombatPanelComponent } from './dnd-combat-panel.component';
import { DndClassResourcesComponent } from './dnd-class-resources.component';
import { SheetWeaponListComponent } from '../../components/sheet-weapon-list.component';
import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Injectable, Input, OnInit, Output, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { ApiService, Character, CharacterAbility, CharacterInput, RpgSystem, SheetFieldValue, SystemField, apiError } from '../../../../api';
import { CharacterAbilitiesComponent } from '../../../characters/character-abilities.component';
import { CharacterHistoryPanelComponent } from '../../../characters/character-history.component';
import { CharacterInventoryComponent } from '../../../characters/character-inventory.component';
import { SheetCollectionFieldComponent } from '../../components/sheet-collection-field.component';
import { SystemFieldComponent } from '../../editor/specialized-sheet.component';
import { resourceMaximum, dnd2014NextLevelXp, fieldRoll } from '../../rules/sheet-rules';
import { SHEET_TEMPLATES } from '../../../../system-templates';

type SheetMode = 'read' | 'edit' | 'print';
type Visibility = 'campaign' | 'private';

@Injectable()
export class DndRuleRollContext {
  character: () => Character | null = () => null;
  supported: () => boolean = () => false;
  ready: () => boolean = () => false;
  applied: (character: Character) => void = () => undefined;
  working: (busy: boolean) => void = () => undefined;
}

@Component({ selector: 'app-dnd-roll', standalone: true, imports: [CommonModule], template: `<button type="button" [disabled]="busy() || !expression" [attr.aria-label]="'Rolar ' + label" [title]="'Rolar ' + label" (click)="roll()">{{ busy() ? '…' : '⚄' }}</button>`, styles: [`
  :host{display:inline-flex}button{width:25px;height:25px;border:1px solid #a58658;border-radius:3px;background:#eee3c9;color:#503624;cursor:pointer;font-size:16px;line-height:1}button:hover,button:focus-visible{background:#d8b978;outline:2px solid #926b3f;outline-offset:2px}button:disabled{opacity:.4}@media print{:host{display:none}}
`] })
export class DndRollComponent {
  @Input() campaignId: string | null = null;
  @Input() expression = '';
  @Input() values: Record<string, SheetFieldValue> = {};
  @Input() label = 'teste';
  @Input() visibility: Visibility = 'campaign';
  @Input() fieldKey = '';
  @Input() kind: 'ability' | 'save' | 'attack' = 'ability';
  @Output() rolled = new EventEmitter<string>();
  private api = inject(ApiService);
  private context = inject(DndRuleRollContext, { optional: true });
  busy = signal(false);
  roll() {
    const key = this.fieldKey || /\{((?:per_|res_|mod_)[a-z_]+|iniciativa)\}/.exec(this.expression)?.[1];
    const context = this.context;
    const numericExpression = fieldRoll(this.expression, this.values);
    if (context?.supported() && (key || numericExpression && /^1d20(?:[+-]\d+)?$/.test(numericExpression))) {
      const character = context.character();
      if (!character || !context.ready()) { this.rolled.emit(`${this.label}: aguarde o salvamento das alterações.`); return; }
      this.busy.set(true); context.working(true);
      this.api.applyCharacterRule(character.id, character.version, { action: key ? 'test' : 'test-expression', amount: 0, option: key || this.kind, visibility: this.visibility, ...(key ? {} : { expression: numericExpression! }) })
        .pipe(finalize(() => { this.busy.set(false); context.working(false); })).subscribe({ next: result => { this.rolled.emit(result.message); context.applied(result.character); }, error: error => this.rolled.emit(`${this.label}: ${apiError(error)}`) });
      return;
    }
    const expression = fieldRoll(this.expression, this.values);
    if (!expression) { this.rolled.emit(`${this.label}: confira a expressão da rolagem.`); return; }
    this.busy.set(true);
    this.api.roll(this.campaignId, expression, this.visibility, crypto.randomUUID()).pipe(finalize(() => this.busy.set(false))).subscribe({
      next: result => this.rolled.emit(`${this.label}: ${result.total} · ${result.expression} [${result.rolls.join(', ')}]`),
      error: error => this.rolled.emit(`${this.label}: ${apiError(error)}`)
    });
  }
}

@Component({ selector: 'app-dnd-ability-score', standalone: true, imports: [CommonModule, FormsModule, DndRollComponent], template: `
  <div class="dnd-score"><span>{{ label }}</span><strong>{{ signed(modifier) }}</strong><div class="raw"><input *ngIf="mode === 'edit' && canEdit; else rawValue" type="number" [attr.aria-label]="'Valor de ' + label" [ngModel]="score" (ngModelChange)="set($event)" [ngModelOptions]="{standalone:true}" min="1" max="30"><ng-template #rawValue>{{ score }}</ng-template></div><app-dnd-roll *ngIf="mode !== 'print'" [campaignId]="campaignId" [expression]="'1d20' + signed(modifier)" [fieldKey]="'mod_' + key" [label]="label" [visibility]="visibility" (rolled)="rolled.emit($event)" /></div>
`, styles: [`
  .dnd-score{position:relative;height:102px;display:flex;align-items:center;flex-direction:column;justify-content:flex-start;padding:8px 4px 4px;border:2px solid #9f8967;border-radius:8px 8px 13px 13px;background:#f5ecda;color:#2d261e;box-shadow:inset 0 0 0 2px #f9f5e8;text-align:center;min-width:0}
  .dnd-score>span{font-size:9px;font-weight:800;text-transform:uppercase;letter-spacing:.04em;white-space:nowrap}.dnd-score>strong{font:700 31px Georgia,serif;line-height:1.1;margin-top:3px}.raw{position:absolute;bottom:-10px;left:50%;transform:translateX(-50%);min-width:44px;height:24px;display:grid;place-items:center;padding:2px 6px;border:2px solid #9f8967;border-radius:50%;background:#fffaf0;font:700 13px Arial,sans-serif}.raw input{width:30px;padding:0;background:transparent;border:0;color:#2d261e;text-align:center;font:700 13px Arial,sans-serif}
  app-dnd-roll{position:absolute;right:3px;bottom:4px}@media(max-width:580px){.dnd-score{height:87px}.dnd-score>strong{font-size:25px}.dnd-score>span{font-size:8px}}
`] })
export class DndAbilityScoreComponent {
  @Input() label = '';
  @Input() key = '';
  @Input() score = 10;
  @Input() modifier = 0;
  @Input() campaignId: string | null = null;
  @Input() mode: SheetMode = 'read';
  @Input() canEdit = false;
  @Input() visibility: Visibility = 'campaign';
  @Output() changed = new EventEmitter<{ key: string; value: number }>();
  @Output() rolled = new EventEmitter<string>();
  signed(value: number) { return value >= 0 ? `+${value}` : `${value}`; }
  set(value: number) { if (this.canEdit) this.changed.emit({ key: this.key, value: Math.max(1, Math.min(30, Number(value) || 1)) }); }
}

@Component({ selector: 'app-dnd-hit-points', standalone: true, imports: [CommonModule, FormsModule], template: `
  <section class="dnd-hit-points"><div class="hp-heading"><span>HIT POINTS</span><strong>{{ draft.health }} <small>/ {{ draft.maxHealth }}</small></strong></div><div class="hp-track" role="meter" aria-label="Hit Points" aria-valuemin="0" [attr.aria-valuemax]="draft.maxHealth" [attr.aria-valuenow]="draft.health"><i [style.width.%]="percent()"></i></div><div *ngIf="canEdit && mode !== 'print'" class="hp-controls"><button type="button" [disabled]="draft.health <= 0" aria-label="Reduzir Hit Points" (click)="adjust(-1)">−</button><button type="button" [disabled]="draft.health >= draft.maxHealth" aria-label="Aumentar Hit Points" (click)="adjust(1)">+</button><label *ngIf="mode === 'edit'">Atual <input type="number" [ngModel]="draft.health" (ngModelChange)="setCurrent($event)" [ngModelOptions]="{standalone:true}" min="0" [max]="draft.maxHealth"></label><label *ngIf="mode === 'edit'">Máx. <input type="number" [ngModel]="draft.maxHealth" (blur)="setMax($any($event.target).value)" [ngModelOptions]="{standalone:true}" min="0" max="9999"></label></div></section>
`, styles: [`
  .dnd-hit-points{padding:12px 14px;background:#f7eee0;border:2px solid #a88864;border-radius:5px;color:#37291e}.hp-heading{display:flex;justify-content:space-between;align-items:baseline;gap:8px}.hp-heading span{font-size:10px;font-weight:900;letter-spacing:.12em}.hp-heading strong{font:700 29px Georgia,serif}.hp-heading small{font:13px Arial,sans-serif;color:#786859}.hp-track{height:9px;margin-top:6px;background:#e2cdb8;border:1px solid #a88369}.hp-track i{display:block;height:100%;background:#a35042}.hp-controls{display:flex;gap:6px;align-items:center;margin-top:7px;flex-wrap:wrap}.hp-controls button{width:26px;height:25px;border:1px solid #a88864;background:#fffaf0;color:#342820;cursor:pointer}.hp-controls button:disabled{opacity:.4}.hp-controls label{font-size:10px;margin-left:4px}.hp-controls input{width:45px;border:1px solid #a88864;background:#fffaf0;color:#342820;padding:2px}@media print{.hp-controls{display:none}}
`] })
export class DndHitPointsComponent {
  @Input({ required: true }) draft!: CharacterInput;
  @Input() canEdit = false;
  @Input() mode: SheetMode = 'read';
  @Output() changed = new EventEmitter<void>();
  percent() { return Math.max(0, Math.min(100, this.draft.health / Math.max(1, this.draft.maxHealth) * 100)); }
  adjust(step: number) { if (!this.canEdit) return; this.draft.health = Math.max(0, Math.min(this.draft.maxHealth, this.draft.health + step)); this.changed.emit(); }
  setCurrent(value: number) { if (!this.canEdit) return; this.draft.health = Math.max(0, Math.min(this.draft.maxHealth, Number(value) || 0)); this.changed.emit(); }
  setMax(value: number) { const max = resourceMaximum(value); if (max === null || !this.canEdit) return; this.draft.maxHealth = max; this.draft.health = Math.min(this.draft.health, this.draft.maxHealth); this.changed.emit(); }
}

@Component({ selector: 'app-dnd-action-panel', standalone: true, imports: [CommonModule, CharacterAbilitiesComponent, DndRollComponent], template: `
  <div class="dnd-actions"><div *ngIf="error()" class="action-error" role="alert">{{ error() }}</div><div *ngIf="loading()" class="action-empty">Carregando ações…</div><div *ngIf="!loading() && !abilities().length" class="action-empty">Nenhuma habilidade adicional registrada.</div><div *ngFor="let ability of abilities()" class="action-row"><div><strong>{{ ability.name }}</strong><small *ngIf="ability.cost || ability.recharge">{{ ability.cost }}{{ ability.cost && ability.recharge ? ' · ' : '' }}{{ ability.recharge }}</small></div><app-dnd-roll *ngIf="ability.rollExpression && mode !== 'print'" [campaignId]="character.campaignId" [expression]="ability.rollExpression" kind="attack" [label]="ability.name" [visibility]="visibility" (rolled)="rolled.emit($event)" /><details *ngIf="ability.description || ability.effect"><summary>Detalhes</summary><p>{{ ability.description }}</p><p>{{ ability.effect }}</p></details></div><details *ngIf="character.canEdit && mode !== 'print'" class="action-manager" (toggle)="refreshOnClose($event)"><summary>Gerenciar ações e habilidades</summary><app-character-abilities [character]="character" /></details></div>
`, styles: [`
  .dnd-actions{min-height:120px}.action-empty{padding:23px 12px;border:1px dashed #ad9576;background:#f8eedb;text-align:center;font-size:12px;color:#745f48}.action-error{padding:7px;color:#8c2929;font-size:12px}.action-row{display:grid;grid-template-columns:minmax(0,1fr) 28px;gap:5px;align-items:center;padding:7px 9px;border-bottom:1px solid #c0a98b;background:#faf2e2}.action-row>div{min-width:0}.action-row strong{display:block;font-size:12px}.action-row small{display:block;color:#765f46;font-size:10px}.action-row details{grid-column:1/-1;font-size:11px}.action-row details p{white-space:pre-wrap;margin:5px 0}.action-row summary,.action-manager summary{cursor:pointer;font-size:10px;color:#785d42}.action-manager{margin-top:10px;border:1px solid #af9371;background:#f8eedb;padding:7px 9px}.action-manager>summary{font-weight:700}.action-manager app-character-abilities{display:block;margin-top:10px}
`] })
export class DndActionPanelComponent implements OnInit {
  @Input({ required: true }) character!: Character;
  @Input() mode: SheetMode = 'read';
  @Input() visibility: Visibility = 'campaign';
  @Output() rolled = new EventEmitter<string>();
  private api = inject(ApiService);
  abilities = signal<CharacterAbility[]>([]);
  loading = signal(true);
  error = signal('');
  ngOnInit() { this.refresh(); }
  refresh() { this.api.abilities(this.character.id).subscribe({ next: items => { this.abilities.set(items); this.loading.set(false); this.error.set(''); }, error: error => { this.error.set(apiError(error)); this.loading.set(false); } }); }
  refreshOnClose(event: Event) { if (!(event.target as HTMLDetailsElement).open) this.refresh(); }
}

@Component({ selector: 'app-dnd-sheet', standalone: true, providers: [DndRuleRollContext], imports: [DndCombatPanelComponent, DndClassResourcesComponent, SheetWeaponListComponent, CommonModule, FormsModule, DndRollComponent, DndAbilityScoreComponent, DndHitPointsComponent, DndActionPanelComponent, SystemFieldComponent, SheetCollectionFieldComponent, CharacterInventoryComponent, CharacterHistoryPanelComponent], template: `
  <article class="dnd-sheet">
    <header class="dnd-header"><div class="dnd-portrait"><img *ngIf="draft.portraitUrl" [src]="draft.portraitUrl" alt=""><span *ngIf="!draft.portraitUrl">{{ draft.name.slice(0,1) || 'C' }}</span></div><div class="dnd-name"><small>CRÔNICAS · PERSONAGEM</small><h1 *ngIf="mode !== 'edit'">{{ draft.name }}</h1><input *ngIf="mode === 'edit'" aria-label="Nome do personagem" [ngModel]="draft.name" (ngModelChange)="draft.name=$event; changed.emit()" [ngModelOptions]="{standalone:true}" maxlength="120"></div><div class="dnd-identity"><div *ngFor="let key of ['classe','especie','antecedente']"><small>{{ label(key) }}</small><strong *ngIf="mode !== 'edit'">{{ textValue(key) || '—' }}</strong><input *ngIf="mode === 'edit'" [attr.aria-label]="label(key)" [ngModel]="textValue(key)" (ngModelChange)="setField(key,$event)" [ngModelOptions]="{standalone:true}"></div><div><small>NÍVEL</small><strong *ngIf="mode !== 'edit'">{{ number('nivel') }}</strong><input *ngIf="mode === 'edit'" type="number" aria-label="Nível" [ngModel]="number('nivel')" (ngModelChange)="setField('nivel',+$event)" [ngModelOptions]="{standalone:true}" min="1" max="20"></div></div></header>
    <div class="dnd-topline"><span>PROFICIÊNCIA <b>{{ signed(number('proficiencia')) }}</b></span><span>EXPERIÊNCIA <b *ngIf="!canEditField('experiencia')">{{ number('experiencia') }}</b><input *ngIf="canEditField('experiencia')" type="number" aria-label="Experiência" [ngModel]="number('experiencia')" (ngModelChange)="setField('experiencia',+$event)" [ngModelOptions]="{standalone:true}" min="0"></span><span *ngIf="nextLevelXp() !== null">PRÓXIMO NÍVEL <b>{{ nextLevelXp() }} XP</b></span><label *ngIf="mode !== 'print'">Rolagem <select [ngModel]="visibility()" (ngModelChange)="visibility.set($event)" [ngModelOptions]="{standalone:true}" aria-label="Visibilidade das rolagens"><option value="campaign">Mesa</option><option value="private">Privada</option></select></label></div>
    <div class="dnd-abilities" aria-label="Atributos"><app-dnd-ability-score *ngFor="let ability of abilities" [key]="ability.key" [label]="ability.label" [score]="number(ability.key)" [modifier]="number('mod_' + ability.key)" [campaignId]="character.campaignId" [mode]="mode" [canEdit]="canEditField(ability.key)" [visibility]="visibility()" (changed)="setField($event.key,$event.value)" (rolled)="lastRoll.set($event)" /></div>
    <div *ngIf="lastRoll() && mode !== 'print'" class="dnd-last-roll" role="status">{{ lastRoll() }}</div>
    <div class="dnd-columns"><aside class="dnd-left"><section class="dnd-panel"><h2>SAVING THROWS</h2><div *ngFor="let ability of abilities" class="dnd-row"><button type="button" class="training" [class.on]="number('treino_res_' + ability.key) > 0" [disabled]="!canEditField('treino_res_' + ability.key)" [attr.aria-label]="'Treino de resistência de ' + ability.label" (click)="cycleTraining('treino_res_' + ability.key)">{{ number('treino_res_' + ability.key) > 0 ? '●' : '○' }}</button><span>{{ ability.label }}</span><b>{{ signed(number('res_' + ability.key)) }}</b><app-dnd-roll *ngIf="mode !== 'print'" [campaignId]="character.campaignId" [expression]="field('res_' + ability.key)?.rollExpression || ''" [values]="draft.fields" [label]="'Resistência de ' + ability.label" [visibility]="visibility()" (rolled)="lastRoll.set($event)" /></div></section><section class="dnd-panel"><h2>SENSES & TRAINING</h2><div class="dnd-sense"><span>PERCEPÇÃO PASSIVA</span><strong>{{ passivePerception() }}</strong></div><div *ngFor="let key of ['dados_vida','alinhamento']" class="dnd-fact"><span>{{ label(key) }}</span><strong *ngIf="!canEditField(key)">{{ textValue(key) || '—' }}</strong><input *ngIf="canEditField(key)" [attr.aria-label]="label(key)" [ngModel]="textValue(key)" (ngModelChange)="setField(key,$event)" [ngModelOptions]="{standalone:true}"></div></section></aside>
      <section class="dnd-center dnd-panel"><h2>SKILLS <small>{{ skillFields().length }} TESTES</small></h2><div *ngFor="let skill of skillFields()" class="dnd-row"><button type="button" class="training" [class.on]="number('treino_' + skill.key) > 0" [disabled]="!canEditField('treino_' + skill.key)" [attr.aria-label]="'Treino de ' + skill.label" (click)="cycleTraining('treino_' + skill.key)">{{ number('treino_' + skill.key) > 0 ? '●' : '○' }}</button><span>{{ skill.label }}</span><b>{{ signed(number(skill.key)) }}</b><app-dnd-roll *ngIf="mode !== 'print'" [campaignId]="character.campaignId" [expression]="skill.rollExpression || ''" [values]="draft.fields" [label]="skill.label" [visibility]="visibility()" (rolled)="lastRoll.set($event)" /></div></section>
      <section class="dnd-right"><div class="dnd-combat-stats"><div><small>ARMOR CLASS</small><strong *ngIf="!canEditField('classe_armadura')">{{ number('classe_armadura') }}</strong><input *ngIf="canEditField('classe_armadura')" type="number" aria-label="Armor Class" [ngModel]="number('classe_armadura')" (ngModelChange)="setField('classe_armadura',+$event)" [ngModelOptions]="{standalone:true}"></div><div><small>INITIATIVE</small><strong>{{ signed(number('iniciativa')) }}</strong><app-dnd-roll *ngIf="mode !== 'print'" [campaignId]="character.campaignId" [expression]="field('iniciativa')?.rollExpression || ''" [values]="draft.fields" label="Iniciativa" [visibility]="visibility()" (rolled)="lastRoll.set($event)" /></div><div><small>SPEED</small><strong *ngIf="!canEditField('deslocamento')">{{ effectiveSpeed() }}</strong><input *ngIf="canEditField('deslocamento')" type="number" aria-label="Deslocamento" [ngModel]="number('deslocamento')" (ngModelChange)="setField('deslocamento',+$event)" [ngModelOptions]="{standalone:true}"></div></div><app-dnd-hit-points [draft]="draft" [canEdit]="character.canEdit" [mode]="mode" (changed)="changed.emit()" /><div class="dnd-status"><div><span>TEMPORARY HP</span><strong *ngIf="!canEditField('pontos_temporarios')">{{ number('pontos_temporarios') }}</strong><input *ngIf="canEditField('pontos_temporarios')" type="number" aria-label="Pontos de vida temporários" [ngModel]="number('pontos_temporarios')" (ngModelChange)="setField('pontos_temporarios',+$event)" [ngModelOptions]="{standalone:true}"></div><div><span>DEATH SAVES</span><div class="dnd-death"><label>Sucessos <button *ngFor="let step of [1,2,3]" type="button" [class.filled]="number('salvaguardas_sucesso') >= step" [disabled]="!canEditField('salvaguardas_sucesso')" [attr.aria-label]="'Marcar ' + step + ' sucessos'" (click)="setField('salvaguardas_sucesso',number('salvaguardas_sucesso') === step ? step - 1 : step)">●</button></label><label>Falhas <button *ngFor="let step of [1,2,3]" type="button" [class.filled]="number('salvaguardas_falha') >= step" [disabled]="!canEditField('salvaguardas_falha')" [attr.aria-label]="'Marcar ' + step + ' falhas'" (click)="setField('salvaguardas_falha',number('salvaguardas_falha') === step ? step - 1 : step)">●</button></label></div></div></div>
        <app-dnd-class-resources [system]="system" [character]="character" [ready]="rulesReady" [mode]="mode" [isMaster]="isMaster" (working)="working.emit($event)" (applied)="restored.emit($event)" /><nav class="dnd-tabs" *ngIf="mode !== 'print'" aria-label="Seções de D&D"><button *ngFor="let tab of sheetTabs()" type="button" [class.active]="active() === tab.id" (click)="active.set(tab.id)">{{ tab.label }}</button><button *ngIf="extraFields().length" type="button" [class.active]="active() === 'extras'" (click)="active.set('extras')">EXTRAS</button></nav>
        <div class="dnd-tab-body"><section *ngIf="show('actions')"><h2>ACTIONS</h2><app-sheet-weapon-list [system]="system" [character]="character" [draft]="draft" [ready]="rulesReady" [mode]="mode" [isMaster]="isMaster" (working)="working.emit($event)" (applied)="restored.emit($event)" (changed)="changed.emit()" /><app-dnd-action-panel [character]="character" [mode]="mode" [visibility]="visibility()" (rolled)="lastRoll.set($event)" /></section><section *ngIf="field('defesas_dano') && show('defenses')"><app-dnd-combat-panel [character]="character" [draft]="draft" [system]="system" [ready]="rulesReady" [mode]="mode" [isMaster]="isMaster" (working)="working.emit($event)" (applied)="restored.emit($event)" (changed)="changed.emit()" /></section><section *ngIf="show('spells')"><h2>SPELLS</h2><div class="dnd-spell-meta"><app-system-field *ngFor="let key of ['atributo_conjuracao','cd_magias','ataque_magico']" [field]="field(key)" [draft]="draft" [campaignId]="character.campaignId" [mode]="mode" [isMaster]="isMaster" (changed)="changed.emit()" /></div><div class="dnd-spell-slots"><div *ngFor="let level of [1,2,3,4,5,6,7,8,9]"><span>NÍVEL {{ level }}</span><input *ngIf="canEditField('espacos_magia_' + level); else slotRead" type="number" [attr.aria-label]="'Espaços de magia de nível ' + level" [ngModel]="number('espacos_magia_' + level)" (ngModelChange)="setField('espacos_magia_' + level,+$event)" [ngModelOptions]="{standalone:true}" min="0" max="99"><ng-template #slotRead><b>{{ number('espacos_magia_' + level) }}</b></ng-template></div></div><app-sheet-collection-field *ngIf="field('magias_preparadas') as spells" [field]="spells" [draft]="draft" [campaignId]="character.campaignId" [mode]="mode" (changed)="changed.emit()" /></section><section *ngIf="show('inventory')"><h2>INVENTORY</h2><app-system-field [field]="field('moedas')" [draft]="draft" [campaignId]="character.campaignId" [mode]="mode" [isMaster]="isMaster" (changed)="changed.emit()" /><app-character-inventory [character]="character" /></section><section *ngIf="show('features')"><h2>FEATURES & TRAITS</h2><app-system-field [field]="field('subclasse')" [draft]="draft" [campaignId]="character.campaignId" [mode]="mode" [isMaster]="isMaster" (changed)="changed.emit()" /><app-dnd-action-panel [character]="character" [mode]="mode" [visibility]="visibility()" (rolled)="lastRoll.set($event)" /><app-character-history *ngIf="mode !== 'print'" [character]="character" (restored)="restored.emit($event)" /></section><section *ngIf="extraFields().length && show('extras')"><h2>CAMPOS DA MESA</h2><div class="dnd-spell-meta"><app-system-field *ngFor="let extra of extraFields()" [field]="extra" [draft]="draft" [campaignId]="character.campaignId" [mode]="mode" [isMaster]="isMaster" (changed)="changed.emit()" /></div></section></div>
      </section></div>
  </article>
`, styles: [`
  :host{display:block;min-width:0}.dnd-sheet{color:#332a22;background:#e9dfca;border:1px solid #a78961;font-family:Arial,sans-serif;min-width:0;background-image:linear-gradient(110deg,#f2ead9,#e5d6bb)}.dnd-header{display:grid;grid-template-columns:65px minmax(180px,1fr) minmax(410px,1.25fr);align-items:center;gap:12px;padding:10px 15px;background:#f3ebdc;border-bottom:3px double #947858}.dnd-portrait{height:65px;width:65px;border:2px solid #957755;border-radius:4px;display:grid;place-items:center;background:#d6c3a6;color:#513729;font:700 34px Georgia,serif}.dnd-portrait img{width:100%;height:100%;object-fit:cover}.dnd-name small{color:#866747;font-size:9px;font-weight:800;letter-spacing:.14em}.dnd-name h1{font:700 clamp(23px,2.3vw,33px) Georgia,serif;margin:2px 0}.dnd-name input{width:100%;font:700 24px Georgia,serif}.dnd-identity{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border:1px solid #b29a77;background:#fff9eb}.dnd-identity>div{min-width:0;padding:5px 7px;border-right:1px solid #b29a77}.dnd-identity>div:last-child{border:0}.dnd-identity small,.dnd-identity strong{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dnd-identity small{font-size:8px;font-weight:800;letter-spacing:.07em;color:#775d46;text-transform:uppercase}.dnd-identity strong{font:700 12px Georgia,serif;margin-top:5px}.dnd-identity input{max-width:100%;padding:2px;margin-top:3px;background:#fff;color:#332a22;border:1px solid #b29a77}
  .dnd-topline{display:flex;align-items:center;flex-wrap:wrap;gap:6px 20px;padding:5px 16px;background:#4d382f;color:#f4e7cd;font-size:10px;font-weight:700;letter-spacing:.06em}.dnd-topline input{width:80px;margin-left:5px;padding:2px;background:#fff8e8;color:#322820;border:1px solid #b69b71}.dnd-topline b{font-size:13px;margin-left:5px}.dnd-topline label{margin-left:auto}.dnd-topline select{margin-left:5px;padding:2px;background:#fff8e8;color:#322820;border:1px solid #b69b71}.dnd-abilities{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px;padding:15px 15px 19px;border-bottom:1px solid #b6a082}.dnd-last-roll{padding:7px 15px;background:#c5a56c;color:#2d251c;font-size:12px}.dnd-columns{display:grid;grid-template-columns:minmax(178px,20%) minmax(210px,30%) minmax(0,50%);min-height:660px}.dnd-left,.dnd-center,.dnd-right{min-width:0}.dnd-left,.dnd-center{border-right:1px solid #b59a7b}.dnd-panel{padding:9px 11px}.dnd-panel+.dnd-panel{border-top:1px solid #b59a7b}.dnd-panel h2,.dnd-tab-body h2{display:flex;justify-content:space-between;margin:0 0 7px;padding:0 0 6px;border-bottom:2px solid #876e51;color:#513a2c;font:800 11px Arial,sans-serif;letter-spacing:.08em}.dnd-panel h2 small{font-size:9px;color:#806951}.dnd-row{display:grid;grid-template-columns:20px minmax(0,1fr) 32px 25px;align-items:center;gap:3px;min-height:31px;border-bottom:1px solid #c8b99f;font-size:11px}.dnd-row>span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dnd-row>b{text-align:right;font-size:13px}.training{padding:0;border:0;background:transparent;color:#8d7967;font-size:18px;cursor:pointer}.training.on{color:#5c4b3a}.training:disabled{cursor:default}.training:focus-visible{outline:2px solid #8c6842}.dnd-sense{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;padding:7px;border:1px solid #ae9676;background:#f7edd8}.dnd-sense span{font-size:9px;font-weight:800}.dnd-sense strong{font:700 22px Georgia,serif}
  .dnd-fact{padding:6px 2px;border-bottom:1px solid #c8b99f}.dnd-fact span{display:block;font-size:9px;font-weight:800;color:#735d43;text-transform:uppercase}.dnd-fact strong{display:block;margin-top:3px;font:700 12px Georgia,serif}.dnd-fact input{width:100%;margin-top:3px;background:#fffaf0;color:#34291f;border:1px solid #9f8967}.dnd-right{padding:10px 13px}.dnd-combat-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-bottom:9px}.dnd-combat-stats>div{position:relative;min-height:84px;padding:8px 4px;border:2px solid #967c5b;border-radius:10px 10px 4px 4px;background:#f8eedb;text-align:center}.dnd-combat-stats small{display:block;font-size:9px;font-weight:800;letter-spacing:.04em}.dnd-combat-stats strong{display:block;font:700 32px Georgia,serif;margin-top:6px}.dnd-combat-stats input{width:55px;margin-top:10px;text-align:center;background:#fff;color:#332a22;border:1px solid #967c5b}.dnd-combat-stats app-dnd-roll{position:absolute;right:3px;bottom:3px}.dnd-status{display:grid;grid-template-columns:1fr 1.5fr;gap:8px;margin:8px 0 12px}.dnd-status>div{min-width:0;padding:7px 9px;border:1px solid #a78d6c;background:#f9f0df}.dnd-status span{display:block;font-size:9px;font-weight:800;letter-spacing:.05em}.dnd-status strong{display:block;margin-top:4px;font:700 19px Georgia,serif}.dnd-status input{width:50px;margin-top:3px;background:#fff;color:#332a22;border:1px solid #967c5b}.dnd-death{display:grid;gap:4px;margin-top:4px}.dnd-death label{display:flex;align-items:center;gap:4px;font-size:9px}.dnd-death button{width:16px;height:16px;padding:0;border:1px solid #947858;border-radius:50%;background:transparent;color:transparent;font-size:10px;line-height:1}.dnd-death button.filled{background:#7d4c3e;color:#fff}.dnd-death button:disabled{cursor:default}.dnd-tabs{display:flex;overflow-x:auto;gap:2px;border-bottom:2px solid #8d7151}.dnd-tabs button{padding:9px 8px;border:0;background:transparent;color:#6d5b4b;white-space:nowrap;font-size:10px;font-weight:800;letter-spacing:.03em;cursor:pointer}.dnd-tabs button.active,.dnd-tabs button:hover{background:#7f6046;color:#fff}.dnd-tab-body{padding:11px 1px;min-height:230px}.dnd-spell-meta{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.dnd-spell-slots{display:grid;grid-template-columns:repeat(9,minmax(0,1fr));gap:4px;margin:12px 0}.dnd-spell-slots>div{padding:4px 1px;border:1px solid #a78d6c;background:#f8eedb;text-align:center}.dnd-spell-slots span{display:block;font-size:8px;font-weight:800}.dnd-spell-slots input{width:30px;background:#fff;color:#332a22;border:1px solid #a78d6c}.dnd-spell-slots b{display:block;font:700 16px Georgia,serif}
  .dnd-sheet{--surface:#f8eedb;--surface-raised:#fff8e9;--text:#332a22;--border:#ae9676;--muted:#725e47}
  @media(max-width:1050px){.dnd-header{grid-template-columns:60px 1fr}.dnd-identity{grid-column:1/-1}.dnd-columns{grid-template-columns:minmax(165px,25%) minmax(190px,30%) minmax(0,45%)}.dnd-right{padding-inline:7px}.dnd-spell-slots{grid-template-columns:repeat(5,1fr)}}
  @media(max-width:900px){.dnd-columns{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.dnd-right{grid-column:1/-1;grid-row:1;border-bottom:1px solid #b59a7b}.dnd-center{border-right:0}.dnd-abilities{gap:5px;padding-inline:9px}.dnd-panel{padding-inline:8px}}
  @media(max-width:500px){.dnd-header{padding:8px;gap:7px}.dnd-portrait{width:52px;height:52px}.dnd-name h1{font-size:22px}.dnd-identity{grid-template-columns:repeat(2,1fr)}.dnd-identity>div:nth-child(2){border-right:0}.dnd-identity>div:nth-child(-n+2){border-bottom:1px solid #b29a77}.dnd-abilities{grid-template-columns:repeat(3,minmax(0,1fr));gap:17px 5px}.dnd-columns{display:flex;flex-direction:column}.dnd-right{order:-1;border-bottom:1px solid #b59a7b}.dnd-left,.dnd-center{border-right:0;border-bottom:1px solid #b59a7b}.dnd-spell-meta{grid-template-columns:1fr 1fr}}
  .dnd-header .dnd-name input,.dnd-header .dnd-name input:focus{background:#fff8e9;color:#332a22;border:1px solid #ae9676;margin:3px 0;padding:5px}.dnd-combat-stats input[type=number],.dnd-status input[type=number]{padding:3px;min-height:27px}
  @media print{.dnd-sheet{background:#fff}.dnd-header{background:#fff}.dnd-topline{background:#fff;color:#111}.dnd-tabs{display:none}.dnd-columns{min-height:0}.dnd-right{break-inside:avoid}}
`] })
export class DndSheetComponent {
  @Input() rulesReady = false;
  @Output() working = new EventEmitter<boolean>();
  private ruleContext = inject(DndRuleRollContext);
  constructor() { this.ruleContext.character = () => this.character; this.ruleContext.ready = () => this.rulesReady; this.ruleContext.supported = () => this.system.rulesetVersion === '2014' && this.system.templateVersion >= 3 && this.system.fields.some(field => field.key === 'estado_regras'); this.ruleContext.applied = character => this.restored.emit(character); this.ruleContext.working = busy => this.working.emit(busy); }

  @Input({ required: true }) system!: RpgSystem;
  @Input({ required: true }) draft!: CharacterInput;
  @Input({ required: true }) character!: Character;
  @Input() mode: SheetMode = 'read';
  @Input() isMaster = false;
  @Output() changed = new EventEmitter<void>();
  @Output() restored = new EventEmitter<Character>();
  active = signal('actions');
  visibility = signal<Visibility>('campaign');
  lastRoll = signal('');
  abilities = [{key:'forca',label:'Força'},{key:'destreza',label:'Destreza'},{key:'constituicao',label:'Constituição'},{key:'inteligencia',label:'Inteligência'},{key:'sabedoria',label:'Sabedoria'},{key:'carisma',label:'Carisma'}];
  tabs = [{id:'actions',label:'ACTIONS'},{id:'spells',label:'SPELLS'},{id:'inventory',label:'INVENTORY'},{id:'features',label:'FEATURES'}];
  sheetTabs(){return [...this.tabs.slice(0,1),...(this.field('defesas_dano')&&this.system.templateVersion===5?[{id:'defenses',label:'DEFENSES'}]:[]),...this.tabs.slice(1)];}
  show(id: string) { return this.mode === 'print' || this.active() === id; }
  field(key: string): SystemField | undefined { return this.system.fields.find(item => item.key === key); }
  label(key: string) { return this.field(key)?.label || key; }
  number(key: string) { const value = this.draft.fields[key]; return typeof value === 'number' ? value : 0; }
  private ruleState() { const rows = this.draft.fields['estado_regras']; return Array.isArray(rows) ? Object.fromEntries(rows.filter(row => row && typeof row === 'object' && !Array.isArray(row)).map(row => [String((row as Record<string, unknown>)['chave']), Number((row as Record<string, unknown>)['valor']) || 0])) as Record<string, number> : {}; }
  effectiveSpeed() { if (!this.ruleContext.supported()) return this.number('deslocamento'); const state = this.ruleState(); let speed = this.number('deslocamento'); if (state['exaustao'] >= 2) speed /= 2; if (state['exaustao'] >= 5 || this.draft.health === 0 || state['morto'] || ['agarrado','impedido','paralisado','petrificado','atordoado','inconsciente'].some(key => state['cond_' + key])) speed = 0; return speed; }
  passivePerception() { const state = this.ruleState(); const advantage = state['modo_testes'] > 0; const disadvantage = state['modo_testes'] < 0 || state['cond_envenenado'] || state['exaustao'] >= 1 || state['cond_amedrontado'] && !state['fonte_medo_oculta']; return 10 + this.number('per_percepcao') + (Boolean(advantage) === Boolean(disadvantage) ? 0 : advantage ? 5 : -5); }
  nextLevelXp() { return this.system.rulesetVersion === '2014' ? dnd2014NextLevelXp(this.number('nivel')) : null; }
  textValue(key: string) { const value = this.draft.fields[key]; return typeof value === 'string' ? value : ''; }
  signed(value: number) { return value >= 0 ? `+${value}` : `${value}`; }
  canEditField(key: string) { const field = this.field(key); return this.mode === 'edit' && this.character.canEdit && !!field && !field.formula && (field.editRole !== 'gm' || this.isMaster); }
  setField(key: string, value: string | number) { if (!this.canEditField(key)) return; this.draft.fields[key] = value; this.changed.emit(); }
  cycleTraining(key: string) { if (!this.canEditField(key)) return; this.setField(key, (this.number(key) + 1) % 3); }
  skillFields() { return this.system.fields.filter(field => field.section === 'Perícias' && field.key.startsWith('per_') && field.type === 'number'); }
  extraFields() { const template = SHEET_TEMPLATES.find(item => item.id === 'dnd_5e'); if (!template) return []; const known = new Set(template.fields.map(field => field.key)); return this.system.fields.filter(field => !known.has(field.key)); }
}
