import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { THREAT_DAMAGE_TYPES, ThreatAdaptation, ThreatCommand, ThreatDevelopmentView } from './paranormal-threat';

@Component({
  selector: 'app-paranormal-threat-development',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <section class="mechanic" *ngIf="guideEnabled || view.confirmedPhase" aria-label="Fases da ameaça">
      <h4>Fases</h4>
      <p aria-live="polite">Fase sugerida pelos PV {{ view.suggestedPhase }} · {{ phases[view.suggestedPhase - 1].band }}</p>
      <p *ngIf="view.confirmedPhase">Fase confirmada {{ view.confirmedPhase }}<span *ngIf="view.phaseNote"> · {{ view.phaseNote }}</span></p>
      <div *ngIf="guideEnabled" class="controls">
        <label>Fase a confirmar<select [(ngModel)]="phase" [ngModelOptions]="standalone">
          <option *ngFor="let phase of phases" [ngValue]="phase.number">{{ phase.number }} · {{ phase.band }}</option>
        </select></label>
        <label>Estratégia, ambiente ou fraqueza<textarea [(ngModel)]="note" [ngModelOptions]="standalone" maxlength="1000" rows="2"></textarea></label>
        <button type="button" [disabled]="busy" (click)="savePhase()">Confirmar fase</button>
      </div>
    </section>
    <section class="mechanic" *ngIf="capacity && (adaptationsEnabled || view.adaptations.length)" aria-label="Adaptações da ameaça">
      <h4>Adaptações</h4>
      <p aria-live="polite">{{ view.adaptations.length }}/{{ capacity }} adaptações simultâneas</p>
      <ul *ngIf="view.adaptations.length">
        <li *ngFor="let item of view.adaptations">
          {{ label(item) }}
          <button type="button" [disabled]="busy" [attr.aria-label]="'Remover ' + label(item)" (click)="remove(item)">Remover</button>
        </li>
      </ul>
      <div *ngIf="adaptationsEnabled" class="controls">
        <label>Adaptação<select [(ngModel)]="kind" [ngModelOptions]="standalone">
          <option value="resistance">Resistência adquirida</option><option value="mobility">Mobilidade adaptativa</option>
        </select></label>
        <label *ngIf="kind === 'resistance'">Dano da exposição<select [(ngModel)]="damageType" [ngModelOptions]="standalone">
          <option *ngFor="let type of damageTypes" [value]="type.value">{{ type.label }}</option>
        </select></label>
        <label class="check"><input type="checkbox" [(ngModel)]="survived" [ngModelOptions]="standalone"> A criatura sobreviveu à exposição</label>
        <label class="check"><input type="checkbox" [(ngModel)]="betweenScenes" [ngModelOptions]="standalone"> Alteração confirmada entre cenas</label>
        <button type="button" [disabled]="busy || !survived || !betweenScenes || view.adaptations.length >= capacity" (click)="add()">
          Confirmar adaptação
        </button>
      </div>
      <p *ngIf="guideEnabled && view.adaptations.length > 2">O Guia sugere até duas adaptações perceptíveis por cena.</p>
    </section>
  `,
  styles: [`
    .mechanic { margin-block: .85rem; }
    .controls { display: flex; align-items: end; flex-wrap: wrap; gap: .6rem; }
    .controls label { display: grid; gap: .2rem; max-width: 100%; }
    .controls label.check { display: flex; align-items: center; }
    .check input { width: auto; }
    li { margin-block: .25rem; }
  `]
})
export class ParanormalThreatDevelopmentComponent implements OnChanges {
  @Input({ required: true }) instanceId!: string;
  @Input({ required: true }) view!: ThreatDevelopmentView;
  @Input() capacity = 0;
  @Input() guideEnabled = false;
  @Input() adaptationsEnabled = false;
  @Input() busy = false;
  @Output() command = new EventEmitter<ThreatCommand>();

  readonly standalone = { standalone: true };
  readonly damageTypes = THREAT_DAMAGE_TYPES;
  readonly phases = [
    { number: 1, band: 'acima de 75% dos PV' },
    { number: 2, band: 'até 75% dos PV' },
    { number: 3, band: 'até 50% dos PV' },
    { number: 4, band: 'até 25% dos PV' }
  ];
  phase = 1;
  note = '';
  kind: ThreatAdaptation['kind'] = 'resistance';
  damageType = 'corte';
  survived = false;
  betweenScenes = false;

  ngOnChanges(changes: SimpleChanges) {
    const previous = changes['view']?.previousValue as ThreatDevelopmentView | undefined;
    if (changes['instanceId'] || !previous || previous.confirmedPhase !== this.view.confirmedPhase || previous.phaseNote !== this.view.phaseNote) {
      this.phase = this.view.confirmedPhase ?? this.view.suggestedPhase;
      this.note = this.view.phaseNote;
    }
    if (changes['instanceId']) {
      this.survived = false;
      this.betweenScenes = false;
    }
  }

  savePhase() { this.command.emit({ action: 'phase-set', amount: this.phase, phaseNote: this.note }); }
  add() {
    this.command.emit({ action: 'adaptation-add', adaptation: { kind: this.kind, damageType: this.kind === 'resistance' ? this.damageType : null,
      survived: this.survived, betweenScenes: this.betweenScenes } });
    this.survived = false;
    this.betweenScenes = false;
  }
  remove(item: ThreatAdaptation) { this.command.emit({ action: 'adaptation-remove', adaptation: item }); }
  label(item: ThreatAdaptation) {
    return item.kind === 'mobility' ? 'Mobilidade adaptativa (+3 m)' :
      `Resistência adquirida (RD 5 de ${this.damageTypes.find(type => type.value === item.damageType)?.label})`;
  }
}
