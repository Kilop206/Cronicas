import { Discussion } from './discussion.component';
import { Group, Workspace } from '../../core/workspace';
import { Editor, Prose } from './editor';
import { localDatetimeInput } from '../../core/local-datetime';
import { confirmDiscard, preventUnsavedUnload } from '../../core/unsaved-changes';
import { CommonModule } from '@angular/common';
import { Component, HostListener, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription, finalize } from 'rxjs';
import { ApiService, Campaign, NarrativeEntry, NarrativeInput, NarrativeKind, Page, apiError } from '../../api';
import { NarrativeLinksComponent } from './narrative-links.component';
import { narrativeHeading } from './narrative-sections';
import { NarrativeExchange } from './narrative-exchange.component';

const masterKinds: NarrativeKind[] = ['sessions', 'timeline', 'quests'];
const emptyInput = (): NarrativeInput => ({
  details: {},
  title: '',
  body: '',
  category: 'general',
  visibility: 'private',
  eventAt: null,
  revision: 1,
});

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, NarrativeLinksComponent, Editor, Prose, Discussion, NarrativeExchange],
  template: ` <main class="page narrative-page">
    <a [routerLink]="['/campaigns', campaignId]" class="back-link">← Voltar à campanha</a>
    <div class="page-heading">
      <div>
        <h1>{{ heading() }}</h1>
      </div>
      <button *ngIf="canCreate()" type="button" class="button" (click)="newEntry()">{{ actions[kind] }}</button>
    </div>
    <div *ngIf="error()" class="notice error" role="alert">{{ error() }}</div>
    @if (kind === 'documents' && isMaster()) {
      <app-narrative-exchange [campaignId]="campaignId" (imported)="load()" />
    }
    <div class="cr-actions" *ngIf="options().length > 1">
      @for (v of options(); track v) {
        <button
          class="chip"
          [attr.aria-pressed]="view === v"
          (click)="view = v; ws.set('view.' + kind, v); changePage(1 - currentPage)"
        >
          {{ v }}
        </button>
      }
    </div>
    @if (!loading() && !error() && (view === 'Kanban' || view === 'Calendário')) {
      <div class="collection">
        @for (col of columns(); track col.name) {
          <section class="catalogue">
            <h3>{{ col.name }}</h3>
            @for (e of col.items; track e.id) {
              <button class="activity" (click)="select(e)">
                {{ e.title }}<small>{{ progress(e) }} {{ e.eventAt | date: 'HH:mm' }}</small>
              </button>
            }
          </section>
        }
      </div>
    }
    <div class="narrative-layout" [class.reading-list]="!selected() && !editing()">
      <section aria-label="Registros" class="narrative-list">
        <label class="search-field"
          ><input
            type="search"
            [(ngModel)]="search"
            (ngModelChange)="onSearch()"
            placeholder="Buscar no arquivo"
            aria-label="Buscar registros"
        /></label>
        <details>
          <summary>Filtros</summary>
          @if (states().length) {
            <label
              >Filtrar por status<select [(ngModel)]="stateFilter" (ngModelChange)="onSearch()">
                <option value="">Todos</option>
                @for (state of states(); track state) {
                  <option>{{ state }}</option>
                }
              </select></label
            >
          }
          <label
            >Filtrar por visibilidade<select [(ngModel)]="audience" (ngModelChange)="onSearch()">
              <option value="">Todas</option>
              <option value="private">Só para mim</option>
              <option value="campaign">Campanha</option>
              <option value="group">Grupo</option>
              @if (isMaster()) {
                <option value="gm">Mestres</option>
              }
            </select></label
          >
          @if (kind === 'documents') {
            <label
              >Pasta<input
                name="folderFilter"
                maxlength="100"
                [(ngModel)]="folder"
                (ngModelChange)="onSearch()"
            /></label>
          }
          <button type="button" class="text-link" (click)="clearFilters()">Limpar filtros</button>
        </details>
        <div *ngIf="loading()" class="loading" role="status">Abrindo registros...</div>
        <div *ngIf="!loading() && !error() && !page()?.items?.length" class="empty-state small">
          <h2>{{ hasFilter() ? 'Nenhum resultado' : heading() + ' · sem registros' }}</h2>
          <p>
            {{
              hasFilter()
                ? 'Altere os filtros ou tente outro termo.'
                : 'Os registros desta seção aparecem aqui.'
            }}
          </p>
        </div>
        @if (kind === 'documents' && folder) {
          <button class="text-link" (click)="folder = ''; onSearch()">Todas as pastas</button>
        }
        <button
          *ngFor="let item of rows()"
          type="button"
          class="narrative-row"
          [class.selected]="selected()?.id === item.id"
          (click)="select(item)"
        >
          @if (item.details?.folder) {
            <small>{{ item.details?.folder }}</small>
          }
          <strong>{{ item.title }}</strong
          ><span
            >{{ item.details?.status || categoryLabel(item.category) }} {{ progress(item) }} ·
            {{ visibilityLabel(item.visibility) }}</span
          >
          <small>{{ item.details?.dateLabel || (item.eventAt || item.updatedAt | date: 'dd/MM/yyyy') }}</small>
        </button>
        <div class="pagination" *ngIf="(page()?.total || 0) > 20">
          <button [disabled]="currentPage === 1" (click)="changePage(-1)">Anterior</button
          ><span>Página {{ currentPage }}</span
          ><button [disabled]="currentPage * 20 >= (page()?.total || 0)" (click)="changePage(1)">
            Próxima
          </button>
        </div>
      </section>
      <section class="editor-panel narrative-detail" *ngIf="selected() as item">
        <div class="panel-heading">
          <h2>{{ item.title }}</h2>
        </div>
        <div class="narrative-meta">
          <span>{{ visibilityLabel(item.visibility) }}</span
          ><span *ngIf="item.eventAt">{{ item.eventAt | date: 'dd/MM/yyyy, HH:mm' }}</span>
        </div>
        @if (item.details; as d) {
          <p>
            {{ d.status }} {{ d.number ? ' · Sessão ' + d.number : '' }}
            {{ d.duration ? ' · ' + d.duration + ' min' : '' }} {{ d.dateLabel }} {{ d.location }}
          </p>
          @if (d.folder) {
            <button class="chip" (click)="folder = d.folder; onSearch()">Abrir pasta {{ d.folder }}</button>
          }
          @if (d.calendar) {
            <p>{{ d.calendar }}</p>
          }
          @if (d.requirements) {
            <h3>Pré-requisitos e dependências</h3>
            <cr-prose [body]="d.requirements" />
          }
          @if (d.plan) {
            <h3>Preparação</h3>
            <cr-prose [body]="d.plan" />
          }
          <p>{{ d.people }} {{ d.tags }}</p>
          <p>{{ d.summary }}</p>
          @if (d.objectives) {
            <strong>{{ progress(item) }}</strong
            ><cr-prose [body]="d.objectives" />
          }
        }
        <cr-prose [body]="item.body" />
        @if (canCreate() && canEdit(item)) {
          <button class="chip" type="button" (click)="reuse(item)">Usar como modelo</button>
        }
        @if (item.revealedAt) {
          <small>Revelado à campanha em {{ item.revealedAt | date: 'dd/MM/yyyy HH:mm' }}</small>
        }
        @if (isAuthor(item) && item.revision > 1) {
          <details (toggle)="history(item)">
            <summary>Histórico de versões</summary>
            @for (ver of versions(); track ver.value.revision) {
              <button class="activity" (click)="restore(item, ver.value)">
                Revisar versão {{ ver.value.revision }} · {{ ver.updatedAt | date: 'dd/MM/yyyy HH:mm' }}
              </button>
            }
          </details>
        }
        @for (entry of [item]; track entry.id) {
          <cr-discussion
            [entry]="entry"
            [editable]="canEdit(entry)"
            [commentable]="!!campaign() && campaign()?.role !== 'spectator'"
          />
          <app-narrative-links [entry]="entry" [editable]="canEdit(entry)" (opened)="openLinked($event)" />
        }
        <div class="form-actions">
          <button *ngIf="canEdit(item)" type="button" class="text-link" (click)="edit(item)">Editar</button>
          <button
            *ngIf="isMaster() && item.visibility !== 'campaign'"
            type="button"
            class="button button-small"
            [disabled]="busy()"
            (click)="reveal(item)"
          >
            Revelar à campanha
          </button>
        </div>
      </section>
      <form
        *ngIf="editing()"
        class="editor-panel narrative-detail"
        (input)="schedule()"
        (ngSubmit)="save()"
        #form="ngForm"
      >
        <div class="panel-heading">
          <h2>{{ editingId ? 'Editar registro' : actions[kind] }}</h2>
        </div>
        <label
          >Título<input
            name="title"
            [(ngModel)]="draft.title"
            required
            minlength="2"
            maxlength="160"
            placeholder="Título do registro"
        /></label>
        <label *ngIf="kind === 'quests'; else categoryInput"
          >Tipo de missão<select name="category" [(ngModel)]="draft.category">
            <option value="main">Principal</option>
            <option value="side">Secundária</option>
          </select></label
        >
        <ng-template #categoryInput
          ><label
            >Categoria<input
              name="category"
              [(ngModel)]="draft.category"
              required
              maxlength="40"
              pattern="[a-zA-ZÀ-ÿ0-9_-]+"
              placeholder="Ex.: pista" /></label
        ></ng-template>
        <label
          >Data do acontecimento<input
            name="eventAt"
            type="datetime-local"
            max="9998-12-31T23:59"
            [(ngModel)]="dateInput"
        /></label>
        <small>A visibilidade também vale para comentários e anexos.</small
        ><label
          >Visibilidade<select name="visibility" [(ngModel)]="draft.visibility">
            <option value="private">Só para mim</option>
            <option *ngIf="isMaster()" value="gm">Apenas mestres</option>
            <option value="campaign">Toda a campanha</option>
            <option *ngIf="isMaster() && groups().length" value="group">Grupo selecionado</option>
          </select></label
        >
        @if (draft.visibility === 'group') {
          <label
            >Grupo<select name="group" required [(ngModel)]="draft.groupId">
              @for (g of groups(); track g.id) {
                <option [value]="g.id">{{ g.name }}</option>
              }
            </select></label
          >
        }
        @if (draft.details; as d) {
          <div class="cr-filters">
            @if (kind === 'sessions') {
              <label
                >Número<input name="number" type="number" min="0" max="100000" [(ngModel)]="d.number"
              /></label>
              <label
                >Duração em minutos<input
                  name="duration"
                  type="number"
                  min="0"
                  max="10080"
                  [(ngModel)]="d.duration"
              /></label>
            }
            @if (states().length) {
              <label
                >Status<select name="status" [(ngModel)]="d.status">
                  @for (s of states(); track s) {
                    <option>{{ s }}</option>
                  }
                </select></label
              >
            }
            @if (
              (d.status === 'Oculta' || d.status === 'Guardado') &&
              (draft.visibility === 'group' || draft.visibility === 'campaign')
            ) {
              <p role="status">
                O compartilhamento altera o estado para {{ kind === 'quests' ? 'Disponível' : 'Descoberto' }}.
              </p>
            }
            @if (kind === 'documents') {
              <label>Pasta<input name="folder" [(ngModel)]="d.folder" maxlength="100" /></label>
            }
            @if (kind === 'timeline') {
              <label>Calendário<input name="calendar" [(ngModel)]="d.calendar" maxlength="100" /></label
              ><label
                >Data fictícia ou intervalo<input
                  name="dateLabel"
                  [(ngModel)]="d.dateLabel"
                  maxlength="120"
                  placeholder="Inverno do ano 32"
              /></label>
            }
            <label
              >{{ kind === 'documents' ? 'Origem da pista' : 'Local'
              }}<input name="location" [(ngModel)]="d.location" maxlength="160"
            /></label>
            <label
              >{{
                kind === 'quests' ? 'Responsáveis' : kind === 'sessions' ? 'Presença' : 'Pessoas relacionadas'
              }}<input name="people" [(ngModel)]="d.people" maxlength="500"
            /></label>
            <label>Etiquetas<input name="tags" [(ngModel)]="d.tags" maxlength="240" /></label>
          </div>
          @if (kind === 'sessions') {
            <label
              >Preparação da sessão<textarea
                name="plan"
                [(ngModel)]="d.plan"
                maxlength="4000"
                rows="5"
              ></textarea>
            </label>
          }
          @if (kind === 'quests') {
            <label
              >Pré-requisitos e dependências<textarea
                name="requirements"
                [(ngModel)]="d.requirements"
                maxlength="2000"
                rows="3"
              ></textarea></label
            ><label
              >Objetivos, um por linha. Marque os concluídos com [x].<textarea
                name="objectives"
                [(ngModel)]="d.objectives"
                maxlength="4000"
                rows="4"
              ></textarea>
            </label>
          }
          @if (kind === 'sessions' || kind === 'quests') {
            <label
              >{{ kind === 'quests' ? 'Recompensas e consequências' : 'Resumo'
              }}<textarea name="summary" [(ngModel)]="d.summary" maxlength="2000" rows="3"></textarea>
            </label>
          }
        }
        <cr-editor [(body)]="draft.body" />
        <p class="form-error" *ngIf="error()" role="alert">{{ error() }}</p>
        <div class="form-actions">
          <span role="status">{{ busy() ? 'Salvando…' : sync }}</span
          ><button type="button" class="text-link" [disabled]="busy()" (click)="cancel()">
            {{ sync === 'Salvo' ? 'Fechar' : 'Cancelar' }}</button
          ><button
            *ngIf="editingId"
            type="button"
            class="text-link danger"
            [disabled]="busy()"
            (click)="remove()"
          >
            Excluir</button
          ><button class="button" [disabled]="form.invalid || busy()">
            {{ busy() ? 'Salvando...' : 'Salvar registro' }}
          </button>
        </div>
      </form>
    </div>
  </main>`,
})
export class NarrativePage implements OnInit, OnDestroy {
  ws = inject(Workspace);
  headings = narrativeHeading;
  groups = signal<Group[]>([]);
  view = 'Lista';
  actions: Record<NarrativeKind, string> = {
    quests: 'Nova missão',
    sessions: 'Nova sessão',
    timeline: 'Novo evento',
    documents: 'Novo documento',
    wiki: 'Novo artigo',
    journal: 'Nova anotação',
  };
  versions = signal<{ updatedAt: string; value: NarrativeInput }[]>([]);
  states() {
    return this.kind === 'quests'
      ? ['Planejada', 'Disponível', 'Em andamento', 'Concluída', 'Fracassada', 'Cancelada', 'Oculta']
      : this.kind === 'sessions'
        ? ['Planejada', 'Confirmada', 'Realizada', 'Cancelada']
        : this.kind === 'documents'
          ? ['Guardado', 'Descoberto', 'Examinado']
          : [];
  }
  options() {
    return [
      'Lista',
      ...(this.kind === 'quests'
        ? ['Kanban']
        : this.kind === 'sessions'
          ? ['Calendário', 'Cronologia']
          : this.kind === 'timeline'
            ? ['Cronologia']
            : []),
    ];
  }
  folder = '';
  audience = '';
  stateFilter = '';
  hasFilter() {
    return !!(this.search || this.folder || this.audience || this.stateFilter);
  }
  clearFilters() {
    this.folder = this.search = this.audience = this.stateFilter = '';
    this.onSearch();
  }
  reuse(item: NarrativeEntry) {
    this.newEntry();
    this.draft.title = ('Cópia de ' + item.title).slice(0, 160);
    this.draft.body = item.body;
    this.draft.category = item.category;
    this.draft.details = {
      ...structuredClone(item.details || {}),
      status: this.states()[0],
      number: undefined,
    };
    if (this.kind === 'sessions') {
      this.draft.details.people = '';
      this.draft.details.summary = '';
    }
  }
  rows() {
    return this.page()?.items || [];
  }
  columns() {
    const rows = this.rows();
    const label = (r: NarrativeEntry) =>
      this.view === 'Kanban'
        ? r.details?.status || 'Planejada'
        : r.eventAt
          ? new Date(r.eventAt).toLocaleDateString('pt-BR')
          : 'Sem data';
    return [
      ...new Set([...rows].sort((a, b) => (a.eventAt || 'z').localeCompare(b.eventAt || 'z')).map(label)),
    ].map((name) => ({ name, items: rows.filter((r) => label(r) === name) }));
  }
  progress(item: NarrativeEntry) {
    const rows = item.details?.objectives?.split('\n').filter((l) => l.trim()) || [];
    return rows.length
      ? rows.filter((l) => /^(- )?\[x\]/i.test(l.trim())).length + '/' + rows.length + ' objetivos'
      : '';
  }
  history(item: NarrativeEntry) {
    this.ws.versions(item.id).subscribe({
      next: (rows) => {
        if (this.selected()?.id === item.id) this.versions.set(rows);
      },
      error: (e) => this.error.set(apiError(e)),
    });
  }
  restore(item: NarrativeEntry, old: NarrativeInput) {
    this.edit(item);
    this.draft = {
      ...old,
      details: old.details || {},
      visibility: item.visibility,
      groupId: item.groupId,
      revision: item.revision,
    };
    this.dateInput = localDatetimeInput(old.eventAt);
  }
  isAuthor(item: NarrativeEntry) {
    return this.api.user()?.id === item.authorId;
  }
  private auto?: ReturnType<typeof setTimeout>;
  schedule() {
    this.sync = '';
    clearTimeout(this.auto);
    if (this.kind === 'journal' && this.draft.visibility === 'private' && this.editingId)
      this.auto = setTimeout(() => {
        if (
          this.editing() &&
          this.draft.visibility === 'private' &&
          this.pending() &&
          !this.busy() &&
          this.draft.title.trim().length >= 2
        )
          this.save(true);
      }, 1400);
  }
  private baseline = '';
  sync = '';
  private draftState() {
    return JSON.stringify({ ...this.draft, dateInput: this.dateInput });
  }
  private pending() {
    return this.busy() || (this.editing() && this.baseline !== this.draftState());
  }
  canLeave() {
    return confirmDiscard(this.pending());
  }
  @HostListener('window:beforeunload', ['$event']) beforeUnload(event: BeforeUnloadEvent) {
    preventUnsavedUnload(event, this.pending());
  }
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  private subscription?: Subscription;
  private listRequest?: Subscription;
  private searchTimer?: ReturnType<typeof setTimeout>;
  campaignId = '';
  kind: NarrativeKind = 'sessions';
  campaign = signal<Campaign | null>(null);
  page = signal<Page<NarrativeEntry> | null>(null);
  selected = signal<NarrativeEntry | null>(null);
  editing = signal(false);
  loading = signal(true);
  busy = signal(false);
  error = signal('');
  editingId: string | null = null;
  draft = emptyInput();
  dateInput = '';
  search = '';
  currentPage = 1;
  ngOnInit() {
    this.subscription = this.route.paramMap.subscribe((params) => {
      clearTimeout(this.auto);
      this.groups.set([]);
      this.campaignId = params.get('id') || '';
      const section = params.get('section') || this.route.snapshot.data['section'];
      this.kind = section && Object.hasOwn(narrativeHeading, section) ? (section as NarrativeKind) : 'sessions';
      this.view = this.ws.get('view.' + this.kind, 'Lista');
      this.campaign.set(null);
      this.page.set(null);
      this.selected.set(null);
      this.editing.set(false);
      clearTimeout(this.searchTimer);
      this.currentPage = 1;
      this.folder = this.search = this.stateFilter = this.audience = '';
      this.api.campaign(this.campaignId).subscribe({
        next: (c) => {
          if (c.id !== this.campaignId) return;
          this.campaign.set(c);
          if (this.isMaster())
            this.ws.groups(this.campaignId).subscribe({
              next: (g) => {
                if (this.campaignId === c.id) this.groups.set(g);
              },
              error: (e) => this.error.set(apiError(e)),
            });
        },
        error: (e) => this.error.set(apiError(e)),
      });
      this.load();
      const entryId = this.route.snapshot.queryParamMap.get('entry');
      if (entryId)
        this.api.entry(entryId).subscribe({
          next: (entry) => {
            if (entry.campaignId === this.campaignId && entry.kind === this.kind) this.select(entry);
          },
          error: (e) => this.error.set(apiError(e)),
        });
    });
  }
  ngOnDestroy() {
    clearTimeout(this.auto);
    this.subscription?.unsubscribe();
    this.listRequest?.unsubscribe();
    clearTimeout(this.searchTimer);
  }
  heading() {
    return narrativeHeading[this.kind];
  }
  categoryLabel(value: string) {
    return this.kind === 'quests'
      ? value === 'main'
        ? 'Principal'
        : 'Secundária'
      : value === 'general'
        ? 'Geral'
        : value;
  }
  isMaster() {
    return ['owner', 'gm', 'co-gm'].includes(this.campaign()?.role || '');
  }
  canCreate() {
    return (
      !!this.campaign() &&
      this.campaign()?.role !== 'spectator' &&
      (!masterKinds.includes(this.kind) || this.isMaster())
    );
  }
  canEdit(entry: NarrativeEntry) {
    const authored = entry.authorId === this.api.user()?.id;
    return (
      !!this.campaign() &&
      this.campaign()?.role !== 'spectator' &&
      (!masterKinds.includes(this.kind) || this.isMaster()) &&
      (authored || (this.isMaster() && entry.visibility !== 'private'))
    );
  }
  visibilityLabel(value: string) {
    return value === 'group'
      ? 'Grupo selecionado'
      : value === 'campaign'
        ? 'Campanha'
        : value === 'gm'
          ? 'Mestres'
          : 'Só para mim';
  }
  load() {
    this.listRequest?.unsubscribe();
    this.loading.set(true);
    this.error.set('');
    this.listRequest = this.api
      .entries(this.campaignId, this.kind, this.currentPage, this.search, {
        status: this.stateFilter,
        folder: this.folder.trim(),
        audience: this.audience,
        chronological: String(this.view === 'Cronologia'),
      })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({ next: (p) => this.page.set(p), error: (e) => this.error.set(apiError(e)) });
  }
  onSearch() {
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.currentPage = 1;
      this.selected.set(null);
      this.load();
    }, 250);
  }
  changePage(step: number) {
    this.currentPage += step;
    this.selected.set(null);
    this.load();
  }
  select(item: NarrativeEntry) {
    if (!this.canLeave()) return;
    this.versions.set([]);
    this.selected.set(item);
    this.editing.set(false);
    this.error.set('');
  }
  openLinked(id: string) {
    this.api
      .entry(id)
      .subscribe({ next: (entry) => this.select(entry), error: (error) => this.error.set(apiError(error)) });
  }
  newEntry() {
    if (!this.canLeave()) return;
    this.editingId = null;
    this.sync = '';
    this.draft = emptyInput();
    this.draft.details = { status: this.states()[0] };
    if (this.kind === 'quests') this.draft.category = 'main';
    this.dateInput = '';
    this.selected.set(null);
    this.editing.set(true);
    this.baseline = this.draftState();
    this.error.set('');
  }
  edit(item: NarrativeEntry) {
    if (!this.canLeave()) return;
    this.editingId = item.id;
    this.sync = '';
    this.draft = {
      details: structuredClone(item.details || {}),
      groupId: item.groupId,
      title: item.title,
      body: item.body,
      category: item.category,
      visibility: item.visibility,
      eventAt: item.eventAt,
      revision: item.revision,
    };
    this.dateInput = localDatetimeInput(item.eventAt);
    this.selected.set(null);
    this.editing.set(true);
    this.baseline = this.draftState();
    this.error.set('');
  }
  cancel() {
    clearTimeout(this.auto);
    if (!this.canLeave()) return;
    this.editing.set(false);
    this.load();
    this.error.set('');
  }
  save(auto = false) {
    clearTimeout(this.auto);
    this.sync = '';
    if (this.busy()) return;
    const date = this.dateInput ? new Date(this.dateInput) : null;
    if (date && !Number.isFinite(date.getTime())) {
      this.error.set('Informe uma data v\u00e1lida.');
      return;
    }
    this.error.set('');
    this.busy.set(true);
    this.draft.eventAt = date?.toISOString() || null;
    const submitted = this.draftState();
    const request = this.editingId
      ? this.api.updateEntry(this.editingId, this.draft)
      : this.api.createEntry(this.campaignId, this.kind, this.draft);
    request.pipe(finalize(() => this.busy.set(false))).subscribe({
      next: (entry) => {
        if (auto || submitted !== this.draftState()) {
          this.editingId = entry.id;
          const changed = submitted !== this.draftState();
          this.draft.revision = entry.revision;
          if (changed) {
            this.sync = 'Alterações pendentes';
            this.schedule();
          } else {
            this.baseline = this.draftState();
            this.sync = 'Salvo';
          }
        } else {
          this.editing.set(false);
          this.selected.set(entry);
          this.load();
        }
      },
      error: (e) => this.error.set(apiError(e)),
    });
  }
  remove() {
    clearTimeout(this.auto);
    if (this.busy() || !this.editingId || !confirm('Excluir este registro permanentemente?')) return;
    this.busy.set(true);
    this.api
      .deleteEntry(this.editingId, this.draft.revision)
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: () => {
          this.editing.set(false);
          this.selected.set(null);
          this.load();
        },
        error: (e) => this.error.set(apiError(e)),
      });
  }
  reveal(item: NarrativeEntry) {
    if (this.busy() || !confirm('Revelar o registro, os comentários e os anexos a toda a campanha?')) return;
    this.busy.set(true);
    this.api
      .revealEntry(item.id, item.revision)
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: (entry) => {
          this.selected.set(entry);
          this.load();
        },
        error: (e) => this.error.set(apiError(e)),
      });
  }
}
