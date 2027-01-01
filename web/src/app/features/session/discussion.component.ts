import { Component, Input, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { NarrativeEntry, apiError } from '../../api';

interface Thread {
  comments: { id: string; author: string; body: string; createdAt: string }[];
  files: { id: string; name: string; mediaType: string }[];
}

@Component({
  selector: 'cr-discussion',
  imports: [FormsModule, DatePipe],
  styles: [
    `
      img,
      iframe {
        max-width: 100%;
        max-height: 50vh;
      }
      p {
        white-space: pre-wrap;
        overflow-wrap: anywhere;
      }
      summary {
        padding-block: 12px;
      }
    `,
  ],
  template: ` <details (toggle)="opened(panel.open)" #panel>
    <summary>Comentários e anexos</summary>
    <p>Todos que receberem acesso ao registro poderão ler os comentários e abrir os anexos.</p>
    @if (error()) {
      <p role="alert" class="form-error">{{ error() }}</p>
    }
    @if (busy()) {
      <span role="status">Sincronizando…</span>
    }
    <button class="text-link" (click)="refresh()" [disabled]="busy()">Atualizar</button>
    @if (thread(); as data) {
      @for (file of data.files; track file.id) {
        <details>
          <summary>{{ file.name }}</summary>
          @if (file.mediaType === 'image/png') {
            <img [src]="files + file.id" [alt]="file.name" loading="lazy" />
          } @else {
            <button type="button" class="text-link" (click)="preview(file.id)">Ler texto</button>
            @if (text()?.id === file.id) {
              <p>{{ text()?.value }}</p>
            }
          }
          <div class="cr-actions">
            <a class="text-link" [href]="files + file.id + '?download'">Baixar</a>
            @if (editable) {
              <button class="text-link danger" [disabled]="busy()" (click)="remove(file.id)">
                Excluir anexo
              </button>
            }
          </div>
        </details>
      }
      @if (editable) {
        <label
          >Anexar PNG (até 1 MB) ou TXT (até 100 kB)
          <input #upload type="file" accept=".png,.txt" [disabled]="busy()" (change)="attach(upload)" />
        </label>
      }
      @if (commentable) {
        <form (ngSubmit)="comment()">
          <label
            >Comentário<textarea
              [(ngModel)]="draft"
              name="comment"
              [disabled]="busy()"
              maxlength="2000"
              required
            ></textarea>
          </label>
          <button class="button secondary" [disabled]="busy() || !draft.trim()">Comentar</button>
        </form>
      }
      @for (note of data.comments; track note.id) {
        <article>
          <strong>{{ note.author }}</strong> · {{ note.createdAt | date: 'dd/MM/yyyy HH:mm' }}
          <p>{{ note.body }}</p>
        </article>
      }
    }
  </details>`,
})
export class Discussion {
  @Input({ required: true }) entry!: NarrativeEntry;
  @Input() editable = false;
  @Input() commentable = false;
  private http = inject(HttpClient);
  get base() {
    return '/api/entries/' + this.entry.id;
  }
  get files() {
    return this.base + '/attachments/';
  }
  thread = signal<Thread | null>(null);
  busy = signal(false);
  error = signal('');
  text = signal<{ id: string; value: string } | null>(null);
  draft = '';
  opened(open: boolean) {
    if (open) this.refresh();
  }
  private request<T>(operation: Observable<T>, success: (result: T) => void) {
    if (this.busy()) return;
    this.error.set('');
    this.busy.set(true);
    operation.subscribe({
      next: (result) => {
        this.busy.set(false);
        success(result);
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(apiError(e));
        if (e.status === 404 || e.status === 403) this.thread.set(null);
      },
    });
  }
  refresh() {
    if (this.busy()) return;
    this.text.set(null);
    this.request(this.http.get<Thread>(this.base + '/discussion'), (data) => this.thread.set(data));
  }
  preview(id: string) {
    this.request(this.http.get(this.files + id, { responseType: 'text' }), (value) =>
      this.text.set({ id, value }),
    );
  }
  comment() {
    if (!this.draft.trim()) return;
    this.request(
      this.http.post(this.base + '/comments', { text: this.draft, revision: this.entry.revision }),
      () => {
        this.draft = '';
        this.refresh();
      },
    );
  }
  attach(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const png = /\.png$/i.test(file.name);
    if ((!png && !/\.txt$/i.test(file.name)) || file.size > (png ? 1000000 : 100000)) {
      this.error.set('Confira o formato e o tamanho do arquivo.');
      return;
    }
    this.request(
      this.http.post(this.base + '/attachments', file, {
        params: { name: file.name, revision: this.entry.revision },
        headers: { 'Content-Type': png ? 'image/png' : 'text/plain' },
      }),
      () => this.refresh(),
    );
  }
  remove(id: string) {
    if (confirm('Excluir este anexo permanentemente?'))
      this.request(this.http.delete(this.files + id, { params: { revision: this.entry.revision } }), () =>
        this.refresh(),
      );
  }
}
