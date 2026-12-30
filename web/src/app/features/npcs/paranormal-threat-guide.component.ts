import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription, finalize } from 'rxjs';
import { ApiService, NpcInput, apiError } from '../../api';
import { HordeRecommendation, ThreatAccuracy, ThreatControlBudget, ThreatEncounterBudget, ThreatGuideRecommendation } from '../../core/models/paranormal-campaign-rules';

@Component({
  selector: 'app-paranormal-threat-guide',
  imports: [CommonModule, FormsModule],
  template: `
    <details class="editor-panel" (input)="$event.stopPropagation()" (change)="$event.stopPropagation()">
      <summary>Assistente do Guia de Criação de Ameaças</summary>
      <p>Versão experimental 0.2, pp. 2–11. As recomendações podem ser ajustadas na ficha.</p>
      <div class="guide-fields">
        <label>VD de referência<input type="number" [(ngModel)]="vd" [ngModelOptions]="standalone" min="0" max="1000"></label>
        <label>Função primária<select [(ngModel)]="role" [ngModelOptions]="standalone"><option *ngFor="let item of roles" [value]="item[0]">{{item[1]}}</option></select></label>
        <label>Referência de tipo<select [(ngModel)]="kind" [ngModelOptions]="standalone"><option value="paranormal">Paranormal</option><option value="human">Humano</option><option value="animal">Animal</option><option value="machine">Máquina</option></select></label>
      </div>
      <button type="button" [disabled]="busy() || !validVd()" (click)="consult()">Consultar Guia</button>
      <p class="form-error" *ngIf="error()" role="alert">{{error()}}</p>
      <ng-container *ngIf="recommendation() as result">
        <h3>VD {{result.reference.vd}} · {{result.classification}}</h3>
        <p>{{result.encounterMechanic}}</p>
        <dl class="guide-fields">
          <div><dt>PV</dt><dd>{{result.reference.health}}</dd></div>
          <div><dt>Defesa</dt><dd>{{result.reference.defense}}</dd></div>
          <div><dt>Teste de ataque</dt><dd>{{result.reference.attackDice}}d20 + {{result.reference.attackBonus}}</dd></div>
          <div><dt>DT de efeitos</dt><dd>{{result.reference.difficulty}}</dd></div>
          <div><dt>Dano bruto por rodada</dt><dd>{{result.reference.damagePerRound}}</dd></div>
          <div><dt>Soma e máximo dos atributos</dt><dd>{{range(result.attributes.total)}} · máximo {{result.attributes.maximum}}</dd></div>
          <div><dt>Resistência fraca, média e forte</dt><dd>+{{result.attributes.weakSave}} / +{{result.attributes.averageSave}} / +{{result.attributes.strongSave}}</dd></div>
          <div *ngIf="result.realityReductionSource"><dt>Fonte de RD</dt><dd>{{result.realityReductionSource}}</dd></div>
          <div *ngIf="!result.realityReductionSource"><dt>RD mundana e elemental</dt><dd>{{range(result.protections.mundaneReduction)}} / {{range(result.protections.elementalReduction)}}</dd></div>
          <div><dt>Regeneração opcional</dt><dd>{{range(result.protections.regeneration)}}</dd></div>
          <div><dt>Deslocamento lento, normal e rápido</dt><dd>{{result.protections.slowSpeed}} / {{result.protections.normalSpeed}} / {{result.protections.fastSpeed}} m</dd></div>
          <div *ngIf="result.presence as presence"><dt>Presença Perturbadora</dt><dd>{{presence.damage}} · DT {{presence.difficulty}} · {{presence.immuneNex === null ? 'sem imunidade por NEX' : 'imunidade a partir de ' + presence.immuneNex + '% NEX'}}</dd></div>
          <div><dt>Repertório sugerido</dt><dd>{{range(result.repertoire.passives)}} passivas, {{range(result.repertoire.actions)}} ações, {{range(result.repertoire.reactions)}} reações, {{range(result.repertoire.phases)}} fases</dd></div>
          <div><dt>Chefe solitário</dt><dd>{{range(result.soloBoss.turns)}} turnos, {{result.soloBoss.threatPoints}} pontos e {{range(result.soloBoss.reactions)}} reações especiais</dd></div>
        </dl>
        <p *ngFor="let warning of deviations(result)" class="room-note">{{warning}}</p>
        <div class="form-actions">
          <button type="button" [disabled]="busy() || !current()" (click)="apply(result)">Aplicar VD, PV máximos e Defesa</button>
          <button *ngIf="result.presence && draft.sheet?.kind==='paranormal'" type="button" [disabled]="busy() || !current()" (click)="applyPresence(result)">Aplicar Presença</button>
        </div>
      </ng-container>
      <details class="room-note">
        <summary>PV efetivos e duração do encontro</summary>
        <div class="guide-fields">
          <label>Porte do encontro<select [(ngModel)]="durability.category" [ngModelOptions]="standalone">
            <option value="minion">Lacaio</option><option value="common">Comum</option>
            <option value="elite">Elite</option><option value="boss">Chefe</option><option value="phases">Múltiplas fases</option>
          </select></label>
          <label>PV de referência<input type="number" min="0" max="9999" [(ngModel)]="durability.health" [ngModelOptions]="standalone"></label>
          <label>Cura total esperada<input type="number" min="0" [(ngModel)]="durability.healing" [ngModelOptions]="standalone"></label>
          <label>Dano que atravessa as proteções (%)<input type="number" min="0.01" max="100" step="0.01" [(ngModel)]="durability.percent" [ngModelOptions]="standalone"></label>
          <label>Dano bruto do grupo por rodada<input type="number" min="0.01" step="0.01" [(ngModel)]="durability.damagePerRound" [ngModelOptions]="standalone"></label>
        </div>
        <small>Guia pp. 5 e 9 · Divida os PV mais a cura pela fração de dano recebido. Use o dano do grupo antes das proteções.</small>
        <button type="button" (click)="estimateDuration()" [disabled]="durationBusy()">Estimar duração</button>
        @if (durationResult(); as result) {
          @if (result.input === durationKey()) {
            <p role="status">{{result.data.effectiveHealth | number:'1.0-2'}} PV efetivos ·
              {{result.data.rounds | number:'1.0-2'}} rodadas, {{ result.data.comparison }} da referência
              ({{range(result.data.expected)}}).</p>
          }
        }
        <p *ngIf="durationError()" class="form-error" role="alert">{{ durationError() }}</p>
      </details>
      <details class="room-note">
        <summary>Orçamento de VD e probabilidade de acerto</summary>
        <div class="guide-fields">
          <label>Níveis dos personagens<input [(ngModel)]="levels" [ngModelOptions]="standalone" placeholder="14, 14, 14, 14, 14"></label>
          <label>Dificuldade<select [(ngModel)]="difficulty" [ngModelOptions]="standalone">
            <option *ngFor="let item of difficulties" [value]="item[0]">{{ item[1] }}</option>
          </select></label>
          <label>Fator de capacidade do grupo<input type="number" [(ngModel)]="capacity" [ngModelOptions]="standalone" min="0.01" step="0.01"></label>
          <label *ngIf="difficulty === 'insuperavel'">Fator insuperável<input type="number" [(ngModel)]="insuperable" [ngModelOptions]="standalone" min="2.01" step="0.01"></label>
        </div>
        <button type="button" [disabled]="!levels.trim() || budgetBusy()" (click)="consultBudget()">Calcular orçamento de VD</button>
        <p *ngIf="budget() as result" role="status">VD do grupo {{ result.groupVd }} · fator {{ result.difficultyFactor }} · VD de referência {{ result.recommendedVd | number:'1.0-3' }}.</p>
        <p *ngIf="budgetError()" role="alert" class="form-error">{{ budgetError() }}</p>
        <div class="guide-fields">
          <label>Dados de ataque<input type="number" [(ngModel)]="test.dice" [ngModelOptions]="standalone" min="1" max="40"></label>
          <label>Bônus do teste<input type="number" [(ngModel)]="test.bonus" [ngModelOptions]="standalone"></label>
          <label>Defesa de referência<input type="number" [(ngModel)]="test.defense" [ngModelOptions]="standalone" min="0"></label>
        </div>
        <button type="button" [disabled]="accuracyBusy()" (click)="consultAccuracy()">Estimar acerto</button>
        <p *ngIf="accuracy() as result" role="status">Chance estimada {{ result.hitProbability | percent:'1.0-1' }} · iniciativa narrativa {{ result.narrativeInitiative }}.</p>
        <p *ngIf="accuracyError()" role="alert" class="form-error">{{ accuracyError() }}</p>
      </details>
      <details class="room-note">
        <summary>Custo de controle no dano por rodada</summary>
        <div class="guide-fields">
          <label>Orçamento de dano por rodada<input type="number" [(ngModel)]="control.damagePerRound" [ngModelOptions]="standalone" min="0" max="10000"></label>
          <label>Gravidade da condição<select [(ngModel)]="control.severity" [ngModelOptions]="standalone">
            <option value="leve">Leve (abalado, vulnerável)</option><option value="moderada">Moderada (lento, caído, ofuscado)</option>
            <option value="grave">Grave (agarrado, cego, imóvel)</option><option value="severa">Severa (atordoado, paralisado)</option>
            <option value="extrema">Extrema (dominação, inconsciência)</option>
          </select></label>
        </div>
        <div class="form-actions">
          <label><input type="checkbox" [(ngModel)]="control.area" [ngModelOptions]="standalone"> Em área</label>
          <label><input type="checkbox" [(ngModel)]="control.lasting" [ngModelOptions]="standalone"> Duradouro</label>
          <label><input type="checkbox" [(ngModel)]="control.noSave" [ngModelOptions]="standalone"> Sem resistência</label>
        </div>
        <button type="button" [disabled]="controlBusy() || !validControl()" (click)="consultControl()">Calcular custo de controle</button>
        <div *ngIf="controlResult() as cost" role="status">
          <p>{{ range(cost.percent) }}% do orçamento. Reserve {{ cost.minimumCost | number:'1.0-2' }} a {{ cost.maximumCost | number:'1.0-2' }} pontos de dano por rodada.</p>
          <p>Saldo para outras ações: {{ cost.remainingAtMaximum | number:'1.0-2' }} a {{ cost.remainingAtMinimum | number:'1.0-2' }}.</p>
          <p *ngIf="cost.needsAdjustment">O Guia recomenda aumentar a reserva. A mesa define o ajuste para este efeito.</p>
        </div>
        <p *ngIf="controlError()" class="form-error" role="alert">{{ controlError() }}</p>
      </details>
      <details class="room-note">
        <summary>Horda e Presença coletiva</summary>
        <div class="guide-fields">
          <label>PV por integrante<input type="number" [(ngModel)]="horde.individualHealth" [ngModelOptions]="standalone" min="1" max="9999"></label>
          <label>VD por integrante<input type="number" [(ngModel)]="horde.individualVd" [ngModelOptions]="standalone" min="1" max="1000"></label>
          <label>Integrantes no início<input type="number" [(ngModel)]="horde.count" [ngModelOptions]="standalone" min="1" max="9999"></label>
          <label>PV coletivos restantes<input type="number" [(ngModel)]="horde.remainingHealth" [ngModelOptions]="standalone" min="0"></label>
          <label>Criaturas adicionais na Presença<input type="number" [(ngModel)]="horde.additionalPresence" [ngModelOptions]="standalone" min="0"></label>
        </div>
        <button type="button" [disabled]="hordeBusy()" (click)="consultHorde()">Calcular horda</button>
        <p *ngIf="hordeResult() as group" role="status">VD {{group.vd}} · {{group.health}} PV máximos · {{group.active}} integrantes ativos · dano ×{{group.damageMultiplier}} · {{group.presenceDice}}d6 mentais adicionais.</p>
        <p *ngIf="hordeError()" role="alert" class="form-error">{{hordeError()}}</p>
      </details>
    </details>`,
  styles: [`.guide-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:8px 16px}summary{cursor:pointer;font-weight:650}dt{font-size:.85em}dd{margin:0 0 6px;font-weight:600}`]
})
export class ParanormalThreatGuideComponent implements OnChanges, OnDestroy {
  @Input({required:true}) campaignId!: string;
  @Input({required:true}) draft!: NpcInput;
  @Output() applied = new EventEmitter<void>();
  private api = inject(ApiService);
  private query?: Subscription;
  private hordeQuery?: Subscription;
  private budgetQuery?: Subscription;
  private accuracyQuery?: Subscription;
  private controlQuery?: Subscription;
  private consulted = '';
  readonly standalone = {standalone:true};
  readonly roles = [
    ['none','Sem ajuste'],['brutamontes','Brutamontes'],['assassino','Assassino'],['guardiao','Guardião'],
    ['controlador','Controlador'],['predador','Predador'],['artilheiro','Artilheiro'],['suporte','Suporte'],
    ['invocador','Invocador'],['sabotador','Sabotador'],['atormentador','Atormentador'],
    ['infiltrador','Infiltrador'],['adaptativo','Adaptativo']
  ];
  vd: number | null = 0;
  role = 'none';
  kind = 'paranormal';
  recommendation = signal<ThreatGuideRecommendation | null>(null);
  error = signal('');
  busy = signal(false);
  horde = { individualHealth: 1, individualVd: 1, count: 1, remainingHealth: 1, additionalPresence: 0 };
  hordeResult = signal<HordeRecommendation | null>(null);
  hordeError = signal('');
  hordeBusy = signal(false);
  readonly difficulties = [['trivial','Trivial'], ['facil','Fácil'], ['moderada','Moderada'],
    ['equilibrada','Equilibrada'], ['desafiadora','Desafiadora'], ['dificil','Difícil'], ['extrema','Extrema'],
    ['letal','Letal'], ['insuperavel','Insuperável']];
  levels = '';
  difficulty = 'equilibrada';
  capacity = 1;
  insuperable: number | null = null;
  readonly budget = signal<ThreatEncounterBudget | null>(null);
  readonly budgetError = signal('');
  readonly budgetBusy = signal(false);
  test = { dice: 1, bonus: 0, defense: 10 };
  readonly accuracy = signal<ThreatAccuracy | null>(null);
  readonly accuracyError = signal('');
  readonly accuracyBusy = signal(false);
  control: { damagePerRound: number | null; severity: string; area: boolean; lasting: boolean; noSave: boolean } =
    { damagePerRound: 0, severity: 'leve', area: false, lasting: false, noSave: false };
  readonly controlResult = signal<ThreatControlBudget | null>(null);
  readonly controlError = signal('');
  readonly controlBusy = signal(false);
  private durationQuery?: Subscription;
  durability = { health: 0, healing: 0, percent: 100, damagePerRound: 0, category: 'common' };
  readonly durationBusy = signal(false);
  readonly durationError = signal('');
  readonly durationResult = signal<{ input: string; data: import('../../core/models/paranormal-campaign-rules').ThreatDurability } | null>(null);
  durationKey() { return JSON.stringify(this.durability); }
  estimateDuration() {
    if (this.durationBusy()) return;
    const input = this.durationKey();
    this.durationBusy.set(true); this.durationResult.set(null); this.durationError.set('');
    this.durationQuery = this.api.threatDurability(this.campaignId, { ...this.durability })
      .pipe(finalize(() => this.durationBusy.set(false))).subscribe({
        next: data => this.durationResult.set({ input, data }),
        error: error => this.durationError.set(apiError(error))
      });
  }
  ngOnChanges() {
    this.durationQuery?.unsubscribe();
    this.durability = { health: this.draft.maxHealth, healing: 0, percent: 100, damagePerRound: 0, category: 'common' };
    this.durationResult.set(null); this.durationError.set('');
    this.query?.unsubscribe();
    this.vd = this.draft.sheet?.challenge ?? 0;
    this.kind = this.draft.sheet?.kind ?? 'paranormal';
    this.recommendation.set(null);
    this.hordeQuery?.unsubscribe();
    this.hordeResult.set(null);
    this.controlQuery?.unsubscribe();
    this.controlResult.set(null);
  }
  ngOnDestroy() { this.query?.unsubscribe(); this.hordeQuery?.unsubscribe(); this.budgetQuery?.unsubscribe(); this.accuracyQuery?.unsubscribe(); this.controlQuery?.unsubscribe(); this.durationQuery?.unsubscribe(); }
  validVd() { return this.vd !== null && Number.isInteger(this.vd) && this.vd >= 0 && this.vd <= 1000; }
  private key() { return [this.vd, this.role, this.kind].join('/'); }
  current() { return this.key() === this.consulted; }
  consult() {
    if (this.vd === null || !this.validVd() || this.busy()) return;
    this.consulted = this.key();
    this.busy.set(true); this.error.set(''); this.recommendation.set(null);
    this.query = this.api.threatGuide(this.campaignId, this.vd, this.role, this.kind)
      .pipe(finalize(() => this.busy.set(false))).subscribe({
        next: result => { this.recommendation.set(result); this.control.damagePerRound = result.reference.damagePerRound; this.controlResult.set(null); },
        error: error => this.error.set(apiError(error))
      });
  }
  consultHorde() {
    if (this.hordeBusy()) return;
    this.hordeBusy.set(true); this.hordeResult.set(null); this.hordeError.set('');
    this.hordeQuery = this.api.threatHorde(this.campaignId, this.horde).pipe(finalize(() => this.hordeBusy.set(false))).subscribe({
      next: result => this.hordeResult.set(result), error: error => this.hordeError.set(apiError(error))
    });
  }
  consultBudget() {
    if (this.budgetBusy()) return;
    this.budget.set(null); this.budgetError.set('');
    const raw = this.levels.trim().split(/[\s,;]+/);
    if (raw.some(level => !/^\d+$/.test(level))) {
      this.budgetError.set('Separe os níveis com vírgulas ou espaços.');
      return;
    }
    this.budgetBusy.set(true);
    this.budgetQuery = this.api.threatEncounterBudget(this.campaignId, {
      levels: raw.map(Number), difficulty: this.difficulty, capacityFactor: this.capacity, insuperableFactor: this.insuperable
    }).pipe(finalize(() => this.budgetBusy.set(false))).subscribe({
      next: result => this.budget.set(result), error: error => this.budgetError.set(apiError(error))
    });
  }
  consultAccuracy() {
    if (this.accuracyBusy()) return;
    this.accuracyBusy.set(true); this.accuracy.set(null); this.accuracyError.set('');
    this.accuracyQuery = this.api.threatAccuracy(this.campaignId, this.test).pipe(finalize(() => this.accuracyBusy.set(false))).subscribe({
      next: result => this.accuracy.set(result), error: error => this.accuracyError.set(apiError(error))
    });
  }
  validControl() {
    const value = this.control.damagePerRound;
    return value !== null && Number.isInteger(value) && value >= 0 && value <= 10000;
  }
  consultControl() {
    const damagePerRound = this.control.damagePerRound;
    if (damagePerRound === null || !this.validControl() || this.controlBusy()) return;
    this.controlBusy.set(true); this.controlError.set(''); this.controlResult.set(null);
    this.controlQuery = this.api.threatControl(this.campaignId, { ...this.control, damagePerRound }).pipe(finalize(() => this.controlBusy.set(false))).subscribe({
      next: result => this.controlResult.set(result), error: error => this.controlError.set(apiError(error))
    });
  }
  range(value: { minimum: number; maximum: number }) {
    return value.minimum === value.maximum ? String(value.minimum) : value.minimum + '–' + value.maximum;
  }
  deviations(result: ThreatGuideRecommendation) {
    if (!this.draft.sheet) return [];
    const { attributes, abilities } = this.draft.sheet;
    const values = Object.values(attributes);
    const sum = values.reduce((total, value) => total + value, 0);
    const warnings: string[] = [];
    if (!this.current()) return ['Consulte o Guia novamente após alterar a referência.'];
    const sheet = this.draft.sheet;
    if (sheet.kind !== this.kind) warnings.push('A categoria da ficha difere da referência escolhida.');
    if (sheet.challenge !== result.reference.vd)
      warnings.push('VD · ' + sheet.challenge + ' na ficha, referência ' + result.reference.vd + '.');
    if (sheet.kind === 'paranormal' && result.presence) {
      const expected = result.presence;
      const actual = sheet.presence;
      if (!actual.enabled) warnings.push('Presença Perturbadora desativada na ficha.');
      else {
        if (actual.difficulty !== expected.difficulty) warnings.push('DT da Presença · ' + actual.difficulty + ' na ficha, referência ' + expected.difficulty + '.');
        if (actual.damage !== expected.damage) warnings.push('Dano da Presença · ' + actual.damage + ' na ficha, referência ' + expected.damage + '.');
        if (actual.immuneNex !== expected.immuneNex) warnings.push('Imunidade à Presença · confira o NEX de referência (' + (expected.immuneNex == null ? 'sem imunidade' : expected.immuneNex + '%') + ').');
      }
    }
    for (const attack of sheet.attacks) {
      if (attributes[attack.attribute] !== result.reference.attackDice || attack.bonus !== result.reference.attackBonus)
        warnings.push((attack.name || 'Ataque') + ' · confira o atributo e o bônus de ataque com a referência de ' +
          result.reference.attackDice + 'd20 +' + result.reference.attackBonus + '.');
    }
    if (this.draft.maxHealth !== result.reference.health)
      warnings.push('PV máximos · ' + this.draft.maxHealth + ' na ficha, referência ' + result.reference.health + '.');
    if (sheet.defense !== result.reference.defense)
      warnings.push('Defesa · ' + sheet.defense + ' na ficha, referência ' + result.reference.defense + '.');
    if (sheet.speed < result.protections.slowSpeed || sheet.speed > result.protections.fastSpeed)
      warnings.push('Deslocamento fora da faixa sugerida para o VD.');
    for (const ability of abilities) {
      const missing = [['alcance', ability.range], ['alvo ou área', ability.target], ['resistência', ability.resistance],
        ['efeito', ability.description], ['duração', ability.duration], ['frequência', ability.frequency],
        ['contramedida', ability.countermeasure]].filter(([,value]) => !value?.trim());
      if (missing.length) warnings.push((ability.name || 'Habilidade') + ' · conferir ' + missing.map(([label]) => label).join(', ') + '.');
    }
    if (sum < result.attributes.total.minimum || sum > result.attributes.total.maximum || values.some(value => value > result.attributes.maximum))
      warnings.push('Os atributos da ficha estão fora da faixa de referência.');
    const counts = [
      { label: 'Passivas', count: abilities.filter(item => item.action === 'passive').length, range: result.repertoire.passives },
      { label: 'Ações cadastradas', count: abilities.filter(item => !['passive','reaction'].includes(item.action)).length + sheet.attacks.filter(item => item.action !== 'reaction').length, range: result.repertoire.actions },
      { label: 'Reações cadastradas', count: abilities.filter(item => item.action === 'reaction').length + this.draft.sheet.attacks.filter(item => item.action === 'reaction').length, range: result.repertoire.reactions }
    ];
    for (const item of counts) if (item.count < item.range.minimum || item.count > item.range.maximum)
      warnings.push(item.label + ' fora da faixa sugerida: ' + item.count + ' na ficha, referência ' + this.range(item.range) + '.');
    return warnings;
  }
  apply(result: ThreatGuideRecommendation) {
    if (!this.draft.sheet || !this.current()) return;
    this.draft.sheet.challenge = result.reference.vd;
    this.draft.sheet.defense = result.reference.defense;
    const missing = this.draft.maxHealth - this.draft.health;
    this.draft.maxHealth = result.reference.health;
    this.draft.health = Math.max(0, result.reference.health - missing);
    this.applied.emit();
  }
  applyPresence(result: ThreatGuideRecommendation) {
    if (!this.current() || this.draft.sheet?.kind !== 'paranormal' || !result.presence) return;
    this.draft.sheet.presence = { ...result.presence, enabled: true };
    this.applied.emit();
  }
}
