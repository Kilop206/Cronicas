import { safeReturnUrl } from './core/return-url';
import { confirmDiscard, preventUnsavedUnload } from './core/unsaved-changes';
import { CommonModule, DOCUMENT } from '@angular/common';
import { Component, computed, DestroyRef, HostListener, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { finalize, Subscription } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiService, apiError, Campaign, Dashboard, Page } from './api';
import { InvitePanelComponent } from './features/campaigns/invite.page';
import { CampaignSystemPanelComponent } from './features/campaigns/campaign-system-panel.component';
import { MemberPanelComponent } from './features/campaigns/member-panel.component';
import { CampaignWorldPanelComponent } from './features/campaigns/campaign-world-panel.component';
import { FavoriteCharactersComponent } from './features/characters/favorite-characters.component';
import { UpcomingSessionsComponent } from './features/campaigns/upcoming-sessions.component';
import { WorkspaceNavComponent } from './layouts/workspace-nav.component';
import { CampaignModulesComponent } from './features/campaigns/campaign-modules.component';

@Component({ standalone: true, imports: [RouterLink], template: `
  <main class="landing">
    <header class="landing-header"><a routerLink="/" class="brand"><span class="brand-mark">C</span><span>crônicas</span></a><nav><a routerLink="/login">Entrar</a><a routerLink="/register" class="button button-small">Criar conta <span aria-hidden="true">↗</span></a></nav></header>
    <section class="hero" aria-labelledby="home-heading">
      <div class="hero-copy"><h1 id="home-heading">Seu caderno de campanha</h1><p>Prepare sessões, jogue com fichas digitais e registre as decisões da mesa.</p></div>
      <dl class="archive-index">
        <div><dt>Fichas</dt><dd>Crie personagens particulares ou reúna o elenco de uma campanha.</dd></div>
        <div><dt>Registros</dt><dd>Ligue sessões, pistas e missões para consultar durante o jogo.</dd></div>
        <div><dt>Escudo do mestre</dt><dd>Organize a iniciativa, role dados e revele pistas à mesa.</dd></div>
      </dl>
    </section>
  </main>` })
export class LandingPage {}

@Component({ standalone: true, imports: [CommonModule, FormsModule, RouterLink], template: `
  <main class="auth-page"><div class="auth-aside"><a routerLink="/" class="brand"><span class="brand-mark">C</span><span>crônicas</span></a><div><p>Campanhas, fichas e registros de mesa.</p></div></div><div class="auth-main"><div class="auth-box"><h1>{{ isRegister ? 'Criar conta' : 'Entrar' }}</h1><p *ngIf="returnUrl?.startsWith('/invites/')" class="room-note">Entre ou crie sua conta para aceitar o convite. Você voltará ao convite em seguida.</p><p *ngIf="sessionWarning()" class="room-note" role="status">Não foi possível verificar sua sessão anterior. O formulário de acesso continua disponível. {{ sessionWarning() }}</p><form (ngSubmit)="form.valid && submit()" #form="ngForm" [attr.aria-busy]="busy()"><label *ngIf="isRegister">Nome de exibição<input name="displayName" [(ngModel)]="displayName" required minlength="2" maxlength="80" autocomplete="name" placeholder="Como devemos chamar você?"></label><label>Email<input name="email" [(ngModel)]="email" (ngModelChange)="email = $event.trim()" required email type="email" maxlength="320" autocomplete="email" placeholder="seu@email.com"></label><label>Senha<input name="password" [(ngModel)]="password" required type="password" maxlength="128" [minlength]="isRegister ? 12 : 1" [autocomplete]="isRegister ? 'new-password' : 'current-password'" [placeholder]="isRegister ? 'Mínimo de 12 caracteres' : 'Sua senha'"></label><p class="form-error" role="alert" *ngIf="error()">{{ error() }}</p><button class="button full" [disabled]="form.invalid || busy()" type="submit">{{ busy() ? 'Aguarde...' : (isRegister ? 'Criar conta' : 'Entrar') }} <span aria-hidden="true">→</span></button></form><p *ngIf="isRegister" class="privacy-note">Consulte a <a routerLink="/privacy">Política de Privacidade</a> e os <a routerLink="/terms">Termos de Uso</a>, atualmente em validação. Seu nome será mostrado aos participantes das suas campanhas.</p><a *ngIf="!isRegister" routerLink="/forgot-password" class="forgot-link">Esqueceu a senha?</a><p class="auth-switch">{{ isRegister ? 'Já possui uma conta?' : 'Ainda não tem uma conta?' }} <a [routerLink]="isRegister ? '/login' : '/register'" [queryParams]="returnUrl ? { returnUrl: returnUrl } : {}">{{ isRegister ? 'Entrar' : 'Criar conta' }}</a></p></div></div></main>` })
export class AuthPage {
  private route = inject(ActivatedRoute); private router = inject(Router); private api = inject(ApiService);
  isRegister = this.route.snapshot.data['mode'] === 'register';
  returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
  displayName = ''; email = ''; password = ''; error = signal(''); busy = signal(false);
  sessionWarning() { return this.api.sessionCheckError(); }
  submit() {
    if (this.busy()) return;
    this.email = this.email.trim(); this.displayName = this.displayName.trim();
    this.error.set(''); this.busy.set(true);
    const request = this.isRegister ? this.api.register(this.displayName, this.email, this.password) : this.api.login(this.email, this.password);
    request.pipe(finalize(() => this.busy.set(false))).subscribe({ next: () => { const requested = this.route.snapshot.queryParamMap.get('returnUrl'); void this.router.navigateByUrl(safeReturnUrl(requested)); }, error: e => this.error.set(apiError(e)) });
  }
}

@Component({ standalone: true, imports: [CommonModule, FormsModule, RouterOutlet, RouterLink, RouterLinkActive, WorkspaceNavComponent], template: `
  <div class="app-shell" [class.compact]="collapsed()"><aside class="sidebar"><div class="side-top"><a routerLink="/dashboard" class="brand"><span class="brand-mark">C</span><span class="brand-name">crônicas</span></a><button class="icon-button collapse" type="button" (click)="collapsed.set(!collapsed())" [attr.aria-label]="collapsed() ? 'Expandir navegação' : 'Recolher navegação'">☰</button></div><div class="workspace-label">SEU ESPAÇO</div><nav class="side-nav" aria-label="Navegação principal"><a aria-label="Visão geral" routerLink="/dashboard" routerLinkActive="active" ariaCurrentWhenActive="page"><span class="nav-icon" aria-hidden="true">◫</span><span class="nav-text">Visão geral</span></a><a aria-label="Pesquisa" routerLink="/search" routerLinkActive="active" ariaCurrentWhenActive="page"><span class="nav-icon" aria-hidden="true">⌕</span><span class="nav-text">Pesquisa</span></a><a aria-label="Campanhas" routerLink="/campaigns" routerLinkActive="active" ariaCurrentWhenActive="page" [routerLinkActiveOptions]="{exact: false}"><span class="nav-icon" aria-hidden="true">◈</span><span class="nav-text">Campanhas</span></a><a aria-label="Minhas fichas" routerLink="/characters" routerLinkActive="active" ariaCurrentWhenActive="page"><span class="nav-icon" aria-hidden="true">▤</span><span class="nav-text">Minhas fichas</span></a><a aria-label="Universos" routerLink="/worlds" routerLinkActive="active" ariaCurrentWhenActive="page"><span class="nav-icon" aria-hidden="true">◎</span><span class="nav-text">Universos</span></a><a aria-label="Sistemas" routerLink="/systems" routerLinkActive="active" ariaCurrentWhenActive="page"><span class="nav-icon" aria-hidden="true">◇</span><span class="nav-text">Sistemas</span></a></nav><app-workspace-nav /><div class="side-spacer"></div><div class="side-bottom"><a aria-label="Preferências" routerLink="/settings" routerLinkActive="active" ariaCurrentWhenActive="page" class="side-link"><span class="nav-icon" aria-hidden="true">⚙</span><span class="nav-text">Preferências</span></a><a routerLink="/profile" class="account" aria-label="Meu perfil"><span class="avatar">{{ initials() }}<img *ngIf="api.user()?.avatarUrl && api.user()?.avatarUrl !== brokenAvatar()" [src]="api.user()?.avatarUrl" (error)="brokenAvatar.set(api.user()?.avatarUrl || '')" alt=""></span><span class="account-text"><strong>{{ api.user()?.displayName }}</strong><small>Meu perfil</small></span><span class="account-chevron">›</span></a></div></aside><div class="shell-main"><header class="topbar"><form class="top-search" (submit)="searchCampaigns($event)"><span aria-hidden="true">⌕</span><input id="workspace-search" type="search" name="globalSearch" aria-keyshortcuts="Control+k Meta+k" [(ngModel)]="searchTerm" placeholder="Buscar no arquivo" aria-label="Buscar no arquivo"><button type="submit" aria-label="Buscar">↗</button></form><div class="topbar-actions"><a routerLink="/campaigns/new" class="button button-small">+ Nova campanha</a></div></header><div class="mobile-bar"><a routerLink="/dashboard" class="brand"><span class="brand-mark">C</span><span>crônicas</span></a><app-workspace-nav [mobile]="true" /><details class="mobile-site-menu" #mobileMenu><summary>Menu</summary><nav aria-label="Navegação principal móvel"><a routerLink="/dashboard" (click)="mobileMenu.open = false">Visão geral</a><a routerLink="/search" (click)="mobileMenu.open = false">Pesquisa</a><a routerLink="/campaigns" (click)="mobileMenu.open = false">Campanhas</a><a routerLink="/characters" (click)="mobileMenu.open = false">Minhas fichas</a><a routerLink="/worlds" (click)="mobileMenu.open = false">Universos</a><a routerLink="/systems" (click)="mobileMenu.open = false">Sistemas</a><a routerLink="/profile" (click)="mobileMenu.open = false">Perfil</a><a routerLink="/settings" (click)="mobileMenu.open = false">Preferências</a></nav></details></div><router-outlet /></div></div>` })
export class ShellComponent {
  @HostListener('document:keydown', ['$event']) openSearch(event: KeyboardEvent) {
    if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== 'k') return;
    event.preventDefault();
    const input = this.document.getElementById('workspace-search');
    if (input instanceof HTMLInputElement && input.offsetWidth) input.focus();
    else void this.router.navigate(['/search']);
  }
  private document = inject(DOCUMENT);
  @HostListener('document:keydown.escape') closeMobileMenu() { const menu = this.document.querySelector<HTMLDetailsElement>('.mobile-site-menu[open]'); if (menu) { menu.open = false; menu.querySelector('summary')?.focus(); } }
  api = inject(ApiService); private router = inject(Router); collapsed = signal(false); brokenAvatar = signal(''); searchTerm = '';
  initials = computed(() => this.api.user()?.displayName?.slice(0, 2).toUpperCase() || 'CR');
  searchCampaigns(event: Event) { event.preventDefault(); this.router.navigate(['/search'], { queryParams: { q: this.searchTerm.trim() || null } }); }
}

@Component({ standalone: true, imports: [CommonModule, RouterLink, FavoriteCharactersComponent, UpcomingSessionsComponent], template: `
  <main class="page dashboard"><div class="page-heading"><div><span class="overline">BEM-VINDO AO SEU ARQUIVO</span><h1>Boa jornada, <em>{{ firstName() }}.</em></h1><p>Suas histórias estão esperando por você.</p></div><span class="heading-ornament" aria-hidden="true">✧</span></div><div *ngIf="loading()" class="loading" role="status">Abrindo seu arquivo...</div><div *ngIf="error()" class="notice error" role="alert">{{ error() }} <button (click)="load()">Tentar novamente</button></div><ng-container *ngIf="data() as dashboard"><div class="dashboard-stats"><div><span class="stat-number">{{ dashboard.totalCampaigns }}</span><span class="stat-label">CAMPANHAS NO ARQUIVO</span></div><div><span class="stat-number">{{ dashboard.activeCampaigns }}</span><span class="stat-label">HISTÓRIAS EM ANDAMENTO</span></div><div class="stat-quote">“Toda grande história começa com alguém abrindo a primeira página.”</div></div><div class="section-heading"><div><span class="overline">SUA ESTANTE</span><h2>Campanhas recentes</h2></div><a routerLink="/campaigns" class="text-link">Ver todas <span aria-hidden="true">→</span></a></div><div *ngIf="!dashboard.recentCampaigns.length" class="empty-state"><div class="empty-art" aria-hidden="true">✦</div><h3>Sua primeira história começa aqui</h3><p>Crie uma campanha para reunir sua mesa e construir um universo que vale a pena lembrar.</p><a routerLink="/campaigns/new" class="button">Criar campanha <span aria-hidden="true">→</span></a></div><div *ngIf="dashboard.recentCampaigns.length" class="campaign-grid"><a *ngFor="let campaign of dashboard.recentCampaigns" [routerLink]="['/campaigns', campaign.id]" class="campaign-card" [style.--campaign-accent]="campaign.accentColor"><div class="card-art"><span class="card-rune">✧</span><span class="card-status">{{ statusLabel(campaign.status) }}</span></div><div class="card-body"><span class="card-overline">{{ campaign.role === 'owner' ? 'SUA CAMPANHA' : 'CAMPANHA' }}</span><h3>{{ campaign.name }}</h3><p>{{ campaign.description || 'Uma nova história está tomando forma.' }}</p><div class="card-footer"><span>Atualizada {{ campaign.updatedAt | date:'dd/MM/yyyy' }}</span><span aria-hidden="true">↗</span></div></div></a></div><app-upcoming-sessions [sessions]="dashboard.upcomingSessions" /><app-favorite-characters [characters]="dashboard.favoriteCharacters" /><div class="next-chapter"><span class="overline">O PRÓXIMO CAPÍTULO</span><div><h3>Uma nova ideia na mesa?</h3><a routerLink="/campaigns/new" class="text-link">Criar campanha <span aria-hidden="true">→</span></a></div></div></ng-container></main>` })
export class DashboardPage implements OnInit {
  private api = inject(ApiService); data = signal<Dashboard | null>(null); loading = signal(true); error = signal('');
  firstName = computed(() => this.api.user()?.displayName?.split(' ')[0] || 'aventureiro');
  ngOnInit() { this.load(); }
  load() { this.loading.set(true); this.error.set(''); this.api.dashboard().pipe(finalize(() => this.loading.set(false))).subscribe({ next: value => this.data.set(value), error: e => this.error.set(apiError(e)) }); }
  statusLabel(status: string) { return status === 'active' ? 'EM ANDAMENTO' : status === 'paused' ? 'PAUSADA' : status === 'completed' ? 'CONCLUÍDA' : status === 'archived' ? 'ARQUIVADA' : 'EM PLANEJAMENTO'; }
}

@Component({ standalone: true, imports: [CommonModule, FormsModule, RouterLink], template: `
  <main class="page"><div class="page-heading"><div><h1>Campanhas</h1></div><a routerLink="/campaigns/new" class="button">+ Nova campanha</a></div><div class="list-toolbar"><label class="search-field"><span aria-hidden="true">⌕</span><input name="search" maxlength="120" [(ngModel)]="search" (ngModelChange)="searchChanged()" placeholder="Buscar campanhas" aria-label="Buscar campanhas"></label><span>{{ page()?.total || 0 }} campanha(s)</span></div><div *ngIf="loading()" class="loading" role="status">Buscando campanhas...</div><div *ngIf="error()" class="notice error" role="alert">{{ error() }} <button (click)="load()">Tentar novamente</button></div><div *ngIf="page()?.items?.length" class="campaign-list"><a *ngFor="let campaign of page()?.items" [routerLink]="['/campaigns', campaign.id]" class="campaign-row"><span class="row-emblem" [style.--campaign-accent]="campaign.accentColor">✧</span><span class="row-main"><strong>{{ campaign.name }}</strong><small>{{ campaign.description || 'Sem descrição' }}</small></span><span class="row-status">{{ statusLabel(campaign.status) }}</span><span class="row-arrow">↗</span></a></div><div *ngIf="!loading() && !error() && !page()?.items?.length" class="empty-state small"><h3>{{ search ? 'Nenhuma campanha encontrada' : 'Nenhuma campanha' }}</h3><p>{{ search ? 'Tente buscar por outro nome.' : 'Crie sua primeira campanha para começar.' }}</p><a *ngIf="!search" routerLink="/campaigns/new" class="button">Criar campanha</a></div><div class="pagination" *ngIf="(page()?.total || 0) > 20"><button [disabled]="loading() || currentPage === 1" (click)="changePage(-1)">Anterior</button><span>Página {{ currentPage }}</span><button [disabled]="loading() || currentPage * 20 >= (page()?.total || 0)" (click)="changePage(1)">Próxima</button></div></main>` })
export class CampaignsPage extends DashboardPage {
  private campaignApi = inject(ApiService); private route = inject(ActivatedRoute); private router = inject(Router); private destroyRef = inject(DestroyRef);
  page = signal<Page<Campaign> | null>(null); search = ''; currentPage = 1; private timer?: ReturnType<typeof setTimeout>; private request?: Subscription;
  constructor() { super(); this.destroyRef.onDestroy(() => { clearTimeout(this.timer); this.request?.unsubscribe(); }); }
  override ngOnInit() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      clearTimeout(this.timer); this.search = (params.get('search') || '').slice(0, 120);
      const page = Number(params.get('page')); this.currentPage = Number.isSafeInteger(page) && page > 0 ? page : 1; this.load();
    });
  }
  override load() {
    this.request?.unsubscribe(); this.loading.set(true); this.error.set(''); this.page.set(null);
    this.request = this.campaignApi.campaigns(this.currentPage, this.search).pipe(finalize(() => this.loading.set(false))).subscribe({ next: value => this.page.set(value), error: e => this.error.set(apiError(e)) });
  }
  searchChanged() { clearTimeout(this.timer); this.timer = setTimeout(() => this.navigate(1, true), 250); }
  changePage(step: number) { if (!this.loading()) this.navigate(Math.max(1, this.currentPage + step)); }
  private navigate(page: number, replaceUrl = false) { void this.router.navigate([], { relativeTo: this.route, queryParams: { search: this.search.trim() || null, page: page > 1 ? page : null }, replaceUrl }); }
}

@Component({ standalone: true, imports: [CommonModule, FormsModule, RouterLink], template: `
  <main class="page narrow"><a routerLink="/campaigns" class="back-link">← Voltar para campanhas</a><div class="page-heading"><div><h1>Nova campanha</h1></div></div><form class="editor-panel" (ngSubmit)="form.valid && submit()" #form="ngForm" [attr.aria-busy]="busy()"><label>Nome da campanha <span class="required">*</span><input name="name" [(ngModel)]="name" required minlength="3" maxlength="120" placeholder="Ex.: O Farol das Sombras"></label><label>Descrição<textarea name="description" [(ngModel)]="description" maxlength="2000" rows="5" ></textarea></label><label>Cor da campanha<div class="color-row"><input type="color" name="accentColor" [(ngModel)]="accentColor" aria-label="Cor da campanha"><span>{{ accentColor }}</span></div></label><p class="form-error" role="alert" *ngIf="error()">{{ error() }}</p><div class="form-actions"><a routerLink="/campaigns" class="text-link">Cancelar</a><button type="submit" class="button" [disabled]="form.invalid || busy()">{{ busy() ? 'Criando...' : 'Criar campanha' }} <span aria-hidden="true">→</span></button></div></form></main>` })
export class CampaignFormPage {
  private created = false;
  private pending() { return !this.created && (this.busy() || !!this.name.trim() || !!this.description.trim()); }
  canLeave() { return confirmDiscard(this.pending()); }
  @HostListener('window:beforeunload', ['$event']) beforeUnload(event: BeforeUnloadEvent) { preventUnsavedUnload(event, this.pending()); }
  private api = inject(ApiService); private router = inject(Router);
  name = ''; description = ''; accentColor = '#b39a69'; error = signal(''); busy = signal(false);
  submit() { if (this.busy()) return; this.error.set(''); this.busy.set(true); this.api.createCampaign({ name: this.name, description: this.description, accentColor: this.accentColor }).pipe(finalize(() => this.busy.set(false))).subscribe({ next: campaign => { this.created = true; void this.router.navigate(['/campaigns', campaign.id]); }, error: e => this.error.set(apiError(e)) }); }
}

@Component({ standalone: true, imports: [CommonModule, FormsModule, RouterLink, InvitePanelComponent, CampaignModulesComponent, CampaignSystemPanelComponent, CampaignWorldPanelComponent, MemberPanelComponent], template: `
  <main class="page" *ngIf="campaign() as item"><a routerLink="/campaigns" class="back-link">← Todas as campanhas</a><div class="campaign-banner" [style.--campaign-accent]="item.accentColor"><span class="banner-rune">✧</span><span class="banner-id">CRÔNICA / {{ item.id.slice(0, 8).toUpperCase() }}</span></div><div class="campaign-title"><div><span class="overline">{{ statusLabel(item.status) }}</span><h1>{{ item.name }}</h1><p>{{ item.description || 'Esta história ainda não tem uma descrição.' }}</p></div><span class="role-badge">{{ item.role === 'owner' ? 'Proprietário' : item.role }}</span></div><div class="section-heading"><div><span class="overline">ESPAÇO DA CAMPANHA</span><h2>Seu workspace</h2></div></div><app-campaign-modules [campaignId]="item.id" /><app-invite-panel *ngIf="item.role === 'owner'" [campaignId]="item.id" /><app-campaign-system-panel [campaignId]="item.id" [systemId]="item.systemId" [role]="item.role" /><app-campaign-world-panel [campaignId]="item.id" [worldId]="item.worldId" [role]="item.role" /><app-member-panel [campaignId]="item.id" [role]="item.role" /><div *ngIf="item.role === 'owner'" class="editor-panel settings-panel"><div class="panel-heading"><span>CONFIGURAÇÕES</span><h2>Editar campanha</h2></div><form (ngSubmit)="save()" #form="ngForm"><label>Nome<input name="name" [(ngModel)]="name" required minlength="3" maxlength="120"></label><label>Descrição<textarea name="description" [(ngModel)]="description" maxlength="2000" rows="3"></textarea></label><label>Cor<div class="color-row"><input type="color" name="accentColor" [(ngModel)]="accentColor"><span>{{ accentColor }}</span></div></label><label>Status<select name="status" [(ngModel)]="status"><option value="planning">Em planejamento</option><option value="active">Em andamento</option><option value="paused">Pausada</option><option value="completed">Concluída</option><option value="archived">Arquivada</option></select></label><p class="form-error" *ngIf="error()" role="alert">{{ error() }}</p><p class="form-success" *ngIf="saved()" role="status">Alterações salvas.</p><button class="button" [disabled]="form.invalid || busy()">{{ busy() ? 'Salvando...' : 'Salvar alterações' }}</button></form></div></main><main class="page" *ngIf="loading()"><div class="loading" role="status">Abrindo a campanha...</div></main><main class="page" *ngIf="error() && !campaign()"><div class="notice error" role="alert">{{ error() }}</div><a routerLink="/campaigns" class="text-link">Voltar às campanhas</a></main>` })
export class CampaignDetailPage extends DashboardPage {
  private pending() { const item = this.campaign(); return !!item && (this.busy() || this.name !== item.name || this.description !== item.description || this.accentColor !== item.accentColor || this.status !== item.status); }
  canLeave() { return confirmDiscard(this.pending()); }
  @HostListener('window:beforeunload', ['$event']) beforeUnload(event: BeforeUnloadEvent) { preventUnsavedUnload(event, this.pending()); }
  private campaignApi = inject(ApiService); private route = inject(ActivatedRoute);
  campaign = signal<Campaign | null>(null); name = ''; description = ''; accentColor = '#b39a69'; status = 'planning'; busy = signal(false); saved = signal(false);
  override load() {
    this.loading.set(true); this.error.set('');
    this.campaignApi.campaign(this.route.snapshot.paramMap.get('id')!).pipe(finalize(() => this.loading.set(false))).subscribe({
      next: item => { this.campaign.set(item); this.name = item.name; this.description = item.description; this.accentColor = item.accentColor; this.status = item.status; },
      error: e => this.error.set(apiError(e))
    });
  }
  save() {
    const item = this.campaign(); if (!item || this.busy()) return;
    this.error.set(''); this.saved.set(false); this.busy.set(true);
    this.campaignApi.updateCampaign(item.id, { name: this.name, description: this.description, accentColor: this.accentColor }).subscribe({
      next: updated => {
        if (this.status !== item.status) this.campaignApi.setCampaignStatus(item.id, this.status).pipe(finalize(() => this.busy.set(false))).subscribe({ next: () => { this.campaign.set({ ...updated, status: this.status }); this.saved.set(true); }, error: e => this.error.set(apiError(e)) });
        else { this.campaign.set(updated); this.saved.set(true); this.busy.set(false); }
      }, error: e => { this.error.set(apiError(e)); this.busy.set(false); }
    });
  }
}

@Component({ standalone: true, imports: [CommonModule, FormsModule], template: `
  <main class="page narrow"><div class="page-heading"><div><span class="overline">SUA IDENTIDADE</span><h1>Meu perfil</h1><p>Como sua mesa conhece você.</p></div></div><div class="editor-panel"><div class="profile-hero"><span class="avatar large">{{ api.user()?.displayName?.slice(0, 2)?.toUpperCase() }}<img *ngIf="api.user()?.avatarUrl && api.user()?.avatarUrl !== brokenAvatar()" [src]="api.user()?.avatarUrl" (error)="brokenAvatar.set(api.user()?.avatarUrl || '')" alt=""></span><div><h2>{{ api.user()?.displayName }}</h2><span>{{ api.user()?.email }}</span></div></div><form (ngSubmit)="save()" #form="ngForm"><label>Nome de exibição<input autocomplete="name" name="name" [(ngModel)]="name" required minlength="2" maxlength="80"></label><p class="privacy-note">Seu nome e avatar podem ser vistos pelos participantes da mesa. Imagens externas são carregadas do provedor informado.</p><label>URL HTTPS do avatar<input name="avatarUrl" [(ngModel)]="avatarUrl" type="url" maxlength="2048" placeholder="https://..."></label><label>Biografia<textarea name="bio" [(ngModel)]="bio" maxlength="1000" rows="4" placeholder="Conte um pouco sobre você..."></textarea></label><p class="form-error" *ngIf="error()" role="alert">{{ error() }}</p><p class="form-success" *ngIf="saved()" role="status">Perfil atualizado.</p><button class="button" [disabled]="form.invalid || busy()">{{ busy() ? 'Salvando...' : 'Salvar perfil' }}</button></form></div><section class="editor-panel profile-export"><div class="panel-heading"><span>SEUS DADOS</span><h2>Levar uma cópia</h2></div><p>Baixe um arquivo JSON com seu perfil, personagens, textos e atividades criados por você. Chaves de sessão, senha e links privados de OBS não entram no arquivo. O arquivo contém dados privados: guarde-o em local seguro.</p><p class="form-success" role="status" *ngIf="exported()">Arquivo preparado para download.</p><button type="button" class="button secondary" [disabled]="busy()" (click)="exportData()">{{ busy() ? 'Preparando...' : 'Exportar meus dados' }}</button></section></main>` })
export class ProfilePage {
  private pending() { const user = this.api.user(); return this.busy() || this.name !== (user?.displayName || '') || this.bio !== (user?.bio || '') || this.avatarUrl !== (user?.avatarUrl || ''); }
  canLeave() { return confirmDiscard(this.pending()); }
  @HostListener('window:beforeunload', ['$event']) beforeUnload(event: BeforeUnloadEvent) { preventUnsavedUnload(event, this.pending()); }
  api = inject(ApiService); private document = inject(DOCUMENT); name = this.api.user()?.displayName || ''; bio = this.api.user()?.bio || ''; avatarUrl = this.api.user()?.avatarUrl || ''; brokenAvatar = signal(''); error = signal(''); saved = signal(false); busy = signal(false); exported = signal(false);
  save() { if (this.busy()) return; this.error.set(''); this.saved.set(false); this.busy.set(true); this.api.updateProfile(this.name, this.bio, this.avatarUrl).pipe(finalize(() => this.busy.set(false))).subscribe({ next: user => { this.name = user.displayName; this.bio = user.bio || ''; this.avatarUrl = user.avatarUrl || ''; this.saved.set(true); }, error: e => this.error.set(apiError(e)) }); }
  exportData() { if (this.busy()) return; this.exported.set(false); this.error.set(''); this.busy.set(true); this.api.exportProfile().pipe(finalize(() => this.busy.set(false))).subscribe({ next: blob => { const url = URL.createObjectURL(blob); const link = this.document.createElement('a'); link.href = url; link.download = `cronicas-dados-${new Date().toISOString().slice(0, 10)}.json`; link.click(); this.exported.set(true); setTimeout(() => URL.revokeObjectURL(url), 60000); }, error: e => this.error.set(apiError(e)) }); }
}

@Component({ standalone: true, imports: [RouterLink], template: `<main class="not-found"><a routerLink="/" class="brand"><span class="brand-mark">C</span><span>crônicas</span></a><h1>Página não encontrada</h1><a routerLink="/" class="button">Voltar ao início</a></main>` })
export class NotFoundPage {}
