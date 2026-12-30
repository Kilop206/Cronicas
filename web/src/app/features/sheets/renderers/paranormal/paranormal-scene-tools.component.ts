import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription, finalize } from 'rxjs';
import { ApiService, Character, apiError } from '../../../../api';
import type { EngineeringCheck, EngineeringTier, PursuitSetup, PursuitView } from '../../../../core/models/paranormal-scene-rules';

@Component({
  selector: 'app-paranormal-scene-tools',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <details *ngIf="pursuit as view" open>
      <summary>Perseguições</summary>
      <p class="reference">Sobrevivendo ao Horror, pp. 90–91</p>
      <ng-container *ngIf="view.setup as current; else setupForm">
        <p>{{ current.role === 'hunter' ? 'Caçador' : 'Presa' }} · {{ transportLabels[current.transport] }} ·
          {{ current.difficulty ? 'DT ' + current.difficulty : 'Testes opostos' }}</p>
        <p>{{ view.successes }}/{{ view.successGoal }} sucessos · {{ view.failures }}/{{ view.failureLimit }} falhas</p>
        <p *ngIf="view.closed">A mesa confirma o desfecho.</p>
        <ng-container *ngIf="character.canEdit">
          <div class="scene-fields" *ngIf="view.enabled && !view.closed">
            <label>Ação de perseguição<select [(ngModel)]="move" (ngModelChange)="alternate = ''" [ngModelOptions]="standalone">
              <option *ngFor="let item of view.moves" [value]="item.value">{{ item.label }}</option>
            </select></label>
            <label *ngIf="move === 'alternate'">Perícia alternativa<select [(ngModel)]="alternate" [ngModelOptions]="standalone">
              <option value="">Selecione após combinar com a mesa</option>
              <option *ngFor="let item of view.alternatives" [value]="item.value">{{ item.label }}</option>
            </select></label>
            <label>Modificador do teste<input type="number" [(ngModel)]="circumstance" [ngModelOptions]="standalone" min="-999" max="999"></label>
            @if (move === 'obstacle') {
              <label>Atributo do obstáculo<select [(ngModel)]="obstacleAttribute" [ngModelOptions]="standalone">
                <option value="forca">Força</option><option value="agilidade">Agilidade</option><option value="intelecto">Intelecto</option>
                <option value="presenca">Presença</option><option value="vigor">Vigor</option>
              </select></label>
              <button type="button" [disabled]="disabled()" (click)="run('pursuit-support')">Rolar obstáculo · DT 15</button>
              <small>Uma criação por rodada, com aprovação da mesa. −1 dado em Atletismo.</small>
            }
            @if (move === 'hinder') {
              <button type="button" [disabled]="disabled()" (click)="run('pursuit-support')">Rolar Luta para atrapalhar</button>
              <small>Outra presa com o mesmo total de sucessos, se os caçadores aceitarem uma vítima. −1 dado em Atletismo.</small>
            }
            @if (current.transport === 'foot' && move !== 'sacrifice') {
              <label class="scene-check"><input type="checkbox" [(ngModel)]="round.sacrifice" [ngModelOptions]="standalone">Sacrifício de aliado (+1 dado)</label>
              <label *ngIf="current.difficulty" class="scene-check"><input type="checkbox" [(ngModel)]="round.obstacle" [ngModelOptions]="standalone">Obstáculo confirmado (−5 DT em Atletismo)</label>
              <label *ngIf="current.role === 'prey'" class="scene-check"><input type="checkbox" [(ngModel)]="round.hindered" [ngModelOptions]="standalone">Atrapalhado (−2 dados em Atletismo)</label>
            }
            <button *ngIf="move !== 'sacrifice'" type="button" [disabled]="disabled() || (move === 'alternate' && !alternate)" (click)="run('pursuit-roll')">Rolar perseguição</button>
            <p *ngIf="move === 'sacrifice'">Confirme uma falha. Os demais personagens podem marcar o dado de auxílio nesta rodada.</p>
          </div>
          <p *ngIf="view.enabled && !view.closed && move === 'shortcut'">Cortar caminho usa −2 dados e rende dois sucessos se a mesa confirmar.</p>
          <p *ngIf="view.enabled && !view.closed && move === 'hide'">Despistar usa Furtividade e conta dois sucessos ou duas falhas.</p>
          <p *ngIf="view.enabled && !view.closed && move === 'effort'">Esforço extra usa +1 dado. A mesa decide o custo da tentativa.</p>
          <div class="scene-fields">
            <ng-container *ngIf="view.enabled && !view.closed">
              <button *ngIf="move !== 'sacrifice'" type="button" [disabled]="disabled() || (move === 'alternate' && !alternate)" (click)="run('pursuit-confirm', 1)">Confirmar sucesso</button>
              <button type="button" [disabled]="disabled() || (move === 'alternate' && !alternate)" (click)="run('pursuit-confirm', 0)">Confirmar falha</button>
            </ng-container>
            <button type="button" [disabled]="busy() || !ready" (click)="run('pursuit-close')">Encerrar registro</button>
          </div>
        </ng-container>
      </ng-container>
      <ng-template #setupForm>
        <div class="scene-fields" *ngIf="character.canEdit">
          <label>Papel<select [(ngModel)]="setup.role" [ngModelOptions]="standalone">
            <option value="prey">Presa</option><option value="hunter">Caçador</option>
          </select></label>
          <label>Transporte<select [(ngModel)]="setup.transport" [ngModelOptions]="standalone">
            <option value="foot">A pé · Atletismo</option><option value="vehicle">Veículo · Pilotagem</option>
            <option value="mount">Montaria · Adestramento</option>
          </select></label>
          <label>Duração<select [(ngModel)]="setup.length" [ngModelOptions]="standalone">
            <option value="short">Curta · 2 sucessos, 2 falhas</option><option value="standard">Padrão · 3 sucessos, 3 falhas</option>
            <option value="long">Longa · 5 sucessos, 3 falhas</option><option value="extended">Estendida · 7 sucessos, 3 falhas</option>
          </select></label>
          <label>DT combinada (0 para oposição)<input type="number" [(ngModel)]="difficulty" [ngModelOptions]="standalone" min="0" max="9999"></label>
          <button type="button" [disabled]="disabled() || !validDifficulty()" (click)="run('pursuit-start')">Registrar perseguição</button>
        </div>
        <p *ngIf="character.canEdit">Referências de DT: 15 para adversários comuns, 20 para adversários mais rápidos e 25 ou mais para os muito velozes.</p>
      </ng-template>
    </details>

    <details *ngIf="engineering?.length">
      <summary>Projetos de engenharia</summary>
      <p class="reference">Estudos do Outro Lado, Engenharia, pp. 90–91</p>
      <div class="scene-fields">
        <label>Complexidade do projeto<select [(ngModel)]="project.level" (ngModelChange)="project.successes = 0; project.failures = 0" [ngModelOptions]="standalone">
          <option *ngFor="let tier of engineering" [ngValue]="tier.level">{{ tier.name }}</option>
        </select></label>
        <label>Instalação disponível<select [(ngModel)]="project.facility" [ngModelOptions]="standalone">
          <option *ngFor="let tier of engineering" [ngValue]="tier.level">{{ tier.facility }}</option>
        </select></label>
      </div>
      <ng-container *ngIf="engineeringTier() as tier">
        <p>DT {{ tier.difficulty }} · {{ tier.successes }} sucessos de fabricação · {{ tier.components }} componentes
          ({{ tier.componentSpaces }} {{ tier.componentSpaces === 1 ? 'espaço' : 'espaços' }})</p>
        <p *ngIf="project.facility < project.level - 1">Selecione uma infraestrutura adequada à complexidade.</p>
        <ng-container *ngIf="character.canEdit">
          <label *ngIf="project.facility === project.level - 1" class="scene-check">
            <input type="checkbox" [(ngModel)]="project.viable" [ngModelOptions]="standalone"> Mesa confirmou que a instalação é viável com −5
          </label>
          <div class="scene-fields">
            <label>Etapa do projeto<select [(ngModel)]="project.stage" [ngModelOptions]="standalone">
              <option value="plan">Planejamento</option><option value="build">Fabricação</option>
              <option value="validate">Validação</option><option value="repair">Correção de defeito</option>
            </select></label>
            <label>Perícia do projeto<select [(ngModel)]="project.skill" [ngModelOptions]="standalone">
              <option value="per_tecnologia">Tecnologia</option><option value="per_ciencias">Ciências</option>
              <option value="per_medicina">Medicina</option><option value="per_ocultismo">Ocultismo</option>
            </select></label>
            <label>Sucessos anotados<input type="number" [(ngModel)]="project.successes" [ngModelOptions]="standalone" min="0" [max]="tier.successes"></label>
            <label>Falhas de fabricação anotadas<input type="number" [(ngModel)]="project.failures" [ngModelOptions]="standalone" min="0" max="3"></label>
            <label>Modificador de engenharia<input type="number" [(ngModel)]="engineeringModifier" [ngModelOptions]="standalone" min="-999" max="999"></label>
          </div>
          <label class="scene-check"><input type="checkbox" [(ngModel)]="project.planConfirmed" [ngModelOptions]="standalone"> Planejamento confirmado</label>
          <label class="scene-check" *ngIf="project.skill !== 'per_tecnologia'"><input type="checkbox" [(ngModel)]="project.alternateApproved" [ngModelOptions]="standalone"> Perícia alternativa confirmada pela mesa</label>
          <label class="scene-check"><input type="checkbox" [(ngModel)]="project.defectConfirmed" [ngModelOptions]="standalone"> Defeito confirmado para correção</label>
          <div class="scene-fields">
            <button type="button" [disabled]="disabled(engineeringModifier) || !validProject(tier)" (click)="run('engineering-roll')">Rolar etapa do projeto</button>
            <button *ngIf="project.failures === 3" type="button" [disabled]="busy() || !ready || !project.planConfirmed" (click)="run('engineering-defect')">Rolar defeito de fabricação</button>
          </div>
        </ng-container>
      </ng-container>
    </details>
    <p *ngIf="error()" role="alert">{{ error() }}</p>
    <div *ngIf="message()" role="status">
      <p>{{ message() }}</p>
      <p *ngFor="let roll of rolls()">{{ roll.expression }} · dados {{ roll.rolls.join(', ') }} · total {{ roll.total }}</p>
    </div>
  `,
  styles: [`
    details { margin-block: .8rem; padding: .65rem; border: 1px solid var(--border); }
    summary { font-weight: 700; cursor: pointer; }
    .reference { font-size: .85em; }
    .scene-fields { display: flex; flex-wrap: wrap; align-items: end; gap: .65rem; margin-block: .6rem; }
    .scene-fields label { display: grid; gap: .2rem; max-width: 100%; }
    .scene-fields select { max-width: 100%; }
    .scene-check { display: flex; gap: .35rem; align-items: center; margin-block: .3rem; }
    .scene-check input { width: auto; }
  `]
})
export class ParanormalSceneToolsComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) character!: Character;
  @Input() pursuit: PursuitView | null = null;
  @Input() engineering: EngineeringTier[] | null = null;
  @Input() ready = false;
  @Input() visibility: 'private' | 'campaign' = 'private';
  @Output() applied = new EventEmitter<Character>();
  @Output() working = new EventEmitter<boolean>();
  private readonly api = inject(ApiService);
  private request?: Subscription;
  readonly standalone = { standalone: true };
  readonly transportLabels = { foot: 'A pé', vehicle: 'Veículo', mount: 'Montaria' };
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly rolls = signal<{ expression: string; rolls: number[]; total: number }[]>([]);
  setup: PursuitSetup = { role: 'prey', transport: 'foot', length: 'standard', difficulty: 15 };
  project: EngineeringCheck = { level: 1, facility: 1, stage: 'plan', skill: 'per_tecnologia', successes: 0, failures: 0,
    planConfirmed: false, viable: false, alternateApproved: false, defectConfirmed: false };
  move = 'regular';
  obstacleAttribute = 'forca';
  round = { obstacle: false, sacrifice: false, hindered: false };
  alternate = '';
  difficulty: number | null = 15;
  circumstance: number | null = null;
  engineeringModifier: number | null = null;

  ngOnChanges() {
    if (!this.pursuit) return;
    if (!this.pursuit.moves.some(choice => choice.value === this.move)) this.move = 'regular';
    if (!this.pursuit.alternatives.some(choice => choice.value === this.alternate)) this.alternate = '';
  }
  ngOnDestroy() { this.request?.unsubscribe(); }
  engineeringTier() { return this.engineering?.find(tier => tier.level === this.project.level); }
  validDifficulty() { return this.difficulty !== null && Number.isInteger(this.difficulty) && this.difficulty >= 0 && this.difficulty <= 9999; }
  validProject(tier: EngineeringTier) {
    return Number.isInteger(this.project.successes) && this.project.successes >= 0 && this.project.successes <= tier.successes &&
      Number.isInteger(this.project.failures) && this.project.failures >= 0 && this.project.failures <= 3 &&
      (this.project.facility >= tier.level || this.project.facility === tier.level - 1 && this.project.viable);
  }
  disabled(modifier = this.circumstance) { return !this.ready || this.busy() || !Number.isInteger(modifier ?? 0) || Math.abs(modifier ?? 0) > 999; }
  run(action: string, amount = 0) {
    const engineering = action.startsWith('engineering-');
    const modifier = action === 'engineering-roll' ? this.engineeringModifier : ['pursuit-roll','pursuit-support'].includes(action) ? this.circumstance : 0;
    if (this.disabled(modifier)) return;
    this.busy.set(true); this.working.emit(true); this.error.set(''); this.message.set(''); this.rolls.set([]);
    this.request = this.api.applyCharacterRule(this.character.id, this.character.version, {
      action, amount, visibility: this.visibility, option: engineering ? this.project.stage : this.move,
      expression: engineering ? undefined : action === 'pursuit-support' ? this.obstacleAttribute : this.alternate,
      pursuitContext: action === 'pursuit-roll' && this.pursuit?.setup?.transport === 'foot' ? this.round : undefined,
      circumstance: modifier ?? 0, pursuit: action === 'pursuit-start' ? { ...this.setup, difficulty: this.difficulty ?? 0 } : undefined,
      engineering: engineering ? this.project : undefined
    }).pipe(finalize(() => { this.busy.set(false); this.working.emit(false); })).subscribe({
      next: result => {
        if (action === 'pursuit-confirm' || action === 'pursuit-close') this.round = { obstacle:false, sacrifice:false, hindered:false };
        this.message.set(result.message); this.rolls.set(result.rolls); this.applied.emit(result.character);
      },
      error: error => this.error.set(apiError(error))
    });
  }
}
