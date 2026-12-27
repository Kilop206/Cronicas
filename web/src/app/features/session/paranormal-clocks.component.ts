import { CommonModule } from '@angular/common';
import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { ApiService, apiError } from '../../api';
import { ParanormalClock, ParanormalClockInput } from '../../core/models/paranormal-clock';

@Component({
  selector: 'app-paranormal-clocks', imports: [CommonModule, FormsModule], template: `
    <section *ngIf="available()" class="editor-panel" aria-label="Relógios narrativos">
      <h2>Relógios narrativos</h2>
      <button type="button" class="text-link" [disabled]="busy()" (click)="load()">Atualizar relógios</button>
      <article *ngFor="let clock of clocks()">
        <h3>{{clock.name}}</h3>
        <p *ngIf="clock.hint">{{clock.hint}}</p>
        <div *ngIf="clock.segments !== null && clock.filled !== null">
          <progress [value]="clock.filled" [max]="clock.segments" [attr.aria-label]="clock.name"></progress>
          <span>{{clock.filled}} / {{clock.segments}} segmentos</span>
        </div>
        <ng-container *ngIf="master">
          <p *ngIf="clock.trigger">{{clock.trigger}}</p>
          <div class="clock-buttons">
            <button *ngFor="let count of increments" type="button" (click)="move(clock,'advance',count)"
              [attr.aria-label]="'Avançar ' + count + ' em ' + clock.name" [disabled]="busy() || clock.filled===clock.segments">+{{count}}</button>
            <button type="button" (click)="move(clock,'complete')" [disabled]="busy() || clock.filled===clock.segments">Concluir</button>
            <button *ngIf="clock.reversible" type="button" (click)="move(clock,'regress')"
              [disabled]="busy() || !clock.filled">Reverter 1</button>
          </div>
        </ng-container>
      </article>
      <details *ngIf="master">
        <summary>Criar relógio</summary>
        <form #form="ngForm" (ngSubmit)="create()">
          <label>Acontecimento<input name="name" [(ngModel)]="draft.name" minlength="2" maxlength="120" required></label>
          <label>Segmentos<select name="segments" [(ngModel)]="draft.segments"><option *ngFor="let size of sizes" [ngValue]="size">{{size}}</option></select></label>
          <label>Visibilidade<select name="visibility" [(ngModel)]="draft.visibility">
            <option value="gm">Secreto</option><option value="partial">Parcial</option><option value="public">Público</option>
          </select></label>
          <label>Sinal perceptível<input name="hint" [(ngModel)]="draft.hint" maxlength="300"></label>
          <label>Condições de avanço e regressão<textarea name="trigger" [(ngModel)]="draft.trigger" maxlength="1000"></textarea></label>
          <label class="check"><input type="checkbox" name="reversible" [(ngModel)]="draft.reversible">Permitir regressão</label>
          <button class="button button-small" [disabled]="form.invalid || busy()">Criar relógio</button>
        </form>
      </details>
      <p *ngIf="error()" role="alert" class="form-error">{{error()}}</p>
    </section>`,
  styles: [`article,details{margin-block:12px}.clock-buttons{display:flex;flex-wrap:wrap;gap:6px}progress{margin-inline-end:10px}.check{display:flex;align-items:center;gap:6px}.check input{width:auto;margin:0}`]
})
export class ParanormalClocksComponent implements OnInit {
  @Input({required:true}) campaignId!: string;
  @Input() master = false;
  private api = inject(ApiService);
  readonly sizes = [3,4,6,8,12];
  readonly increments = [1,2,3];
  draft: ParanormalClockInput = {name:'', segments:4, reversible:false, visibility:'gm', hint:'', trigger:''};
  available = signal(false);
  clocks = signal<ParanormalClock[]>([]);
  busy = signal(false);
  error = signal('');
  ngOnInit() { this.load(); }
  load() {
    this.error.set('');
    this.api.paranormalClocks(this.campaignId).subscribe({
      next: clocks => { this.available.set(true); this.clocks.set(clocks); },
      error: error => { if (error.status === 404) this.available.set(false); else this.error.set(apiError(error)); }
    });
  }
  create() {
    if (!this.master || this.busy()) return;
    this.busy.set(true); this.error.set('');
    this.api.createParanormalClock(this.campaignId,this.draft).pipe(finalize(() => this.busy.set(false))).subscribe({
      next: clock => { this.clocks.update(items => [...items, clock]); this.draft = {...this.draft,name:'',hint:'',trigger:''}; },
      error: error => this.error.set(apiError(error))
    });
  }
  move(clock: ParanormalClock, operation: 'advance' | 'regress' | 'complete', amount = 1) {
    if (!this.master || this.busy() || clock.revision === null) return;
    this.busy.set(true); this.error.set('');
    this.api.moveParanormalClock(this.campaignId, clock.id, clock.revision, operation, amount)
      .pipe(finalize(() => this.busy.set(false))).subscribe({
        next: next => this.clocks.update(items => items.map(item => item.id === next.id ? next : item)),
        error: error => this.error.set(apiError(error))
      });
  }
}
