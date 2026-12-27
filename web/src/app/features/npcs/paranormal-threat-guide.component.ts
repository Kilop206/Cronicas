import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription, finalize } from 'rxjs';
import { ApiService, NpcInput, apiError } from '../../api';
import { HordeRecommendation, ThreatGuideRecommendation } from '../../core/models/paranormal-campaign-rules';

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
  ngOnChanges() {
    this.query?.unsubscribe();
    this.vd = this.draft.sheet?.challenge ?? 0;
    this.kind = this.draft.sheet?.kind ?? 'paranormal';
    this.recommendation.set(null);
    this.hordeQuery?.unsubscribe();
    this.hordeResult.set(null);
  }
  ngOnDestroy() { this.query?.unsubscribe(); this.hordeQuery?.unsubscribe(); }
  validVd() { return this.vd !== null && Number.isInteger(this.vd) && this.vd >= 0 && this.vd <= 1000; }
  private key() { return [this.vd, this.role, this.kind].join('/'); }
  current() { return this.key() === this.consulted; }
  consult() {
    if (this.vd === null || !this.validVd() || this.busy()) return;
    this.consulted = this.key();
    this.busy.set(true); this.error.set(''); this.recommendation.set(null);
    this.query = this.api.threatGuide(this.campaignId, this.vd, this.role, this.kind)
      .pipe(finalize(() => this.busy.set(false))).subscribe({
        next: result => this.recommendation.set(result),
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
  range(value: { minimum: number; maximum: number }) {
    return value.minimum === value.maximum ? String(value.minimum) : value.minimum + '–' + value.maximum;
  }
  deviations(result: ThreatGuideRecommendation) {
    if (!this.draft.sheet) return [];
    const { attributes, abilities } = this.draft.sheet;
    const values = Object.values(attributes);
    const sum = values.reduce((total, value) => total + value, 0);
    const warnings: string[] = [];
    if (sum < result.attributes.total.minimum || sum > result.attributes.total.maximum || values.some(value => value > result.attributes.maximum))
      warnings.push('Os atributos da ficha estão fora da faixa de referência.');
    const counts = [
      { label: 'Passivas', count: abilities.filter(item => item.action === 'passive').length, range: result.repertoire.passives },
      { label: 'Ações cadastradas', count: abilities.filter(item => !['passive','reaction'].includes(item.action)).length + this.draft.sheet.attacks.length, range: result.repertoire.actions },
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
