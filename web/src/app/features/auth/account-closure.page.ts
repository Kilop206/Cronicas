import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AccountClosure, ApiService, apiError } from '../../api';

@Component({ imports: [FormsModule, RouterLink], template: `
  <main class="page narrow">
    <a routerLink="/profile" class="back-link">← Meu perfil</a>
    <div class="page-heading"><h1>Encerrar conta</h1></div>
    @if (model(); as current) {
      @if (current.policy; as policy) {
        <section class="editor-panel">
          <h2>Tratamento dos dados</h2>
          <p>{{ policy.retention }}</p>
          <p>{{ policy.campaigns === 'archive' ? 'As campanhas que você administra serão arquivadas.' : 'Arquive as campanhas que você administra para poder encerrar a conta.' }}</p>
          <p>{{ policy.community === 'withdraw' ? 'As suas publicações comunitárias serão retiradas.' : 'As publicações continuarão acessíveis com autoria anonimizada.' }}</p>
          <p>Controlador {{ policy.controller }} · contato {{ policy.contact }}</p>
          <a routerLink="/profile">Exportar uma cópia dos meus dados</a>
        </section>
      } @else {
        <p>O encerramento está indisponível até que a política de tratamento de dados seja configurada.</p>
      }
      @if (current.pending; as request) {
        <form class="editor-panel" (ngSubmit)="confirm(request.id)" #form="ngForm">
          <h2>Confirmar identidade</h2>
          <label>Senha atual<input name="password" type="password" autocomplete="current-password" maxlength="128" [(ngModel)]="password" required></label>
          <label>Digite EXCLUIR para confirmar<input name="confirmation" [(ngModel)]="confirmation" maxlength="12" required></label>
          <div class="form-actions"><button type="button" class="text-link" [disabled]="busy()" (click)="cancel(request.id)">Cancelar solicitação</button>
            <button type="submit" class="button" [disabled]="busy() || !current.available || form.invalid || confirmation !== 'EXCLUIR'">Encerrar conta</button></div>
        </form>
      } @else if (current.available) { <button type="button" class="button secondary" [disabled]="busy()" (click)="request()">Solicitar encerramento</button> }
    }
    @if (error()) { <p class="form-error" role="alert">{{ error() }}</p> }
  </main>
` })
export class AccountClosurePage {
  readonly model = signal<AccountClosure | null>(null);
  readonly error = signal(''); readonly busy = signal(false);
  private readonly api = inject(ApiService);
  private readonly destroy = inject(DestroyRef);
  private readonly router = inject(Router);
  password = ''; confirmation = '';

  ngOnInit() { this.load(); }

  private load() {
    this.api.accountClosure().pipe(takeUntilDestroyed(this.destroy)).subscribe({ next: result => this.model.set(result), error: error => this.error.set(apiError(error)) });
  }

  request() { if (!this.busy()) this.perform(this.api.requestClosure()); }
  cancel(id: string) { if (!this.busy()) this.perform(this.api.cancelClosure(id)); }
  confirm(id: string) {
    if (this.busy() || this.confirmation !== 'EXCLUIR') return;
    this.perform(this.api.confirmClosure(id, this.password, this.confirmation), true);
  }

  private perform(request: ReturnType<ApiService['requestClosure']>, closes = false) {
    this.busy.set(true); this.error.set('');
    request.pipe(takeUntilDestroyed(this.destroy), finalize(() => { this.password = ''; this.busy.set(false); })).subscribe({
      next: () => {
        this.confirmation = '';
        if (closes) { this.api.user.set(null); void this.router.navigateByUrl('/'); }
        else this.load();
      }, error: error => this.error.set(apiError(error))
    });
  }
}
