import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { ApiService, Character, apiError } from '../../../../api';
import type { ParanormalProgression } from '../../rules/d20-rule-roll-context';
import { D20RuleRollContext } from '../../rules/d20-rule-roll-context';

type Choice = { value: string; label: string };
type Limits = { pv: number; pe: number; san: number };
export interface Consciousness {
  otherName: string | null; otherClass: string | null; intellect: number; presence: number; track: string | null;
  cost: number; activeBase: Limits | null; otherBase: Limits | null; shared: Limits | null;
  skills: string[] | null;
  plans: { classId: string; intellect: number; presence: number; groups: Choice[][]; choices: number; shared: Limits | null }[];
}

@Component({
  selector: 'app-paranormal-consciousness',
  standalone: true,
  imports: [CommonModule, FormsModule],
  styles: [`
    :host { display:block; min-width:0; margin:.4rem 0; border-block:1px solid #5f4247; font-size:.86rem }
    details { padding:.3rem 0; overflow-wrap:anywhere }
    summary { cursor:pointer; padding:.35rem; color:#ffdcaa; font-weight:650 }
    p, label, small { display:block; margin:.4rem 0; line-height:1.35 }
    button, input, select { width:100%; max-width:100%; min-height:2rem; margin:.15rem 0; font:inherit }
    button { background:#39252a; border:1px solid #93656b; color:#fff3e4; padding:.3rem; border-radius:3px; cursor:pointer }
    button:disabled { opacity:.6; cursor:default }
    .choices { max-height:13rem; overflow:auto; padding-inline:.2rem }
    .choices label { display:flex; align-items:center; gap:.4rem; margin:0; min-height:2rem }
    .choices input { width:1rem; min-height:auto }
    @media(max-width:700px){button,select,input,summary,.choices label{min-height:44px}}
  `],
  template: `
    <details>
      <summary>Duas consciências · {{ model.otherName || 'Criar vínculo' }}</summary>
      @if (model.otherName) {
        <p><b>{{ character.name }}</b> no controle. {{ model.otherName }} · {{ model.otherClass }}
          {{ model.track }} · INT {{ model.intellect }} · PRE {{ model.presence }}</p>
        <small>{{ model.skills?.join(' · ') }}</small>
        @if (model.shared; as limits) {
          <p>Menores máximos básicos · PV {{ limits.pv }} · PE {{ limits.pe }} · SAN {{ limits.san }}</p>
        }
        @if (character.canEdit) {
          <small>Encerre os efeitos sustentados ao trocar. Mantenha a iniciativa e os usos equivalentes.</small>
          @if (!training.originUsed) {
            <label>Tempo da troca
              <select [(ngModel)]="timing" [ngModelOptions]="standalone">
                <option value="combat">Ação padrão</option><option value="outside">1 minuto fora de combate</option>
              </select>
            </label>
            <button type="button" [disabled]="!ready || busy() || effort() < model.cost"
              (click)="submit('consciousness-switch')">Trocar para {{ model.otherName }} e gastar {{ model.cost }} PE</button>
            <small *ngIf="effort() < model.cost">PE insuficientes para a troca.</small>
          } @else {
            <p>Troca usada nesta cena. Encerre a cena para liberar outro uso.</p>
          }
          <button *ngIf="master" type="button" [disabled]="!ready || busy()"
            (click)="submit('consciousness-mission')">Iniciar missão com {{ model.otherName }}</button>
        }
      } @else if (master && character.canEdit) {
        <label>Nome da outra consciência
          <input maxlength="120" [(ngModel)]="name" [ngModelOptions]="standalone">
        </label>
        <label>Classe e atributos mentais iniciais
          <select [ngModel]="index" (ngModelChange)="choose($event)" [ngModelOptions]="standalone">
            <option [ngValue]="-1">Escolher distribuição</option>
            @for (item of model.plans; track $index) {
              <option [ngValue]="$index">{{ item.classId }} · INT {{ item.intellect }} · PRE {{ item.presence }}</option>
            }
          </select>
        </label>
        @if (!model.plans.length) { <small>Confira as origens permitidas e as perícias disponíveis no sistema.</small> }
        @if (plan; as selected) {
          <small>Intuição e Vontade vêm da origem. Os atributos físicos, o inventário, a patente, o nível e o NEX são comuns.</small>
          @for (group of selected.groups; track $index; let i = $index) {
            <label>Perícia de classe {{ i + 1 }}
              <select [ngModel]="groups[i]" (ngModelChange)="changeGroup(i,$event)" [ngModelOptions]="standalone">
                @for (skill of group; track skill.value) { <option [value]="skill.value">{{ skill.label }}</option> }
              </select>
            </label>
          }
          <p>Perícias livres · {{ choices.size }} / {{ selected.choices }}</p>
          <div class="choices">
            @for (skill of training.skills; track skill.value) {
              @if (!fixed(skill.value)) {
                <label><input type="checkbox" [checked]="choices.has(skill.value)"
                  [disabled]="choices.size >= selected.choices && !choices.has(skill.value)"
                  (change)="toggle(skill.value)">{{ skill.label }}</label>
              }
            }
          </div>
          @if (selected.shared; as limits) {
            <small>O vínculo aplica os menores máximos básicos · PV {{ limits.pv }} · PE {{ limits.pe }} · SAN {{ limits.san }}.
              Os valores atuais serão mantidos.</small>
          }
          <button type="button" [disabled]="!ready || busy() || name.trim().length < 2 || choices.size !== selected.choices"
            (click)="submit('consciousness-create')">Confirmar vínculo e máximos</button>
        }
      } @else {
        <p>O mestre cria o vínculo pela ficha após confirmar a origem.</p>
      }
      <small>Estudos do Outro Lado · Origens · Amalgamado</small>
      <p *ngIf="error()" class="form-error" role="alert">{{ error() }}</p>
      <p *ngIf="message()" role="status">{{ message() }}</p>
    </details>
  `
})
export class ParanormalConsciousnessComponent {
  @Input({ required: true }) character!: Character;
  @Input({ required: true }) model!: Consciousness;
  @Input({ required: true }) training!: NonNullable<ParanormalProgression['training']>;
  @Input() ready = false;
  @Input() master = false;
  @Output() applied = new EventEmitter<Character>();
  @Output() working = new EventEmitter<boolean>();
  private readonly api = inject(ApiService);
  private readonly context = inject(D20RuleRollContext);
  effort() { return this.character.mana + (this.context.settings()['op_temp_mana'] ?? 0); }
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly standalone = { standalone: true };
  name = '';
  timing = 'combat';
  index = -1;
  groups: string[] = [];
  choices = new Set<string>();
  get plan() { return this.model.plans[this.index]; }
  choose(index: number) {
    this.index = index;
    this.groups = this.plan?.groups.map(group => group[0].value) ?? [];
    this.choices.clear();
  }
  fixed(key: string) {
    const origin = this.training.origin;
    return this.groups.includes(key) || key === 'per_' + origin?.first || key === 'per_' + origin?.second;
  }
  changeGroup(i: number, key: string) { this.groups[i] = key; this.choices.delete(key); }
  toggle(key: string) { if (!this.choices.delete(key)) this.choices.add(key); }
  submit(action: 'consciousness-create' | 'consciousness-switch' | 'consciousness-mission') {
    if (this.busy() || !this.ready) return;
    this.busy.set(true);
    this.working.emit(true);
    this.error.set('');
    this.message.set('');
    const create = action === 'consciousness-create';
    this.api.applyCharacterRule(this.character.id, this.character.version, {
      action, amount: create ? this.plan.intellect : 0, option: create ? this.plan.classId : this.timing,
      visibility: 'private', companionName: create ? this.name : undefined,
      training: create ? { origin: [], class: this.groups, choices: [...this.choices] } : undefined
    }).pipe(finalize(() => { this.busy.set(false); this.working.emit(false); })).subscribe({
      next: result => { this.message.set(result.message); this.applied.emit(result.character); },
      error: err => this.error.set(apiError(err))
    });
  }
}
