import { CommonModule } from '@angular/common';
import { Component, ElementRef, HostListener, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, filter, map, of, startWith, switchMap, timeout } from 'rxjs';
import { ApiService, Campaign } from '../api';
import { Workspace, fold, master, roles } from '../core/workspace';
import { Icon } from './ui';
import { DicePanelComponent } from '../features/dice/dice-panel.component';

const personal = [
  ['dashboard', 'Visão geral', 'home'],
  ['campaigns', 'Campanhas', 'flag'],
  ['characters', 'Minhas fichas', 'sheet'],
  ['worlds', 'Universos', 'world'],
  ['compendium', 'Compêndios', 'book'],
  ['systems', 'Sistemas', 'library'],
  ['homebrews', 'Homebrews', 'pen'],
  ['notifications', 'Notificações', 'bell'],
  ['help', 'Ajuda', 'help'],
  ['settings', 'Preferências', 'settings'],
];
const context = [
  ['', 'Visão geral', 'home'],
  ['screen', 'Escudo do mestre', 'shield'],
  ['characters', 'Personagens', 'user'],
  ['npcs', 'NPCs e ameaças', 'sheet'],
  ['sessions', 'Sessões', 'calendar'],
  ['quests', 'Missões', 'flag'],
  ['encounters', 'Encontros', 'dice'],
  ['documents', 'Documentos e pistas', 'library'],
  ['journal', 'Diário', 'pen'],
  ['timeline', 'Linha do tempo', 'clock'],
  ['wiki', 'Mundo', 'world'],
  ['room', 'Transmissão', 'expand'],
  ['members', 'Participantes', 'user'],
  ['settings', 'Configurações', 'settings'],
];
@Component({
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive, FormsModule, Icon, DicePanelComponent],
  template: ` <ng-template #navigation let-small>
      <div class="brand-line">
        <a class="brand" routerLink="/dashboard"
          ><span class="brand-mark">C</span><span class="nav-text">crônicas</span></a
        >
        @if (small) {
          <button class="tool" aria-label="Fechar menu" (click)="drawer.close()">
            <cr-icon name="close" />
          </button>
        } @else {
          <button
            class="tool collapse"
            [attr.aria-label]="compact ? 'Expandir navegação' : 'Recolher navegação'"
            (click)="toggle()"
          >
            <cr-icon name="menu" />
          </button>
        }
      </div>
      <button class="switcher" (click)="open('switch')" aria-label="Alternar campanha">
        <cr-icon name="flag" /><span class="nav-text">{{ campaign()?.name || 'Selecionar campanha' }}</span
        ><cr-icon class="nav-text" name="down" />
      </button>
      <nav aria-label="Navegação principal" class="cr-nav" (click)="closeLink($event)">
        @if (campaign()) {
          <a routerLink="/dashboard" title="Espaço pessoal"
            ><cr-icon name="back" /><span class="nav-text">Espaço pessoal</span></a
          >
        }
        <small *ngIf="contextLoading()" role="status" class="nav-text">Carregando campanha…</small>
        <div *ngIf="contextError()" role="alert" class="nav-text"><p>Não foi possível carregar a campanha.</p><button type="button" class="button" (click)="retryContext()">Tentar novamente</button><a routerLink="/campaigns">Voltar às campanhas</a></div>
        <small class="overline nav-text" [hidden]="contextLoading() || contextError()">{{ campaign() ? roles[campaign()!.role] : 'Espaço pessoal' }}</small>
        @for (link of links(); track link[0]) {
          <a
            [routerLink]="link[0]"
            [attr.title]="link[1]"
            [attr.aria-label]="link[1]"
            routerLinkActive="current"
            [routerLinkActiveOptions]="{
              paths: 'exact',
              queryParams: 'ignored',
              fragment: 'ignored',
              matrixParams: 'ignored',
            }"
            ariaCurrentWhenActive="page"
          >
            <cr-icon [name]="link[2]" /><span class="nav-text">{{ link[1] }}</span></a
          >
        }
      </nav>
      <a routerLink="/profile" class="cr-profile" aria-label="Meu perfil" (click)="drawer.close()"
        ><span class="avatar"
          >{{ api.user()?.displayName?.slice(0, 2)?.toUpperCase() }}
          @if (api.user()?.avatarUrl && !broken) {
            <img [src]="api.user()?.avatarUrl" alt="" (error)="broken = true" />
          }
        </span>
        <span class="nav-text">{{ api.user()?.displayName }}<small>Meu perfil</small></span></a
      >
    </ng-template>
    <div class="app-shell">
      <aside class="cr-side" [class.slim]="compact"><ng-container *ngTemplateOutlet="navigation" /></aside>
      <dialog class="cr-drawer" #drawer aria-label="Menu">
        <ng-container *ngTemplateOutlet="navigation; context: { $implicit: true }" />
      </dialog>
      <div class="shell-main">
        <header class="cr-header">
          <button
            class="tool mobile-trigger"
            aria-label="Menu"
            [attr.aria-expanded]="drawer.open"
            (click)="drawer.showModal()"
          >
            <cr-icon name="menu" />
          </button>
          <nav class="crumbs" aria-label="Caminho">
            <a [routerLink]="campaign() ? '/campaigns/' + campaign()?.id : '/dashboard'">{{
              campaign()?.name || 'Espaço pessoal'
            }}</a
            ><cr-icon name="right" /><span>{{ title() }}</span>
          </nav>
          <button
            class="command tool"
            aria-label="Buscar no arquivo"
            aria-keyshortcuts="Control+k Meta+k"
            (click)="open('search')"
          >
            <cr-icon name="search" /><span>Buscar no arquivo</span><kbd>Ctrl K</kbd>
          </button>
          <button class="tool" title="Rolador de dados" aria-label="Rolador de dados" (click)="open('dice')">
            <cr-icon name="dice" />
          </button>
          <a class="tool" title="Notificações" aria-label="Notificações" routerLink="/notifications"
            ><cr-icon name="bell"
          /></a>
        </header>
        <router-outlet />
      </div>
    </div>
    <dialog #palette aria-labelledby="command-title" class="cr-dialog" (close)="mode = ''">
      <div class="cr-row">
        <h2 id="command-title">
          {{
            mode === 'dice' ? 'Rolador de dados' : mode === 'switch' ? 'Alternar campanha' : 'Busca e atalhos'
          }}
        </h2>
        <button type="button" class="tool" aria-label="Fechar" (click)="palette.close()">
          <cr-icon name="close" />
        </button>
      </div>
      @if (mode === 'dice') {
        <app-dice-panel [campaignId]="campaign()?.id || null" />
      } @else {
        <form (ngSubmit)="go()" class="cr-row">
          <input
            autofocus
            #queryField
            name="query"
            type="search"
            [(ngModel)]="query"
            maxlength="120"
            aria-label="Pesquisar"
            placeholder="Digite para pesquisar"
          /><button class="button">Buscar</button>
        </form>
        <nav class="cr-nav" (click)="closeLink($event)">
          @if (mode === 'search') {
            @if (!query && recent().length) {
              <small class="overline">Recentes</small>
              @for (link of recent(); track link[0]) {
                <a [routerLink]="link[0]"><cr-icon name="clock" />{{ link[1] }}</a>
              }
            }
            @for (link of commands(); track link[0]) {
              <a [routerLink]="link[0]"><cr-icon [name]="link[2]" />{{ link[1] }}</a>
            }
          } @else {
            @for (item of filtered(); track item.id) {
              <a [routerLink]="['/campaigns', item.id]"
                ><cr-icon name="flag" />{{ item.name }} · {{ roles[item.role] }}</a
              >
            } @empty {
              <p role="status">{{ switchStatus || 'Nenhuma campanha encontrada.' }}</p>
            }
            <a routerLink="/campaigns">Todas as campanhas</a>
          }
        </nav>
      }
    </dialog>`,
})
export class ShellComponent {
  api = inject(ApiService);
  ws = inject(Workspace);
  router = inject(Router);
  compact = this.ws.get('sidebar') === 'slim';
  broken = false;
  roles = roles;
  campaign = signal<Campaign | null>(null);
  contextLoading = signal(false);
  contextError = signal(false);
  url = signal('');
  choices = signal<Campaign[]>([]);
  switchStatus = '';
  query = '';
  mode = '';
  @ViewChild('drawer', { static: true }) drawer!: ElementRef<HTMLDialogElement>;
  @ViewChild('palette', { static: true }) palette!: ElementRef<HTMLDialogElement>;
  @ViewChild('queryField') input?: ElementRef<HTMLInputElement>;
  constructor() {
    this.ws.apply();
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        map((e) => e.urlAfterRedirects),
        startWith(this.router.url),
        switchMap((url) => {
          this.palette?.nativeElement.close();
          this.drawer?.nativeElement.close();
          this.url.set(url.split(/[?#]/)[0]);
          const id = /^\/campaigns\/([\da-f-]{36})/i.exec(url)?.[1];
          this.contextError.set(false);
          if (id && this.campaign()?.id === id) return of(this.campaign());
          this.campaign.set(null);
          this.contextLoading.set(!!id);
          return id ? this.api.campaign(id).pipe(timeout(15000), catchError(() => {
            this.contextError.set(true);
            return of(null);
          })) : of(null);
        }),
        takeUntilDestroyed(),
      )
      .subscribe((c) => {
        this.contextLoading.set(false);
        this.campaign.set(c);
        if (this.links().some((l) => l[0] === this.url())) this.ws.remember('recent', this.url());
        if (/^\/characters\/[a-f0-9-]{36}$/i.test(this.url()))
          this.ws.remember('sheets', this.url().split('/')[2]);
      });
  }
  retryContext() {
    if(this.contextLoading()) return;
    const id = /^\/campaigns\/([\da-f-]{36})/i.exec(this.url())?.[1];
    if(!id) return;
    this.contextLoading.set(true);
    this.contextError.set(false);
    const destination=this.url();
    this.api.campaign(id).pipe(timeout(15000)).subscribe({
      next:c=>{if(this.url()===destination){this.campaign.set(c);this.contextLoading.set(false);}},
      error:()=>{if(this.url()===destination){this.contextError.set(true);this.contextLoading.set(false);}}
    });
  }
  links() {
    if(this.contextLoading() || this.contextError()) return [];
    const c = this.campaign();
    return c
      ? context
          .filter(([path]) => !['settings', 'screen'].includes(path) || master(c.role))
          .map(([path, label, icon]) => ['/campaigns/' + c.id + (path ? '/' + path : ''), label, icon])
      : personal.map(([p, l, i]) => ['/' + p, l, i]);
  }
  title() {
    return (
      this.links().find((l) => l[0] === this.url())?.[1] ||
      (
        { '/search': 'Pesquisa', '/profile': 'Perfil', '/campaigns/new': 'Nova campanha' } as Record<
          string,
          string
        >
      )[this.url()] ||
      this.links().find((l) => this.url().startsWith(l[0] + '/'))?.[1] ||
      'Crônicas'
    );
  }
  commands() {
    return [
      ...this.links(),
      ...(this.campaign() ? personal.map(([p, l, i]) => ['/' + p, l, i]) : []),
      ['/campaigns/new', 'Nova campanha', 'plus'],
      ['/profile', 'Perfil', 'user'],
    ].filter((l) => fold(l[1]).includes(fold(this.query)));
  }
  recent() {
    return this.ws
      .list('recent')
      .flatMap((u) => this.links().filter((l) => l[0] === u && u !== this.url()))
      .slice(0, 3);
  }
  toggle() {
    this.compact = !this.compact;
    this.ws.set('sidebar', this.compact ? 'slim' : 'full');
  }
  closeLink(e: Event) {
    if ((e.target as Element).closest('a')) {
      this.palette.nativeElement.close();
      this.drawer.nativeElement.close();
    }
  }
  @HostListener('document:keydown', ['$event']) shortcut(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      this.open('search');
    }
  }
  open(mode: string) {
    this.drawer.nativeElement.close();
    this.mode = mode;
    this.query = '';
    if (mode === 'switch') {
      this.choices.set([]);
      this.switchStatus = 'Carregando campanhas…';
      this.ws.space().subscribe({
        next: (s) => {
          this.choices.set(s.campaigns);
          this.switchStatus = '';
        },
        error: () => (this.switchStatus = 'Falha ao consultar campanhas.'),
      });
    }
    this.palette.nativeElement.showModal();
    setTimeout(() => this.input?.nativeElement.focus());
  }
  filtered() {
    return this.choices().filter((c) => fold(c.name).includes(fold(this.query)));
  }
  go() {
    if (this.mode === 'switch') {
      this.palette.nativeElement.close();
      void this.router.navigate(['/campaigns'], { queryParams: { search: this.query } });
    } else if (this.query.trim().length >= 2) {
      this.palette.nativeElement.close();
      void this.router.navigate(['/search'], { queryParams: { q: this.query.trim() } });
    } else if (this.commands().length) void this.router.navigateByUrl(this.commands()[0][0]);
  }
}
