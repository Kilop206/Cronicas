import { Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize, switchMap } from 'rxjs';
import { ApiService, Campaign, Character, PublicSheet, SheetManagement, SheetManagementInput, SheetTransfer, SheetVisibility, apiError } from '../../api';

@Component({
  selector: 'app-character-management', imports: [FormsModule, RouterLink],
  template: `
    <details class="obs-actions" (toggle)="opened($event)">
      <summary>Acesso e arquivamento</summary>
      @if (management(); as settings) {
        <button type="button" class="button button-small secondary" [disabled]="busy() || !available()"
          (click)="apply({ action: settings.archivedAt ? 'unarchive' : 'archive' })">{{ settings.archivedAt ? 'Desarquivar ficha' : 'Arquivar ficha' }}</button>
        @if (settings.canChangeVisibility ?? settings.personal) {
          <form (ngSubmit)="apply({ action: 'visibility', mode: visibility, biography })">
            <label>Visibilidade<select name="visibility" [(ngModel)]="visibility" [disabled]="busy() || !available()">
              <option value="private">Privada</option>
              @if (item().campaignId) { <option value="campaign">Apenas para a campanha</option> }
              <option value="public">Pública</option>
            </select></label>
            @if (visibility === 'public') {
              <label>Descrição pública<textarea name="biography" [(ngModel)]="biography" rows="3" maxlength="3000"></textarea></label>
              <p class="form-hint">Qualquer pessoa com o link pode ver o nome, o retrato, os recursos e a descrição pública.</p>
            } @else if (visibility === 'campaign') {
              <p class="form-hint">Apenas participantes da campanha podem acessar a ficha.</p>
            } @else {
              <p class="form-hint">{{ item().campaignId ? 'Apenas você pode acessar a ficha.' : 'Apenas você e as contas com acesso individual podem abrir a ficha.' }}</p>
            }
            <button type="submit" class="button button-small" [disabled]="busy() || !available()">Salvar visibilidade</button>
            @if (settings.published && !settings.archivedAt) { <a [routerLink]="['/fichas-publicas', item().id]" target="_blank" rel="noopener">Abrir ficha pública</a> }
          </form>
        } @else {
          <p>Visibilidade: {{ settings.visibility === 'public' ? 'Pública' : 'Apenas para a campanha' }}.</p>
        }
        @if (settings.personal) {
          <h3>Compartilhamento individual</h3>
          @for (grant of settings.grants; track grant.userId) {
            <div class="sheet-read-row"><span>{{ grant.displayName }} · {{ grant.role === 'reader' ? 'Leitura' : 'Edição' }}</span>
              <button class="text-link" type="button" (click)="apply({ action: 'revoke', target: grant.userId })" [disabled]="busy() || !available()">Revogar</button>
            </div>
          }
          <form (ngSubmit)="apply({ action: 'grant', email, mode: permission })" #grantForm="ngForm">
            <label>Email da conta<input type="email" name="grantEmail" [(ngModel)]="email" required email maxlength="320"></label>
            <label>Permissão<select name="permission" [(ngModel)]="permission"><option value="reader">Leitura</option><option value="editor">Edição da ficha</option></select></label>
            <button type="submit" class="button button-small" [disabled]="grantForm.invalid || busy() || !available()">Salvar acesso</button>
          </form>
          <details>
            <summary>Transferir propriedade</summary>
            <p>A pessoa precisa aceitar a transferência. As anotações pessoais atuais ficam disponíveis na exportação da sua conta.</p>
            <form (ngSubmit)="apply({ action: 'offer-transfer', email: transferEmail })" #transferForm="ngForm">
              <label>Email de quem receberá a ficha<input name="transferEmail" type="email" [(ngModel)]="transferEmail" required email maxlength="320"></label>
              <button type="submit" class="button button-small" [disabled]="transferForm.invalid || busy() || !available()">Solicitar transferência</button>
              @if (settings.transferPending) { <button type="button" class="text-link" [disabled]="busy() || !available()" (click)="apply({ action: 'cancel-transfer' })">Cancelar transferência pendente</button> }
            </form>
          </details>
          <details>
            <summary>Vincular a uma campanha</summary>
            <p>A ficha passará a ser acessível aos participantes. O vínculo encerra o acesso individual e arquiva as anotações pessoais na sua exportação.</p>
            <form (ngSubmit)="searchCampaigns()">
              <label>Buscar campanha por nome<input name="campaignSearch" [(ngModel)]="campaignSearch" maxlength="120"></label>
              <button type="submit" class="button button-small secondary" [disabled]="busy()">Buscar</button>
            </form>
            @if (campaigns().length) {
              <form (ngSubmit)="apply({ action: 'link', target: campaign, confirmation })">
                <label>Campanha<select name="campaign" [(ngModel)]="campaign" required><option value="">Selecione</option>@for (choice of campaigns(); track choice.id) { <option [value]="choice.id">{{ choice.name }}</option> }</select></label>
                <label>Digite o nome da ficha<input name="confirmation" [(ngModel)]="confirmation" maxlength="120" required></label>
                <button type="submit" class="button button-small" [disabled]="!campaign || confirmation !== item().name || busy() || !available()">Vincular ficha</button>
              </form>
            }
          </details>
        }
      }
      @if (error()) { <p role="alert" class="form-error">{{ error() }}</p> }
      @if (message()) { <p role="status">{{ message() }}</p> }
    </details>
  `
})
export class CharacterManagementComponent {
  readonly item = input.required<Character>();
  readonly available = input(false);
  readonly changed = output<void>();
  readonly management = signal<SheetManagement | null>(null);
  readonly error = signal('');
  readonly message = signal('');
  readonly busy = signal(false);
  readonly campaigns = signal<Campaign[]>([]);
  private readonly api = inject(ApiService);
  private readonly destroy = inject(DestroyRef);
  visibility: SheetVisibility = 'private'; biography = ''; email = ''; permission = 'reader'; transferEmail = '';
  campaignSearch = ''; campaign = ''; confirmation = '';

  opened(event: Event) {
    if (!(event.target as HTMLDetailsElement).open) return;
    this.reload();
  }

  private reload() {
    this.api.sheetManagement(this.item().id).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: model => {
        this.management.set(model);
        this.biography = model.biography;
        this.visibility = model.visibility ?? (model.published ? 'public' : this.item().campaignId ? 'campaign' : 'private');
      },
      error: error => this.error.set(apiError(error))
    });
  }

  apply(input: Omit<SheetManagementInput, 'version'>) {
    const model = this.management();
    const current = this.item();
    if (!model || this.busy() || !this.available()) return;
    this.busy.set(true); this.error.set(''); this.message.set('');
    this.api.changeSheetManagement(current.id, { ...input, version: current.version })
      .pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false))).subscribe({
        next: () => { this.message.set('Configuração salva.'); this.changed.emit(); if (input.action !== 'link') this.reload(); },
        error: error => { this.error.set(apiError(error)); if (error?.status === 409) this.changed.emit(); }
      });
  }

  searchCampaigns() {
    if (this.busy()) return;
    this.busy.set(true); this.error.set(''); this.message.set('');
    this.api.campaigns(1, this.campaignSearch.trim()).pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false))).subscribe({
      next: page => { this.campaign = ''; const choices = page.items.filter(item => item.role !== 'spectator' && item.status !== 'archived'); this.campaigns.set(choices); if (!choices.length) this.message.set('Nenhuma campanha disponível com esse nome.'); },
      error: error => this.error.set(apiError(error))
    });
  }
}

@Component({
  selector: 'app-sheet-transfers', imports: [FormsModule],
  template: `
    @if (offers().length) {
      <section aria-label="Transferências recebidas">
        <h2>Transferências recebidas</h2>
        @for (offer of offers(); track offer.id) {
          <details class="obs-actions"><summary>{{ offer.name }} · {{ offer.owner }}</summary>
            <label>Digite o nome da ficha<input [(ngModel)]="confirmations[offer.id]" maxlength="120"></label>
            <button type="button" class="button button-small" [disabled]="busy() || confirmations[offer.id] !== offer.name" (click)="respond(offer, true)">Aceitar propriedade</button>
            <button type="button" class="text-link" [disabled]="busy()" (click)="respond(offer, false)">Recusar</button>
          </details>
        }
      </section>
    }
    @if (error()) { <p class="form-error" role="alert">{{ error() }}</p> }
  `
})
export class SheetTransfersComponent {
  readonly accepted = output<void>();
  readonly offers = signal<SheetTransfer[]>([]);
  readonly error = signal('');
  readonly busy = signal(false);
  private readonly api = inject(ApiService);
  private readonly destroy = inject(DestroyRef);
  confirmations: Record<string, string> = {};

  ngOnInit() { this.refresh(); }

  private refresh() {
    this.api.sheetTransfers().pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: offers => this.offers.set(offers), error: error => { if (error?.status !== 404) this.error.set(apiError(error)); }
    });
  }

  respond(offer: SheetTransfer, accept: boolean) {
    if (this.busy()) return;
    this.busy.set(true); this.error.set('');
    this.api.changeSheetManagement(offer.id, { action: accept ? 'accept-transfer' : 'decline-transfer', version: offer.version, confirmation: this.confirmations[offer.id] })
      .pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false))).subscribe({
        next: () => { this.refresh(); if (accept) this.accepted.emit(); },
        error: error => { this.error.set(apiError(error)); this.refresh(); }
      });
  }
}

@Component({
  imports: [RouterLink],
  template: `
    <main class="page narrow">
      <a routerLink="/" class="back-link">Crônicas</a>
      @if (sheet(); as view) {
        <article class="editor-panel"><div class="page-heading"><h1>{{ view.name }}</h1></div>
          @if (view.hasPortrait || view.portraitUrl) { <img [src]="view.hasPortrait ? imagePath + '/portrait' : view.portraitUrl" alt="Retrato" style="max-width: min(100%, 24rem); max-height: 24rem"> }
          @if (view.hasToken) { <img [src]="imagePath + '/token'" alt="Token" style="max-width: 5rem; max-height: 5rem"> }
          <p class="narrative-body">{{ view.biography }}</p>
          <dl><dt>Vida</dt><dd>{{ view.health }} / {{ view.maxHealth }}</dd><dt>Sanidade</dt><dd>{{ view.sanity }} / {{ view.maxSanity }}</dd><dt>Recurso</dt><dd>{{ view.mana }} / {{ view.maxMana }}</dd></dl>
        </article>
      } @else if (error()) { <p role="alert">{{ error() }}</p> }
      @else { <p role="status">Abrindo ficha…</p> }
    </main>
  `
})
export class PublicSheetPage {
  readonly sheet = signal<PublicSheet | null>(null);
  imagePath = '';
  readonly error = signal('');
  constructor() {
    const api = inject(ApiService);
    inject(ActivatedRoute).paramMap.pipe(switchMap(params => { const id = params.get('id')!; this.imagePath = `/api/public/sheets/${id}/images`; return api.publicSheet(id); }), takeUntilDestroyed()).subscribe({
      next: sheet => this.sheet.set(sheet), error: error => this.error.set(error?.status === 404 ? 'Ficha pública indisponível.' : apiError(error))
    });
  }
}
