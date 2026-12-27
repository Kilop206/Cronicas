import { CommonModule } from '@angular/common';
import { Component, Input, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription, interval } from 'rxjs';
import { ApiService, DiceRoll, apiError } from '../../api';

@Component({ selector: 'app-dice-panel', standalone: true, imports: [CommonModule, FormsModule], template: `
  <section class="dice-panel" aria-label="Rolagens de dados">
    <div class="panel-heading"><h2>Rolagens</h2></div>
    <form *ngIf="!subject" class="dice-form" (ngSubmit)="submit()" #form="ngForm">
      <label>Expressão<input name="expression" [(ngModel)]="expression" required maxlength="80" placeholder="2d20kh1+5" autocomplete="off"></label>
      <label *ngIf="campaignId">Visibilidade<select name="visibility" [(ngModel)]="visibility"><option value="campaign">Campanha</option><option value="private">Só para mim</option><option *ngIf="master()" value="gm">Mestres</option></select></label>
      <button class="button" [disabled]="form.invalid || busy() || spectator()">{{ busy() ? 'Rolando...' : 'Rolar dados' }}</button>
    </form>
    <p *ngIf="!subject" class="room-note">Combine dados e modificadores, como 2d6+1d4-2. Use 4d6kh3 para manter os três maiores ou 2d20kl1 para manter o menor.</p>
    <p *ngIf="error()" class="form-error" role="alert">{{ error() }}</p>
    <div *ngIf="!rolls().length" class="empty-state small"><h3>Sem rolagens</h3></div>
    <ol class="roll-history"><li *ngFor="let roll of rolls()"><div><strong>{{ roll.userName }}</strong><span>{{ roll.createdAt | date:'dd/MM HH:mm' }} · {{ visibilityLabel(roll.visibility) }}</span></div>
      <p *ngIf="roll.subjectName">{{roll.subjectName}}<span *ngIf="roll.source"> · {{roll.source}}</span></p>
      <div class="roll-result"><code>{{ roll.expression }}</code><strong>{{ roll.total }}</strong></div>
      <small><span *ngFor="let die of roll.rolls; let index = index" [class.dropped]="!roll.keptIndexes.includes(index)">{{ die }}<span *ngIf="index < roll.rolls.length - 1">, </span></span><span *ngIf="roll.modifier"> {{ roll.modifier > 0 ? '+' : '' }}{{ roll.modifier }}</span></small>
    </li></ol>
  </section>` })
export class DicePanelComponent implements OnInit, OnDestroy {
  @Input({ required: true }) campaignId: string | null = null;
  @Input() subject?: string;
  private api = inject(ApiService); private poll?: Subscription; private request?: Subscription;
  expression = '1d20'; visibility: DiceRoll['visibility'] = 'campaign'; rolls = signal<DiceRoll[]>([]); error = signal(''); busy = signal(false); master = signal(false); spectator = signal(false);
  ngOnInit() {
    if (this.campaignId) this.api.campaign(this.campaignId).subscribe({ next: c => { this.master.set(['owner', 'gm', 'co-gm'].includes(c.role)); this.spectator.set(c.role === 'spectator'); }, error: e => this.error.set(apiError(e)) });
    this.refresh(); this.poll = interval(3000).subscribe(() => this.refresh(true));
  }
  ngOnDestroy() { this.poll?.unsubscribe(); this.request?.unsubscribe(); }
  refresh(silent = false) {
    if (silent && this.request && !this.request.closed) return;
    this.request?.unsubscribe();
    this.request = this.api.rolls(this.campaignId, this.subject).subscribe({ next: rolls => this.rolls.set(rolls.slice().reverse()), error: e => { if (!silent) this.error.set(apiError(e)); } }); }
  submit() {
    this.error.set(''); this.busy.set(true);
    this.api.roll(this.campaignId, this.expression.trim(), this.campaignId ? this.visibility : 'private', crypto.randomUUID()).subscribe({
      next: () => { this.busy.set(false); this.refresh(); }, error: e => { this.busy.set(false); this.error.set(apiError(e)); }
    });
  }
  visibilityLabel(value: DiceRoll['visibility']) { return value === 'campaign' ? 'Pública' : value === 'gm' ? 'Mestres' : 'Privada'; }
}
