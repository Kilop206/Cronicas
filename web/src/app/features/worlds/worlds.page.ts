import { confirmDiscard, preventUnsavedUnload } from '../../core/unsaved-changes';
import { CommonModule } from '@angular/common';
import { Component, HostListener, OnInit, OnDestroy, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription, finalize } from 'rxjs';
import { ApiService, Page, World, WorldArticle, WorldArticleInput, WorldArticleLink, WorldDetail, apiError } from '../../api';

@Component({ standalone: true, imports: [CommonModule, FormsModule, RouterLink], template: `
  <main class="page"><div class="page-heading"><div><span class="overline">ATLAS PESSOAL</span><h1>Universos</h1><p>Mundos que abrigam suas campanhas e histórias.</p></div></div>
    <div *ngIf="error()" class="notice error" role="alert">{{ error() }}</div>
    <p *ngIf="loading()" class="loading" role="status">Abrindo universos...</p><div *ngIf="!loading() && !error() && !worlds().length" class="empty-state small"><h2>Seu atlas ainda está vazio</h2><p>Crie seu primeiro universo abaixo.</p></div><div class="system-grid"><a *ngFor="let world of worlds()" [routerLink]="['/worlds', world.id]" class="system-card"><span class="overline">{{ world.ownerId === api.user()?.id ? 'SEU UNIVERSO' : 'COMPARTILHADO' }}</span><h2>{{ world.name }}</h2><p>{{ world.description || 'Um mundo aguardando suas histórias.' }}</p><small>Abrir universo →</small></a></div>
    <form class="editor-panel world-create" (ngSubmit)="create()" #form="ngForm"><div class="panel-heading"><span>NOVO UNIVERSO</span><h2>Comece um mundo</h2></div>
      <label>Nome<input name="name" [(ngModel)]="name" required minlength="3" maxlength="120" placeholder="Ex.: Arquipélago das Marés"></label>
      <label>Descrição<textarea name="description" [(ngModel)]="description" maxlength="4000" rows="3"></textarea></label>
      <button class="button" [disabled]="form.invalid || busy()">{{ busy() ? 'Criando...' : 'Criar universo' }}</button></form>
  </main>` })
export class WorldsPage implements OnInit {
  api = inject(ApiService); private router = inject(Router); worlds = signal<World[]>([]); loading = signal(true); error = signal(''); busy = signal(false); name = ''; description = '';
  ngOnInit() { this.api.worlds().pipe(finalize(() => this.loading.set(false))).subscribe({ next: items => this.worlds.set(items), error: e => this.error.set(apiError(e)) }); }
  create() { if (this.busy()) return; this.busy.set(true); this.error.set(''); this.api.createWorld(this.name, this.description).pipe(finalize(() => this.busy.set(false))).subscribe({ next: world => void this.router.navigate(['/worlds', world.id]), error: e => this.error.set(apiError(e)) }); }
}

const emptyArticle = (): WorldArticleInput => ({ title: '', body: '', category: 'general', visibility: 'private', revision: 1 });

@Component({ standalone: true, imports: [CommonModule, FormsModule, RouterLink], template: `
  <main class="page" *ngIf="world() as item"><a routerLink="/worlds" class="back-link">← Todos os universos</a>
    <div class="page-heading"><div><h1>{{ item.name }}</h1><p *ngIf="item.description">{{ item.description }}</p></div></div>
    <div *ngIf="error()" class="notice error" role="alert">{{ error() }}</div>
    <div class="world-campaigns"><h2>Campanhas e épocas</h2><div *ngIf="!item.campaigns.length" class="room-note">Associe uma campanha no workspace dela para compartilhar este universo.</div>
      <div *ngFor="let campaign of item.campaigns" class="world-link-row"><a [routerLink]="['/campaigns', campaign.campaignId]">{{ campaign.name }}</a><span *ngIf="campaign.era">{{ campaign.era }}</span><button *ngIf="campaign.role === 'owner'" type="button" class="text-link" (click)="eraCampaign = campaign.campaignId; era = campaign.era || ''">Editar época</button></div>
      <form *ngIf="eraCampaign" (ngSubmit)="saveEra()" class="form-actions"><label>Época<input name="era" [(ngModel)]="era" maxlength="120" placeholder="Ex.: Primeira era, inverno de 1924"></label><button class="button button-small" [disabled]="busy()">Salvar época</button><button type="button" class="text-link" (click)="eraCampaign = ''">Cancelar</button></form>
    </div>
    <div class="section-heading"><div><h2>Enciclopédia do universo</h2></div><button *ngIf="canWrite()" type="button" class="button button-small" (click)="newArticle()">+ Novo artigo</button></div>
    <div class="narrative-layout"><section class="narrative-list"><label class="search-field"><span aria-hidden="true">⌕</span><input type="search" [(ngModel)]="search" (ngModelChange)="searchChanged()" placeholder="Buscar artigos" aria-label="Buscar artigos"></label><label>Filtrar por tipo<select [(ngModel)]="categoryFilter" (ngModelChange)="searchChanged()"><option value="">Todos</option><option *ngFor="let option of categories" [value]="option[0]">{{ option[1] }}</option></select></label>
      <div *ngIf="!articlesLoading() && !error() && !articles()?.items?.length" class="empty-state small"><h3>Nenhum artigo encontrado</h3><p>Crie um lugar, pessoa ou acontecimento para iniciar a enciclopédia.</p></div>
      <p *ngIf="articlesLoading()" role="status" class="loading">Buscando artigos...</p><button *ngFor="let article of articles()?.items" type="button" class="narrative-row" (click)="select(article)"><span class="overline">{{ categoryLabel(article.category) }}</span><strong>{{ article.title }}</strong><small>Atualizado {{ article.updatedAt | date:'dd/MM/yyyy' }}</small></button>
      <div class="pagination" *ngIf="(articles()?.total || 0) > 20"><button [disabled]="pageNumber === 1" (click)="changePage(-1)">Anterior</button><span>Página {{ pageNumber }}</span><button [disabled]="pageNumber * 20 >= (articles()?.total || 0)" (click)="changePage(1)">Próxima</button></div></section>
      <section *ngIf="selected() as article" class="editor-panel narrative-detail"><div class="panel-heading"><span>{{ categoryLabel(article.category) }}</span><h2>{{ article.title }}</h2></div><div class="narrative-meta">{{ article.visibility === 'campaign' ? 'Compartilhado' : article.visibility === 'gm' ? 'Mestres' : 'Privado' }}</div><div class="narrative-body">{{ article.body }}</div><button *ngIf="canEdit(article)" type="button" class="text-link" (click)="edit(article)">Editar artigo</button>
        <div class="world-links"><h3>Relações e referências</h3><p *ngIf="!links().length" class="room-note">Este artigo ainda não possui relações.</p>
          <div *ngFor="let link of links()" class="world-link-row"><button type="button" class="text-link" (click)="openLinkedArticle(link.article.id)">{{ link.article.title }}</button><span>{{ link.direction === 'outgoing' ? 'Para' : 'De' }} · {{ relationLabel(link.kind) }} · {{ link.label }}</span><button *ngIf="link.direction === 'outgoing' && canEdit(article) || canMaster()" type="button" class="text-link danger" (click)="removeLink(link)">Remover</button></div>
          <div *ngIf="canEdit(article)" class="world-link-create"><label>Relacionar com artigo<input type="search" [(ngModel)]="targetSearch" (ngModelChange)="searchTargets()" placeholder="Buscar artigo do universo"></label>
            <div *ngIf="targetResults().length" class="link-suggestions"><button *ngFor="let target of targetResults()" type="button" (click)="chooseTarget(target)">{{ target.title }} <small>{{ target.category }}</small></button></div>
            <p *ngIf="targetId" class="room-note">Selecionado: {{ targetSearch }}</p><label>Tipo de relação<select [(ngModel)]="linkKind"><option *ngFor="let type of relations" [value]="type[0]">{{ type[1] }}</option></select></label><label>Descrição<input [(ngModel)]="linkLabel" maxlength="80" placeholder="Ex.: pertence a, fica em"></label>
            <button type="button" class="button button-small" [disabled]="!targetId || linkLabel.trim().length < 2 || busy()" (click)="addLink(article)">Adicionar relação</button></div></div></section>
      <form *ngIf="editing()" class="editor-panel narrative-detail" (ngSubmit)="saveArticle()" #form="ngForm"><div class="panel-heading"><span>ENCICLOPÉDIA</span><h2>{{ editingId ? 'Editar artigo' : 'Novo artigo' }}</h2></div>
        <label>Título<input name="title" [(ngModel)]="draft.title" required minlength="2" maxlength="160"></label>
        <label>Categoria<input name="category" [(ngModel)]="draft.category" required maxlength="40" pattern="[a-z][a-z0-9_-]*" list="world-entity-types" placeholder="location"><datalist id="world-entity-types"><option *ngFor="let option of categories" [value]="option[0]">{{ option[1] }}</option></datalist></label>
        <label>Visibilidade<select name="visibility" [(ngModel)]="draft.visibility"><option value="private">Privado</option><option *ngIf="canMaster()" value="gm">Mestres</option><option value="campaign">Campanhas relacionadas</option></select></label>
        <label>Conteúdo<textarea name="body" [(ngModel)]="draft.body" rows="13" maxlength="40000"></textarea></label>
        <div class="form-actions"><button type="button" class="text-link" (click)="cancelArticle()">Cancelar</button><button *ngIf="editingId" type="button" class="text-link danger" [disabled]="busy()" (click)="deleteArticle()">Excluir</button><button class="button" [disabled]="form.invalid || busy()">{{ busy() ? 'Salvando...' : 'Salvar artigo' }}</button></div></form>
      <div *ngIf="!selected() && !editing()" class="narrative-placeholder"><p>Selecione um artigo para ler.</p></div></div>
    <form *ngIf="item.ownerId === api.user()?.id" class="editor-panel world-settings" (ngSubmit)="saveWorld()" #worldForm="ngForm"><div class="panel-heading"><span>CONFIGURAÇÕES DO UNIVERSO</span><h2>Identidade</h2></div>
      <label>Nome<input name="worldName" [(ngModel)]="name" required minlength="3" maxlength="120"></label><label>Descrição<textarea name="worldDescription" [(ngModel)]="description" maxlength="4000" rows="3"></textarea></label>
      <div class="form-actions"><button type="button" class="text-link danger" (click)="deleteWorld()">Excluir universo</button><button class="button" [disabled]="worldForm.invalid || busy()">Salvar universo</button></div></form>
  </main><main class="page" *ngIf="!world()"><div *ngIf="worldLoading()" class="loading" role="status">Abrindo universo...</div><div *ngIf="error()" class="notice error" role="alert">{{ error() }}</div></main>` })
export class WorldDetailPage implements OnInit, OnDestroy {
  private baseline = ''; private departing = false;
  private articlePending() { return this.editing() && this.baseline !== JSON.stringify(this.draft); }
  private pending() { const world = this.world(); return !this.departing && (this.busy() || this.articlePending() || !!world && (this.name !== world.name || this.description !== world.description)); }
  canLeave() { return confirmDiscard(this.pending()); }
  @HostListener('window:beforeunload', ['$event']) beforeUnload(event: BeforeUnloadEvent) { preventUnsavedUnload(event, this.pending()); }
  cancelArticle() { if (confirmDiscard(this.articlePending())) this.editing.set(false); }
  api = inject(ApiService); private route = inject(ActivatedRoute); private router = inject(Router); private searchTimer?: ReturnType<typeof setTimeout>; private targetTimer?: ReturnType<typeof setTimeout>; private subscription?: Subscription;
  id = this.route.snapshot.paramMap.get('id')!; world = signal<WorldDetail | null>(null); articles = signal<Page<WorldArticle> | null>(null); selected = signal<WorldArticle | null>(null);
  links = signal<WorldArticleLink[]>([]); targetResults = signal<WorldArticle[]>([]); targetSearch = ''; targetId = ''; linkLabel = ''; linkKind = 'related'; categoryFilter = ''; eraCampaign = ''; era = '';
  categories = [['general','Geral'], ['character','Personagem'], ['npc','NPC'], ['creature','Criatura'], ['organization','Organização'], ['location','Local'], ['event','Evento'], ['session','Sessão'], ['document','Documento'], ['quest','Missão'], ['clue','Pista'], ['item','Item'], ['concept','Conceito']];
  relations = [['related','Relacionado'], ['located','Localização'], ['member','Vínculo'], ['appears','Aparição'], ['preceded','Cronologia'], ['evidence','Evidência'], ['owns','Posse']];
  categoryLabel(key: string) { return this.categories.find(item => item[0] === key)?.[1] ?? key; }
  relationLabel(key?: string) { return this.relations.find(item => item[0] === key)?.[1] ?? 'Relacionado'; }
  articlesLoading = signal(true); worldLoading = signal(true); editing = signal(false); editingId: string | null = null; draft = emptyArticle(); error = signal(''); busy = signal(false); name = ''; description = ''; search = ''; pageNumber = 1;
  ngOnInit() { this.subscription = this.route.paramMap.subscribe(params => { this.id = params.get('id')!; this.loadWorld(); this.loadArticles(); const articleId = this.route.snapshot.queryParamMap.get('article'); if (articleId) this.openLinkedArticle(articleId); }); }
  ngOnDestroy() { this.subscription?.unsubscribe(); clearTimeout(this.searchTimer); clearTimeout(this.targetTimer); }
  loadWorld() { this.worldLoading.set(true); this.api.world(this.id).pipe(finalize(() => this.worldLoading.set(false))).subscribe({ next: value => { this.world.set(value); this.name = value.name; this.description = value.description; }, error: e => this.error.set(apiError(e)) }); }
  loadArticles() { this.articlesLoading.set(true); this.api.worldArticles(this.id, this.pageNumber, this.search, this.categoryFilter).pipe(finalize(() => this.articlesLoading.set(false))).subscribe({ next: value => this.articles.set(value), error: e => this.error.set(apiError(e)) }); }
  canMaster() { const item = this.world(); return item?.ownerId === this.api.user()?.id || !!item?.campaigns.some(c => ['owner', 'gm', 'co-gm'].includes(c.role)); }
  canWrite() { const item = this.world(); return this.canMaster() || !!item?.campaigns.some(c => c.role !== 'spectator'); }
  canEdit(article: WorldArticle) { return this.canMaster() || this.canWrite() && article.authorId === this.api.user()?.id; }
  searchChanged() { clearTimeout(this.searchTimer); this.searchTimer = setTimeout(() => { this.pageNumber = 1; this.loadArticles(); }, 250); }
  changePage(step: number) { this.pageNumber += step; this.loadArticles(); }
  select(article: WorldArticle) { if (!confirmDiscard(this.articlePending())) return; this.selected.set(article); this.editing.set(false); this.links.set([]); this.targetId = ''; this.targetSearch = ''; this.targetResults.set([]); this.loadLinks(article.id); }
  loadLinks(articleId: string) { this.api.worldArticleLinks(articleId).subscribe({ next: links => { if (this.selected()?.id === articleId) this.links.set(links); }, error: e => this.error.set(apiError(e)) }); }
  openLinkedArticle(id: string) { this.api.worldArticle(id).subscribe({ next: article => this.select(article), error: e => this.error.set(apiError(e)) }); }
  searchTargets() { this.targetId = ''; clearTimeout(this.targetTimer); if (this.targetSearch.trim().length < 2) { this.targetResults.set([]); return; } this.targetTimer = setTimeout(() => this.api.worldArticles(this.id, 1, this.targetSearch).subscribe({ next: page => this.targetResults.set(page.items.filter(x => x.id !== this.selected()?.id)), error: e => this.error.set(apiError(e)) }), 250); }
  chooseTarget(article: WorldArticle) { this.targetId = article.id; this.targetSearch = article.title; this.targetResults.set([]); }
  addLink(article: WorldArticle) { if (this.busy() || !this.targetId) return; this.busy.set(true); this.error.set(''); this.api.createWorldArticleLink(article.id, this.targetId, this.linkLabel.trim(), this.linkKind).pipe(finalize(() => this.busy.set(false))).subscribe({ next: () => { this.targetId = ''; this.targetSearch = ''; this.linkLabel = ''; this.loadLinks(article.id); }, error: e => this.error.set(apiError(e)) }); }
  removeLink(link: WorldArticleLink) { if (this.busy() || !confirm('Remover esta rela\u00e7\u00e3o?')) return; this.busy.set(true); this.error.set(''); this.api.deleteWorldArticleLink(link.id).pipe(finalize(() => this.busy.set(false))).subscribe({ next: () => { const article = this.selected(); if (article) this.loadLinks(article.id); }, error: e => this.error.set(apiError(e)) }); }
  newArticle() { if (!confirmDiscard(this.articlePending())) return; this.selected.set(null); this.editingId = null; this.draft = emptyArticle(); this.editing.set(true); this.baseline = JSON.stringify(this.draft); this.error.set(''); }
  edit(article: WorldArticle) { if (!confirmDiscard(this.articlePending())) return; this.selected.set(null); this.editingId = article.id; this.draft = { title: article.title, body: article.body, category: article.category, visibility: article.visibility, revision: article.revision }; this.editing.set(true); this.baseline = JSON.stringify(this.draft); this.error.set(''); }
  saveArticle() { if (this.busy()) return; this.busy.set(true); this.error.set(''); const request = this.editingId ? this.api.updateWorldArticle(this.editingId, this.draft) : this.api.createWorldArticle(this.id, this.draft); request.pipe(finalize(() => this.busy.set(false))).subscribe({ next: value => { this.editing.set(false); this.select(value); this.loadArticles(); }, error: e => this.error.set(apiError(e)) }); }
  deleteArticle() { if (this.busy() || !this.editingId || !confirm('Excluir este artigo?')) return; this.busy.set(true); this.api.deleteWorldArticle(this.editingId).pipe(finalize(() => this.busy.set(false))).subscribe({ next: () => { this.editing.set(false); this.loadArticles(); }, error: e => this.error.set(apiError(e)) }); }
  saveEra() {
    if (this.busy() || !this.eraCampaign) return;
    const campaign = this.eraCampaign; const era = this.era.trim();
    this.busy.set(true); this.error.set('');
    this.api.setWorldEra(this.id, campaign, era).pipe(finalize(() => this.busy.set(false))).subscribe({ next: () => {
      this.world.update(world => world ? { ...world, campaigns: world.campaigns.map(item => item.campaignId === campaign ? { ...item, era } : item) } : world);
      this.eraCampaign = '';
    }, error: e => this.error.set(apiError(e)) });
  }
  saveWorld() { if (this.busy()) return; this.busy.set(true); this.error.set(''); this.api.updateWorld(this.id, this.name, this.description).pipe(finalize(() => this.busy.set(false))).subscribe({ next: () => this.loadWorld(), error: e => this.error.set(apiError(e)) }); }
  deleteWorld() { if (this.busy() || !confirm('Excluir este universo e seus artigos?')) return; this.busy.set(true); this.api.deleteWorld(this.id).pipe(finalize(() => this.busy.set(false))).subscribe({ next: () => { this.departing = true; void this.router.navigateByUrl('/worlds'); }, error: e => this.error.set(apiError(e)) }); }
}
