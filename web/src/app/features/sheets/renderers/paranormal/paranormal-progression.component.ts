import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, Output, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { ApiService, Character, apiError } from '../../../../api';
import type { ParanormalProgression } from '../../rules/d20-rule-roll-context';

@Component({
  selector: 'app-paranormal-progression',
  imports: [CommonModule, FormsModule],
  template: `
    @if (model?.attributeProgression; as attributes) {
      <details class="progression-tools">
        <summary>Distribuição e aumentos de atributo</summary>
        @if (!attributes.initial) {
          <p>Distribua 9 pontos, com valores de 0 a 3 e no máximo um atributo em 0.</p>
          @if (character.canEdit) {
            <div class="progression-grid">
              @for (item of attributesList; track item.key) {
                <label>{{ item.label }}<input type="number" min="0" max="3" [(ngModel)]="initial[item.key]" [ngModelOptions]="standalone"></label>
              }
            </div>
            <p role="status">{{ initialTotal() }} de 9 pontos distribuídos.</p>
            <button type="button" [disabled]="!available() || !validInitial()" (click)="run('attributes-assign')">Registrar atributos iniciais</button>
          }
        } @else {
          <dl class="progression-grid">
            @for (item of attributesList; track item.key) {
              <div><dt>{{ item.label }} inicial</dt><dd>{{ attributes.initial[item.key] }}</dd></div>
            }
          </dl>
          @if (character.canEdit && attributes.availableLevels.length && canAdvance()) {
            <div class="progression-grid">
              <label>Marco de atributo<select [(ngModel)]="milestone" [ngModelOptions]="standalone"><option [ngValue]="0">Escolher</option>
                @for (level of attributes.availableLevels; track level) { <option [ngValue]="level">Nível {{ level }}</option> }
              </select></label>
              <label>Atributo a aumentar<select [(ngModel)]="attribute" [ngModelOptions]="standalone">
                @for (item of attributesList; track item.key) { <option [value]="item.key">{{ item.label }}</option> }
              </select></label>
            </div>
            <button type="button" [disabled]="!available() || !attributes.availableLevels.includes(milestone)" (click)="run('attribute-increase', milestone, attribute)">Registrar aumento</button>
          }
        }
      </details>
    }
    @if (model?.languages; as languages) {
      <details class="progression-tools">
        <summary>Idiomas</summary>
        <p>{{ languages.budget - languages.spent }} pontos disponíveis de {{ languages.budget }}.</p>
        <dl class="progression-grid">
          @for (entry of languages.entries; track entry.nome) {
            <div><dt><button type="button" class="text-link" (click)="select(entry.nome, entry.familia)">{{ entry.nome }}</button></dt>
            <dd>{{ grades[entry.nativo ? 4 : entry.pagos + entry.estudados] }} @if (entry.sucessos) { · {{ entry.sucessos }} sucessos no estudo }</dd></div>
          }
        </dl>
        @if (character.canEdit) {
          @if (isMaster && languages.budget === 0) {
            <label>Intelecto permanente para abrir o saldo<input type="number" min="0" max="20" [(ngModel)]="intellect" [ngModelOptions]="standalone"></label>
            <button type="button" [disabled]="!available()" (click)="run('language-budget', intellect)">Abrir saldo</button>
          }
          @if (isMaster && languages.budget > 0) {
            <button type="button" class="text-link" [disabled]="!available()" (click)="run('language-permanent-intellect')">Registrar +3 pontos por aumento permanente de outra fonte</button>
          }
          <div class="progression-grid">
            <label>Idioma<input maxlength="80" [(ngModel)]="language.name" [ngModelOptions]="standalone"></label>
            <label>Família linguística<input maxlength="80" [(ngModel)]="language.family" [ngModelOptions]="standalone" placeholder="Em branco para idiomas isolados"></label>
            <label>Grau a comprar<select [(ngModel)]="grade" [ngModelOptions]="standalone">
              @for (rank of [1, 2, 3, 4]; track rank) { <option [ngValue]="rank">{{ grades[rank] }}</option> }
            </select></label>
            <label>DT do teste<select [(ngModel)]="difficulty" [ngModelOptions]="standalone">
              @for (value of [10, 15, 20, 25, 30, 35, 40]; track value) { <option [ngValue]="value">{{ value }}</option> }
            </select></label>
          </div>
          <div class="form-actions">
            @if (isMaster || !hasNative(languages.entries)) {
              <button type="button" [disabled]="!languageReady()" (click)="run('language-native')">Registrar idioma nativo</button>
            }
            <button type="button" [disabled]="!languageReady() || languages.spent >= languages.budget" (click)="run('language-buy', grade)">Comprar grau</button>
          </div>
          <label class="check"><input type="checkbox" [(ngModel)]="language.paranormal" [ngModelOptions]="standalone">Idioma paranormal</label>
          <label class="check"><input type="checkbox" [(ngModel)]="language.reference" [ngModelOptions]="standalone">Referência ou material de estudo disponível</label>
          <label class="check"><input type="checkbox" [(ngModel)]="language.related" [ngModelOptions]="standalone">A mesa confirmou o parentesco linguístico</label>
          <label class="check"><input type="checkbox" [(ngModel)]="language.tutor" [ngModelOptions]="standalone">A mesa concedeu +5 por instrução fluente ou nativa</label>
          <div class="form-actions">
            <button type="button" [disabled]="!languageReady()" (click)="run('language-test', difficulty)">Rolar teste de idioma</button>
            <button type="button" [disabled]="!languageReady() || !language.reference" (click)="run('language-study')">Rolar estudo no interlúdio</button>
            <button type="button" [disabled]="!languageReady() || !language.reference" (click)="run('language-study-success')">Confirmar sucesso de estudo</button>
          </div>
        }
      </details>
    }
    @if (message()) { <p role="status">{{ message() }}</p> }
    @if (error()) { <p role="alert" class="form-error">{{ error() }}</p> }
    @for (roll of rolls(); track $index) {
      <p><code>{{ roll.expression }} [{{ roll.rolls.join(', ') }}] = {{ roll.total }}</code></p>
    }
  `,
  styles: [`
    .progression-tools { padding: 12px; margin-block: 12px; border: 1px solid var(--border); }
    .progression-grid { display: grid; grid-template-columns: repeat(auto-fit,minmax(130px,1fr)); gap: 10px; margin-block: 10px; }
    label { display: grid; gap: 4px; } label.check { display: flex; align-items: center; margin-block: 6px; }
    label.check input { width: auto; margin: 0 8px 0 0; } dd { margin-inline-start: 0; }
  `]
})
export class ParanormalProgressionComponent implements OnChanges {
  @Input({ required: true }) character!: Character;
  @Input() model: ParanormalProgression | null = null;
  @Input() ready = false;
  @Input() isMaster = false;
  @Input() visibility: 'campaign' | 'private' = 'campaign';
  @Output() applied = new EventEmitter<Character>();
  @Output() working = new EventEmitter<boolean>();
  private readonly api = inject(ApiService);
  readonly attributesList = [
    { key: 'agilidade', label: 'Agilidade' }, { key: 'forca', label: 'Força' }, { key: 'intelecto', label: 'Intelecto' },
    { key: 'presenca', label: 'Presença' }, { key: 'vigor', label: 'Vigor' }
  ];
  readonly grades = ['Inexperiente', 'Novato', 'Intermediário', 'Fluente', 'Nativo'];
  readonly standalone = { standalone: true };
  readonly message = signal('');
  readonly error = signal('');
  readonly busy = signal(false);
  readonly rolls = signal<{ expression: string; rolls: number[]; total: number }[]>([]);
  initial: Record<string, number> = {};
  attribute = 'agilidade';
  milestone = 0;
  intellect = 0;
  grade = 1;
  difficulty = 15;
  language = { name: '', family: '', reference: false, related: false, tutor: false, paranormal: false };
  private initializedFor = '';
  ngOnChanges() {
    if (this.character.id === this.initializedFor) return;
    this.initializedFor = this.character.id;
    for (const item of this.attributesList) {
      const value = this.character.fields[item.key];
      this.initial[item.key] = typeof value === 'number' ? value : 1;
    }
    this.intellect = this.initial['intelecto'];
  }
  initialTotal() { return Object.values(this.initial).reduce((sum, value) => sum + Number(value || 0), 0); }
  validInitial() {
    const values = Object.values(this.initial);
    return this.initialTotal() === 9 && values.every(value => Number.isInteger(value) && value >= 0 && value <= 3) &&
      values.filter(value => value === 0).length <= 1;
  }
  canAdvance() { return ['combatente', 'especialista', 'ocultista'].some(value => value === this.character.fields['classe_regra']); }
  available() { return this.character.canEdit && this.ready && !this.busy(); }
  languageReady() { return this.available() && this.language.name.trim().length >= 2 && !this.language.paranormal; }
  hasNative(entries: { nativo: boolean }[]) { return entries.some(entry => entry.nativo); }
  select(name: string, family: string) { this.language.name = name; this.language.family = family; this.language.paranormal = false; }
  run(action: string, amount = 0, option: string | null = null) {
    if (!this.available()) return;
    this.busy.set(true); this.working.emit(true); this.message.set(''); this.error.set(''); this.rolls.set([]);
    this.api.applyCharacterRule(this.character.id, this.character.version, {
      action, amount, option, visibility: this.visibility,
      initialAttributes: action === 'attributes-assign' ? this.initial : undefined,
      language: action.startsWith('language-') ? this.language : undefined
    }).pipe(finalize(() => { this.busy.set(false); this.working.emit(false); })).subscribe({
      next: result => { this.message.set(result.message); this.rolls.set(result.rolls); this.applied.emit(result.character); },
      error: error => this.error.set(apiError(error))
    });
  }
}
