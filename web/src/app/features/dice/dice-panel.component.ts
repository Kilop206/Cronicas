import { Workspace } from '../../core/workspace';
import { CommonModule } from '@angular/common';
import { Component, Input, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription, interval } from 'rxjs';
import { ApiService, Character, DiceRoll, apiError } from '../../api';

@Component({ selector: 'app-dice-panel', standalone: true, imports: [CommonModule, FormsModule], template: `
  <section class="dice-panel" [class.subject-dice]="subject" aria-label="Rolagens de dados">
    <div *ngIf="!subject" class="panel-heading"><h2>Rolagens</h2></div>
    @if(!subject){<div class="cr-actions">@for(d of [4,6,8,10,12,20,100];track d){<button class="chip" (click)="expression='1d'+d">d{{d}}</button>}</div>}
    <form *ngIf="!subject || rollableSubject" class="dice-form" (ngSubmit)="submit()" #form="ngForm">
      <label>Expressão<input name="expression" [(ngModel)]="expression" required maxlength="80" placeholder="2d20kh1+5" autocomplete="off"></label>
      <label *ngIf="campaignId && !subject">Visibilidade<select name="visibility" [(ngModel)]="visibility"><option value="campaign">Campanha</option><option value="private">Só para mim</option><option *ngIf="master()" value="gm">Mestres</option></select></label>
      <button class="button" [disabled]="form.invalid || busy() || spectator() || !!subject && !subjectReady">{{ busy() ? 'Rolando...' : 'Rolar dados' }}</button>
    </form>
    @if(!subject){<div class="cr-actions"><button class="text-link" [disabled]="!expression.trim()||expression.includes('|')" (click)="ws.toggle('dice',expression.trim())">{{ws.list('dice').includes(expression.trim())?'Remover dos favoritos':'Favoritar expressão'}}</button>@for(f of ws.list('dice');track f){<button class="chip" (click)="expression=f">{{f}}</button>}</div>}
    <p *ngIf="!subject" class="room-note">Combine dados e modificadores, como 2d6+1d4-2. Use 4d6kh3 para manter os três maiores ou 2d20kl1 para manter o menor.</p>
    <p *ngIf="error()" class="form-error" role="alert">{{ error() }}</p>
    @if(loading()){<p role="status" class="loading">Buscando rolagens…</p>}
    @if(!subject && rolls().length){<label>Filtrar por personagem, origem ou expressão<input type="search" [(ngModel)]="query"></label>}
    <div *ngIf="!loading() && !error() && !rolls().length" class="empty-state small"><h3>Sem rolagens</h3></div>
    <ol class="roll-history"><li *ngFor="let roll of filtered()"><div><strong>{{ roll.userName }}</strong><span>{{ roll.createdAt | date:'dd/MM HH:mm' }} · {{ visibilityLabel(roll.visibility) }}</span></div>
      <p *ngIf="roll.subjectName">{{roll.subjectName}}<span *ngIf="roll.source"> · {{roll.source}}</span></p>
      <div class="roll-result"><code>{{ roll.expression }}</code><strong>{{ roll.total }}</strong></div>
      <small><span *ngFor="let die of roll.rolls; let index = index" [class.dropped]="!roll.keptIndexes.includes(index)"
        [attr.aria-label]="'Dado ' + die + (roll.keptIndexes.includes(index) ? ' considerado' : ' descartado')">{{ die }}<span *ngIf="index < roll.rolls.length - 1">, </span></span><span *ngIf="roll.modifier"> {{ roll.modifier > 0 ? '+' : '' }}{{ roll.modifier }}</span></small>
      <button *ngIf="rollableSubject && roll.expression.length <= 80" type="button" class="text-link" (click)="expression = roll.expression">Usar esta fórmula</button>
    </li></ol>
  </section>`, styles: [`
    .subject-dice { padding: .15rem 0; margin: 0; background: transparent; border: none; }
    .subject-dice .roll-history { margin-block-start: .45rem; max-height: none; }
    .subject-dice .roll-history li { padding: .4rem .6rem; background: #281f28; }
    .subject-dice .roll-result { padding: .15rem 0; }
    .subject-dice .dice-form { gap: .4rem; }
  `] })
export class DicePanelComponent implements OnInit, OnDestroy {
  @Input({ required: true }) campaignId: string | null = null;
  @Input() subject?: string;
  @Input() rollableSubject?: Character;
  @Input() subjectReady = false;
  @Input() subjectVisibility: 'campaign' | 'private' = 'private';
  private api = inject(ApiService); private poll?: Subscription; private request?: Subscription;
  private updates?: Subscription;
  expression = '1d20'; visibility: DiceRoll['visibility'] = 'campaign'; rolls = signal<DiceRoll[]>([]); error = signal(''); busy = signal(false); master = signal(false); spectator = signal(false);
  ws=inject(Workspace);query='';loading=signal(true);
  filtered(){return this.rolls().filter(r=>[r.subjectName,r.source,r.expression,r.userName].join(' ').toLowerCase().includes(this.query.toLowerCase()));}
  ngOnInit() {
    if (this.campaignId && !this.subject) this.api.campaign(this.campaignId).subscribe({ next: c => { this.master.set(['owner', 'gm', 'co-gm'].includes(c.role)); this.spectator.set(c.role === 'spectator'); }, error: e => this.error.set(apiError(e)) });
    if (this.subject) this.updates = this.api.characterRolled.subscribe(event => { if (event.characterId === this.subject) this.refresh(); });
    this.refresh(); this.poll = interval(3000).subscribe(() => this.refresh(true));
  }
  ngOnDestroy() { this.poll?.unsubscribe(); this.request?.unsubscribe(); this.updates?.unsubscribe(); }
  refresh(silent = false) {
    if (silent && (document.hidden || this.request && !this.request.closed)) return;
    this.request?.unsubscribe();
    this.request = this.api.rolls(this.campaignId, this.subject).subscribe({ next: rolls => { this.loading.set(false);this.rolls.set(rolls.slice().reverse()); }, error: e => { this.loading.set(false);if (!silent) this.error.set(apiError(e)); } }); }
  submit() {
    const character = this.rollableSubject;
    if (this.subject && (!character || !this.subjectReady) || this.busy()) return;
    this.error.set(''); this.busy.set(true);
    const expression = this.expression.trim();
    const onError = (error: unknown) => { this.busy.set(false); this.error.set(apiError(error)); };
    if (character) {
      this.api.applyCharacterRule(character.id, character.version, {
        action: 'custom-roll', option: null, amount: 0, visibility: this.campaignId ? this.subjectVisibility : 'private', expression
      }).subscribe({ next: () => this.busy.set(false), error: onError });
    } else {
      this.api.roll(this.campaignId, expression, this.campaignId ? this.visibility : 'private', crypto.randomUUID()).subscribe({
        next: () => { this.busy.set(false); this.refresh(); }, error: onError
      });
    }
  }
  visibilityLabel(value: DiceRoll['visibility']) { return value === 'campaign' ? 'Pública' : value === 'gm' ? 'Mestres' : 'Privada'; }
}
