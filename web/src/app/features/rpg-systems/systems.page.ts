import { Workspace } from '../../core/workspace';
import { CatalogItem, systemChanges, systemLabels } from './system-comparison';
import { confirmDiscard, preventUnsavedUnload } from '../../core/unsaved-changes';
import { CocOccupationEditorComponent, isOccupationDefinition } from './coc-occupation-editor.component';
import { CommonModule, DOCUMENT } from '@angular/common';
import { Component, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { CatalogReview, ApiService, CthulhuOccupationDefinition, DeclarativeEffect, NpcTemplate, RpgSystem, SheetLayout, SystemField, SystemRevision, apiError } from '../../api';
import { SheetLayoutDesignerComponent, SheetLayoutPreviewComponent } from '../sheets/editor/sheet-layout-designer.component';
import { SHEET_TEMPLATES } from '../../system-templates';
import { canAssociateTemplate } from '../sheets/rendering/sheet-renderer-registry';
import {ParanormalThreatEditorComponent} from '../sheets/renderers/paranormal/paranormal-threat-editor.component';
import {blankThreatSheet,isThreatSheet} from '../sheets/renderers/paranormal/paranormal-threat';

const newSheetLayout = (): SheetLayout => ({ accentColor: '#aa9acd', skin: 'investigation', pages: [
  { id: 'principal', title: 'Principal', blocks: [
    { id: 'identidade', kind: 'identity', span: 8, title: 'Identidade', key: null, text: null, style: 'plain' },
    { id: 'retrato', kind: 'portrait', span: 4, title: 'Retrato', key: null, text: null, style: 'panel' }
  ] },
  { id: 'inventario', title: 'Inventário', blocks: [{ id: 'colecao_inventario', kind: 'inventory', span: 12, title: 'Inventário', key: null, text: null, style: 'plain' }] },
  { id: 'habilidades', title: 'Habilidades', blocks: [{ id: 'colecao_habilidades', kind: 'abilities', span: 12, title: 'Habilidades', key: null, text: null, style: 'plain' }] },
  { id: 'historico', title: 'Histórico', blocks: [{ id: 'colecao_historico', kind: 'history', span: 12, title: 'Histórico', key: null, text: null, style: 'plain' }] }
] });

function layoutFromFields(fields: SystemField[]): SheetLayout {
  const layout = newSheetLayout();
  let page=layout.pages[0];
  for (const field of fields) {
    if(page.blocks.length>=40){page={id:`campos_${layout.pages.length+1}`,title:`Campos ${layout.pages.length-2}`,blocks:[]};layout.pages.splice(layout.pages.length-3,0,page);}
    page.blocks.push({ id: `campo_${field.key}`, kind: 'field', span: field.span || 6, title: field.label, key: field.key, text: null, style: 'panel' });
  }
  return layout;
}

@Component({ standalone: true, imports: [CommonModule, RouterLink], template: `
  <main class="page"><div class="page-heading"><div><span class="overline">REGRAS DO ARQUIVO</span><h1>Sistemas de RPG</h1><p>Escolha uma edição para criar uma ficha ou campanha. As regras de cada mesa ficam separadas.</p></div><div class="form-actions"><a routerLink="/homebrews" class="button secondary">Homebrews comunitários</a><a routerLink="/systems/new" class="button">Criar sistema</a></div></div>
    <section class="template-catalog" aria-label="Sistemas do Crônicas">
      <div class="section-heading"><h2>Sistemas do Crônicas</h2>
        <button type="button" class="text-link" [attr.aria-pressed]="onlyFavorites()" (click)="onlyFavorites.set(!onlyFavorites())">{{onlyFavorites()?'Ver todos':'Só favoritos'}}</button>
      </div>
      <div class="system-grid">
        @for (item of visibleEditions(); track item.id) {
          <article class="system-card">
            <span class="overline">Crônicas · {{item.rulesetVersion}} · v{{item.templateVersion}}</span>
            <h2><a [routerLink]="['/systems',item.id]">{{item.name}}</a></h2>
            <p>{{item.description}}</p>
            @if (item.templateId === 'ordem_paranormal') {
              <small>Sobrevivendo ao Horror · Estudos do Outro Lado · Guia de Criação de Ameaças</small>
            }
            <div class="cr-actions">
              <a class="button button-small" routerLink="/characters" [queryParams]="{system:item.id}">Criar ficha</a>
              <a class="text-link" routerLink="/campaigns/new" [queryParams]="{system:item.id}">Criar campanha</a>
              <button type="button" class="text-link" [attr.aria-label]="'Favoritar '+item.name" [attr.aria-pressed]="favorite(item)" (click)="toggle(item)">{{favorite(item)?'★ Favorito':'☆ Favoritar'}}</button>
            </div>
            <details><summary>Opções da edição</summary>
              <div class="cr-actions">
                <a class="text-link" [routerLink]="['/systems',item.id]">Consultar definição</a>
                <a class="text-link" routerLink="/compendium" [queryParams]="{system:item.id}">Compêndio</a>
                <a class="text-link" routerLink="/systems/new" [queryParams]="{preset:item.templateId,source:item.id}">Criar variante independente</a>
              </div>
            </details>
          </article>
        } @empty {
          @if (onlyFavorites() && !community().length) { <p>Você ainda não marcou favoritos. Use “Ver todos” e favorite uma edição.</p> }
        }
      </div>
    </section>
    @if (community().length) {
      <section class="template-catalog" aria-label="Sistemas da comunidade">
        <h2>Sistemas da comunidade</h2>
        <div class="system-grid">
          @for (group of community(); track group[0].projectId) {
            @let current = group[0];
            <article class="system-card">
              <span class="overline">Comunidade · {{current.author}}</span>
              <h2>{{current.name}}</h2><p>{{current.description}}</p>
              <button type="button" class="text-link" [attr.aria-label]="'Favoritar '+current.name" [attr.aria-pressed]="favorite(current)" (click)="toggle(current)">{{favorite(current)?'★ Favorito':'☆ Favoritar'}}</button>
              @for (item of group; track item.id) {
                <div class="cr-actions">
                  <a class="text-link" [routerLink]="['/homebrews',item.id]">Versão {{item.publicationVersion}} · Ver alterações</a>
                  <a class="text-link" routerLink="/compendium" [queryParams]="{system:item.id}">Compêndio</a>
                  <a class="button button-small" routerLink="/characters" [queryParams]="{system:item.id}">Criar ficha</a>
                  <a class="text-link" routerLink="/campaigns/new" [queryParams]="{system:item.id}">Criar campanha</a>
                </div>
              }
            </article>
          }
        </div>
      </section>
    }
    <h2>Meus sistemas</h2>
    <div *ngIf="error()" class="notice error" role="alert">{{ error() }}</div><div *ngIf="loading()" class="loading">Carregando sistemas...</div>
    <div *ngIf="!loading() && !error() && !systems().length" class="empty-state"><h2>Nenhum sistema criado</h2><p>Comece com uma ficha livre ou modele uma ficha estruturada do seu jeito.</p><a routerLink="/systems/new" class="button">Criar meu sistema</a></div>
    @if (systems().length) {
      <details class="editor-panel">
        <summary>Revisar vínculos com o catálogo</summary>
        <p>Confira se uma definição pessoal pode usar a edição compartilhada. A prévia não altera fichas ou campanhas.</p>
        <label>Definição pessoal<select #source [disabled]="reviewBusy()" (change)="inspect(source.value)">
          <option value="">Selecione um sistema</option>
          @for (item of systems(); track item.id) { <option [value]="item.id">{{labels().get(item.id)}}</option> }
        </select></label>
        <div role="status">
          @if (reviewBusy()) { <p>Verificando vínculos…</p> }
          @if (review(); as plan) {
            @if (plan.applied) { <p>Vínculos transferidos. A versão anterior permanece no histórico.</p> }
            @else if (plan.blocker) { <p>{{plan.blocker}}</p> }
            @else {
              <p>{{plan.classification==='identical'?'Definição idêntica':'Definição equivalente'}} · {{editionName(plan.destination)}}</p>
              <p>Campanhas próprias: {{plan.campaigns}} · Fichas pessoais: {{plan.personalSheets}}</p>
              <p>As campanhas e fichas transferidas deixam de acompanhar edições deste projeto. O original permanece disponível. Vínculos de terceiros e versões históricas serão mantidos.</p>
              <div class="cr-actions">
                <button class="button secondary" type="button" (click)="source.value=''; inspect('')">Cancelar</button>
                <button class="button" type="button" [disabled]="reviewBusy()" (click)="apply(plan)">Transferir vínculos</button>
              </div>
            }
          }
        </div>
      </details>
    }
    @if (systems().length > 1) {
      <details class="editor-panel">
        <summary>Comparar definições</summary>
        <label>Referência<select #first (change)="left.set(first.value)">
          <option value="">Selecione a referência</option>
          @for (s of systems(); track s.id) { <option [value]="s.id">{{labels().get(s.id)}}</option> }
        </select></label>
        <label>Variante<select #second (change)="right.set(second.value)">
          <option value="">Selecione a variante</option>
          @for (s of systems(); track s.id) { <option [value]="s.id">{{labels().get(s.id)}}</option> }
        </select></label>
        <div aria-live="polite">
          @if (changes(); as differences) {
            <ul>@for (line of differences; track $index) { <li>{{line}}</li> } @empty {
              <li>As estruturas comparadas são idênticas. Os vínculos continuam independentes.</li>
            }</ul>
          } @else { <p>Escolha duas definições diferentes para ver as alterações da referência para a variante.</p> }
        </div>
      </details>
    }
    <div class="system-grid"><a *ngFor="let system of systems()" [routerLink]="['/systems', system.id]" class="system-card"><span class="overline">{{ system.managedEdition ? 'EDIÇÃO PESSOAL ANTERIOR' : system.equivalent ? 'CÓPIA DA BASE' : system.layout ? 'FICHA DIAGRAMADA' : system.fields.length ? 'FICHA ESTRUTURADA' : 'FICHA LIVRE' }}</span><h2>{{ system.name }}</h2><p>{{ system.description || 'Sistema sem descrição.' }}</p><small>{{labels().get(system.id)}} · {{system.fields.length}} campos</small><small *ngIf="system.duplicateOf">Definição idêntica a {{original(system.duplicateOf)}}. Vínculos preservados.</small></a></div>
  </main>`, styles: [`.template-catalog{margin-block:1rem}.system-card{min-width:0;overflow-wrap:anywhere}.system-card .cr-actions{margin-block:.5rem}.system-card summary{cursor:pointer}.system-card h2 a{color:inherit} .template-catalog .section-heading { margin-bottom: 18px; }`] })
export class SystemsPage implements OnInit {
  private api = inject(ApiService); systems = signal<RpgSystem[]>([]); loading = signal(true); error = signal('');
  readonly labels = computed(() => systemLabels(this.systems()));
  readonly left = signal('');
  readonly right = signal('');
  readonly changes = computed(() => {
    const a = this.systems().find(s => s.id === this.left());
    const b = this.systems().find(s => s.id === this.right());
    return a && b && a !== b ? systemChanges(a,b) : null;
  });
  original(id:string){return this.labels().get(id)||'outra revisão';}
  private readonly ws = inject(Workspace);
  readonly editions = signal<CatalogItem[]>([]);
  readonly review = signal<CatalogReview|null>(null);
  readonly reviewBusy = signal(false);
  editionName(id:string|null) {
    const edition = this.editions().find(item=>item.id===id);
    return edition ? edition.name+' · '+edition.rulesetVersion+' · v'+edition.templateVersion : 'Edição do Crônicas';
  }
  inspect(id:string, digest?:string) {
    if (this.reviewBusy()) return;
    this.error.set('');
    this.review.set(null);
    if (!id) return;
    this.reviewBusy.set(true);
    this.api.catalogReview(id,digest).pipe(finalize(()=>this.reviewBusy.set(false))).subscribe({
      next: value => this.review.set(value), error: e => this.error.set(apiError(e))
    });
  }
  apply(plan:CatalogReview) {
    if (!plan.digest || plan.applied || !confirm('Transferir os vínculos revisados para '+this.editionName(plan.destination)+'?')) return;
    this.inspect(plan.source,plan.digest);
  }
  readonly onlyFavorites = signal(false);
  readonly stars = signal(this.ws.list('catalogStars'));
  readonly visibleEditions = computed(() => this.editions().filter(item => !item.projectId && (!this.onlyFavorites() || this.favorite(item))));
  readonly community = computed(() => {
    const groups = new Map<string,CatalogItem[]>();
    for (const item of this.editions()) {
      if (!item.projectId || (this.onlyFavorites() && !this.favorite(item))) continue;
      const versions = groups.get(item.projectId) ?? [];
      versions.push(item);
      groups.set(item.projectId, versions);
    }
    return [...groups.values()];
  });
  favorite(item: CatalogItem) { return this.stars().includes(item.projectId || item.templateId || item.id); }
  toggle(item: CatalogItem) {
    this.ws.toggle('catalogStars',item.projectId || item.templateId || item.id);
    this.stars.set(this.ws.list('catalogStars'));
  }
  ngOnInit() {
    this.api.systemCatalog().subscribe({next:items=>this.editions.set(items.filter(item=>item.ownerId===null)),error:e=>this.error.set(apiError(e))});
    this.api.systems().pipe(finalize(() => this.loading.set(false))).subscribe({ next: items => this.systems.set(items.filter(item => item.ownerId === this.api.user()?.id)), error: e => this.error.set(apiError(e)) }); }
}

@Component({ standalone: true, imports: [CocOccupationEditorComponent, CommonModule, FormsModule, RouterLink, SheetLayoutDesignerComponent, SheetLayoutPreviewComponent,ParanormalThreatEditorComponent], template: `
  <main class="page system-designer"><a routerLink="/systems" class="back-link">← Seus sistemas</a>
    <div class="page-heading"><div><span class="overline">{{!ownerId && managedEdition ? 'CATÁLOGO DE SISTEMAS' : 'ATELIÊ DE FICHAS'}}</span><h1>{{ isNew ? 'Criar sistema' : name }}</h1><p *ngIf="ownerId || !managedEdition">Desenhe a organização da ficha sem código executável. Cada campo é validado pela API.</p></div><a *ngIf="!isNew && !loading() && (ownsSystem() || (!ownerId && managedEdition)) && !error()" routerLink="/characters" [queryParams]="{ system: id }" class="button">Criar ficha pessoal</a></div>
    <div *ngIf="error()" class="notice error" role="alert">{{ error() }}</div><div *ngIf="loading()" class="loading">Abrindo sistema...</div>
    @if (forkedFrom) { <p class="notice">Variante independente · <a [routerLink]="['/systems',forkedFrom]">Consultar edição de origem</a>. A origem pode ficar indisponível se o autor retirar a publicação.</p> }
    <p *ngIf="managedEdition && !managedEdition.startsWith('community@')" class="notice">{{ownerId ? 'Edição pessoal anterior' : 'Base Crônicas'}} · {{rulesetVersion}} · v{{templateVersion}} · edição fixa.
      <a routerLink="/systems/new" [queryParams]="{preset:templateId,source:ownerId ? null : id}">Criar variante independente</a>
    </p>
    @if (!loading() && !error() && !ownerId && managedEdition) {
      <section class="editor-panel">
        <h2>{{managedEdition.startsWith('community@') ? 'Edição da comunidade' : 'Edição estável do Crônicas'}}</h2>
        <p>{{description}}</p>
        <p>Esta versão é fixa. As configurações de cada campanha ficam separadas.</p>
        @if (templateId === 'ordem_paranormal') {
          <p>Suplementos configuráveis na campanha · Sobrevivendo ao Horror, Estudos do Outro Lado e Guia de Criação de Ameaças.</p>
        }
        <div class="cr-actions">
          <a routerLink="/campaigns/new" [queryParams]="{system:id}" class="button">Criar campanha</a>
          @if (managedEdition.startsWith('community@')) {
            <a [routerLink]="['/homebrews',id]">Autoria, compatibilidade e alterações</a>
          } @else {
            <a routerLink="/homebrews">Explorar homebrews</a>
          }
          <a routerLink="/compendium" [queryParams]="{system:id}">Consultar compêndio</a>
        </div>
        <details><summary>Campos desta versão ({{fields.length}})</summary>
          <dl>@for (field of fields; track field.key) { <dt>{{field.label}}</dt><dd>{{field.section}} @if (field.formula) { · {{field.formula}} }</dd> }</dl>
        </details>
      </section>
    }
    <form *ngIf="!loading() && (isNew || ownerId || !managedEdition)" (ngSubmit)="save()" #form="ngForm" class="designer-layout">
      <section class="editor-panel designer-controls"><div class="panel-heading"><span>IDENTIDADE</span><h2>Definição do sistema</h2></div>
        <label>Nome<input name="name" [(ngModel)]="name" required minlength="3" maxlength="120" [disabled]="readonly()"></label>
        <label>Descrição<textarea name="description" [(ngModel)]="description" maxlength="2000" rows="3" [disabled]="readonly()"></textarea></label>
        <label *ngIf="!isNew && !templateId && !readonly() && compatibleTemplates().length">Vincular ficha existente a um modelo<select name="associateTemplate" [ngModel]="''" (ngModelChange)="associateTemplate($event)"><option value="">Escolha um modelo</option><option *ngFor="let template of compatibleTemplates()" [value]="template.id">{{ template.name }}</option></select><small>Preserva campos e personagens; a ficha passa a usar a experiência do modelo após salvar.</small></label>
        <label *ngIf="templateId && mode === 'structured'">Apresentação da ficha<select name="rendererMode" [(ngModel)]="rendererMode" [disabled]="readonly()"><option value="specialized">Ficha especializada do sistema</option><option value="layout">Composição visual personalizada</option></select><small>Use a composição visual se quiser posicionar livremente todos os blocos.</small></label>
        <div *ngIf="latestRulesTemplate() as update" class="rules-upgrade"><strong>Regras disponíveis: {{ update.name }} · modelo {{ update.version }}</strong><p>O sistema usa o modelo {{ templateVersion }}. Atualize os campos e revise as alterações antes de salvar. Personagens existentes serão recalculados; o histórico permite consultar os valores anteriores.</p><p *ngIf="update.id === 'tormenta20'">Em Tormenta20, os valores manuais de perícias e Defesa passarão a ser calculados a partir dos atributos, nível e treino.</p><button type="button" class="button button-small secondary" (click)="prepareRulesUpgrade()">Preparar atualização de regras</button></div>
        <p *ngIf="rulesUpgradeNotice" class="form-success" role="status">{{ rulesUpgradeNotice }}</p>
        <label *ngIf="isNew">Ponto de partida<select name="preset" [ngModel]="preset" (ngModelChange)="applyPreset($event)"><option value="blank">Em branco</option><option value="fantasy">Aventura fantástica genérica</option><option value="mystery">Investigação genérica</option><option *ngFor="let template of templates" [value]="template.id">{{ template.name }} (não oficial)</option></select></label>
        <fieldset class="mode-choice" [disabled]="readonly()"><legend>Como criar a ficha</legend>
          <label [class.selected]="mode === 'free'"><input type="radio" name="mode" [checked]="mode === 'free'" (change)="mode = 'free'"><span><strong>Livre</strong><small>Jogadores adicionam campos manualmente à própria ficha.</small></span></label>
          <label [class.selected]="mode === 'structured'"><input type="radio" name="mode" [checked]="mode === 'structured'" (change)="mode = 'structured'"><span><strong>Diagramada</strong><small>Você define páginas, blocos, campos e recursos da ficha.</small></span></label>
        </fieldset>
        <div *ngIf="mode === 'structured'" class="designer-fields"><div class="section-heading designer-field-heading"><h2>Diagrama da ficha</h2><button *ngIf="!readonly() && matchingTemplate()" type="button" class="button button-small secondary" (click)="applyCatalogLayout()">Usar composição do modelo</button><button *ngIf="!readonly()" type="button" class="button" [disabled]="fields.length >= 100" (click)="addField()">Adicionar campo</button></div>
          <p class="muted">Defina os dados aqui e posicione cada campo no compositor de páginas abaixo.</p>
          <div class="editor-switch" role="group" aria-label="Modo de edição"><button type="button" [class.active]="editorMode === 'visual'" (click)="setEditorMode('visual')">Editor visual</button><button type="button" [class.active]="editorMode === 'json'" (click)="setEditorMode('json')">Definição JSON</button></div>
          <div *ngIf="editorMode === 'visual'"><div *ngFor="let field of fields; let i = index" class="system-field-editor">
            <div class="system-field-head"><strong>{{ field.label || 'Novo campo' }}</strong><div *ngIf="!readonly()" class="field-actions"><button type="button" class="text-link" [disabled]="i === 0" (click)="moveField(i, -1)" aria-label="Mover campo para cima">↑</button><button type="button" class="text-link" [disabled]="i === fields.length - 1" (click)="moveField(i, 1)" aria-label="Mover campo para baixo">↓</button><button type="button" class="text-link danger" (click)="removeField(i)">Remover</button></div></div>
            <div class="system-field-grid"><label>Chave<input [name]="'key' + i" [ngModel]="field.key" (ngModelChange)="renameField(field, $event)" required pattern="[a-z][a-z0-9_]{1,39}" [disabled]="readonly()"></label>
              <label>Rótulo<input [name]="'label' + i" [(ngModel)]="field.label" required minlength="2" maxlength="80" [disabled]="readonly()"></label>
              <label>Seção<input [name]="'section' + i" [(ngModel)]="field.section" required minlength="2" maxlength="60" [disabled]="readonly()"></label>
              <label>Tipo<select [name]="'type' + i" [ngModel]="field.type" (ngModelChange)="setFieldType(field, $event)" [disabled]="readonly()"><option value="text">Texto</option><option value="longtext">Texto longo</option><option value="number">Número</option><option value="boolean">Sim/não</option><option value="select">Seleção</option><option value="list">Lista repetível</option><option value="table">Tabela repetível</option></select></label>
              <label>Largura<select [name]="'span' + i" [(ngModel)]="field.span" [disabled]="readonly()"><option [ngValue]="3">¼ da linha</option><option [ngValue]="4">⅓ da linha</option><option [ngValue]="6">½ linha</option><option [ngValue]="12">Linha inteira</option></select></label>
              <label>Permissão de edição<select [name]="'editRole' + i" [ngModel]="field.editRole || 'both'" (ngModelChange)="field.editRole = $event" [disabled]="readonly()"><option value="both">Dono e mestre</option><option value="gm">Somente mestre</option></select></label>
              <label *ngIf="field.type === 'number'">Mínimo<input type="number" [name]="'min' + i" [(ngModel)]="field.min" [disabled]="readonly()"></label>
              <label *ngIf="field.type === 'number'">Máximo<input type="number" [name]="'max' + i" [(ngModel)]="field.max" [disabled]="readonly()"></label>
              <label *ngIf="field.type === 'number'">Valor inicial<input type="number" [name]="'default' + i" [ngModel]="field.defaultValue" (ngModelChange)="field.defaultValue = $event === '' || $event == null ? null : +$event" [disabled]="readonly() || !!field.formula"></label>
              <label *ngIf="field.type === 'text'">Valor inicial<input [name]="'default' + i" [(ngModel)]="field.defaultValue" maxlength="300" [disabled]="readonly()"></label>
              <label *ngIf="field.type === 'boolean'" class="checkbox-field"><input type="checkbox" [name]="'default' + i" [ngModel]="field.defaultValue === true" (ngModelChange)="field.defaultValue = $event" [disabled]="readonly()"> Começa marcado</label>
              <label *ngIf="field.type === 'number'" class="wide">Cálculo automático<input [name]="'formula' + i" [(ngModel)]="field.formula" maxlength="200" placeholder="nivel * 100 + experiencia" [disabled]="readonly()"><small>Use chaves de outros campos numéricos, +, -, *, / e parênteses. O resultado fica somente para leitura.</small></label>
              <label *ngIf="field.type === 'number'" class="wide">Rolagem do campo<input [name]="'roll' + i" [(ngModel)]="field.rollExpression" maxlength="80" placeholder="1d20+&#123;bonus&#125;" [disabled]="readonly()"><small>Ex.: 1d20+3 ou 1d20+&#123;bonus&#125;. O resultado aparece na campanha.</small></label>
              <label *ngIf="field.type === 'select'" class="wide">Opções separadas por vírgula<input [name]="'options' + i" [ngModel]="field.options?.join(', ') || ''" (ngModelChange)="field.options = parseOptions($event)" [disabled]="readonly()"></label></div>
              <label *ngIf="field.type === 'table'">Colunas da tabela<input [name]="'columns' + i" [ngModel]="columnLabels(field)" (ngModelChange)="setColumns(field,$event)" placeholder="Nome, Tipo, Custo" [disabled]="readonly()"><small>Separe os títulos por vírgula. Até 8 colunas; cada ficha pode adicionar até 30 linhas.</small></label>
              <div *ngIf="field.type === 'table'" class="system-field-grid"><label *ngFor="let column of field.columns; let c=index">{{ column.label }}<select [name]="'columnType' + i + '_' + c" [(ngModel)]="column.type" [disabled]="readonly()"><option value="text">Texto</option><option value="number">Número</option><option value="boolean">Sim/não</option><option value="dice">Rolagem de dados</option></select></label></div>
          </div></div>
          <label *ngIf="editorMode === 'json'">Campos em JSON<textarea name="json" [(ngModel)]="jsonDraft" rows="18" spellcheck="false" [disabled]="readonly()"></textarea><small>Use um array de campos com key, label, type, section, span, min, max, options, defaultValue, formula e rollExpression. Nenhum script é executado.</small></label>
          <app-sheet-layout-designer [layout]="layout" [fields]="fields" [readOnly]="readonly()" (layoutChange)="layout = $event" (pageSelected)="selectedPreviewPage = $event" />
        </div>
        <app-coc-occupation-editor *ngIf="cthulhuOccupations && mode === 'structured'" [rules]="cthulhuOccupations" [fields]="fields" [readonly]="readonly()" />
        <details *ngIf="!readonly()" class="layout-json"><summary>Modelos de NPCs e ameaças · {{ npcTemplates.length }}</summary><p>O mestre pode preencher um NPC a partir destes modelos. Modelos narrativos são compartilhados; fichas de ameaças e Enigmas ficam reservados aos mestres.</p><button type="button" class="button button-small secondary" [disabled]="npcTemplates.length >= 12" (click)="addNpcTemplate()">Adicionar modelo de NPC</button>
          <div *ngFor="let npc of npcTemplates; let n=index" class="editor-panel"><label>Nome do modelo<input [name]="'npcName' + n" [(ngModel)]="npc.name" required minlength="2" maxlength="80"></label><label>Aparência<textarea [name]="'npcAppearance' + n" [(ngModel)]="npc.appearance" maxlength="2000" rows="2"></textarea></label><label>Personalidade<textarea [name]="'npcPersonality' + n" [(ngModel)]="npc.personality" maxlength="2000" rows="2"></textarea></label><label>Motivação<textarea [name]="'npcMotivation' + n" [(ngModel)]="npc.motivation" maxlength="2000" rows="2"></textarea></label><label>Relações<textarea [name]="'npcRelations' + n" [(ngModel)]="npc.relationships" maxlength="2000" rows="2"></textarea></label><label>Localização<input [name]="'npcLocation' + n" [(ngModel)]="npc.location" maxlength="160"></label><div class="resource-fields"><label>Vida inicial<input type="number" [name]="'npcHealth' + n" [(ngModel)]="npc.health" min="0" [max]="npc.maxHealth"></label><label>Vida máxima<input type="number" [name]="'npcMaxHealth' + n" [(ngModel)]="npc.maxHealth" min="1" max="9999"></label></div><label>Visibilidade<select [name]="'npcVisibility' + n" [(ngModel)]="npc.visibility"><option value="gm">Somente mestres</option><option value="campaign">Campanha</option></select></label><button *ngIf="!npc.sheet && templateId==='ordem_paranormal' && rulesetVersion==='1.3'" type="button" class="text-link" (click)="addThreatToTemplate(npc)">Adicionar ficha de ameaça</button><app-paranormal-threat-editor *ngIf="npc.sheet as sheet" [sheet]="sheet" (changed)="saved.set(false)" /><button type="button" class="text-link danger" (click)="removeNpcTemplate(n)">Remover modelo</button></div>
        </details>
        <details class="layout-json">
          <summary>Efeitos mecânicos · {{ customEffects.length }}</summary>
          <p>Defina alterações de recursos acionadas pela ficha. Uma condição pode comparar um recurso ou campo numérico.</p>
          <button *ngIf="!readonly()" type="button" class="button button-small secondary" [disabled]="customEffects.length >= 32" (click)="addEffect()">Adicionar efeito</button>
          <fieldset *ngFor="let effect of customEffects; let e=index" class="system-field-editor" [disabled]="readonly()">
            <legend>{{ effect.label || 'Efeito' }}</legend>
            <label>Nome<input [name]="'effectName' + e" [(ngModel)]="effect.label" required minlength="2" maxlength="80"></label>
            <label>Recurso<select [name]="'effectResource' + e" [(ngModel)]="effect.resource"><option value="health">Vida</option><option value="sanity">Sanidade</option><option value="mana">Energia ou recurso</option></select></label>
            <label>Alteração<input type="number" [name]="'effectDelta' + e" [(ngModel)]="effect.delta" min="-9999" max="9999" required></label>
            <label><input type="checkbox" [name]="'effectMaster' + e" [(ngModel)]="effect.masterOnly"> Apenas mestres</label>
            <label><input type="checkbox" [name]="'effectCondition' + e" [ngModel]="!!effect.when" (ngModelChange)="effect.when = $event ? { field: 'health', comparison: 'atLeast', value: 1 } : null"> Exigir condição</label>
            <ng-container *ngIf="effect.when as condition">
              <label>Campo<select [name]="'effectField' + e" [(ngModel)]="condition.field"><option value="health">Vida</option><option value="sanity">Sanidade</option><option value="mana">Energia ou recurso</option><option *ngFor="let field of conditionFields()" [value]="field.key">{{ field.label }}</option></select></label>
              <label>Comparação<select [name]="'effectComparison' + e" [(ngModel)]="condition.comparison"><option value="atLeast">Maior ou igual</option><option value="atMost">Menor ou igual</option><option value="equal">Igual</option></select></label>
              <label>Valor<input [name]="'effectValue' + e" [(ngModel)]="condition.value" type="number" min="-999999" max="999999" required></label>
            </ng-container>
            <button *ngIf="!readonly()" type="button" class="text-link danger" (click)="customEffects.splice(e, 1)">Remover efeito</button>
          </fieldset>
        </details>
        <p *ngIf="readonly()" class="room-note">Você pode consultar este sistema porque participa de uma campanha que o usa.</p>
        <div *ngIf="!readonly()" class="form-actions"><button type="button" class="button button-small secondary" (click)="exportTemplate()">Exportar modelo JSON</button><label class="button button-small secondary" style="cursor:pointer">Importar modelo JSON<input type="file" accept="application/json,.json" (change)="importTemplate($event)" hidden></label></div>
        <details *ngIf="!isNew && revisions.length" class="layout-json"><summary>Histórico do modelo · revisão {{ revision }}</summary><div *ngFor="let item of revisions" class="sheet-read-row"><span>Revisão {{ item.revision }} · {{ item.name }} · {{ item.savedAt | date:'short' }}</span><button type="button" class="button button-small secondary" [disabled]="busy() || readonly()" (click)="restoreRevision(item.revision)">Restaurar</button></div></details>
        <div *ngIf="!readonly()" class="form-actions"><button *ngIf="!isNew" type="button" class="text-link danger" (click)="remove()" [disabled]="busy()">Excluir sistema</button><button class="button" [disabled]="form.invalid || busy()">{{ busy() ? 'Salvando...' : 'Salvar sistema' }}</button></div>
        <p *ngIf="saved()" class="form-success" role="status">Sistema salvo.</p>
      </section>
      <aside class="editor-panel designer-preview"><div class="panel-heading"><span>PRÉVIA</span><h2>Ficha montada</h2></div>
        <p *ngIf="mode === 'free'" class="room-note">Ficha livre: cada jogador adiciona seus próprios campos.</p>
        <app-sheet-layout-preview *ngIf="mode === 'structured'" [layout]="layout" [fields]="fields" [readOnly]="readonly()" [pageId]="selectedPreviewPage" />
      </aside>
    </form>
  </main>`, styles: [`
    .designer-layout { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(320px, .85fr); align-items: start; gap: 22px; }
    .designer-controls, .designer-preview { min-width: 0; }
    .designer-preview { position: sticky; top: 20px; }
    .designer-field-heading { align-items: center; flex-wrap: wrap; gap: 12px; }
    .designer-field-heading h2 { margin: 0; }
    .designer-field-heading .button { flex: 0 0 auto; }
    .mode-choice { border: 0; margin: 20px 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .mode-choice legend { color: var(--muted); font-size: 12px; }
    .mode-choice label { display: flex; align-items: flex-start; gap: 12px; margin: 8px 0 0; padding: 14px; border: 1px solid var(--border); border-radius: 5px; cursor: pointer; }
    .mode-choice label.selected { border-color: var(--gold); background: color-mix(in srgb, var(--gold) 8%, var(--surface)); }
    .mode-choice label span { display: grid; gap: 5px; }
    .mode-choice label small { display: block; color: var(--muted); font-weight: 400; line-height: 1.4; }
    .mode-choice input { margin-top: 1px; }
    .editor-switch { display: flex; gap: 8px; margin: 14px 0; }
    .editor-switch button { border: 1px solid var(--border); background: transparent; color: var(--muted); padding: 8px 12px; cursor: pointer; }
    .editor-switch button.active { color: var(--gold-bright); border-color: var(--gold); }
    .field-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
    .system-field-head { gap: 12px; }
    .system-field-head strong { min-width: 0; overflow-wrap: anywhere; }
    .rules-upgrade { margin: 15px 0; padding: 12px; border: 1px solid var(--gold); border-radius: 5px; background: color-mix(in srgb, var(--gold) 8%, var(--surface)); }
    .rules-upgrade p { margin: 7px 0; color: var(--muted); font-size: 13px; line-height: 1.4; }
    @media (max-width: 1320px) { .designer-layout { grid-template-columns: 1fr; } .designer-preview { position: static; } }
    @media (max-width: 620px) { .mode-choice { grid-template-columns: 1fr; } }
  `] })
export class SystemEditorPage implements OnInit {
  private baseline: string | undefined; private departing = false;
  private editorState() { return JSON.stringify({ name: this.name, description: this.description, mode: this.mode, fields: this.fields, layout: this.layout, templateId: this.templateId, templateVersion: this.templateVersion, rulesetVersion: this.rulesetVersion, rendererMode: this.rendererMode, npcTemplates: this.npcTemplates, cthulhuOccupations: this.cthulhuOccupations, customEffects: this.customEffects, fieldRenames: this.fieldRenames }); }
  private pending() {
    if (this.departing || this.baseline === undefined) return false;
    if (this.busy() && !this.saved() || this.baseline !== this.editorState()) return true;
    if (this.mode === 'structured' && this.editorMode === 'json') { try { return JSON.stringify(JSON.parse(this.jsonDraft)) !== JSON.stringify(this.fields); } catch { return true; } }
    return false;
  }
  canLeave() { return confirmDiscard(this.pending()); }
  @HostListener('window:beforeunload', ['$event']) beforeUnload(event: BeforeUnloadEvent) { preventUnsavedUnload(event, this.pending()); }
  private api = inject(ApiService); private route = inject(ActivatedRoute); private router = inject(Router); private document = inject(DOCUMENT);
  id = this.route.snapshot.paramMap.get('id') || 'new'; isNew = this.id === 'new'; ownerId: string | null = null;
  templates = SHEET_TEMPLATES;
  name = ''; description = ''; preset = 'blank'; mode: 'free' | 'structured' = 'structured'; editorMode: 'visual' | 'json' = 'visual'; jsonDraft = '[]';
  templateId: string | null = null; templateVersion = 1; rulesetVersion: string | null = null;
  rulesUpgradeNotice = '';
  customEffects: DeclarativeEffect[] = [];
  conditionFields() { return this.fields.filter(field => field.type === 'number' && field.editRole !== 'gm' && !field.formula); }
  addEffect() { if (!this.readonly() && this.customEffects.length < 32) this.customEffects.push({ id: 'efeito_' + crypto.randomUUID().replaceAll('-', ''), label: '', resource: 'mana', delta: -1, masterOnly: false }); }
  npcTemplates: NpcTemplate[] = [];
  cthulhuOccupations: CthulhuOccupationDefinition | null = null;
  rendererMode: 'specialized' | 'layout' = 'specialized'; revision = 1; revisions: SystemRevision[] = [];
  private originalFieldKeys = new Set<string>(); private fieldRenames: Record<string, string> = {};
  layout = newSheetLayout();
  selectedPreviewPage = 'principal';
  fields: SystemField[] = []; loading = signal(!this.isNew); busy = signal(false); saved = signal(false); error = signal('');
  ngOnInit() { if (this.isNew) { const preset = this.route.snapshot.queryParamMap.get('preset'); if (preset) { this.applyPreset(preset); this.forkedFrom = this.route.snapshot.queryParamMap.get('source'); } this.baseline = this.editorState(); return; } this.api.system(this.id).pipe(finalize(() => this.loading.set(false))).subscribe({ next: system => this.useSystem(system), error: e => this.error.set(apiError(e)) }); }
  managedEdition?: string | null;
  private useSystem(system: RpgSystem) { this.forkedFrom = system.forkedFrom; this.managedEdition = system.managedEdition; this.name = system.name; this.description = system.description; this.fields = system.fields.map(f => ({ ...f, span: f.span || 6, options: f.options?.slice() || null })); this.layout = system.layout || layoutFromFields(this.fields); this.selectedPreviewPage = this.layout.pages[0].id; this.mode = (system.layout || this.fields.length) ? 'structured' : 'free'; this.ownerId = system.ownerId; this.templateId = system.templateId; this.templateVersion = system.templateVersion || 1; this.rulesetVersion = system.rulesetVersion; this.rendererMode = system.rendererMode || 'specialized'; this.revision = system.revision || 1; this.revisions = system.revisions || []; this.npcTemplates = structuredClone(system.npcTemplates || []); this.customEffects = structuredClone(system.customEffects || []); this.cthulhuOccupations = structuredClone(system.cthulhuOccupations || null); this.originalFieldKeys = new Set(system.fields.map(field => field.key)); this.fieldRenames = {}; this.rulesUpgradeNotice = ''; this.jsonDraft = JSON.stringify(this.fields, null, 2); this.baseline = this.editorState(); }
  addNpcTemplate() { if (this.npcTemplates.length >= 12) return; this.npcTemplates.push({ id: `npc_${crypto.randomUUID().replaceAll('-', '')}`, name: 'Novo modelo', appearance: '', personality: '', motivation: '', relationships: '', location: '', status: 'active', visibility: 'gm', health: 10, maxHealth: 10 }); }
  addThreatToTemplate(npc:NpcTemplate){npc.sheet=blankThreatSheet();this.saved.set(false);}
  removeNpcTemplate(index: number) { this.npcTemplates.splice(index, 1); }
  ownsSystem() { return !!this.ownerId && this.ownerId === this.api.user()?.id; }
  readonly() { return !this.isNew && (!!this.managedEdition || !this.ownsSystem()); }
  matchingTemplate() { return this.templates.find(template => template.id === this.templateId && template.version === this.templateVersion) || null; }
  latestRulesTemplate() { if (this.isNew || this.readonly() || this.mode !== 'structured' || this.templateId === 'dnd_5e' && this.rulesetVersion !== '2014') return null; return this.templates.find(template => template.id === this.templateId && template.version > this.templateVersion) || null; }
  prepareRulesUpgrade() {
    const template = this.latestRulesTemplate();
    if (!template) return;
    const conflict = template.fields.find(next => this.fields.some(current => current.key === next.key && current.type !== next.type));
    if (conflict) { this.error.set(`O campo ${conflict.label} tem outro tipo. Ajuste o campo antes de atualizar.`); return; }
    const newAttackColumns=template.id==='dnd_5e' ? template.fields.find(f=>f.key==='ataques_regras')?.columns || [] : [];
    const oldAttack=this.fields.find(f=>f.key==='ataques_regras');
    const missingColumns=newAttackColumns.filter(column=>!oldAttack?.columns?.some(current=>current.key===column.key));
    if(oldAttack && (oldAttack.columns?.length || 0)+missingColumns.length>8){this.error.set('O campo de ataques já usa oito colunas. Libere uma coluna antes de atualizar o tipo de ataque.');return;}
    const missing = template.fields.filter(next => !this.fields.some(current => current.key === next.key));
    if (this.fields.length + missing.length > 100) { this.error.set('Remova campos antes de atualizar: o limite é de 100.'); return; }
    const byKey = new Map(template.fields.map(field => [field.key, field]));
    this.fields = [...this.fields.map(current => {
      if (template.id !== 'tormenta20' || current.key !== 'defesa' && !current.key.startsWith('per_')) return current;
      const next = byKey.get(current.key);
      return next ? { ...current, formula: next.formula, rollExpression: next.rollExpression } : current;
    }), ...structuredClone(missing)];
    this.templateVersion = template.version;
    if(oldAttack && missingColumns.length) oldAttack.columns=[...(oldAttack.columns || []),...structuredClone(missingColumns)];
    this.cthulhuOccupations ||= structuredClone(template.cthulhuOccupations || null);
    this.rulesetVersion = template.rulesetVersion;
    this.rulesUpgradeNotice = `Atualização para o modelo ${template.version} preparada. Revise os campos e clique em Salvar sistema para aplicar às fichas da campanha.`;
    this.error.set(''); this.saved.set(false);
  }
  compatibleTemplates() { return this.templates.filter(template => canAssociateTemplate(template.id, this.fields)); }
  private mergeTemplateFields(template: (typeof SHEET_TEMPLATES)[number]) {
    const missing = template.fields.filter(field => !this.fields.some(current => current.key === field.key));
    if (this.fields.length + missing.length > 100) { this.error.set('Remova campos antes de aplicar este modelo: o limite é de 100.'); return false; }
    this.fields.push(...structuredClone(missing)); return true;
  }
  associateTemplate(id: string) { const template = this.compatibleTemplates().find(item => item.id === id); if (!template || !this.mergeTemplateFields(template)) return; this.templateId = template.id; this.templateVersion = template.version; this.rulesetVersion = template.rulesetVersion; this.rendererMode = 'specialized'; this.cthulhuOccupations = structuredClone(template.cthulhuOccupations || null); this.saved.set(false); }
  applyCatalogLayout() { const template = this.matchingTemplate(); if (!template || !this.mergeTemplateFields(template)) return; this.layout = structuredClone(template.layout); this.selectedPreviewPage = this.layout.pages[0].id; this.saved.set(false); }
  setFieldType(field: SystemField, type: SystemField['type']) { field.type = type; field.defaultValue = null; field.columns = type === 'table' ? [{ key: 'nome', label: 'Nome', type: 'text' }] : null; if (type !== 'number') { field.formula = null; field.rollExpression = null; } }
  columnLabels(field: SystemField) { return field.columns?.map(column => column.label).join(', ') || ''; }
  setColumns(field: SystemField, value: string) { const names = value.split(',').map(item => item.trim()).filter(Boolean).slice(0, 8); const previous = field.columns || []; const keys = new Set<string>(); field.columns = names.map((label, index) => { let key = previous[index]?.key || label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 36); if (!/^[a-z][a-z0-9_]{1,39}$/.test(key)) key = `coluna_${index + 1}`; while (keys.has(key)) key = `${key.slice(0, 35)}_${index + 1}`; keys.add(key); return { key, label, type: previous[index]?.type || 'text' as const }; }); }
  forkedFrom?: string | null;
  applyPreset(value: string) {
    this.forkedFrom = null;
    this.preset = value;
    const template = this.templates.find(item => item.id === value);
    if (template) {
      this.templateId = template.id; this.templateVersion = template.version; this.rulesetVersion = template.rulesetVersion; this.rendererMode = 'specialized'; this.cthulhuOccupations = structuredClone(template.cthulhuOccupations || null);
      this.name = template.name;
      this.description = `Modelo não oficial para ${template.name}. Personalize regras e campos para sua mesa.`;
      this.fields = structuredClone(template.fields);
      this.layout = structuredClone(template.layout);
      this.mode = 'structured';
      this.selectedPreviewPage = this.layout.pages[0].id;
      return;
    }
    this.templateId = null; this.templateVersion = 1; this.rulesetVersion = null; this.rendererMode = 'layout'; this.cthulhuOccupations = null;
    if (value === 'blank') { this.fields = []; this.layout = newSheetLayout(); return; }
    const basic = (key: string, label: string, section: string, formula: string | null = null, rollExpression: string | null = null): SystemField =>
      ({ key, label, section, type: 'number', min: null, max: null, options: null, span: 6, formula, rollExpression });
    this.fields = value === 'fantasy' ? [
      basic('nivel', 'Nível', 'Progressão'), basic('experiencia', 'Experiência', 'Progressão'),
      basic('proximo_marco', 'Próximo marco', 'Progressão', 'nivel * 100'),
      basic('atributo', 'Atributo', 'Aptidões'), basic('bonus', 'Bônus', 'Aptidões', 'atributo + nivel', '1d20+{bonus}')
    ] : [
      basic('capitulo', 'Capítulo', 'Progressão'), basic('pistas', 'Pistas descobertas', 'Progressão'),
      basic('reputacao', 'Reputação', 'Progressão', 'capitulo + pistas'),
      basic('percepcao', 'Percepção', 'Aptidões', null, '1d20+{percepcao}')
    ];
    this.layout = layoutFromFields(this.fields); this.mode = 'structured'; this.selectedPreviewPage = this.layout.pages[0].id;
  }
  addField() { if (this.fields.length >= 100) return; let number = 1; while (this.fields.some(field => field.key === `campo_${number}`)) number++; const key = `campo_${number}`; this.fields.push({ key, label: '', section: 'Geral', type: 'text', min: null, max: null, options: null, span: 6 }); const page = this.layout.pages.find(item => item.blocks.length < 40); if (page && this.layout.pages.reduce((count, item) => count + item.blocks.length, 0) < 100) { const index = page.blocks.length; page.blocks.push({ id: `bloco_${key}`, kind: 'field', span: 6, title: null, key, text: null, style: 'panel', ...(page.layoutMode === 'canvas' ? { x: (index % 2) * 51, y: Math.min(Math.floor(index / 2) * 20, 80), width: 49, height: 18 } : {}) }); } }
  renameField(field: SystemField, key: string) {
    const previous = field.key; field.key = key;
    const origin = Object.keys(this.fieldRenames).find(from => this.fieldRenames[from] === previous) || previous;
    if (this.originalFieldKeys.has(origin)) {
      if (origin === key) delete this.fieldRenames[origin]; else this.fieldRenames[origin] = key;
    }
    for (const item of this.fields) {
      if (item.formula) item.formula = item.formula.replace(/\b[a-z][a-z0-9_]*\b/g, token => token === previous ? key : token);
      if (item.rollExpression) item.rollExpression = item.rollExpression.replaceAll(`{${previous}}`, `{${key}}`);
    }
    for (const effect of this.customEffects) if (effect.when?.field === previous) effect.when.field = key;
    if (this.cthulhuOccupations) {
      for (const skill of this.cthulhuOccupations.skills) { if (skill.key === previous) skill.key = key; skill.formula = skill.formula.replace(/\b[a-z][a-z0-9_]*\b/g, token => token === previous ? key : token); }
      for (const profile of this.cthulhuOccupations.occupations) { profile.points = profile.points.replace(/\b[a-z][a-z0-9_]*\b/g, token => token === previous ? key : token); for (const slot of profile.slots) if (slot.skills) slot.skills = slot.skills.map(skill => skill === previous ? key : skill); }
    }
    for (const page of this.layout.pages) for (const block of page.blocks) {
      if ((block.kind === 'field' || block.kind === 'resource' || block.kind === 'tracker') && block.key === previous) block.key = key;
      if ((block.kind === 'resource' || block.kind === 'tracker') && block.maxKey === previous) block.maxKey = key;
      if (block.visibleWhenKey === previous) block.visibleWhenKey = key;
    }
  }
  removeField(index: number) { const [field] = this.fields.splice(index, 1); for (const [from, to] of Object.entries(this.fieldRenames)) if (to === field.key) delete this.fieldRenames[from]; for (const page of this.layout.pages) { page.blocks = page.blocks.filter(block => !(['field', 'resource', 'tracker'].includes(block.kind) && block.key === field.key)); for (const block of page.blocks) { if (block.visibleWhenKey === field.key) { block.visibleWhenKey = null; block.visibleWhenValue = null; } if (block.maxKey === field.key) block.maxKey = null; } } }
  moveField(index: number, step: number) { const [item] = this.fields.splice(index, 1); this.fields.splice(index + step, 0, item); }
  sections() { return [...new Set(this.fields.map(field => field.section || 'Geral'))]; }
  sectionFields(section: string) { return this.fields.filter(field => (field.section || 'Geral') === section); }
  parseOptions(value: string) { return value.split(',').map(x => x.trim()).filter(Boolean); }
  setEditorMode(value: 'visual' | 'json') {
    if (value === this.editorMode) return;
    if (value === 'json') this.jsonDraft = JSON.stringify(this.fields, null, 2);
    else if (!this.parseJson()) return;
    this.editorMode = value;
  }
  private parseJson() {
    try {
      const parsed: unknown = JSON.parse(this.jsonDraft);
      if (!Array.isArray(parsed) || parsed.length > 100 || !parsed.every(field => field && typeof field === 'object'
        && typeof field.key === 'string' && typeof field.label === 'string' && typeof field.section === 'string'
        && ['text', 'longtext', 'number', 'boolean', 'select', 'list', 'table'].includes(field.type)
        && (field.options == null || Array.isArray(field.options))
        && (field.formula == null || typeof field.formula === 'string')
        && (field.rollExpression == null || typeof field.rollExpression === 'string')
        && (field.defaultValue == null || ['string', 'number', 'boolean'].includes(typeof field.defaultValue) || Array.isArray(field.defaultValue)))) throw new Error();
      this.fields = parsed as SystemField[]; this.error.set(''); return true;
    } catch { this.error.set('Definição JSON inválida. Informe um array de até 100 campos tipados.'); return false; }
  }
  save() {
    if (this.busy()) return;
    this.error.set(''); this.saved.set(false);
    if (this.mode === 'structured' && this.editorMode === 'json' && !this.parseJson()) return;
    this.busy.set(true);
    const fields = this.mode === 'free' ? [] : this.fields.map(f => ({ ...f, options: f.type === 'select' ? f.options : null, min: f.type === 'number' ? f.min : null, max: f.type === 'number' ? f.max : null, columns: f.type === 'table' ? f.columns : null, defaultValue: f.formula ? null : f.defaultValue ?? null }));
    const payload = { name: this.name, description: this.description, fields, layout: this.mode === 'structured' ? this.layout : null, templateId: this.mode === 'free' ? null : this.templateId, templateVersion: this.templateVersion, rulesetVersion: this.rulesetVersion, rendererMode: this.rendererMode, revision: this.revision, fieldRenames: this.fieldRenames, npcTemplates: this.npcTemplates, customEffects: this.customEffects, cthulhuOccupations: this.mode === 'free' ? null : this.cthulhuOccupations };
    const request = this.isNew ? this.api.createSystem({ ...payload, forkedFrom: this.templateId && this.mode === 'structured' ? this.forkedFrom : null }) : this.api.updateSystem(this.id, payload);
    request.pipe(finalize(() => this.busy.set(false))).subscribe({ next: system => { this.useSystem(system); this.saved.set(true); this.id = system.id; this.isNew = false; void this.router.navigate(['/systems', system.id], { replaceUrl: true }); }, error: e => this.error.set(apiError(e)) });
  }
  exportTemplate() {
    if (this.readonly() || this.mode === 'structured' && this.editorMode === 'json' && !this.parseJson()) return;
    const payload = { format: 'cronicas.sheet-template', formatVersion: 1, name: this.name, description: this.description,
      templateId: this.templateId, templateVersion: this.templateVersion, rulesetVersion: this.rulesetVersion,
      rendererMode: this.rendererMode, fields: this.mode === 'free' ? [] : this.fields, npcTemplates: this.npcTemplates, customEffects: this.customEffects, cthulhuOccupations: this.mode === 'free' ? null : this.cthulhuOccupations,
      layout: this.mode === 'free' ? null : this.layout };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = this.document.createElement('a'); link.href = url;
    link.download = `${(this.name || 'modelo').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    link.click(); URL.revokeObjectURL(url);
  }
  async importTemplate(event: Event) {
    const input = event.target as HTMLInputElement; const file = input.files?.[0]; input.value = '';
    if (!file || this.readonly() || this.busy()) return;
    if (file.size > 2_000_000) { this.error.set('O arquivo excede 2 MB.'); return; }
    try {
      const value: unknown = JSON.parse(await file.text());
      if (!value || typeof value !== 'object') throw new Error();
      const model = value as Record<string, unknown>;
      if (model['format'] !== 'cronicas.sheet-template' || model['formatVersion'] !== 1
        || typeof model['name'] !== 'string' || typeof model['description'] !== 'string'
        || !Array.isArray(model['fields']) || model['fields'].length > 100
        || !model['fields'].every(field => field && typeof field.key === 'string' && /^[a-z][a-z0-9_]{1,39}$/.test(field.key)
          && typeof field.label === 'string' && typeof field.section === 'string'
          && ['text','longtext','number','boolean','select','list','table'].includes(field.type))) throw new Error();
      const layout = model['layout'] as SheetLayout | null;
      if (layout && (!/^#[0-9a-fA-F]{6}$/.test(layout.accentColor) || !Array.isArray(layout.pages)
        || layout.pages.length < 1 || layout.pages.length > 8
        || !layout.pages.every(page => page && typeof page.id === 'string' && /^[a-z][a-z0-9_]{1,39}$/.test(page.id)
          && typeof page.title === 'string' && Array.isArray(page.blocks) && page.blocks.length >= 1 && page.blocks.length <= 40
          && page.blocks.every(block => block && typeof block.id === 'string' && typeof block.kind === 'string'
            && typeof block.span === 'number' && block.span >= 1 && block.span <= 12)))) throw new Error();
      const effects = model['customEffects'];
      if (effects != null && (!Array.isArray(effects) || effects.length > 32 || effects.some(item => !item || typeof item.id !== 'string' || typeof item.label !== 'string' || !['health', 'sanity', 'mana'].includes(item.resource) || !Number.isInteger(item.delta)))) throw new Error();
      const occupations = model['cthulhuOccupations'];
      if (occupations != null && !isOccupationDefinition(occupations)) throw new Error();
      const npcModels=model['npcTemplates'];
      if(npcModels!=null && (!Array.isArray(npcModels)||npcModels.length>12||!npcModels.every(npc=>npc&&typeof npc==='object'&&typeof npc.name==='string'&&(npc.sheet==null||isThreatSheet(npc.sheet)))))throw new Error();
      this.name = model['name']; this.description = model['description']; this.fields = model['fields'] as SystemField[];
      this.fieldRenames = {};
      this.layout = layout || newSheetLayout(); this.mode = layout || this.fields.length ? 'structured' : 'free';
      this.selectedPreviewPage = this.layout.pages[0].id;
      this.templateId = typeof model['templateId'] === 'string' && canAssociateTemplate(model['templateId'], this.fields) ? model['templateId'] : null;
      this.templateVersion = typeof model['templateVersion'] === 'number' ? model['templateVersion'] : 1;
      this.rulesetVersion = typeof model['rulesetVersion'] === 'string' ? model['rulesetVersion'] : null;
      this.rendererMode = model['rendererMode'] === 'specialized' && this.templateId ? 'specialized' : 'layout';
      this.npcTemplates = Array.isArray(model['npcTemplates']) && model['npcTemplates'].length <= 12 ? model['npcTemplates'] as NpcTemplate[] : [];
      this.customEffects = Array.isArray(effects) ? effects as DeclarativeEffect[] : [];
      this.cthulhuOccupations = occupations as CthulhuOccupationDefinition | null || null;
      this.editorMode = 'visual'; this.saved.set(false); this.error.set('');
    } catch { this.error.set('Arquivo de modelo inválido. Importe um JSON exportado pelo Crônicas.'); }
  }
  restoreRevision(revision: number) {
    if (this.isNew || this.readonly()) return;
    this.busy.set(true); this.error.set('');
    this.api.restoreSystemRevision(this.id, revision, this.revision).pipe(finalize(() => this.busy.set(false))).subscribe({
      next: system => { this.useSystem(system); this.saved.set(true); }, error: e => this.error.set(apiError(e))
    });
  }
  remove() { if (this.busy() || !confirm('Excluir este sistema?')) return; this.busy.set(true); this.api.deleteSystem(this.id).pipe(finalize(() => this.busy.set(false))).subscribe({ next: () => { this.departing = true; void this.router.navigateByUrl('/systems'); }, error: e => this.error.set(apiError(e)) }); }
}
