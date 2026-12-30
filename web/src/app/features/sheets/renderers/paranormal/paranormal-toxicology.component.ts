import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { ApiService, Character, apiError } from '../../../../api';
import type { SubstanceInput, ToxicologyView } from '../../../../core/models/paranormal-scene-rules';

@Component({
  selector: 'app-paranormal-toxicology',
  imports: [CommonModule, FormsModule],
  styles: [`
    details { border-top: 1px solid var(--border); padding:.45rem 0; overflow-wrap:anywhere }
    summary { cursor:pointer; font-weight:600; padding:.4rem 0 }
    .row { display:flex; gap:.45rem; flex-wrap:wrap; align-items:end; margin:.5rem 0 }
    label { display:grid; font-size:.84rem; max-width:100%; gap:.2rem }
    input, select, button { margin:0; max-width:100%; min-height:2rem; font:inherit }
    button { border:1px solid #906263; border-radius:3px; background:#35252b; padding:.3rem .55rem; color:inherit; cursor:pointer }
    button:disabled { opacity:.6; cursor:default }
    input[type=number] { width:6rem }
    label.check { display:flex; gap:.4rem; align-items:center }
    .check input { width:1.2rem }
    .critical { color:#ffad92 }
    @media(max-width:700px) {button, input, select, summary {min-height:44px}}
  `],
  template: `
    <details>
      <summary [class.critical]="model.critical">Toxicologia · {{ model.total }}/{{ model.limit }} · {{ model.status }}</summary>
      <small>Estudos do Outro Lado · Toxicologia. Eliminação de {{model.clearance}} por hora. A mesa confirma condições e efeitos.</small>
      @if (model.critical) {
        <p>Fortitude DT 25 ao fim do turno ou uma vez por cena fora de combate. Em caso de falha, confira a inconsciência.</p>
        <button type="button" *ngIf="character.canEdit" [disabled]="disabled()" (click)="run('tox-check',0,'critical')">Rolar Fortitude · DT 25</button>
      }
      @if (character.canEdit) {
        <div class="row">
          <label>Total corrigido<input type="number" min="0" max="9999" [(ngModel)]="total" [ngModelOptions]="opts"></label>
          <button type="button" [disabled]="disabled() || total == null" (click)="run('tox-set',total)">Registrar total</button>
          <label>Horas<input type="number" min="1" max="9999" [(ngModel)]="hours" [ngModelOptions]="opts"></label>
          <button type="button" [disabled]="disabled() || !hours" (click)="run('tox-hour',hours)">Confirmar eliminação</button>
          <button type="button" [disabled]="disabled() || !model.total" (click)="run('tox-sleep')">Dormir · zerar se tudo for convencional</button>
          <button type="button" *ngIf="model.processorAllowed" [disabled]="disabled()" (click)="run('tox-processor')">{{ model.processor ? 'Desativar' : 'Ativar' }} processador de toxinas</button>
        </div>
        <details>
          <summary>Cadastrar substância</summary>
          <div class="row">
            <label>Nome da substância<input [(ngModel)]="form.name" [ngModelOptions]="opts" maxlength="80"></label>
            <label>Toxicidade por dose<input type="number" min="0" max="9998" [(ngModel)]="form.toxicity" [ngModelOptions]="opts"></label>
            <label class="check"><input type="checkbox" [(ngModel)]="form.tolerance" [ngModelOptions]="opts">Sujeita à tolerância</label>
            <label>Dependência<select [(ngModel)]="form.dependency" [ngModelOptions]="opts">
              <option [ngValue]="null">Nenhuma</option>
              <option *ngFor="let type of model.dependencies" [value]="type.value">{{ type.label }}</option>
            </select></label>
            <label *ngIf="form.dependency">Potencial<select [(ngModel)]="form.potential" [ngModelOptions]="opts">
              <option [ngValue]="1">Baixo</option><option [ngValue]="2">Moderado</option>
              <option [ngValue]="3">Elevado</option><option [ngValue]="4">Extremo</option>
            </select></label>
            <button type="button" [disabled]="disabled() || !form.name.trim() || form.toxicity == null" (click)="run('tox-add')">Adicionar ao acompanhamento</button>
          </div>
        </details>
        @if (model.analyses.length) {
          <details><summary>Identificar veneno</summary>
            <div class="row">
              <label>Análise<select [(ngModel)]="analysis" [ngModelOptions]="opts">
                <option value="">Escolha a perícia</option>
                <option *ngFor="let skill of model.analyses" [value]="skill.value">{{skill.label}}</option>
              </select></label>
              <label>DT do veneno<input type="number" min="1" max="9999" [(ngModel)]="difficulty" [ngModelOptions]="opts"></label>
              <button type="button" [disabled]="disabled() || !analysis || !difficulty" (click)="run('tox-identify',difficulty,analysis)">Rolar análise</button>
            </div>
          </details>
        }
      }
      @for (entry of model.entries; track entry.record.substance.name; let i = $index) {
        <details>
          <summary>{{entry.record.substance.name}} · +{{entry.dose}} por dose
            {{entry.record.dependent ? ' · Dependência' : ''}}</summary>
          @if (entry.record.substance.tolerance) {
            <p>Tolerância {{entry.record.grade}} · {{entry.record.scenes}}/3 cenas · {{entry.benefit}}.</p>
            <small>{{entry.record.used ? 'Uso já registrado nesta cena.' : 'Sem uso nesta cena.'}} Interlúdios sem uso · {{ entry.record.rested }}/2.</small>
          }
          @if (entry.record.dependent) {
            <p>Tratamento · {{entry.record.successes}}/{{entry.required}} sucessos.
              Após um dia sem uso, confira a abstinência ({{entry.skill === 'per_fortitude' ? 'Fortitude' : 'Vontade'}} DT {{entry.difficulty}}).
              Falha · {{entry.withdrawal}}.</p>
          }
          @if (character.canEdit) {
            <div class="row">
              <button type="button" [disabled]="disabled()" (click)="run('tox-dose',i)">Registrar dose +{{ entry.dose }}</button>
              @if (entry.record.dependent) {
                <button type="button" [disabled]="disabled()" (click)="run('tox-check',i,'withdrawal')">Rolar abstinência</button>
                <button type="button" [disabled]="disabled()" (click)="run('tox-check',i,'treatment')">Rolar tratamento</button>
                <button type="button" [disabled]="disabled()" (click)="run('tox-success',i)">Confirmar sucesso no tratamento</button>
              } @else if (entry.difficulty) {
                <button type="button" [disabled]="disabled()" (click)="run('tox-check',i,'dependence')">Rolar Vontade · DT {{entry.difficulty}}</button>
                <button type="button" [disabled]="disabled()" (click)="run('tox-dependent',i)">Confirmar dependência</button>
              }
              <button type="button" *ngIf="!entry.record.dependent && !entry.record.grade && !entry.record.scenes" [disabled]="disabled()" (click)="run('tox-remove',i)">Remover registro</button>
            </div>
          }
        </details>
      }
      @if (model.entries.length && character.canEdit) {
        <p>Use Encerrar durações de cena para separar usos em cenas distintas. O interlúdio fecha a contagem de todas as substâncias.</p>
        <button type="button" [disabled]="disabled()" (click)="run('tox-interlude')">Confirmar interlúdio</button>
      }
      <p *ngIf="message()" role="status">{{message()}}</p>
      <p *ngIf="error()" role="alert" class="form-error">{{error()}}</p>
    </details>
  `
})
export class ParanormalToxicologyComponent {
  @Input({required:true}) model!: ToxicologyView;
  @Input({required:true}) character!: Character;
  @Input() ready = false;
  @Input() visibility: 'private' | 'campaign' = 'private';
  @Output() working = new EventEmitter<boolean>();
  @Output() applied = new EventEmitter<Character>();
  private api = inject(ApiService);
  readonly opts = { standalone: true };
  readonly busy = signal(false);
  readonly message = signal('');
  readonly error = signal('');
  analysis = '';
  difficulty: number | null = null;
  hours = 1;
  total: number | null = null;
  form: SubstanceInput = { name:'', toxicity:0, tolerance:false, dependency:null, potential:1 };
  disabled() { return this.busy() || !this.ready; }
  run(action: string, amount: number | null = 0, option: string | null = null) {
    if (this.disabled() || amount === null) return;
    this.busy.set(true); this.working.emit(true); this.error.set(''); this.message.set('');
    this.api.applyCharacterRule(this.character.id,this.character.version,{
      action,amount,option,visibility:this.visibility,
      substance: action === 'tox-add' ? { ...this.form, potential: this.form.dependency ? this.form.potential : 0 } : undefined
    }).pipe(finalize(()=>{ this.busy.set(false); this.working.emit(false); })).subscribe({
      next: result => {
        if (action === 'tox-add') this.form.name = '';
        if (action === 'tox-set') this.total = null;
        this.message.set(result.message);
        if (result.character.version !== this.character.version) this.applied.emit(result.character);
      },
      error: error => this.error.set(apiError(error))
    });
  }
}
