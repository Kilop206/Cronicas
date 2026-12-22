import { Component, DestroyRef, HostListener, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { ApiService, NarrativeEntry, apiError } from '../../api';
import { preventUnsavedUnload } from '../../core/unsaved-changes';

@Component({
  selector: 'app-session-notes', imports: [FormsModule, RouterLink],
  template: `
    <section aria-label="Notas e documentos da sessão">
      <h2>Notas da sessão</h2>
      <form (ngSubmit)="record()" #noteForm="ngForm">
        <label>Título<input name="title" [(ngModel)]="title" required minlength="2" maxlength="160"></label>
        <label>Acontecimento<textarea name="body" [(ngModel)]="body" rows="3" required maxlength="40000"></textarea></label>
        <button type="submit" class="button button-small" [disabled]="noteForm.invalid || busy()">Registrar para mestres</button>
      </form>
      <p role="status">{{ feedback() }}</p>
      <h3>Documentos e pistas</h3>
      @for (entry of documents(); track entry.id) {
        <details><summary>{{ entry.title }}</summary>
          <p class="session-document">{{ entry.body }}</p>
          <a [routerLink]="['/campaigns', campaignId(), 'documents']" [queryParams]="{ entry: entry.id }">Abrir documento</a>
          @if (entry.visibility !== 'campaign') {
            <button type="button" class="text-link" [disabled]="busy()" (click)="reveal(entry)">Revelar à campanha</button>
          }
        </details>
      } @empty {
        <p class="muted">Nenhum documento para consultar.</p>
      }
      @if (error()) { <p class="form-error" role="alert">{{ error() }}</p> }
    </section>
  `,
  styles: `
    details { padding-block: .4rem; border-block-end: 1px solid var(--border); overflow-wrap: anywhere; }
    summary { cursor: pointer; }
    .session-document { white-space: pre-wrap; }
  `
})
export class SessionNotesComponent {
  readonly campaignId = input.required<string>();
  readonly refresh = input(0);
  readonly documents = signal<NarrativeEntry[]>([]);
  readonly busy = signal(false);
  readonly feedback = signal('');
  readonly error = signal('');
  private readonly api = inject(ApiService);
  private readonly destroy = inject(DestroyRef);
  title = '';
  body = '';

  pending() { return !!(this.title.trim() || this.body.trim()) || this.busy(); }
  @HostListener('window:beforeunload', ['$event']) beforeUnload(event: BeforeUnloadEvent) { preventUnsavedUnload(event, this.pending()); }

  constructor() {
    effect(onCleanup => {
      this.refresh();
      const request = this.api.entries(this.campaignId(), 'documents').subscribe({
        next: page => this.documents.set(page.items), error: error => this.error.set(apiError(error))
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  record() {
    if (this.busy() || this.title.trim().length < 2 || !this.body.trim()) return;
    this.start();
    const note = { title: this.title.trim(), body: this.body.trim(), category: 'sessao', visibility: 'gm' as const,
      eventAt: new Date().toISOString(), revision: 1 };
    this.api.createEntry(this.campaignId(), 'journal', note)
      .pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false))).subscribe({
        next: () => { this.title = ''; this.body = ''; this.feedback.set('Acontecimento salvo no diário.'); },
        error: error => this.error.set(apiError(error))
      });
  }

  reveal(entry: NarrativeEntry) {
    if (this.busy() || !confirm(`Revelar “${entry.title}” para toda a campanha?`)) return;
    this.start();
    this.api.revealEntry(entry.id, entry.revision).pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false))).subscribe({
      next: updated => { this.documents.update(items => items.map(item => item.id === updated.id ? updated : item)); this.feedback.set('Documento revelado.'); },
      error: error => this.error.set(apiError(error))
    });
  }

  private start() { this.busy.set(true); this.error.set(''); this.feedback.set(''); }
}
