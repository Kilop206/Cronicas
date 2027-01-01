import { Workspace,readable } from '../../core/workspace';
import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { ApiService, HomebrewDetails, HomebrewInput, HomebrewRelease, HomebrewReport, RpgSystem, apiError } from '../../api';

@Component({ imports: [FormsModule, RouterLink], template: `
  <main class="page narrow">
    <div class="page-heading"><h1>Homebrews</h1><a routerLink="/systems" class="button secondary">Meus projetos privados</a></div>
    <form class="cr-filters" (ngSubmit)="load(1)">
      <label>Buscar por título ou autor<input name="query" type="search" maxlength="120" [(ngModel)]="query"></label>
      <label>Sistema e edição<input name="compatibility" maxlength="80" placeholder="Ordem Paranormal 1.3" [(ngModel)]="system"></label>
      <label>Tipo de publicação<select name="filterKind" [(ngModel)]="filterKind"><option value="">Todos</option>
        @for (kind of kinds; track kind[0]) { <option [value]="kind[0]">{{kind[1]}}</option> }
      </select></label>
      <label><input name="mine" type="checkbox" [(ngModel)]="mine"> Minhas publicações e biblioteca privada</label>
      <button class="button" type="submit" [disabled]="loading()">Buscar</button>
    </form>
    @if (loading()) { <p role="status">Consultando catálogo…</p> }
    <div class="collection">
      @for (item of releases(); track item.id) {
        <article class="catalogue"><a [routerLink]="['/homebrews', item.id]" class="activity"><strong>{{ item.name }}</strong><small>{{kindLabel(item.contentKind)}} · {{ item.author }} · {{ item.version }} · {{visibilityName(item.visibility)}} · {{edition(item.compatibility)}}</small><p>{{item.description}}</p></a>
        <button class="text-link" type="button" (click)="ws.toggle('brew',item.id)">{{ws.list('brew').includes(item.id)?'Remover dos favoritos':'Favoritar'}}</button></article>
      } @empty { @if (!loading()&&!error()) { <p>Nenhuma publicação encontrada.</p> } }
    </div>
    <div class="form-actions" aria-label="Páginas do catálogo">
      @if (page > 1) { <button class="button secondary" type="button" [disabled]="loading()" (click)="load(page - 1)">Anterior</button> }
      @if (more()) { <button class="button secondary" type="button" [disabled]="loading()" (click)="load(page + 1)">Próxima</button> }
    </div>
    <details class="editor-panel" [open]="!!previous">
      <summary>Publicar uma versão</summary>
      <form (ngSubmit)="publish()" #releaseForm="ngForm">
        <label>Publicar como<select name="kind" [(ngModel)]="kind" (ngModelChange)="changeKind()" [disabled]="!!previous">
          @for (type of kinds; track type[0]) { <option [value]="type[0]">{{type[1]}}</option> }
        </select></label>
        @if (kind !== 'system') {
          <p>Ordem Paranormal 1.3 · conteúdo de consulta. As versões publicadas mantêm as escolhas anteriores.</p>
          <label>Título<input name="title" required minlength="2" maxlength="120" [(ngModel)]="name"></label>
          <label>Resumo<textarea name="description" required minlength="2" maxlength="2000" [(ngModel)]="description"></textarea></label>
          <label>Créditos<input name="credits" required minlength="2" maxlength="500" [(ngModel)]="credits"></label>
          @for (entry of entries; track entry; let i = $index) {
            <fieldset><legend>Conteúdo {{i+1}}</legend>
              @if (bundle()) {
                <label>Categoria<select [name]="'category'+i" [(ngModel)]="entry.kind">
                  @for (type of individual; track type[0]) { <option [value]="type[0]">{{type[1]}}</option> }
                </select></label>
                <label>Nome<input [name]="'entry'+i" [(ngModel)]="entry.name" required minlength="2" maxlength="120"></label>
              }
              <div class="resource-fields">
                <label>Custo<input [name]="'cost'+i" [(ngModel)]="entry.cost" maxlength="100"></label>
                <label>Ação<input [name]="'action'+i" [(ngModel)]="entry.action" maxlength="100"></label>
              </div>
              <label>Pré-requisitos<input [name]="'requirements'+i" [(ngModel)]="entry.requirements" maxlength="500"></label>
              <label>Regras e efeitos<textarea [name]="'effect'+i" [(ngModel)]="entry.effect" rows="4" required minlength="2" maxlength="4000"></textarea></label>
              @if (entries.length > 1) { <button type="button" class="text-link" (click)="entries.splice(i,1)">Remover item {{i+1}}</button> }
            </fieldset>
          }
          @if (bundle() && entries.length < 50) { <button type="button" class="button secondary" (click)="entries.push(blank())">Adicionar item</button> }
        } @else {
        <label>Projeto<select name="project" [(ngModel)]="project" required><option value="">Selecione</option>@for (item of systems(); track item.id) { <option [value]="item.id">{{ item.name }}</option> }</select></label>
        }
        <div class="resource-fields">
          <label>Versão<input name="version" [(ngModel)]="draft.version" required maxlength="32" placeholder="1.0.0"></label>
          @if (kind === "system") { <label>Compatibilidade de sistema próprio<input name="ownCompatibility" maxlength="80" placeholder="meu-sistema@1" [(ngModel)]="draft.compatibility"></label> }
        </div>
        <label>Alterações da versão<textarea rows="4" name="notes" [(ngModel)]="draft.notes" required minlength="2" maxlength="3000"></textarea></label>
        <label>IDs das versões dependentes, um por linha<textarea rows="3" name="dependencies" [(ngModel)]="dependencyText" maxlength="480"></textarea></label>
        <label>Visibilidade<select name="visibility" [(ngModel)]="draft.visibility"><option value="public">Catálogo público</option><option value="link">Acesso por link</option><option value="private">Privada</option></select></label>
        <label><input name="copy" type="checkbox" [(ngModel)]="draft.allowCopy"> Permito importar e duplicar esta versão. Sistemas públicos sem dependências também poderão ser usados diretamente.</label>
        <label><input name="rights" type="checkbox" [(ngModel)]="draft.declaredRights" required> Tenho autorização para compartilhar este conteúdo</label>
        <button class="button" type="submit" [disabled]="releaseForm.invalid || busy() || !draft.declaredRights">Publicar versão</button>
      </form>
    </details>
    @if (moderator()) {
      <section class="editor-panel"><h2>Denúncias pendentes</h2>
        @for (report of reports(); track report.id) {
          <article><a [routerLink]="['/homebrews', report.releaseId]">{{ report.name }} · {{ report.version }}</a><p>{{ report.reason }}</p>
            <button class="button button-small secondary" type="button" [disabled]="busy()" (click)="resolve(report, 'dismiss')">Encerrar denúncia</button>
            <button class="button button-small" type="button" [disabled]="busy()" (click)="resolve(report, 'withdraw')">Retirar publicação</button>
          </article>
        } @empty { <p>Nenhuma denúncia pendente.</p> }
      </section>
    }
    @if (error()) { <p role="alert" class="form-error">{{ error() }}</p> }
  </main>
` })
export class HomebrewsPage {
  ws=inject(Workspace);
  kindLabel(id?:string|null){return this.kinds.find(k=>k[0]===id)?.[1]||'Sistema';}
  visibilityName(value:string){return ({public:'Pública',private:'Privada',link:'Por link',withdrawn:'Retirada'} as Record<string,string>)[value]||'Restrita';}
  edition(value:string){return readable(value.replace('@',' '));}
  readonly releases = signal<HomebrewRelease[]>([]);
  readonly systems = signal<RpgSystem[]>([]);
  readonly reports = signal<HomebrewReport[]>([]);
  readonly moderator = signal(false);
  readonly error = signal('');
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly more = signal(false);
  private readonly destroy = inject(DestroyRef);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  query = ''; system = ''; mine = false; page = 1; project = ''; dependencyText = '';
  readonly individual = [['origem','Origem'],['trilha','Trilha'],['poder','Poder'],['ritual','Ritual'],['equipamento','Equipamento'],
    ['maldicao','Maldição'],['ameaca','Ameaça'],['regra','Regra opcional']];
  readonly kinds = [['system','Sistema completo'],...this.individual,['pacote','Pacote'],['suplemento','Suplemento']];
  filterKind = '';
  kind = 'system';
  name = ''; description = ''; credits = '';
  previous: string | null = null;
  private readonly from = inject(ActivatedRoute).snapshot.queryParamMap.get('from');
  blank() { return { kind:'origem', name:'', effect:'', cost:'', action:'', requirements:'' }; }
  entries = [this.blank()];
  bundle() { return this.kind === 'pacote' || this.kind === 'suplemento'; }
  changeKind() {
    if (this.entries.length > 1 && !this.bundle()) {
      this.kind = 'pacote';
      this.error.set('Remova os itens adicionais antes de publicar um único registro.');
    }
  }
  draft: HomebrewInput = { version: '', notes: '', visibility: 'public', allowCopy: false, declaredRights: false, compatibility: '', dependencies: [] };

  ngOnInit() {
    this.load(1);
    if (this.from) this.api.homebrew(this.from).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: item => {
        if (!item.content || !item.owner || !item.contentKind || item.content.importedFrom || item.moderated || item.unavailableDependencies) {
          this.error.set('Esta versão não está disponível para revisão.'); return;
        }
        this.kind = item.contentKind;
        this.previous = item.id;
        this.name = item.name; this.description = item.description; this.credits = item.content.credits;
        this.entries = item.content.entries;
        this.dependencyText = item.dependencies.map(d=>d.id).join('\n');
        this.draft.visibility = 'private';
      }, error: error => this.error.set(apiError(error))
    });
    this.api.systems().pipe(takeUntilDestroyed(this.destroy)).subscribe({ next: systems => this.systems.set(systems), error: error => this.error.set(apiError(error)) });
    this.loadReports();
  }

  load(page: number) {
    if (this.loading()) return;
    this.loading.set(true); this.error.set(''); this.page = page;
    this.api.homebrews(this.query.trim(), this.system.trim().replace(/^ordem paranormal 1\.3$/i,'ordem_paranormal@1.3'), this.mine, page, this.filterKind)
      .pipe(takeUntilDestroyed(this.destroy), finalize(() => this.loading.set(false))).subscribe({
        next: result => { this.releases.set(result.items); this.more.set(result.more); }, error: error => this.error.set(apiError(error))
      });
  }

  publish() {
    if (this.busy() || this.kind === 'system' && !this.project) return;
    const dependencies = this.dependencyText.split(/[\s,]+/).filter(Boolean);
    if (dependencies.some(id => !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))) { this.error.set('Confira os IDs das versões dependentes.'); return; }
    this.busy.set(true); this.error.set('');
    const publication = { ...this.draft, dependencies };
    const save = this.kind === 'system' ? this.api.publishHomebrew(this.project, publication)
      : this.api.publishContent({ kind: this.kind, name: this.name, description: this.description, previous: this.previous, publication,
          content: { credits:this.credits, entries:this.bundle() ? this.entries : [{...this.entries[0], kind:this.kind, name:this.name}] } });
    save.pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false))).subscribe({
      next: result => void this.router.navigate(['/homebrews', result.id]), error: error => this.error.set(apiError(error))
    });
  }

  resolve(report: HomebrewReport, decision: 'withdraw' | 'dismiss') {
    if (this.busy() || !confirm('Confirmar decisão de moderação?')) return;
    this.busy.set(true); this.error.set('');
    this.api.resolveHomebrewReport(report.id, decision).pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false))).subscribe({
      next: () => { this.loadReports(); this.load(this.page); }, error: error => this.error.set(apiError(error))
    });
  }

  private loadReports() {
    this.api.homebrewReports().pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: reports => { this.moderator.set(true); this.reports.set(reports); },
      error: error => { if (error?.status !== 404) this.error.set(apiError(error)); }
    });
  }
}

@Component({ imports: [FormsModule, RouterLink, DatePipe], template: `
  <main class="page narrow">
    <a routerLink="/homebrews" class="back-link">← Catálogo de homebrews</a>
    @if (release(); as item) {
      <div class="page-heading"><div><h1>{{ item.name }}</h1><p>{{ item.author }} · {{ item.version }} · {{ item.compatibility }} · {{ item.publishedAt | date:'dd/MM/yyyy' }}</p></div></div>
      <p class="narrative-body">{{ item.description }}</p>
      @if (item.content; as content) {
        <p>{{item.contentKind}} · Créditos de {{content.credits}}</p>
        <p>Identificador da versão <code style="overflow-wrap:anywhere">{{item.id}}</code></p>
        @if (content.importedFrom) { <a [routerLink]="['/homebrews',content.importedFrom]">Versão de origem</a> }
        @for (entry of content.entries; track $index) {
          <section class="editor-panel">
            <h2>{{entry.name}}</h2><small>{{entry.kind}} · {{entry.action}} {{entry.cost}}</small>
            @if (entry.requirements) { <p>Pré-requisitos · {{entry.requirements}}</p> }
            <p class="narrative-body">{{entry.effect}}</p>
          </section>
        }
        @if (item.owner && !content.importedFrom && !item.moderated && !item.unavailableDependencies) {
          <a class="button secondary" routerLink="/homebrews" [queryParams]="{from:item.id}">Preparar nova versão</a>
        }
      }
      <h2>Changelog</h2><p class="narrative-body">{{ item.notes }}</p>
      @if (item.dependencies.length || item.unavailableDependencies) {
        <h2>Dependências</h2>
        <ul>@for (dep of item.dependencies; track dep.id) { <li><a [routerLink]="['/homebrews', dep.id]">{{ dep.name }} · {{ dep.version }}</a></li> }
          @if (item.unavailableDependencies) { <li>{{ item.unavailableDependencies }} versão(ões) indisponível(is)</li> }</ul>
      }
      <div class="form-actions">
        @if (item.canReference) {
          <a class="button" routerLink="/characters" [queryParams]="{system:item.id}">Criar ficha</a>
          <a class="button secondary" routerLink="/campaigns/new" [queryParams]="{system:item.id}">Criar campanha</a>
          <p>Esta versão fica vinculada à ficha ou campanha. Futuras publicações não mudam esse vínculo.</p>
        }
        @if (item.canCopy) {
          @if (!item.content?.importedFrom) { <button type="button" class="button" [disabled]="busy() || !!item.unavailableDependencies" (click)="copy(item.id)">{{item.content ? 'Copiar para biblioteca privada' : 'Criar variante independente'}}</button> }
          <a [href]="'/api/homebrews/' + item.id + '/export'" class="button secondary">Exportar JSON</a>
        }
        @if (item.owner && !item.moderated) {
          <label>Visibilidade<select [(ngModel)]="visibility">@if (!item.content?.importedFrom) { <option value="public">Catálogo público</option><option value="link">Acesso por link</option> }<option value="private">Privada</option><option value="withdrawn">Despublicado</option></select></label>
          <button type="button" class="button secondary" [disabled]="busy() || visibility === item.visibility" (click)="change(item.id)">Salvar visibilidade</button>
        }
      </div>
      @if (item.visibility !== 'withdrawn') {
        <details><summary>Denunciar publicação</summary>
          <form (ngSubmit)="report(item.id)" #reportForm="ngForm"><label>Motivo<textarea name="reason" [(ngModel)]="reason" required minlength="10" maxlength="1000" rows="3"></textarea></label>
            <button class="button secondary" type="submit" [disabled]="busy() || reportForm.invalid">Enviar denúncia</button>
          </form>
        </details>
      }
    }
    @if (feedback()) { <p role="status">{{ feedback() }}</p> }
    @if (error()) { <p role="alert" class="form-error">{{ error() }}</p> }
  </main>
` })
export class HomebrewDetailPage {
  readonly release = signal<HomebrewDetails | null>(null);
  readonly error = signal(''); readonly feedback = signal(''); readonly busy = signal(false);
  private readonly destroy = inject(DestroyRef);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  visibility = ''; reason = '';
  constructor() { inject(ActivatedRoute).paramMap.pipe(takeUntilDestroyed(this.destroy)).subscribe(params => this.load(params.get('id')!)); }
  private load(id: string) {
    this.release.set(null); this.error.set('');
    this.api.homebrew(id).pipe(takeUntilDestroyed(this.destroy)).subscribe({ next: item => { this.release.set(item); this.visibility = item.visibility; }, error: error => this.error.set(apiError(error)) });
  }
  copy(id: string) {
    if (this.busy()) return;
    this.busy.set(true); this.error.set('');
    this.api.copyHomebrew(id).pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false))).subscribe({
      next: result => void this.router.navigate([result.contentKind ? '/homebrews' : '/systems', result.id]), error: error => this.error.set(apiError(error))
    });
  }
  change(id: string) {
    if (this.busy()) return;
    this.busy.set(true); this.error.set('');
    this.api.homebrewVisibility(id, this.visibility).pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false))).subscribe({
      next: () => { this.feedback.set('Visibilidade atualizada.'); this.load(id); }, error: error => this.error.set(apiError(error))
    });
  }
  report(id: string) {
    if (this.busy()) return;
    this.busy.set(true); this.error.set('');
    this.api.reportHomebrew(id, this.reason.trim()).pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false))).subscribe({
      next: () => { this.reason = ''; this.feedback.set('Denúncia registrada para análise.'); }, error: error => this.error.set(apiError(error))
    });
  }
}
