import { Component, inject, signal, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription, finalize } from 'rxjs';
import { Workspace, Space, SheetRow, Catalogue, Reference, readable } from '../../core/workspace';
import { ApiService, apiError, CatalogItem } from '../../api';
import { systemLabels } from '../rpg-systems/system-comparison';
import { SheetTransfersComponent } from '../characters/character-management.component';
import { Icon } from '../../layouts/ui';
import { narrativeHeading } from '../session/narrative-sections';

@Component({
  imports: [CommonModule, FormsModule, RouterLink, Icon, SheetTransfersComponent],
  template: ` <main class="page">
    <header class="page-heading">
      <h1>{{ heading }}</h1>
    </header>
    @if (error()) {
      <div role="alert" class="notice error">
        {{ error() }} <button (click)="load()">Tentar novamente</button>
      </div>
    }
    @if (mode === 'help') {
      <div class="collection">
        <section class="editor-panel">
          <h2>Vou mestrar</h2>
          <p>
            Escolha uma cor e um nome. Nas configurações da campanha, associe o sistema e escolha os
            suplementos. Em Participantes, crie um convite para cada papel.
          </p>
          <a class="button" routerLink="/campaigns/new">Criar campanha</a>
        </section>
        <section class="editor-panel">
          <h2>Vou jogar</h2>
          <p>
            Para entrar na campanha, abra o link do mestre. Em Personagens, escolha Nova ficha. Também é
            possível começar uma ficha pessoal.
          </p>
          <a class="button" routerLink="/characters" [queryParams]="{ new: 1 }">Criar ficha pessoal</a>
        </section>
        <section class="editor-panel">
          <h2>Homebrews</h2>
          <p>
            Use um modelo em Sistemas ou crie um projeto privado. Confira os créditos e as dependências antes de
            publicar. Só publique material que você pode compartilhar.
          </p>
          <a class="text-link" routerLink="/homebrews">Minha biblioteca</a>
        </section>
      </div>
      <h2>Durante a sessão</h2>
      <p>
        Use Ctrl + K para navegar. O dado na barra superior abre o histórico. Para manter os dois maiores dados
        de três, use 3d6kh2. Registre as consequências na ficha após a decisão do mestre.
      </p>
    } @else if (mode === 'notifications') {
      <app-sheet-transfers (accepted)="load()" />
      @if (space(); as value) {
        <h2>Atividade nas campanhas</h2>
        @for (e of value.activity; track e.id) {
          <a
            class="activity"
            [routerLink]="['/campaigns', e.campaignId, e.kind]"
            [queryParams]="{ entry: e.id }"
            >{{ e.title
            }}<small
              >{{ headings[e.kind] }} · {{ e.campaignName }} ·
              {{ e.updatedAt | date: 'dd/MM/yyyy HH:mm' }}</small
            ></a
          >
        } @empty {
          <p>Não há atualizações de campanha para mostrar.</p>
        }
      }
    } @else {
      <div class="cr-row">
        <h2>{{ label() }}</h2>
        <a routerLink="/homebrews" class="text-link">Consultar homebrews</a>
      </div>
      @if (catalogueIssue()) { <p role="alert">Não foi possível listar as edições. Recarregue a página para tentar novamente.</p> }
      @if (!isOrder()) { <p>Consulte os campos, fórmulas e ocupações disponíveis nesta definição. Os resultados respeitam a versão escolhida.</p> }
      <div class="cr-filters">
        <label>Sistema e versão
          <select [ngModel]="edition" (ngModelChange)="selectEdition($event)">
            @if (!editions().length) { <option value="">Ordem Paranormal RPG · 1.3</option> }
            @for (entry of editions(); track entry.id) {
              <option [value]="entry.id">{{labels.get(entry.id)}}</option>
            }
          </select>
        </label>
        <label
          >Pesquisar<input
            type="search"
            [(ngModel)]="q"
            maxlength="100"
            placeholder="Nome, elemento ou requisito"
            (ngModelChange)="search()"
        /></label>
        <label
          >Categoria<select [(ngModel)]="kind" (ngModelChange)="load()">
            <option value="">Todas</option>
            @for (k of result()?.kinds; track k) {
              <option>{{ k }}</option>
            }
          </select></label
        >
        <label
          >Fonte<select [(ngModel)]="source" (ngModelChange)="load()">
            <option value="">Todas</option>
            @for (s of result()?.sources; track s) {
              <option [value]="s">{{ read(s) }}</option>
            }
          </select></label
        >
      </div>
      @if (!loading() && !error() && result(); as r) {
        <div class="cr-row">
          <span role="status">{{ r.total }} resultado{{ r.total === 1 ? '' : 's' }}</span>
          <div class="cr-actions">
            @for (t of ['Todos', 'Favoritos', 'Recentes']; track t) {
              <button class="chip" [attr.aria-pressed]="tab === t" (click)="tab = t; load()">{{ t }}</button>
            }
          </div>
        </div>
        <div class="collection">
          @for (item of r.items; track item.kind + item.id) {
            <article class="catalogue">
              <div class="cr-row">
                <small>{{ item.kind }}</small
                ><button
                  class="tool"
                  [attr.aria-label]="'Favoritar ' + item.name"
                  [attr.aria-pressed]="ws.list('references').includes(key(item))"
                  (click)="star(item)"
                >
                  <cr-icon name="star" />
                </button>
              </div>
              <details (toggle)="remember($event, item)">
                <summary>{{ item.name }}</summary>
                @if (isOrder()) {
                  <p>{{ read(item.summary) }}</p>
                  <button class="text-link" (click)="choose(item, picker)">Consultar em uma ficha</button>
                } @else {
                  <p>{{ item.summary }}</p>
                  <a class="text-link" routerLink="/characters" [queryParams]="{system:edition}">Criar ficha nesta versão</a>
                }
              </details>
              <small>{{ isOrder() ? read(item.source) : item.source }} {{ item.page ? '· p. ' + item.page : '' }}</small>
            </article>
          } @empty {
            <p>Nenhuma referência nesta seleção. Experimente outra fonte ou categoria.</p>
          }
        </div>
        <dialog #picker aria-labelledby="picker-heading" class="library-picker">
          <div class="cr-row">
            <h2 id="picker-heading">{{ choice?.name }}</h2>
            <button class="tool" aria-label="Fechar" (click)="picker.close()"><cr-icon name="close" /></button>
          </div>
          <p>
            Escolha uma ficha de Ordem 1.3. O compêndio da ficha permite conferir os requisitos e confirmar a
            ação disponível.
          </p>
          <label>Buscar ficha<input type="search" [(ngModel)]="filter" autofocus /></label>
          @if (pickerError()) {
            <p role="alert">{{ pickerError() }}</p>
          } @else if (sheets(); as rows) {
            @for (row of candidates(rows); track row.id) {
              <a
                class="activity"
                [routerLink]="['/characters', row.id]"
                [queryParams]="{ referencia: choice?.name }"
                >{{ row.name }}<small>{{ row.systemName }} · {{ row.campaignName || 'Pessoal' }}</small></a
              >
            } @empty {
              <p>Nenhuma ficha editável de Ordem 1.3 foi encontrada.</p>
              <a routerLink="/characters" [queryParams]="{ new: 1 }">Criar ficha</a>
            }
          } @else {
            <p role="status">Buscando fichas…</p>
          }
        </dialog>
        @if (r.total > 24) {
          <div class="pagination">
            <button [disabled]="r.page === 1" (click)="load(r.page - 1)">Anterior</button>Página {{ r.page
            }}<button [disabled]="r.page * 24 >= r.total" (click)="load(r.page + 1)">Próxima</button>
          </div>
        }
      }
    }
    @if (loading()) {
      <div class="loading" role="status">Consultando o arquivo…</div>
    }
  </main>`,
})
export class LibraryPage implements OnDestroy {
  ws = inject(Workspace);
  mode = inject(ActivatedRoute).snapshot.routeConfig?.path;
  heading =
    this.mode === 'help' ? 'Central de ajuda' : this.mode === 'notifications' ? 'Notificações' : 'Compêndios';
  headings = narrativeHeading;
  read = readable;
  q = '';
  kind = '';
  source = '';
  tab = 'Todos';
  space = signal<Space | null>(null);
  result = signal<Catalogue | null>(null);
  loading = signal(false);
  error = signal('');
  private timer?: ReturnType<typeof setTimeout>;
  private request?: Subscription;
  private api = inject(ApiService);
  private catalogueRequest?: Subscription;
  editions = signal<CatalogItem[]>([]);
  labels = new Map<string, string>();
  edition = inject(ActivatedRoute).snapshot.queryParamMap.get('system') || '';
  orderId = '';
  isOrder() {
    return !this.edition || this.edition === this.orderId;
  }
  label() {
    return this.labels.get(this.edition) || (this.isOrder() ? 'Ordem Paranormal RPG · 1.3' : 'Edição selecionada');
  }
  selectEdition(id: string) {
    clearTimeout(this.timer);
    this.edition = id;
    this.q = this.source = this.kind = '';
    this.tab = 'Todos';
    this.result.set(null);
    this.load();
  }
  constructor() {
    if (this.mode === 'compendium') {
      this.catalogueRequest = this.api.systemCatalog().subscribe({
        next: items => {
          this.orderId = items.find(i => i.ownerId === null && !i.projectId && i.templateId === 'ordem_paranormal')?.id || '';
          this.labels = systemLabels(items);
          this.editions.set(items);
          if (!this.edition) this.edition = this.orderId;
        },
        error: () => this.catalogueIssue.set(true)
      });
    }
    this.load();
  }
  catalogueIssue = signal(false);
  ngOnDestroy() {
    this.catalogueRequest?.unsubscribe();
    clearTimeout(this.timer);
    this.request?.unsubscribe();
  }
  choice?: Reference;
  sheets = signal<SheetRow[] | null>(null);
  pickerError = signal('');
  filter = '';
  candidates(rows: SheetRow[]) {
    const term = this.filter.toLocaleLowerCase('pt-BR');
    return rows.filter(
      (r) =>
        r.canEdit &&
        !r.archivedAt &&
        r.systemName &&
        [r.name, r.systemName, r.campaignName].join(' ').toLocaleLowerCase('pt-BR').includes(term),
    );
  }
  choose(item: Reference, picker: HTMLDialogElement) {
    this.filter = '';
    this.choice = item;
    this.sheets.set(null);
    this.pickerError.set('');
    picker.showModal();
    this.ws
      .sheets(null,true)
      .subscribe({ next: (rows) => this.sheets.set(rows), error: (e) => this.pickerError.set(apiError(e)) });
  }
  search() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.load(), 250);
  }
  key(item: Reference) {
    if (!this.isOrder()) return item.id;
    return item.kind + ':' + item.id;
  }
  star(item: Reference) {
    this.ws.toggle('references', this.key(item));
    if (this.tab === 'Favoritos') this.load();
  }
  remember(e: Event, item: Reference) {
    if ((e.target as HTMLDetailsElement).open) this.ws.remember('recentReferences', this.key(item));
  }
  load(page = 1) {
    if (this.mode === 'help') return;
    this.request?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    const done = () => this.loading.set(false),
      error = (e: unknown) => this.error.set(apiError(e));
    const keys =
      this.tab === 'Todos'
        ? ''
        : this.ws
            .list(this.tab === 'Favoritos' ? 'references' : 'recentReferences')
            .slice(0, 75)
            .join('|') || '-';
    this.request =
      this.mode === 'notifications'
        ? this.ws
            .space()
            .pipe(finalize(done))
            .subscribe({ next: (s) => this.space.set(s), error })
        : this.ws
            .catalogue(this.q, this.kind, this.source, page, keys, this.edition)
            .pipe(finalize(done))
            .subscribe({ next: (s) => this.result.set(s), error });
  }
}
