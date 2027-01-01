import { Reference, Workspace, fold, readable } from '../../core/workspace';
import { Subscription } from 'rxjs';
import { Component, DestroyRef, HostListener, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { ApiService, NarrativeEntry, apiError } from '../../api';
import { preventUnsavedUnload } from '../../core/unsaved-changes';

@Component({
  selector: 'app-session-notes',
  imports: [FormsModule, RouterLink],
  template: `
    <section aria-label="Notas e documentos da sessão">
      <details (toggle)="brief(agenda.open)" #agenda>
        <summary>Sessões e missões</summary>
        @if (upcoming(); as upcoming) {
          @if (upcoming.nextSession) {
            <p>Próxima sessão · {{ upcoming.nextSession }}</p>
          }
          @for (quest of upcoming.quests; track quest.id) {
            <a
              class="activity"
              [routerLink]="['/campaigns', campaignId(), 'quests']"
              [queryParams]="{ entry: quest.id }"
              >{{ quest.title }}</a
            >
          } @empty {
            <p>Nenhuma missão para consultar.</p>
          }
        }
      </details>
      <details>
        <summary>Consultar compêndio</summary>
        <form (ngSubmit)="lookup()">
          <label
            >Nome ou termo<input name="rule" type="search" [(ngModel)]="rule" maxlength="100" required
          /></label>
          <button class="text-link" [disabled]="!rule.trim()">Consultar</button>
        </form>
        @if (results(); as list) {
          @for (row of list; track row.id) {
            <details>
              <summary>{{ row.name }}</summary>
              <p>{{ row.summary }}</p>
              <small>{{ label(row.source) }} {{ row.page ? ' · p. ' + row.page : '' }}</small>
            </details>
          } @empty {
            <p>Nenhum resultado.</p>
          }
        }
      </details>
      <h2>Notas da sessão</h2>
      <form (ngSubmit)="record()" #noteForm="ngForm">
        <label>Título<input name="title" [(ngModel)]="title" required minlength="2" maxlength="160" /></label>
        <label
          >Acontecimento<textarea name="body" [(ngModel)]="body" rows="3" required maxlength="40000"></textarea>
        </label>
        <button type="submit" class="button button-small" [disabled]="noteForm.invalid || busy()">
          Registrar para mestres
        </button>
      </form>
      <p role="status">{{ feedback() }}</p>
      <h3>Documentos e pistas</h3>
      <label>Buscar documento<input type="search" [(ngModel)]="filter" /></label>
      @if (loading()) {
        <p role="status">Abrindo documentos…</p>
      } @else if (!error()) {
        @for (entry of visibleDocuments(); track entry.id) {
          <details>
            <summary>{{ pinned(entry) ? 'Fixado · ' : '' }}{{ entry.title }}</summary>
            <button class="text-link" [attr.aria-pressed]="pinned(entry)" (click)="ws.toggle(pins(), entry.id)">
              {{ pinned(entry) ? 'Desafixar' : 'Fixar no escudo' }}
            </button>
            <p class="session-document">{{ entry.body }}</p>
            <a [routerLink]="['/campaigns', campaignId(), 'documents']" [queryParams]="{ entry: entry.id }"
              >Abrir documento</a
            >
            @if (entry.visibility !== 'campaign') {
              <button type="button" class="text-link" [disabled]="busy()" (click)="reveal(entry)">
                Revelar à campanha
              </button>
            }
          </details>
        } @empty {
          <p class="muted">Nenhum documento para consultar.</p>
        }
      }
      @if (error()) {
        <p class="form-error" role="alert">{{ error() }}</p>
      }
    </section>
  `,
  styles: `
    details {
      padding-block: 0.4rem;
      border-block-end: 1px solid var(--border);
      overflow-wrap: anywhere;
    }
    summary {
      cursor: pointer;
    }
    .session-document {
      white-space: pre-wrap;
    }
  `,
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
  label = readable;
  ws = inject(Workspace);
  filter = '';
  rule = '';
  loading = signal(true);
  results = signal<Reference[] | null>(null);
  upcoming = signal<{ nextSession?: string; quests: { id: string; title: string }[] } | null>(null);
  private search?: Subscription;
  pins() {
    return 'pinned.' + this.campaignId();
  }
  pinned(entry: NarrativeEntry) {
    return this.ws.list(this.pins()).includes(entry.id);
  }
  visibleDocuments() {
    const query = fold(this.filter);
    return this.documents()
      .filter((row) => fold(row.title).includes(query))
      .sort((a, b) => Number(this.pinned(b)) - Number(this.pinned(a)));
  }
  lookup() {
    this.search?.unsubscribe();
    this.results.set(null);
    this.search = this.ws
      .catalogue(this.rule, '', '', 1)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (r) => this.results.set(r.items),
        error: (e) => this.error.set(apiError(e)),
      });
  }
  brief(open: boolean) {
    if (!open) return;
    this.upcoming.set(null);
    this.ws
      .space(this.campaignId())
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (r) => {
          const next = r.campaigns[0]?.nextSession;
          this.upcoming.set({
            nextSession: next ? new Date(next).toLocaleString('pt-BR') : undefined,
            quests: r.quests,
          });
        },
        error: (e) => this.error.set(apiError(e)),
      });
  }
  title = '';
  body = '';

  pending() {
    return !!(this.title.trim() || this.body.trim()) || this.busy();
  }
  @HostListener('window:beforeunload', ['$event']) beforeUnload(event: BeforeUnloadEvent) {
    preventUnsavedUnload(event, this.pending());
  }

  constructor() {
    effect((onCleanup) => {
      this.refresh();
      const request = this.api
        .entries(this.campaignId(), 'documents')
        .pipe(finalize(() => this.loading.set(false)))
        .subscribe({
          next: (page) => this.documents.set(page.items),
          error: (error) => this.error.set(apiError(error)),
        });
      onCleanup(() => request.unsubscribe());
    });
  }

  record() {
    if (this.busy() || this.title.trim().length < 2 || !this.body.trim()) return;
    this.start();
    const note = {
      title: this.title.trim(),
      body: this.body.trim(),
      category: 'sessao',
      visibility: 'gm' as const,
      eventAt: new Date().toISOString(),
      revision: 1,
    };
    this.api
      .createEntry(this.campaignId(), 'journal', note)
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: () => {
          this.title = '';
          this.body = '';
          this.feedback.set('Acontecimento salvo no diário.');
        },
        error: (error) => this.error.set(apiError(error)),
      });
  }

  reveal(entry: NarrativeEntry) {
    if (this.busy() || !confirm(`Revelar “${entry.title}”, com comentários e anexos, para toda a campanha?`))
      return;
    this.start();
    this.api
      .revealEntry(entry.id, entry.revision)
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: (updated) => {
          this.documents.update((items) => items.map((item) => (item.id === updated.id ? updated : item)));
          this.feedback.set('Documento revelado.');
        },
        error: (error) => this.error.set(apiError(error)),
      });
  }

  private start() {
    this.busy.set(true);
    this.error.set('');
    this.feedback.set('');
  }
}
