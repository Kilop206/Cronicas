import { CatalogItem, systemLabels } from './features/rpg-systems/system-comparison';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Workspace, Chronicle, roles, statuses, master, Space, SheetRow, fold } from './core/workspace';
import { Cover, Icon } from './layouts/ui';
import { safeReturnUrl } from './core/return-url';
import { confirmDiscard, preventUnsavedUnload } from './core/unsaved-changes';
import { CommonModule, DOCUMENT } from '@angular/common';
import { Component, DestroyRef, HostListener, inject, OnInit, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize, forkJoin, of } from 'rxjs';
import { ApiService, apiError, Campaign, Dashboard } from './api';
import { InvitePanelComponent } from './features/campaigns/invite.page';
import { CampaignSystemPanelComponent } from './features/campaigns/campaign-system-panel.component';
import { MemberPanelComponent } from './features/campaigns/member-panel.component';
import { CampaignDeletionComponent } from './features/campaigns/campaign-deletion.component';
import { CampaignWorldPanelComponent } from './features/campaigns/campaign-world-panel.component';
import { FavoriteCharactersComponent } from './features/characters/favorite-characters.component';
import { UpcomingSessionsComponent } from './features/campaigns/upcoming-sessions.component';
import { Groups } from './features/campaigns/groups.component';
import { narrativeHeading } from './features/session/narrative-sections';

@Component({
  standalone: true,
  imports: [RouterLink],
  template: ` <main class="landing">
    <header class="landing-header">
      <a routerLink="/" class="brand"><span class="brand-mark">C</span><span>crônicas</span></a>
      <nav>
        <a routerLink="/login">Entrar</a
        ><a routerLink="/register" class="button button-small">Criar conta <span aria-hidden="true">↗</span></a>
      </nav>
    </header>
    <section class="hero" aria-labelledby="home-heading">
      <div class="hero-copy">
        <h1 id="home-heading">Seu caderno de campanha</h1>
        <p>Prepare sessões, jogue com fichas digitais e registre as decisões da mesa.</p>
      </div>
      <dl class="archive-index">
        <div>
          <dt>Fichas</dt>
          <dd>Crie personagens particulares ou reúna o elenco de uma campanha.</dd>
        </div>
        <div>
          <dt>Registros</dt>
          <dd>Ligue sessões, pistas e missões para consultar durante o jogo.</dd>
        </div>
        <div>
          <dt>Escudo do mestre</dt>
          <dd>Organize a iniciativa, role dados e revele pistas à mesa.</dd>
        </div>
      </dl>
    </section>
  </main>`,
})
export class LandingPage {}

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: ` <main class="auth-page">
    <div class="auth-aside">
      <a routerLink="/" class="brand"><span class="brand-mark">C</span><span>crônicas</span></a>
      <div><p>Campanhas, fichas e registros de mesa.</p></div>
    </div>
    <div class="auth-main">
      <div class="auth-box">
        <h1>{{ isRegister ? 'Criar conta' : 'Entrar' }}</h1>
        <p *ngIf="returnUrl?.startsWith('/invites/')" class="room-note">
          Entre ou crie sua conta para aceitar o convite. Você voltará ao convite em seguida.
        </p>
        <p *ngIf="sessionWarning()" class="room-note" role="status">
          Não foi possível verificar sua sessão anterior. O formulário de acesso continua disponível.
          {{ sessionWarning() }}
        </p>
        <form (ngSubmit)="form.valid && submit()" #form="ngForm" [attr.aria-busy]="busy()">
          <label *ngIf="isRegister"
            >Nome de exibição<input
              name="displayName"
              [(ngModel)]="displayName"
              required
              minlength="2"
              maxlength="80"
              autocomplete="name"
              placeholder="Como devemos chamar você?" /></label
          ><label
            >Email<input
              name="email"
              [(ngModel)]="email"
              (ngModelChange)="email = $event.trim()"
              required
              email
              type="email"
              maxlength="320"
              autocomplete="email"
              placeholder="seu@email.com" /></label
          ><label
            >Senha<input
              name="password"
              [(ngModel)]="password"
              required
              type="password"
              maxlength="128"
              [minlength]="isRegister ? 12 : 1"
              [autocomplete]="isRegister ? 'new-password' : 'current-password'"
              [placeholder]="isRegister ? 'Mínimo de 12 caracteres' : 'Sua senha'"
          /></label>
          <p class="form-error" role="alert" *ngIf="error()">{{ error() }}</p>
          <button class="button full" [disabled]="form.invalid || busy()" type="submit">
            {{ busy() ? 'Aguarde...' : isRegister ? 'Criar conta' : 'Entrar' }}
            <span aria-hidden="true">→</span>
          </button>
        </form>
        <p *ngIf="isRegister" class="privacy-note">
          Consulte a <a routerLink="/privacy">Política de Privacidade</a> e os
          <a routerLink="/terms">Termos de Uso</a>, atualmente em validação. Seu nome será mostrado aos
          participantes das suas campanhas.
        </p>
        <a *ngIf="!isRegister" routerLink="/forgot-password" class="forgot-link">Esqueceu a senha?</a>
        <p class="auth-switch">
          {{ isRegister ? 'Já possui uma conta?' : 'Ainda não tem uma conta?' }}
          <a
            [routerLink]="isRegister ? '/login' : '/register'"
            [queryParams]="returnUrl ? { returnUrl: returnUrl } : {}"
            >{{ isRegister ? 'Entrar' : 'Criar conta' }}</a
          >
        </p>
      </div>
    </div>
  </main>`,
})
export class AuthPage {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private api = inject(ApiService);
  isRegister = this.route.snapshot.data['mode'] === 'register';
  returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
  displayName = '';
  email = '';
  password = '';
  error = signal('');
  busy = signal(false);
  sessionWarning() {
    return this.api.sessionCheckError();
  }
  submit() {
    if (this.busy()) return;
    this.email = this.email.trim();
    this.displayName = this.displayName.trim();
    this.error.set('');
    this.busy.set(true);
    const request = this.isRegister
      ? this.api.register(this.displayName, this.email, this.password)
      : this.api.login(this.email, this.password);
    request.pipe(finalize(() => this.busy.set(false))).subscribe({
      next: () => {
        const requested = this.route.snapshot.queryParamMap.get('returnUrl');
        void this.router.navigateByUrl(safeReturnUrl(requested));
      },
      error: (e) => this.error.set(apiError(e)),
    });
  }
}

@Component({
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    Icon,
    Cover,
    UpcomingSessionsComponent,
    FavoriteCharactersComponent,
  ],
  template: ` <main class="page hub">
    <header class="page-heading">
      <h1>{{ listing ? 'Campanhas' : 'Visão geral' }}</h1>
      <div class="cr-actions">
        @if (!listing) {
          <a routerLink="/characters" [queryParams]="{ new: 1 }" class="button secondary"
            ><cr-icon name="sheet" />Nova ficha</a
          >
        }
        <a routerLink="/campaigns/new" class="button"><cr-icon name="plus" />Nova campanha</a>
      </div>
    </header>
    @if (loading()) {
      <div class="loading" role="status">Carregando campanhas…</div>
    } @else if (error()) {
      <div class="notice error" role="alert">
        {{ error() }} <button (click)="load()">Tentar novamente</button>
      </div>
    } @else if (space(); as value) {
      <div [class.hub-layout]="!listing">
        <section>
          @if (listing) {
            <div class="cr-filters">
              <label
                >Buscar campanhas<input
                  type="search"
                  name="search"
                  [(ngModel)]="search"
                  (ngModelChange)="searchChanged()"
                  maxlength="120"
                  placeholder="Nome ou sinopse"
              /></label>
              <label
                >Status<select [(ngModel)]="status" (ngModelChange)="filter()">
                  <option value="">Todos</option>
                  @for (st of statuses | keyvalue; track st.key) {
                    <option [value]="st.key">{{ st.value }}</option>
                  }
                </select></label
              >
              <label
                >Sistema<select [(ngModel)]="system" (ngModelChange)="filter()">
                  <option value="">Todos</option>
                  @for (name of systems(); track name) {
                    <option>{{ name }}</option>
                  }
                </select></label
              >
              <label
                >Ordenar por<select [(ngModel)]="sort" (ngModelChange)="filter()">
                  <option value="updated">Atividade recente</option>
                  <option value="name">Nome</option>
                  <option value="next">Próxima sessão</option>
                </select></label
              >
            </div>
          }
          <div class="cr-row">
            <div class="cr-actions">
              @for (
                item of [
                  ['', 'Todas'],
                  ['star', 'Favoritas'],
                  ['active', 'Ativas'],
                  ['planning', 'Planejamento'],
                ];
                track item[0]
              ) {
                <button class="chip" [attr.aria-pressed]="tab === item[0]" (click)="tab = item[0]; filter()">
                  {{ item[1] }}
                </button>
              }
            </div>
            <div class="cr-actions">
              <button class="tool" aria-label="Cartões" [attr.aria-pressed]="!list" (click)="view(false)">
                <cr-icon name="home" /></button
              ><button class="tool" aria-label="Lista" [attr.aria-pressed]="list" (click)="view(true)">
                <cr-icon name="list" />
              </button>
            </div>
          </div>
          @for (group of groups(); track group.name) {
            @if (group.items.length) {
              <div class="cr-row">
                <h2>{{ group.name }}</h2>
                <small>{{ group.items.length }}</small>
              </div>
              <div class="collection" [class.rows]="list">
                @for (c of group.items; track c.id) {
                  <article class="chronicle">
                    <a [routerLink]="['/campaigns', c.id]" class="chronicle-link">
                      <cr-cover [item]="c" />
                      <div class="card-copy">
                        <span class="eyebrow" [class.active-status]="c.status === 'active'"
                          >{{ statuses[c.status] }} · {{ roles[c.role] }}</span
                        >
                        <h3>{{ c.name }}</h3>
                        <span>{{ c.systemName || 'Ficha livre' }}</span>
                        <small>{{
                          c.nextSession
                            ? 'Próxima sessão · ' + (c.nextSession | date: 'dd/MM · HH:mm')
                            : 'Atualizada em ' + (c.updatedAt | date: 'dd/MM/yyyy')
                        }}</small>
                      </div>
                    </a>
                    <button
                      class="tool star"
                      [attr.aria-label]="'Favoritar ' + c.name"
                      [attr.aria-pressed]="favorite(c)"
                      (click)="ws.toggle('campaigns', c.id); tab === 'star' && filter()"
                    >
                      <cr-icon name="star" />
                    </button>
                    <div class="card-links">
                      <a [routerLink]="['/campaigns', c.id, 'characters']">Personagens</a
                      ><a [routerLink]="['/campaigns', c.id, master(c.role) ? 'screen' : 'sessions']">{{
                        master(c.role) ? 'Escudo do mestre' : 'Sessões'
                      }}</a>
                    </div>
                  </article>
                }
              </div>
            }
          }
          @if (!filtered.length) {
            <div class="empty-state small">
              @if (!value.campaigns.length) {
                <h2>Comece uma história</h2>
                <p>Crie uma campanha ou abra o convite enviado pelo mestre.</p>
                <a class="text-link" routerLink="/help">Guia para jogadores e mestres</a>
              } @else {
                <p>Nenhuma campanha corresponde aos filtros.</p>
                <button class="text-link" (click)="reset()">Mostrar todas</button>
              }
            </div>
          }
          @if (!listing && value.campaigns.length > 6) {
            <a routerLink="/campaigns" class="text-link">Todas as campanhas ({{ value.campaigns.length }})</a>
          }
          @if (listing && filtered.length > 20) {
            <div class="pagination">
              <button [disabled]="current === 1" (click)="move(-1)">Anterior</button
              ><span>Página {{ current }}</span
              ><button [disabled]="current * 20 >= filtered.length" (click)="move(1)">Próxima</button>
            </div>
          }
          @if (!listing && data(); as d) {
            <app-favorite-characters [characters]="d.favoriteCharacters" />
          }
        </section>
        @if (!listing && data(); as d) {
          <aside class="hub-aside">
            @if (d.upcomingSessions.length) {
              <app-upcoming-sessions [sessions]="d.upcomingSessions" />
            } @else {
              <h2>Próximas sessões</h2>
              <p class="muted">Nenhuma sessão agendada.</p>
            }
            @if (recent().length) {
              <h2>Fichas recentes</h2>
              @for (r of recent(); track r.id) {
                <a class="activity" [routerLink]="['/characters', r.id]"
                  >{{ r.name }}<small>{{ r.campaignName || r.systemName || 'Ficha pessoal' }}</small></a
                >
              }
            }
            @for (
              section of [
                { name: 'Missões recentes', items: value.quests },
                { name: 'Atividade recente', items: value.activity },
              ];
              track section.name
            ) {
              @if (section.items.length) {
                <h2>{{ section.name }}</h2>
                @for (e of section.items.slice(0, 4); track e.id) {
                  <a
                    class="activity"
                    [routerLink]="['/campaigns', e.campaignId, e.kind]"
                    [queryParams]="{ entry: e.id }"
                    >{{ e.title }}<small>{{ e.campaignName }} · {{ e.updatedAt | date: 'dd/MM' }}</small></a
                  >
                }
              }
            }
            <h2>Acesso rápido</h2>
            <a routerLink="/compendium" class="activity">Consultar compêndio</a
            ><a routerLink="/worlds" class="activity">Organizar universos</a
            ><a routerLink="/notifications" class="activity">Ver notificações</a>
          </aside>
        }
      </div>
    }
  </main>`,
})
export class DashboardPage implements OnInit {
  private api = inject(ApiService);
  ws = inject(Workspace);
  private routeInfo = inject(ActivatedRoute);
  listing = this.routeInfo.snapshot.routeConfig?.path === 'campaigns';
  roles = roles;
  statuses = statuses;
  master = master;
  data = signal<Dashboard | null>(null);
  space = signal<Space | null>(null);
  recent = signal<SheetRow[]>([]);
  loading = signal(true);
  error = signal('');
  list = this.ws.get('campaignView') === 'list';
  search = this.routeInfo.snapshot.queryParamMap.get('search') || '';
  current = 1;
  sort = 'updated';
  status = '';
  system = '';
  tab = '';
  filtered: Chronicle[] = [];
  ngOnInit() {
    this.load();
  }
  load() {
    this.loading.set(true);
    this.error.set('');
    forkJoin({
      space: this.ws.space(),
      data: this.listing ? of(null) : this.api.dashboard(),
      sheets: this.listing ? of([] as SheetRow[]) : this.ws.sheets(),
    })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (r) => {
          this.space.set(r.space);
          this.data.set(r.data);
          this.filter();
          const requested = Number(this.routeInfo.snapshot.queryParamMap.get('page'));
          if (
            this.listing &&
            Number.isSafeInteger(requested) &&
            requested > 0 &&
            requested <= Math.ceil(this.filtered.length / 20)
          )
            this.current = requested;
          const ids = this.ws.list('sheets');
          this.recent.set(
            r.sheets
              .filter((s) => ids.includes(s.id))
              .sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
              .slice(0, 4),
          );
        },
        error: (e) => this.error.set(apiError(e)),
      });
  }
  searchChanged() {
    this.filter();
    void this.navigation.navigate([], {
      relativeTo: this.routeInfo,
      replaceUrl: true,
      queryParams: { search: this.search || null },
    });
  }
  favorite(c: Chronicle) {
    return this.ws.list('campaigns').includes(c.id);
  }
  systems() {
    return [...new Set(this.space()?.campaigns.map((c) => c.systemName || 'Ficha livre'))];
  }
  filter() {
    this.current = 1;
    this.filtered = (this.space()?.campaigns || []).filter(
      (c) =>
        fold(c.name + ' ' + c.description).includes(fold(this.search)) &&
        (!this.status || c.status === this.status) &&
        (!this.system || (c.systemName || 'Ficha livre') === this.system) &&
        (!this.tab || (this.tab === 'star' ? this.favorite(c) : c.status === this.tab)),
    );
    if (this.sort === 'name') this.filtered.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    if (this.sort === 'next')
      this.filtered.sort((a, b) => (a.nextSession || 'z').localeCompare(b.nextSession || 'z'));
  }
  reset() {
    this.tab = this.status = this.search = this.system = '';
    this.filter();
  }
  private navigation = inject(Router);
  move(n: number) {
    this.current += n;
    void this.navigation.navigate([], {
      relativeTo: this.routeInfo,
      queryParams: { page: this.current, search: this.search || null },
    });
    window.scrollTo(0, 0);
  }
  view(list: boolean) {
    this.list = list;
    this.ws.set('campaignView', list ? 'list' : 'grid');
  }
  groups() {
    const rows = this.filtered.slice((this.current - 1) * 20, this.listing ? this.current * 20 : 6);
    return [
      { name: 'Como mestre', items: rows.filter((c) => master(c.role)) },
      { name: 'Como jogador', items: rows.filter((c) => c.role === 'player') },
      { name: 'Como espectador', items: rows.filter((c) => c.role === 'spectator') },
    ];
  }
}

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: ` <main class="page narrow">
    <a routerLink="/campaigns" class="back-link">← Voltar para campanhas</a>
    <div class="page-heading">
      <div><h1>Nova campanha</h1></div>
    </div>
    <form class="editor-panel" (ngSubmit)="form.valid && submit()" #form="ngForm" [attr.aria-busy]="busy()">
      <label
        >Nome da campanha <span class="required">*</span
        ><input
          name="name"
          [(ngModel)]="name"
          required
          minlength="3"
          maxlength="120"
          placeholder="Ex.: O Farol das Sombras" /></label
      ><label
        >Descrição<textarea
          name="description"
          [(ngModel)]="description"
          maxlength="2000"
          rows="5"
        ></textarea></label
      >
      <label>Sistema<select name="system" [(ngModel)]="systemId" [disabled]="catalogLoading() || busy()">
        <option value="">Ficha livre</option>
        <optgroup label="Sistemas do Crônicas">
          @for (item of catalog(); track item.id) {
            @if (item.ownerId === null && !item.projectId) { <option [attr.data-template]="item.templateId" [value]="item.id">{{systemLabels().get(item.id)}}</option> }
          }
        </optgroup>
        <optgroup label="Sistemas da comunidade">
          @for (item of catalog(); track item.id) {
            @if (item.projectId) { <option [value]="item.id">{{systemLabels().get(item.id)}}</option> }
          }
        </optgroup>
        <optgroup label="Meus sistemas">
          @for (item of catalog(); track item.id) {
            @if (item.ownerId !== null) { <option [value]="item.id">{{systemLabels().get(item.id)}}</option> }
          }
        </optgroup>
      </select></label>
      <small *ngIf="systemId">Depois de criar a campanha, configure os suplementos e as regras no painel de campanha.</small>
      <label
        >Cor da campanha
        <div class="color-row">
          <input
            type="color"
            name="accentColor"
            [(ngModel)]="accentColor"
            aria-label="Cor da campanha"
          /><span>{{ accentColor }}</span>
        </div></label
      >
      <p class="form-error" role="alert" *ngIf="error()">{{ error() }}</p>
      <div class="form-actions">
        <a routerLink="/campaigns" class="text-link">Cancelar</a
        ><button type="submit" class="button" [disabled]="form.invalid || busy() || catalogLoading()">
          {{ busy() ? 'Criando...' : 'Criar campanha' }} <span aria-hidden="true">→</span>
        </button>
      </div>
    </form>
  </main>`,
})
export class CampaignFormPage implements OnInit {
  readonly catalog = signal<CatalogItem[]>([]);
  readonly systemLabels = computed(() => systemLabels(this.catalog()));
  readonly catalogLoading = signal(true);
  private route = inject(ActivatedRoute);
  systemId = '';
  ngOnInit() {
    this.api.systemCatalog().pipe(finalize(() => this.catalogLoading.set(false))).subscribe({
      next: items => {
        this.catalog.set(items);
        const id = this.route.snapshot.queryParamMap.get('system');
        if (id && items.some(s => s.id === id)) this.systemId = id;
        else if (id) this.error.set('O sistema solicitado está indisponível. Confira a seleção antes de criar.');
      },
      error: e => this.error.set(apiError(e))
    });
  }
  private created = false;
  private pending() {
    return !this.created && (this.busy() || !!this.name.trim() || !!this.description.trim());
  }
  canLeave() {
    return confirmDiscard(this.pending());
  }
  @HostListener('window:beforeunload', ['$event']) beforeUnload(event: BeforeUnloadEvent) {
    preventUnsavedUnload(event, this.pending());
  }
  private api = inject(ApiService);
  private router = inject(Router);
  name = '';
  description = '';
  accentColor = '#b9828d';
  error = signal('');
  busy = signal(false);
  submit() {
    if (this.busy()) return;
    this.error.set('');
    this.busy.set(true);
    this.api
      .createCampaign({ systemId:this.systemId || null, name: this.name, description: this.description, accentColor: this.accentColor })
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: (campaign) => {
          this.created = true;
          void this.router.navigate(['/campaigns', campaign.id]);
        },
        error: (e) => this.error.set(apiError(e)),
      });
  }
}

@Component({
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    InvitePanelComponent,
    Groups,
    Cover,
    CampaignSystemPanelComponent,
    CampaignWorldPanelComponent,
    MemberPanelComponent,
    CampaignDeletionComponent,
  ],
  template: ` <main class="page" *ngIf="campaign() as item">
      <cr-cover class="banner-cover" [item]="overview()?.campaigns?.[0] || item" />
      <div class="campaign-title">
        <div>
          <span class="overline">{{ statusLabel(item.status) }} · {{ roles[item.role] }}</span>
          <h1>{{ item.name }}</h1>
          <p>{{ item.description }}</p>
        </div>
        @if (overview()?.campaigns?.[0]; as c) {
          <div>
            <b>{{ c.systemName || 'Ficha livre' }}</b>
            @if (c.nextSession) {
              <p>Próxima sessão · {{ c.nextSession | date: 'dd/MM/yyyy HH:mm' }}</p>
            }
          </div>
        }
      </div>
      <nav class="cr-actions section-tabs" aria-label="Seções da campanha">
        <a class="chip" [attr.aria-current]="!section ? 'page' : null" [routerLink]="['/campaigns', item.id]"
          >Visão geral</a
        >
        <a
          class="chip"
          [attr.aria-current]="section === 'members' ? 'page' : null"
          [routerLink]="['/campaigns', item.id, 'members']"
          >Participantes</a
        >
        @if (master(item.role)) {
          <a
            class="chip"
            [attr.aria-current]="section === 'settings' ? 'page' : null"
            [routerLink]="['/campaigns', item.id, 'settings']"
            >Configurações</a
          >
          <a class="button button-small" [routerLink]="['/campaigns', item.id, 'screen']">Abrir escudo</a>
        }
      </nav>
      @if (!section) {
        <div class="hub-layout">
          <section>
            <div class="cr-row">
              <h2>Personagens</h2>
              <a class="text-link" [routerLink]="['/campaigns', item.id, 'characters']">Ver fichas</a>
            </div>
            @if (cast(); as people) {
              <div class="collection">
                @for (c of people; track c.id) {
                  <a class="activity" [routerLink]="['/characters', c.id]"
                    >{{ c.name }}<small>{{ c.player }} · {{ c.health }}/{{ c.maxHealth }} PV</small></a
                  >
                } @empty {
                  <p>As fichas da campanha aparecerão aqui.</p>
                }
              </div>
            }
            @if (overview(); as o) {
              <h2>Missões recentes</h2>
              @for (e of o.quests; track e.id) {
                <a
                  class="activity"
                  [routerLink]="['/campaigns', item.id, e.kind]"
                  [queryParams]="{ entry: e.id }"
                  >{{ e.title }}</a
                >
              } @empty {
                <a class="text-link" [routerLink]="['/campaigns', item.id, 'quests']">Abrir missões</a>
              }
            }
          </section>
          <aside class="hub-aside">
            <h2>Últimos registros</h2>
            @if (overview(); as o) {
              @for (e of o.activity; track e.id) {
                <a
                  class="activity"
                  [routerLink]="['/campaigns', item.id, e.kind]"
                  [queryParams]="{ entry: e.id }"
                  >{{ e.title }}<small>{{ headings[e.kind] }} · {{ e.updatedAt | date: 'dd/MM' }}</small></a
                >
              } @empty {
                <a class="text-link" [routerLink]="['/campaigns', item.id, 'sessions']">Ir a sessões</a>
              }
            }
          </aside>
        </div>
      } @else if (section === 'members') {
        <app-member-panel [campaignId]="item.id" [role]="item.role" (updated)="participants.set($event)" />
        @if (master(item.role) && participants();as people) {
          <app-groups [id]="item.id" [participants]="people" />
        }
        <app-invite-panel *ngIf="item.role === 'owner'" [campaignId]="item.id" />
      } @else if (master(item.role)) {
        <app-campaign-system-panel [campaignId]="item.id" [systemId]="item.systemId" [role]="item.role" />
        <app-campaign-world-panel [campaignId]="item.id" [worldId]="item.worldId" [role]="item.role" />
        @if (item.role === 'owner' && overview()) {
          <form class="editor-panel" (ngSubmit)="saveCover(item.id)" #art="ngForm">
            <label
              >Capa da campanha<input
                name="cover"
                type="url"
                placeholder="https://"
                pattern="https://.+"
                maxlength="1500"
                [(ngModel)]="cover"
            /></label>
            <button class="button" [disabled]="busy() || art.invalid">Salvar capa</button
            ><span role="status">{{ coverStatus }}</span>
          </form>
        }
        <div *ngIf="item.role === 'owner'" class="editor-panel settings-panel">
          <div class="panel-heading">
            <span>CONFIGURAÇÕES</span>
            <h2>Editar campanha</h2>
          </div>
          <form (ngSubmit)="save()" #form="ngForm">
            <label>Nome<input name="name" [(ngModel)]="name" required minlength="3" maxlength="120" /></label
            ><label
              >Descrição<textarea
                name="description"
                [(ngModel)]="description"
                maxlength="2000"
                rows="3"
              ></textarea></label
            ><label
              >Cor
              <div class="color-row">
                <input type="color" name="accentColor" [(ngModel)]="accentColor" /><span>{{
                  accentColor
                }}</span>
              </div></label
            ><label
              >Status<select name="status" [(ngModel)]="status">
                <option value="planning">Em planejamento</option>
                <option value="active">Em andamento</option>
                <option value="paused">Pausada</option>
                <option value="completed">Concluída</option>
                <option value="archived">Arquivada</option>
              </select></label
            >
            <p class="form-error" *ngIf="error()" role="alert">{{ error() }}</p>
            <p class="form-success" *ngIf="saved()" role="status">Alterações salvas.</p>
            <button class="button" [disabled]="form.invalid || busy()">
              {{ busy() ? 'Salvando...' : 'Salvar alterações' }}
            </button>
          </form>
        </div>
        <app-campaign-deletion
          *ngIf="item.role === 'owner'"
          [campaign]="item"
          [ready]="!pending()"
          (reload)="load()"
        />
      } @else {
        <p role="alert">Esta seção requer permissão de mestre.</p>
      }
      @if (error() && (item.role !== 'owner' || section !== 'settings')) {
        <p role="alert">{{ error() }}</p>
      }
    </main>
    <main class="page" *ngIf="loading()"><div class="loading" role="status">Abrindo a campanha...</div></main>
    <main class="page" *ngIf="error() && !campaign()">
      <div class="notice error" role="alert">{{ error() }}</div>
      <a routerLink="/campaigns" class="text-link">Voltar às campanhas</a>
    </main>`,
})
export class CampaignDetailPage implements OnInit {
  participants=signal<import('./api').CampaignMember[]|null>(null);
  ws = inject(Workspace);
  loading = signal(true);
  error = signal('');
  master = master;
  roles = roles;
  statusLabel(status: string) {
    return statuses[status];
  }
  protected pending() {
    const item = this.campaign();
    return (
      !!item &&
      (this.busy() ||
        this.name !== item.name ||
        this.description !== item.description ||
        this.accentColor !== item.accentColor ||
        this.status !== item.status ||
        this.cover !== (this.overview()?.campaigns[0]?.coverUrl || ''))
    );
  }
  canLeave() {
    return confirmDiscard(this.pending());
  }
  @HostListener('window:beforeunload', ['$event']) beforeUnload(event: BeforeUnloadEvent) {
    preventUnsavedUnload(event, this.pending());
  }
  private campaignApi = inject(ApiService);
  private route = inject(ActivatedRoute);
  ngOnInit() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroy)).subscribe(() => this.load());
  }
  private destroy = inject(DestroyRef);
  section = this.route.snapshot.data['section'];
  overview = signal<Space | null>(null);
  cast = signal<SheetRow[] | null>(null);
  cover = '';
  coverStatus = '';
  headings = narrativeHeading;
  saveCover(id: string) {
    if (this.busy()) return;
    this.busy.set(true);
    this.coverStatus = '';
    this.ws
      .cover(id, this.cover)
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: () => {
          this.coverStatus = 'Capa salva.';
          this.refreshSpace(id);
        },
        error: (e) => (this.coverStatus = apiError(e)),
      });
  }
  refreshSpace(id: string) {
    this.ws.space(id).subscribe({
      next: (r) => {
        if (this.route.snapshot.paramMap.get('id') !== id) return;
        this.overview.set(r);
        this.cover = r.campaigns[0]?.coverUrl || '';
      },
      error: (e) => this.error.set(apiError(e)),
    });
    if (!this.section)
      this.ws.sheets(id).subscribe({
        next: (r) => {
          if (this.route.snapshot.paramMap.get('id') === id) this.cast.set(r.filter((x) => !x.archivedAt));
        },
        error: (e) => this.error.set(apiError(e)),
      });
  }
  campaign = signal<Campaign | null>(null);
  name = '';
  description = '';
  accentColor = '#b39a69';
  status = 'planning';
  busy = signal(false);
  saved = signal(false);
  load() {
    this.cover = this.coverStatus = '';
    this.saved.set(false);
    this.campaign.set(null);
    this.overview.set(null);
    this.cast.set(null);
    this.loading.set(true);
    this.error.set('');
    const id = this.route.snapshot.paramMap.get('id')!;
    this.campaignApi
      .campaign(id)
      .pipe(
        finalize(() => {
          if (this.route.snapshot.paramMap.get('id') === id) this.loading.set(false);
        }),
      )
      .subscribe({
        next: (item) => {
          if (item.id !== this.route.snapshot.paramMap.get('id')) return;
          this.refreshSpace(item.id);
          this.campaign.set(item);
          this.name = item.name;
          this.description = item.description;
          this.accentColor = item.accentColor;
          this.status = item.status;
        },
        error: (e) => this.error.set(apiError(e)),
      });
  }
  save() {
    const item = this.campaign();
    if (!item || this.busy()) return;
    this.error.set('');
    this.saved.set(false);
    this.busy.set(true);
    this.campaignApi
      .updateCampaign(item.id, {
        name: this.name,
        description: this.description,
        accentColor: this.accentColor,
      })
      .subscribe({
        next: (updated) => {
          if (this.status !== item.status)
            this.campaignApi
              .setCampaignStatus(item.id, this.status)
              .pipe(finalize(() => this.busy.set(false)))
              .subscribe({
                next: () => {
                  this.campaign.set({ ...updated, status: this.status });
                  this.saved.set(true);
                },
                error: (e) => this.error.set(apiError(e)),
              });
          else {
            this.campaign.set(updated);
            this.saved.set(true);
            this.busy.set(false);
          }
        },
        error: (e) => {
          this.error.set(apiError(e));
          this.busy.set(false);
        },
      });
  }
}

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: ` <main class="page narrow">
    <div class="page-heading">
      <div>
        <span class="overline">SUA IDENTIDADE</span>
        <h1>Meu perfil</h1>
        <p>Como sua mesa conhece você.</p>
      </div>
    </div>
    <div class="editor-panel">
      <div class="profile-hero">
        <span class="avatar large"
          >{{ api.user()?.displayName?.slice(0, 2)?.toUpperCase()
          }}<img
            *ngIf="api.user()?.avatarUrl && api.user()?.avatarUrl !== brokenAvatar()"
            [src]="api.user()?.avatarUrl"
            (error)="brokenAvatar.set(api.user()?.avatarUrl || '')"
            alt=""
        /></span>
        <div>
          <h2>{{ api.user()?.displayName }}</h2>
          <span>{{ api.user()?.email }}</span>
        </div>
      </div>
      <form (ngSubmit)="save()" #form="ngForm">
        <label
          >Nome de exibição<input
            autocomplete="name"
            name="name"
            [(ngModel)]="name"
            required
            minlength="2"
            maxlength="80"
        /></label>
        <p class="privacy-note">
          Seu nome e avatar podem ser vistos pelos participantes da mesa. Imagens externas são carregadas do
          provedor informado.
        </p>
        <label
          >URL HTTPS do avatar<input
            name="avatarUrl"
            [(ngModel)]="avatarUrl"
            type="url"
            maxlength="2048"
            placeholder="https://..." /></label
        ><label
          >Biografia<textarea
            name="bio"
            [(ngModel)]="bio"
            maxlength="1000"
            rows="4"
            placeholder="Conte um pouco sobre você..."
          ></textarea>
        </label>
        <p class="form-error" *ngIf="error()" role="alert">{{ error() }}</p>
        <p class="form-success" *ngIf="saved()" role="status">Perfil atualizado.</p>
        <button class="button" [disabled]="form.invalid || busy()">
          {{ busy() ? 'Salvando...' : 'Salvar perfil' }}
        </button>
      </form>
    </div>
    <section class="editor-panel profile-export">
      <div class="panel-heading">
        <span>SEUS DADOS</span>
        <h2>Levar uma cópia</h2>
      </div>
      <p><a routerLink="/settings/privacidade">Gerenciar encerramento da conta</a></p>
      <p>
        Baixe um arquivo JSON com seu perfil, personagens, textos e atividades criados por você. Chaves de
        sessão, senha e links privados de OBS não entram no arquivo. O arquivo contém dados privados: guarde-o
        em local seguro.
      </p>
      <p class="form-success" role="status" *ngIf="exported()">Arquivo preparado para download.</p>
      <button type="button" class="button secondary" [disabled]="busy()" (click)="exportData()">
        {{ busy() ? 'Preparando...' : 'Exportar meus dados' }}
      </button>
    </section>
  </main>`,
})
export class ProfilePage {
  private pending() {
    const user = this.api.user();
    return (
      this.busy() ||
      this.name !== (user?.displayName || '') ||
      this.bio !== (user?.bio || '') ||
      this.avatarUrl !== (user?.avatarUrl || '')
    );
  }
  canLeave() {
    return confirmDiscard(this.pending());
  }
  @HostListener('window:beforeunload', ['$event']) beforeUnload(event: BeforeUnloadEvent) {
    preventUnsavedUnload(event, this.pending());
  }
  api = inject(ApiService);
  private document = inject(DOCUMENT);
  name = this.api.user()?.displayName || '';
  bio = this.api.user()?.bio || '';
  avatarUrl = this.api.user()?.avatarUrl || '';
  brokenAvatar = signal('');
  error = signal('');
  saved = signal(false);
  busy = signal(false);
  exported = signal(false);
  save() {
    if (this.busy()) return;
    this.error.set('');
    this.saved.set(false);
    this.busy.set(true);
    this.api
      .updateProfile(this.name, this.bio, this.avatarUrl)
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: (user) => {
          this.name = user.displayName;
          this.bio = user.bio || '';
          this.avatarUrl = user.avatarUrl || '';
          this.saved.set(true);
        },
        error: (e) => this.error.set(apiError(e)),
      });
  }
  exportData() {
    if (this.busy()) return;
    this.exported.set(false);
    this.error.set('');
    this.busy.set(true);
    this.api
      .exportProfile()
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const link = this.document.createElement('a');
          link.href = url;
          link.download = `cronicas-dados-${new Date().toISOString().slice(0, 10)}.json`;
          link.click();
          this.exported.set(true);
          setTimeout(() => URL.revokeObjectURL(url), 60000);
        },
        error: (e) => this.error.set(apiError(e)),
      });
  }
}

@Component({
  standalone: true,
  imports: [RouterLink],
  template: `<main class="not-found">
    <a routerLink="/" class="brand"><span class="brand-mark">C</span><span>crônicas</span></a>
    <h1>Página não encontrada</h1>
    <a routerLink="/" class="button">Voltar ao início</a>
  </main>`,
})
export class NotFoundPage {}
