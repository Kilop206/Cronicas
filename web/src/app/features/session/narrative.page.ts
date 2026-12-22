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

const masterKinds: NarrativeKind[] = ['sessions', 'timeline', 'quests'];
const emptyInput = (): NarrativeInput => ({ title: '', body: '', category: 'general', visibility: 'private', eventAt: null, revision: 1 });

@Component({ standalone: true, imports: [CommonModule, FormsModule, RouterLink, NarrativeLinksComponent], template: `
  <main class="page narrative-page">
    <a [routerLink]="['/campaigns', campaignId]" class="back-link">← Voltar à campanha</a>
    <div class="page-heading"><div><h1>{{ heading() }}</h1></div>
      <button *ngIf="canCreate()" type="button" class="button" (click)="newEntry()">+ Novo registro</button></div>
    <div *ngIf="error()" class="notice error" role="alert">{{ error() }}</div>
    <div class="narrative-layout">
      <section aria-label="Registros" class="narrative-list">
        <label class="search-field"><span aria-hidden="true">⌕</span><input type="search" [(ngModel)]="search" (ngModelChange)="onSearch()" placeholder="Buscar no arquivo" aria-label="Buscar registros"></label>
        <div *ngIf="loading()" class="loading" role="status">Abrindo registros...</div>
        <div *ngIf="!loading() && !page()?.items?.length" class="empty-state small"><h2>Nenhum registro encontrado</h2><p>{{ search ? 'Tente outro termo.' : 'Os registros desta seção aparecem aqui.' }}</p></div>
        <button *ngFor="let item of page()?.items" type="button" class="narrative-row" [class.selected]="selected()?.id === item.id" (click)="select(item)">
          <strong>{{ item.title }}</strong><span>{{ categoryLabel(item.category) }} · {{ visibilityLabel(item.visibility) }}</span>
          <small>{{ (item.eventAt || item.updatedAt) | date:'dd/MM/yyyy' }}</small>
        </button>
        <div class="pagination" *ngIf="(page()?.total || 0) > 20"><button [disabled]="currentPage === 1" (click)="changePage(-1)">Anterior</button><span>Página {{ currentPage }}</span><button [disabled]="currentPage * 20 >= (page()?.total || 0)" (click)="changePage(1)">Próxima</button></div>
      </section>
      <section class="editor-panel narrative-detail" *ngIf="selected() as item">
        <div class="panel-heading"><h2>{{ item.title }}</h2></div>
        <div class="narrative-meta"><span>{{ visibilityLabel(item.visibility) }}</span><span *ngIf="item.eventAt">{{ item.eventAt | date:'dd/MM/yyyy, HH:mm' }}</span></div>
        <div class="narrative-body">{{ item.body || 'Este registro ainda não tem conteúdo.' }}</div>
        @for (entry of [item]; track entry.id) {
          <app-narrative-links [entry]="entry" [editable]="canEdit(entry)" (opened)="openLinked($event)" />
        }
        <div class="form-actions"><button *ngIf="canEdit(item)" type="button" class="text-link" (click)="edit(item)">Editar</button>
          <button *ngIf="isMaster() && item.visibility !== 'campaign'" type="button" class="button button-small" [disabled]="busy()" (click)="reveal(item)">Revelar à campanha</button></div>
      </section>
      <form *ngIf="editing()" class="editor-panel narrative-detail" (ngSubmit)="save()" #form="ngForm">
        <div class="panel-heading"><h2>{{ editingId ? 'Editar registro' : 'Novo registro' }}</h2></div>
        <label>Título<input name="title" [(ngModel)]="draft.title" required minlength="2" maxlength="160" placeholder="Título do registro"></label>
        <label *ngIf="kind === 'quests'; else categoryInput">Tipo de missão<select name="category" [(ngModel)]="draft.category"><option value="main">Principal</option><option value="side">Secundária</option></select></label>
        <ng-template #categoryInput><label>Categoria<input name="category" [(ngModel)]="draft.category" required maxlength="40" pattern="[a-zA-Z0-9_-]+" placeholder="Ex.: pista"></label></ng-template>
        <label>Data do acontecimento<input name="eventAt" type="datetime-local" max="9998-12-31T23:59" [(ngModel)]="dateInput"></label>
        <label>Visibilidade<select name="visibility" [(ngModel)]="draft.visibility"><option value="private">Só para mim</option><option *ngIf="isMaster()" value="gm">Apenas mestres</option><option value="campaign">Toda a campanha</option></select></label>
        <label>Conteúdo<textarea name="body" [(ngModel)]="draft.body" rows="14" maxlength="40000" ></textarea></label>
        <p class="form-error" *ngIf="error()" role="alert">{{ error() }}</p>
        <div class="form-actions"><button type="button" class="text-link" (click)="cancel()">Cancelar</button><button *ngIf="editingId" type="button" class="text-link danger" [disabled]="busy()" (click)="remove()">Excluir</button><button class="button" [disabled]="form.invalid || busy()">{{ busy() ? 'Salvando...' : 'Salvar registro' }}</button></div>
      </form>
      <div *ngIf="!selected() && !editing()" class="narrative-placeholder"><p>Selecione um registro para ler.</p></div>
    </div>
  </main>` })
export class NarrativePage implements OnInit, OnDestroy {
  private baseline = '';
  private draftState() { return JSON.stringify({ ...this.draft, dateInput: this.dateInput }); }
  private pending() { return this.busy() || this.editing() && this.baseline !== this.draftState(); }
  canLeave() { return confirmDiscard(this.pending()); }
  @HostListener('window:beforeunload', ['$event']) beforeUnload(event: BeforeUnloadEvent) { preventUnsavedUnload(event, this.pending()); }
  private api = inject(ApiService); private route = inject(ActivatedRoute); private subscription?: Subscription; private listRequest?: Subscription; private searchTimer?: ReturnType<typeof setTimeout>;
  campaignId = ''; kind: NarrativeKind = 'sessions'; campaign = signal<Campaign | null>(null); page = signal<Page<NarrativeEntry> | null>(null);
  selected = signal<NarrativeEntry | null>(null); editing = signal(false); loading = signal(true); busy = signal(false); error = signal('');
  editingId: string | null = null; draft = emptyInput(); dateInput = ''; search = ''; currentPage = 1;
  ngOnInit() {
    this.subscription = this.route.paramMap.subscribe(params => {
      this.campaignId = params.get('id') || '';
      const section = params.get('section') || this.route.snapshot.data['section'];
      this.kind = section && Object.hasOwn(narrativeHeading, section) ? section as NarrativeKind : 'sessions';
      this.campaign.set(null); this.page.set(null);
      this.selected.set(null); this.editing.set(false); this.currentPage = 1; this.search = '';
      this.api.campaign(this.campaignId).subscribe({ next: c => this.campaign.set(c), error: e => this.error.set(apiError(e)) });
      this.load();
      const entryId = this.route.snapshot.queryParamMap.get('entry');
      if (entryId) this.api.entry(entryId).subscribe({ next: entry => { if (entry.campaignId === this.campaignId && entry.kind === this.kind) this.select(entry); }, error: e => this.error.set(apiError(e)) });
    });
  }
  ngOnDestroy() { this.subscription?.unsubscribe(); this.listRequest?.unsubscribe(); clearTimeout(this.searchTimer); }
  heading() { return narrativeHeading[this.kind]; }
  categoryLabel(value: string) { return this.kind === 'quests' ? (value === 'main' ? 'Principal' : 'Secundária') : value; }
  isMaster() { return ['owner', 'gm', 'co-gm'].includes(this.campaign()?.role || ''); }
  canCreate() { return !!this.campaign() && this.campaign()?.role !== 'spectator' && (!masterKinds.includes(this.kind) || this.isMaster()); }
  canEdit(entry: NarrativeEntry) {
    const authored = entry.authorId === this.api.user()?.id;
    return !!this.campaign() && this.campaign()?.role !== 'spectator' &&
      (!masterKinds.includes(this.kind) || this.isMaster()) && (authored || this.isMaster() && entry.visibility !== 'private');
  }
  visibilityLabel(value: string) { return value === 'campaign' ? 'Campanha' : value === 'gm' ? 'Mestres' : 'Só para mim'; }
  load() { this.listRequest?.unsubscribe(); this.loading.set(true); this.error.set(''); this.listRequest = this.api.entries(this.campaignId, this.kind, this.currentPage, this.search).pipe(finalize(() => this.loading.set(false))).subscribe({ next: p => this.page.set(p), error: e => this.error.set(apiError(e)) }); }
  onSearch() { clearTimeout(this.searchTimer); this.searchTimer = setTimeout(() => { this.currentPage = 1; this.selected.set(null); this.load(); }, 250); }
  changePage(step: number) { this.currentPage += step; this.selected.set(null); this.load(); }
  select(item: NarrativeEntry) { if (!this.canLeave()) return; this.selected.set(item); this.editing.set(false); this.error.set(''); }
  openLinked(id: string) { this.api.entry(id).subscribe({ next: entry => this.select(entry), error: error => this.error.set(apiError(error)) }); }
  newEntry() { if (!this.canLeave()) return; this.editingId = null; this.draft = emptyInput(); if (this.kind === 'quests') this.draft.category = 'main'; this.dateInput = ''; this.selected.set(null); this.editing.set(true); this.baseline = this.draftState(); this.error.set(''); }
  edit(item: NarrativeEntry) { if (!this.canLeave()) return; this.editingId = item.id; this.draft = { title: item.title, body: item.body, category: item.category, visibility: item.visibility, eventAt: item.eventAt, revision: item.revision }; this.dateInput = localDatetimeInput(item.eventAt); this.selected.set(null); this.editing.set(true); this.baseline = this.draftState(); this.error.set(''); }
  cancel() { if (!this.canLeave()) return; this.editing.set(false); this.error.set(''); }
  save() {
    if (this.busy()) return;
    const date = this.dateInput ? new Date(this.dateInput) : null;
    if (date && !Number.isFinite(date.getTime())) { this.error.set('Informe uma data v\u00e1lida.'); return; }
    this.error.set(''); this.busy.set(true);
    this.draft.eventAt = date?.toISOString() || null;
    const request = this.editingId ? this.api.updateEntry(this.editingId, this.draft) : this.api.createEntry(this.campaignId, this.kind, this.draft);
    request.pipe(finalize(() => this.busy.set(false))).subscribe({ next: entry => { this.editing.set(false); this.selected.set(entry); this.load(); }, error: e => this.error.set(apiError(e)) });
  }
  remove() {
    if (this.busy() || !this.editingId || !confirm('Excluir este registro permanentemente?')) return;
    this.busy.set(true); this.api.deleteEntry(this.editingId, this.draft.revision).pipe(finalize(() => this.busy.set(false))).subscribe({ next: () => { this.editing.set(false); this.selected.set(null); this.load(); }, error: e => this.error.set(apiError(e)) });
  }
  reveal(item: NarrativeEntry) { if (this.busy() || !confirm('Compartilhar este registro com toda a campanha?')) return; this.busy.set(true); this.api.revealEntry(item.id, item.revision).pipe(finalize(() => this.busy.set(false))).subscribe({ next: entry => { this.selected.set(entry); this.load(); }, error: e => this.error.set(apiError(e)) }); }
}
