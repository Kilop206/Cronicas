import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, effect, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { ApiService, Character, apiError } from '../../api';

@Component({
  selector: 'app-character-images',
  template: `
    @if (editable() || images().length) {
      <details class="obs-actions" [open]="images().length > 0">
        <summary>Retrato e token</summary>
        <div class="assets">
          @for (option of options; track option.kind) {
            <div>
              <strong>{{ option.label }}</strong>
              @if (images().includes(option.kind)) {
                <img [src]="source(option.kind)" [alt]="option.label + ' da ficha'" loading="lazy">
                @if (editable()) { <button type="button" class="text-link" (click)="remove(option.kind)" [disabled]="busy() || !available()">Remover {{ option.label.toLocaleLowerCase('pt-BR') }}</button> }
              }
              @if (editable()) { <label>Enviar {{ option.label.toLocaleLowerCase('pt-BR') }}<input type="file" accept="image/png,image/jpeg,image/webp" [disabled]="busy() || !available()" (change)="upload(option.kind, $event)"></label> }
            </div>
          }
        </div>
        @if (busy()) { <p role="status">Salvando imagem…</p> }
        @if (error()) { <p role="alert" class="form-error">{{ error() }}</p> }
      </details>
    }
  `,
  styles: `
    .assets { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr)); gap: 1rem; }
    img { display: block; max-inline-size: min(100%, 12rem); max-block-size: 12rem; margin-block: .5rem; }
    label { margin-block-start: .5rem; }
    input { max-inline-size: 100%; }
  `
})
export class CharacterImagesComponent {
  readonly item = input.required<Character>();
  readonly editable = input(false);
  readonly available = input(false);
  readonly changed = output<void>();
  readonly images = signal<string[]>([]);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly options = [{ kind: 'portrait', label: 'Retrato' }, { kind: 'token', label: 'Token' }];
  private readonly api = inject(ApiService);
  private readonly document = inject(DOCUMENT);
  private readonly destroy = inject(DestroyRef);
  constructor() {
    effect(cleanup => {
      const id = this.item().id;
      const request = this.api.sheetImages(id).subscribe({ next: result => this.images.set(Array.isArray(result) ? result : []), error: () => this.images.set([]) });
      cleanup(() => request.unsubscribe());
    });
  }

  source(kind: string) { return `/api/characters/${this.item().id}/images/${kind}?v=${this.item().version}`; }

  async upload(kind: string, event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0]; input.value = '';
    if (!file || this.busy() || !this.available()) return;
    if (file.size > 8_388_608 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      this.error.set('Escolha uma imagem PNG, JPEG ou WebP de até 8 MiB.'); return;
    }
    this.busy.set(true); this.error.set('');
    const id = this.item().id;
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 480 / Math.max(bitmap.width, bitmap.height));
      const canvas = this.document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) { bitmap.close(); throw new Error('Não foi possível preparar a imagem.'); }
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
      const data = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!data) throw new Error('Não foi possível preparar a imagem.');
      if (this.destroy.destroyed || id !== this.item().id) { this.busy.set(false); return; }
      this.api.uploadSheetImage(id, kind, data).pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false))).subscribe({
        next: () => { this.images.update(values => [...new Set([...values, kind])]); this.changed.emit(); }, error: error => this.error.set(apiError(error))
      });
    } catch { this.error.set('Não foi possível preparar a imagem.'); this.busy.set(false); }
  }

  remove(kind: string) {
    if (this.busy() || !this.available() || !confirm('Remover a imagem desta ficha?')) return;
    this.busy.set(true); this.error.set('');
    this.api.deleteSheetImage(this.item().id, kind).pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false))).subscribe({
      next: () => { this.images.update(values => values.filter(value => value !== kind)); this.changed.emit(); }, error: error => this.error.set(apiError(error))
    });
  }
}
