import { Component, DestroyRef, input, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { ApiService, NarrativeEntry, NarrativeReference, apiError } from '../../api';

@Component({
  selector: 'app-narrative-links',
  imports: [FormsModule, RouterLink],
  template: `
    <section class="narrative-references" aria-label="Referências cruzadas">
      <h3>Referências cruzadas</h3>
      @for (reference of links(); track reference.id) {
        <div class="narrative-reference">
          @if (reference.kind === entry().kind) {
            <button class="text-link" type="button" (click)="opened.emit(reference.id)">{{ reference.title }}</button>
          } @else {
            <a [routerLink]="['/campaigns', entry().campaignId, reference.kind]" [queryParams]="{ entry: reference.id }">{{ reference.title }}</a>
          }
          @if (editable()) {
            <button type="button" class="text-link danger" [disabled]="busy()" (click)="change(reference, true)">Remover referência</button>
          }
        </div>
      } @empty {
        <p class="muted">Nenhuma referência disponível.</p>
      }
      @if (editable()) {
        <details>
          <summary>Vincular outro registro</summary>
          <form class="form-actions" (ngSubmit)="search()">
            <label>Título do registro<input type="search" name="title" maxlength="120" [(ngModel)]="term"></label>
            <button type="submit" class="button secondary button-small" [disabled]="busy() || term.trim().length < 2">Buscar</button>
          </form>
          @for (reference of candidates(); track reference.id) {
            <div class="narrative-reference"><span>{{ reference.title }}</span>
              <button type="button" class="text-link" [disabled]="busy()" (click)="change(reference, false)">Vincular</button>
            </div>
          }
          @if (searched() && !candidates().length) { <p class="muted">Nenhum outro registro encontrado.</p> }
        </details>
      }
      @if (error()) { <p role="alert" class="form-error">{{ error() }}</p> }
    </section>
  `,
  styles: `
    .narrative-references { margin-block-start: 1.5rem; border-block-start: 1px solid var(--border); padding-block-start: .75rem; }
    .narrative-reference { display: flex; align-items: baseline; flex-wrap: wrap; justify-content: space-between; gap: .25rem .75rem; padding: .4rem 0; }
    .narrative-reference :first-child { text-align: start; overflow-wrap: anywhere; }
    summary { padding: .5rem 0; cursor: pointer; }
  `
})
export class NarrativeLinksComponent {
  readonly entry = input.required<NarrativeEntry>();
  readonly editable = input(false);
  readonly opened = output<string>();
  readonly links = signal<NarrativeReference[]>([]);
  readonly candidates = signal<NarrativeReference[]>([]);
  readonly searched = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  private readonly api = inject(ApiService);
  private readonly destroy = inject(DestroyRef);
  term = '';

  ngOnInit() { this.reload(); }

  private reload() {
    this.api.entryLinks(this.entry().id).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: links => this.links.set(links), error: error => this.error.set(apiError(error))
    });
  }

  search() {
    if (this.busy() || this.term.trim().length < 2) return;
    this.error.set('');
    this.searched.set(false);
    this.candidates.set([]);
    this.busy.set(true);
    this.api.entryLinkTargets(this.entry().id, this.term.trim())
      .pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false))).subscribe({
        next: matches => {
          this.candidates.set(matches.filter(match => !this.links().some(link => link.id === match.id)));
          this.searched.set(true);
        }, error: error => this.error.set(apiError(error))
      });
  }

  change(reference: NarrativeReference, remove: boolean) {
    if (!this.editable() || this.busy()) return;
    const id = this.entry().id;
    const request = remove ? this.api.unlinkEntries(id, reference.id) : this.api.linkEntries(id, reference.id);
    this.error.set('');
    this.busy.set(true);
    request.pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false))).subscribe({
      next: () => { this.candidates.update(items => items.filter(item => item.id !== reference.id)); this.reload(); },
      error: error => this.error.set(apiError(error))
    });
  }
}
