import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription, finalize } from 'rxjs';
import { ApiService, Character, apiError } from '../../../../api';
import { SheetPins } from '../../components/sheet-pins';
import { ParanormalRitualView, RitualCommand, RitualDefinition } from '../../../../core/models/paranormal-rituals';

@Component({
  selector: 'app-paranormal-ritual-panel',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <p *ngIf="loading()" role="status">Carregando catálogo de rituais…</p>
    <p *ngIf="catalogueError()" role="alert">{{ catalogueError() }} <button type="button" (click)="load()">Tentar novamente</button></p>
    <div *ngIf="entries().length" class="ritual-panel">
      <div class="ritual-fields">
        <label>Buscar ritual<input type="search" [ngModel]="search()" (ngModelChange)="search.set($event)" [ngModelOptions]="standalone"></label>
        <label>Fonte<select [ngModel]="materialFilter()" (ngModelChange)="materialFilter.set($event)" [ngModelOptions]="standalone">
          <option value="">Todas</option>
          <option *ngFor="let source of sources()" [value]="source">{{ material(source) }}</option>
        </select></label>
        <label>Círculo do ritual<select [ngModel]="circleFilter()" (ngModelChange)="circleFilter.set($event)" [ngModelOptions]="standalone">
          <option [ngValue]="0">Todos</option>
          <option *ngFor="let circle of circles()" [ngValue]="circle">{{ circle }}º círculo</option>
        </select></label>
        <label>Elemento<select [ngModel]="elementFilter()" (ngModelChange)="elementFilter.set($event)" [ngModelOptions]="standalone">
          <option value="">Todos</option>
          <option *ngFor="let element of elements()" [value]="element">{{ element }}</option>
        </select></label>
        <label>Organizar por<select [ngModel]="order()" (ngModelChange)="order.set($event)" [ngModelOptions]="standalone">
          <option value="name">Nome</option><option value="circle">Círculo</option><option value="element">Elemento</option>
        </select></label>
        <label>Ritual do catálogo<select [ngModel]="selected()" (ngModelChange)="choose($event)" [ngModelOptions]="standalone">
          <option value="">Selecione</option>
          <option *ngFor="let entry of filtered()" [value]="entry.id">{{ entry.name }} · {{ entry.circle }}º círculo</option>
        </select></label>
      </div>
      <p *ngIf="!filtered().length" role="status">Nenhum ritual corresponde aos filtros.</p>
      <div *ngIf="model?.known?.length">
        <strong>Rituais conhecidos</strong>
        <ul class="ritual-known"><li *ngFor="let item of model?.known">
          <button type="button" (click)="chooseKnown(item.id)">{{ item.name }}</button>
          <button *ngIf="pins" type="button" [attr.aria-label]="'Fixar ritual ' + item.name" [attr.aria-pressed]="pins.has('ritual:' + item.id)"
            (click)="pins.toggle('ritual:' + item.id)">{{ pins.has('ritual:' + item.id) ? '★' : '☆' }}</button>
        </li></ul>
      </div>
      <article *ngIf="entry() as ritual">
        <h3>{{ ritual.name }}</h3>
        <p>{{ ritual.circle }}º círculo · {{ ritual.element }} · {{ material(ritual.material) }}, p. {{ ritual.page }}</p>
        @if (ritual.baseEffort) {
          <p>Custo da forma · {{ ritual.baseEffort + (advanced(ritual)?.extraEffort ?? 0) }} PE</p>
        }
        <p *ngIf="ritual.requiredPath">Requer habilidade da trilha {{ ritual.requiredPath }}.</p>
        <dl>
          <ng-container *ngIf="ritual.execution"><dt>Execução</dt><dd>{{ ritual.execution }}</dd></ng-container>
          <ng-container *ngIf="ritual.range"><dt>Alcance</dt><dd>{{ ritual.range }}</dd></ng-container>
          <ng-container *ngIf="ritual.target"><dt>Alvo da forma normal</dt><dd>{{ ritual.target }}</dd></ng-container>
          <ng-container *ngIf="ritual.area"><dt>Área da forma normal</dt><dd>{{ ritual.area }}</dd></ng-container>
          <ng-container *ngIf="ritual.effect"><dt>Efeito da forma normal</dt><dd>{{ ritual.effect }}</dd></ng-container>
          <ng-container *ngIf="ritual.duration"><dt>Duração</dt><dd>{{ ritual.duration }}</dd></ng-container>
          <ng-container *ngIf="ritual.resistance"><dt>Resistência</dt><dd>{{ ritual.resistance }}</dd></ng-container>
        </dl>
        <div class="ritual-fields">
          <label>Forma do ritual<select [(ngModel)]="variant" [ngModelOptions]="standalone">
            <option value="base">Normal</option>
            <option *ngIf="ritual.discente" value="discente">Discente</option>
            <option *ngIf="ritual.verdadeiro" value="verdadeiro">Verdadeira</option>
          </select></label>
          <label *ngIf="character.canEdit">Custo final de PE (opcional)<input type="number" [(ngModel)]="actualEffort" [ngModelOptions]="standalone" min="1" max="100"></label>
          <label *ngIf="character.canEdit">Modificador de Ocultismo<input type="number" [(ngModel)]="circumstance" [ngModelOptions]="standalone" min="-999" max="999"></label>
        </div>
        <p *ngIf="advanced(ritual) as form">Forma selecionada: +{{ form.extraEffort }} PE<span *ngIf="form.minimumCircle"> · acesso ao {{ form.minimumCircle }}º círculo</span><span *ngIf="form.affinity"> · afinidade com {{ ritual.element }}</span>.</p>
        <p *ngIf="formula(ritual) as expression">Fórmula de {{ ritual.formulaKind }}: {{ expression }}</p>
        @if (secondary(ritual); as effect) {
          <p>{{ effect.label }} · {{ effect.kind }} · {{ effect.formula }}</p>
        }
        <ng-container *ngIf="character.canEdit && model">
          <div class="ritual-fields" *ngIf="known(ritual.id); else learning">
            <button type="button" [disabled]="disabled()" (click)="run('ritual-assess')">Consultar custo e DT</button>
            <button type="button" [disabled]="disabled()" (click)="run('ritual-known-cost')">{{ ritual.element === 'medo' ? 'Consultar perda de SAN' : 'Rolar Custo do Paranormal' }}</button>
            <button *ngIf="formula(ritual)" type="button" [disabled]="disabled()" (click)="run('ritual-known-effect')">Rolar efeito do catálogo</button>
            @if (secondary(ritual); as effect) {
              <button type="button" [disabled]="disabled()" (click)="run('ritual-known-effect', false, true)">Rolar {{ effect.kind }} · {{ effect.formula }}</button>
              @if (narrative && effect.kind === 'dano') {
                <button type="button" [disabled]="disabled()" (click)="run('ritual-known-effect', true, true)">Calcular dano narrativo adicional</button>
              }
            }
            <button *ngIf="narrative && formula(ritual) && ritual.formulaKind === 'dano'" type="button" [disabled]="disabled()" (click)="run('ritual-known-effect', true)">Calcular dano narrativo</button>
          </div>
          <ng-template #learning>
            <div class="ritual-fields" *ngIf="!ritual.requiredPath || isMaster">
              <label>Fonte de aprendizado<select [(ngModel)]="source" [ngModelOptions]="standalone">
                <option *ngIf="!ritual.requiredPath" value="class">Progressão da classe</option>
                <option *ngIf="isMaster && !ritual.requiredPath" value="power">Poder Aprender Ritual</option>
                <option *ngIf="isMaster && model.fieldStudy && !ritual.requiredPath" value="study">Estudo em campo</option>
                <option *ngIf="isMaster && ritual.requiredPath" value="granted">Habilidade de trilha</option>
              </select></label>
              <label *ngIf="source === 'class'">Marco de aprendizado<select [(ngModel)]="stage" [ngModelOptions]="standalone">
                <option [ngValue]="0">Selecione</option>
                <option *ngFor="let slot of eligible(ritual)" [ngValue]="slot.level">{{ slot.level }} · {{ slot.remaining }} vaga(s)</option>
              </select></label>
              <label *ngIf="source !== 'class'"><input type="checkbox" [(ngModel)]="learningConfirmed" [ngModelOptions]="standalone"> Mesa confirmou o requisito desta fonte</label>
              <button type="button" [disabled]="disabled() || !canRegister(ritual)" (click)="run('ritual-register')">Registrar aprendizado</button>
            </div>
            <div class="ritual-fields" *ngIf="model.fieldStudy && !ritual.requiredPath && ritual.circle <= model.maximumCircle">
              <label><input type="checkbox" [(ngModel)]="studyConfirmed" [ngModelOptions]="standalone"> Mesa confirmou a fonte e o interlúdio de estudo</label>
              <button type="button" [disabled]="disabled() || !studyConfirmed" (click)="run('ritual-study-check')">Rolar estudo em campo</button>
            </div>
            <div *ngIf="model.unknownAllowed && !ritual.requiredPath">
              <div class="ritual-fields">
                <label><input type="checkbox" [(ngModel)]="unknownConfirmed" [ngModelOptions]="standalone"> Mesa confirmou a referência e as etapas da conjuração</label>
                <button type="button" [disabled]="disabled() || !unknownConfirmed" (click)="run('ritual-unknown-check')">Rolar conjuração desconhecida</button>
              </div>
              <div class="ritual-fields">
                <label><input type="checkbox" [(ngModel)]="disasterConfirmed" [ngModelOptions]="standalone"> Mesa confirmou o desastre paranormal</label>
                <button type="button" [disabled]="disabled() || !unknownConfirmed || !disasterConfirmed" (click)="run('ritual-disaster')">Rolar desastre paranormal</button>
              </div>
            </div>
          </ng-template>
        </ng-container>
      </article>
      <p *ngIf="error()" role="alert">{{ error() }}</p>
      <div *ngIf="message()" role="status">
        <p>{{ message() }}</p>
        <ul *ngIf="rolls().length"><li *ngFor="let roll of rolls()">{{ roll.expression }} · dados {{ roll.rolls.join(', ') }} · modificador {{ roll.modifier }} · total {{ roll.total }}</li></ul>
      </div>
    </div>
  `,
  styles: [`
    .ritual-panel { display: grid; gap: .6rem; margin-block: 1rem; }
    .ritual-fields, .ritual-known { display: flex; flex-wrap: wrap; align-items: end; gap: .6rem; }
    .ritual-fields { margin-block: .65rem; }
    .ritual-fields label { display: grid; gap: .2rem; max-width: 100%; }
    .ritual-fields label:has(input[type=checkbox]) { display: flex; align-items: center; }
    .ritual-fields select { max-width: min(100%, 21rem); }
    .ritual-known { padding: 0; list-style: none; }
    dl { display: grid; grid-template-columns: max-content 1fr; gap: .25rem .75rem; }
    dd { margin: 0; }
  `]
})
export class ParanormalRitualPanelComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) character!: Character;
  @Input() model: ParanormalRitualView | null = null;
  @Input() ready = false;
  @Input() isMaster = false;
  @Input() visibility: 'private' | 'campaign' = 'private';
  @Input() narrative = false;
  @Output() applied = new EventEmitter<Character>();
  @Output() working = new EventEmitter<boolean>();

  private readonly api = inject(ApiService);
  private catalogueQuery?: Subscription;
  private request?: Subscription;
  private catalogueKey = '';
  readonly standalone = { standalone: true };
  readonly entries = signal<RitualDefinition[]>([]);
  readonly search = signal('');
  readonly selected = signal('');
  readonly entry = computed(() => this.entries().find(entry => entry.id === this.selected()));
  readonly materialFilter = signal('');
  readonly circleFilter = signal(0);
  readonly circles = computed(() => [...new Set(this.entries().map(r => r.circle))].sort((a,b) => a-b));
  readonly elementFilter = signal('');
  readonly order = signal('name');
  readonly sources = computed(() => [...new Set(this.entries().map(entry => entry.material))]);
  readonly elements = computed(() => [...new Set(this.entries().map(entry => entry.element))].sort());
  readonly filtered = computed(() => {
    const term = this.search().trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    return this.entries().filter(entry =>
      (!this.circleFilter() || entry.circle === this.circleFilter()) &&
      (!this.materialFilter() || entry.material === this.materialFilter()) &&
      (!this.elementFilter() || entry.element === this.elementFilter()) &&
      (entry.id.includes(term) || entry.name.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().includes(term)))
      .sort((a, b) => (this.order() === 'circle' ? a.circle - b.circle : this.order() === 'element' ? a.element.localeCompare(b.element) : 0) ||
        a.name.localeCompare(b.name, 'pt-BR'));
  });
  chooseKnown(id: string) {
    this.search.set('');
    this.materialFilter.set('');
    this.circleFilter.set(0);
    this.elementFilter.set('');
    this.choose(id);
  }
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly catalogueError = signal('');
  readonly message = signal('');
  readonly rolls = signal<{ expression: string; rolls: number[]; modifier: number; total: number }[]>([]);
  variant: RitualCommand['variant'] = 'base';
  source: NonNullable<RitualCommand['source']> = 'class';
  stage = 0;
  actualEffort: number | null = null;
  circumstance: number | null = null;
  learningConfirmed = false;
  studyConfirmed = false;
  unknownConfirmed = false;
  disasterConfirmed = false;

  readonly pins = inject(SheetPins, { optional: true });
  ngOnChanges() {
    const key = `${this.character.id}:${this.character.campaignId ?? ''}`;
    if (this.catalogueKey === key) return;
    this.catalogueKey = key;
    this.choose('');
    this.entries.set([]);
    this.load();
  }

  load() {
    this.catalogueQuery?.unsubscribe();
    this.loading.set(true);
    this.catalogueError.set('');
    this.catalogueQuery = this.api.ritualCatalogue(this.character.id).pipe(finalize(() => this.loading.set(false))).subscribe({
      next: entries => this.entries.set(entries.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))),
      error: error => this.catalogueError.set(apiError(error))
    });
  }

  choose(id: string) {
    this.selected.set(id);
    this.variant = 'base';
    this.source = this.entry()?.requiredPath ? 'granted' : 'class';
    this.stage = 0;
    this.actualEffort = null;
    this.circumstance = null;
    this.learningConfirmed = this.studyConfirmed = this.unknownConfirmed = this.disasterConfirmed = false;
    this.error.set('');
    this.message.set('');
    this.rolls.set([]);
  }

  material(id: string) {
    return ({ 'ordem-1.3': 'Livro de Regras 1.3', 'sobrevivendo-1.3': 'Sobrevivendo ao Horror 1.3',
      'estudos-outro-lado': 'Estudos do Outro Lado' } as Record<string, string>)[id] ?? id;
  }
  known(id: string) { return this.model?.known.some(item => item.id === id) ?? false; }
  eligible(ritual: RitualDefinition) { return this.model?.classSlots.filter(slot => slot.maximumCircle >= ritual.circle) ?? []; }
  advanced(ritual: RitualDefinition) { return this.variant === 'base' ? null : ritual[this.variant]; }
  formula(ritual: RitualDefinition) { return this.variant === 'base' ? ritual.formula : this.advanced(ritual)?.formula; }
  secondary(ritual: RitualDefinition) { return this.variant === 'base' ? ritual.secondary : this.advanced(ritual)?.secondary; }
  disabled() {
    return !this.ready || this.busy() || (this.circumstance !== null && (!Number.isInteger(this.circumstance) || Math.abs(this.circumstance) > 999)) ||
      (this.actualEffort !== null && (!Number.isInteger(this.actualEffort) || this.actualEffort < 1 || this.actualEffort > 100));
  }

  canRegister(ritual: RitualDefinition) {
    switch (this.source) {
      case 'class': return !ritual.requiredPath && this.eligible(ritual).some(slot => slot.level === this.stage);
      case 'granted': return this.isMaster && this.learningConfirmed && !!ritual.requiredPath;
      case 'power': return this.isMaster && this.learningConfirmed && !!this.model?.powerSlots && ritual.circle <= this.model.powerCircle;
      case 'study': return this.isMaster && this.learningConfirmed && !!this.model?.fieldStudy && ritual.circle <= this.model.maximumCircle;
    }
  }

  run(action: string, narrative = false, secondary = false) {
    if (!this.entry() || this.disabled()) return;
    const confirmed = action === 'ritual-study-check' ? this.studyConfirmed : action === 'ritual-register' ? this.learningConfirmed :
      this.unknownConfirmed && (action !== 'ritual-disaster' || this.disasterConfirmed);
    const ritual = { variant: this.variant, source: this.source, stage: this.stage, actualEffort: this.actualEffort, confirmed, secondary };
    this.error.set('');
    this.message.set('');
    this.rolls.set([]);
    this.busy.set(true);
    this.working.emit(true);
    this.request = this.api.applyCharacterRule(this.character.id, this.character.version, {
      action, option: this.selected(), amount: 0, ritual, narrative, circumstance: this.circumstance ?? 0, visibility: this.visibility
    }).pipe(finalize(() => { this.busy.set(false); this.working.emit(false); })).subscribe({
      next: result => { this.message.set(result.message); this.rolls.set(result.rolls); this.applied.emit(result.character); },
      error: error => this.error.set(apiError(error))
    });
  }

  ngOnDestroy() {
    this.request?.unsubscribe();
    this.catalogueQuery?.unsubscribe();
  }
}
