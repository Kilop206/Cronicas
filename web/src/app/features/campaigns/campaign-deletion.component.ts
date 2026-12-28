import { Component, ElementRef, EventEmitter, Input, Output, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { ApiService, Campaign, apiError } from '../../api';

@Component({
  selector: 'app-campaign-deletion',
  imports: [FormsModule],
  template: `
    <section class="editor-panel campaign-deletion" aria-label="Excluir campanha">
      <button #trigger type="button" class="button secondary danger" (click)="open()" [attr.aria-expanded]="opened()" [disabled]="!ready || opened()">Excluir campanha</button>
      @if (opened()) {
        <form (ngSubmit)="remove()" (keydown.escape)="cancel()">
          <p>A exclusão é permanente. NPCs, encontros, sessões, diário, missões, convites e notas do mestre da campanha serão apagados. Cada personagem continuará em Minhas fichas de seu proprietário.</p>
          <label>Digite o nome exato da campanha<input #confirmationInput name="campaignConfirmation" [(ngModel)]="confirmation" maxlength="120" [disabled]="busy()" autocomplete="off"></label>
          @if (error()) { <p role="alert" class="form-error">{{ error() }}</p> }
          <div class="form-actions">
            <button type="button" class="button secondary" (click)="cancel()" [disabled]="busy()">Cancelar</button>
            <button type="submit" class="button danger" [disabled]="!ready || busy() || changed() || confirmation !== campaign.name">{{ busy() ? 'Excluindo…' : 'Confirmar exclusão' }}</button>
            @if (changed()) { <button type="button" class="text-link" (click)="refresh()">Recarregar campanha</button> }
          </div>
        </form>
      }
    </section>
  `,
  styles: [`.campaign-deletion { margin-block: 1rem; } .campaign-deletion form { margin-block-start: 1rem; }`]
})
export class CampaignDeletionComponent {
  @Input({ required: true }) campaign!: Campaign;
  @Input() ready = false;
  @Output() reload = new EventEmitter<void>();
  @ViewChild('confirmationInput') private confirmationInput?: ElementRef<HTMLInputElement>;
  @ViewChild('trigger') private trigger?: ElementRef<HTMLButtonElement>;
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  readonly opened = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly changed = signal(false);
  confirmation = '';

  open() {
    this.confirmation = '';
    this.error.set('');
    this.changed.set(false);
    this.opened.set(true);
    setTimeout(() => this.confirmationInput?.nativeElement.focus());
  }

  cancel() {
    if (this.busy()) return;
    this.opened.set(false);
    setTimeout(() => this.trigger?.nativeElement.focus());
  }

  refresh() { this.cancel(); this.reload.emit(); }

  remove() {
    if (!this.ready || this.busy() || this.changed() || this.confirmation !== this.campaign.name) return;
    this.error.set('');
    this.busy.set(true);
    this.api.deleteCampaign(this.campaign.id, this.confirmation, this.campaign.updatedAt).pipe(finalize(() => this.busy.set(false))).subscribe({
      next: () => void this.router.navigate(['/campaigns']),
      error: failure => { this.changed.set(failure.status === 409); this.error.set(apiError(failure)); }
    });
  }
}
