import { Component, DestroyRef, OnChanges, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subscription, finalize, forkJoin } from 'rxjs';
import { ApiService, Character, RpgSystem, apiError } from '../../api';
import { resolveSheetRenderer } from '../sheets/rendering/sheet-renderer-registry';
import { SheetPluginHostComponent } from '../sheets/rendering/sheet-plugin-host.component';

@Component({
  selector: 'app-screen-sheet', imports: [RouterLink, SheetPluginHostComponent],
  template: `
    <section aria-label="Ficha no escudo">
      <div class="panel-heading">
        <strong>{{summary().name}}</strong>
        <a [routerLink]="['/characters',summary().id]">Abrir editor</a>
        <button type="button" class="text-link" [disabled]="busy()" (click)="closePanel.emit()">Fechar ficha</button>
      </div>
      @if (error()) { <p role="alert">{{error()}}</p> }
      @if (loading()) { <p role="status">Atualizando ficha…</p> }
      @if (busy()) { <p role="status">Aguardando confirmação…</p> }
      @if (detail(); as sheet) {
        <div [attr.inert]="busy() || loading() ? '' : null">
          <app-sheet-plugin-host [system]="sheet.system" [isMaster]="true" [draft]="sheet.draft" [character]="sheet.character"
            mode="read" [rulesReady]="!busy() && !loading()" (working)="working($event)" (restored)="applied($event)" (changed)="save()" />
        </div>
      }
    </section>
  `,
  styles: [':host { display:block; min-width:0; } .panel-heading { display:flex;gap:.75rem;flex-wrap:wrap; }']
})
export class ScreenSheetComponent implements OnChanges {
  readonly summary = input.required<Character>();
  readonly closePanel = output<void>();
  readonly saved = output<Character>();
  private readonly api = inject(ApiService);
  private readonly destroy = inject(DestroyRef);
  private request?: Subscription;
  readonly detail = signal<{character: Character; draft: Character; system: RpgSystem} | null>(null);
  readonly busy = signal(false);
  readonly loading = signal(false);
  readonly error = signal('');

  ngOnChanges() {
    const current = this.detail()?.character;
    if (current?.id !== this.summary().id) { this.detail.set(null); this.error.set(''); }
    else if (current.version >= this.summary().version && current.canEdit === this.summary().canEdit) return;
    if (!this.busy()) this.refresh();
  }

  private refresh() {
    const id = this.summary().id;
    this.request?.unsubscribe();
    this.loading.set(true);
    this.request = forkJoin({character:this.api.character(id),system:this.api.characterSystem(id)})
      .pipe(takeUntilDestroyed(this.destroy), finalize(() => this.loading.set(false))).subscribe({
        next: ({character,system}) => {
          if (id !== this.summary().id || character.campaignId !== this.summary().campaignId) return;
          if (!system || resolveSheetRenderer(system)?.id !== 'ordem_paranormal') {
            this.detail.set(null);
            this.error.set('Para este modelo, use o editor da ficha.');
            return;
          }
          this.detail.set({character,system,draft:structuredClone(character)});
        },
        error: err => { this.detail.set(null); this.error.set(apiError(err)); }
      });
  }

  working(active: boolean) {
    this.busy.set(active);
    if (!active && (this.detail()?.character.version ?? 0) < this.summary().version) this.refresh();
  }

  applied(character: Character) {
    const current = this.detail();
    if (!current || character.id !== this.summary().id || current.character.version > character.version) return;
    this.error.set('');
    this.detail.set({...current,character,draft:structuredClone(character)});
    this.saved.emit(character);
  }

  save() {
    const current = this.detail();
    if (this.busy() || !current?.character.canEdit) return;
    this.working(true);
    this.api.updateCharacter(current.character.id,current.draft)
      .pipe(takeUntilDestroyed(this.destroy),finalize(() => this.working(false))).subscribe({
        next: item => this.applied(item),
        error: err => { this.error.set(apiError(err)); this.refresh(); }
      });
  }
}
