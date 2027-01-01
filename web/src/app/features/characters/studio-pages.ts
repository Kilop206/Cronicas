import { Workspace, SheetRow, fold, readable } from '../../core/workspace';
import { Icon } from '../../layouts/ui';
import type { Observable } from 'rxjs';
import { AgentGuideComponent } from './agent-guide.component';
import { copyLink } from '../../core/clipboard';
import { CommonModule, DOCUMENT } from '@angular/common';
import { Component, computed, forwardRef, HostListener, Input, OnDestroy, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize, of, Subscription, switchMap, tap, timer } from 'rxjs';
import { ApiService, apiError, Character, CharacterInput, CharacterSecret, OverlayCharacter, OverlayIndicator, OverlayResource, RpgSystem, SheetFieldValue, SystemField } from '../../api';
import { CharacterHistoryPanelComponent } from './character-history.component';
import { CharacterImagesComponent } from './character-images.component';
import { CharacterManagementComponent, SheetTransfersComponent } from './character-management.component';
import { CharacterDeleteComponent } from './character-delete.component';
import { CharacterSystemMigrationComponent } from './character-system-migration.component';
import { CharacterInventoryComponent } from './character-inventory.component';
import { CharacterAbilitiesComponent } from './character-abilities.component';
import { SheetLayoutComponent } from '../sheets/editor/sheet-layout.component';
import { SheetRuleControlsComponent } from '../sheets/components/sheet-rule-controls.component';
import { SheetRollComponent } from '../dice/sheet-roll.component';
import { SheetPluginHostComponent } from '../sheets/rendering/sheet-plugin-host.component';
import { SheetUpdates, SheetInvalidation } from '../sheets/data-access/sheet-updates';
import { SheetCollectionFieldComponent } from '../sheets/components/sheet-collection-field.component';
import { canAssociateTemplate, resolveSheetRenderer, sheetIndicators, sheetResources, sheetOverlayResources } from '../sheets/rendering/sheet-renderer-registry';
import { SHEET_TEMPLATES } from '../../system-templates';
import { calculateSheet } from '../sheets/rules/sheet-rules';

// HTTP fills optional keys with null. Ignore those keys, but preserve field order and all concrete defaults.
const emptyCharacter = (): CharacterInput => ({ name: '', portraitUrl: null, backgroundUrl: null, health: 10, maxHealth: 10, sanity: 10, maxSanity: 10, mana: 10, maxMana: 10, fields: {}, version: 1 });

@Component({ standalone: true, imports: [CommonModule, FormsModule, RouterLink, SheetTransfersComponent, AgentGuideComponent, Icon], template: `
  <main class="page" [class.narrow]="creating"><a *ngIf="campaignId" [routerLink]="['/campaigns', campaignId]" class="back-link">← Voltar à campanha</a>
    <div class="page-heading"><div><h1>{{ campaignId ? 'Personagens da campanha' : 'Minhas fichas' }}</h1><p *ngIf="!campaignId">Fichas pessoais e compartilhadas com você.</p></div>
    @if(role() && role()!=='spectator' && !guideId()){<button class="button" [disabled]="saving()" (click)="creating=!creating" [attr.aria-expanded]="creating"><cr-icon [name]="creating?'close':'plus'"/>{{creating?'Voltar à biblioteca':'Nova ficha'}}</button>}</div>
    <div *ngIf="error()" class="notice error" role="alert">{{ error() }}</div>
    <div *ngIf="loading()" role="status" class="loading">Carregando personagens...</div>
    <app-sheet-transfers *ngIf="!campaignId" (accepted)="load()" />
    <p *ngIf="deletedNotice" class="notice" role="status">Ficha excluída.</p>
    @if(!loading() && !creating && !guideId()){
      <div class="cr-filters">
        <label>Buscar personagens<input type="search" [(ngModel)]="query" placeholder="Nome ou jogador" maxlength="120"></label>
        <label>Estado<select [(ngModel)]="status"><option value="active">Ativas</option><option value="archived">Arquivadas</option><option value="all">Todas</option></select></label>
        @if(!campaignId){
          <label>Campanha<select [(ngModel)]="campaignFilter"><option value="">Todas</option><option value="personal">Sem campanha</option>@for(c of campaigns();track c.id){<option [value]="c.id">{{c.name}}</option>}</select></label>
          <label>Biblioteca<select [(ngModel)]="owner"><option value="">Todas</option><option value="mine">Minhas fichas</option><option value="shared">Compartilhadas</option></select></label>
        }
        <label>Sistema<select [(ngModel)]="systemFilter"><option value="">Todos</option>@for(s of systems();track s){<option>{{s}}</option>}</select></label>
        <label>Ordenar por<select aria-label="Ordenar por" [(ngModel)]="sort"><option value="name">Nome</option><option value="recent">Atualizados recentemente</option><option value="oldest">Atualizados há mais tempo</option><option value="campaign">Campanha</option></select></label>
      </div>
      <div class="cr-row"><div class="cr-actions">@if(query){<button type="button" class="text-link" (click)="query=''">Limpar busca</button>}<button class="chip" [attr.aria-pressed]="stars" (click)="stars=!stars"><cr-icon name="star"/>Favoritas</button><small role="status">{{filteredCharacters().length}} de {{characters().length}}</small></div>
        <div class="cr-actions"><button class="tool" aria-label="Cartões" [attr.aria-pressed]="!list" (click)="view(false)"><cr-icon name="home"/></button><button class="tool" aria-label="Lista" [attr.aria-pressed]="list" (click)="view(true)"><cr-icon name="list"/></button></div></div>
      <div class="collection" [class.rows]="list">
        @for(group of libraryGroups();track group.id){
          @if(sort==='campaign'){<h2 style="grid-column:1/-1">{{group.label}}</h2>}
          @for(item of group.items;track item.id){
          <article class="sheet-entry">
            <a [routerLink]="['/characters',item.id]" class="character-list-item">
              @if(item.portraitUrl){<img class="portrait" loading="lazy" [src]="item.portraitUrl" alt="">}@else{<span class="portrait"><cr-icon name="user"/></span>}
              <div><small>{{item.systemName||'Ficha livre'}}{{item.systemRevision?' · rev. '+item.systemRevision:''}}</small><h3>{{item.name}}</h3>
                <small>{{item.player}} · {{item.campaignName||'Sem campanha'}}</small>
                <small>{{identity(item)}}</small>
                <small>{{item.health}}/{{item.maxHealth}} PV @if(item.maxMana){ · {{item.mana}}/{{item.maxMana}} {{item.systemName?.includes('Ordem')?'PE':'pontos'}}} @if(item.maxSanity){ · {{item.sanity}}/{{item.maxSanity}} SAN}</small>
                @if(item.maxHealth){<progress aria-label="Pontos de vida" [value]="item.health" [max]="item.maxHealth"></progress>}
                <small>{{item.archivedAt?'Arquivada':'Ativa'}} · {{item.updatedAt|date:'dd/MM/yyyy HH:mm'}}</small>
              </div>
            </a>
            <button class="tool star" [disabled]="saving()" [attr.aria-pressed]="item.favorite" [attr.aria-label]="'Favoritar '+item.name" (click)="act(item,'star')"><cr-icon name="star"/></button>
            @if(item.canEdit){<div class="card-links"><details><summary>Ações da ficha</summary><div class="cr-actions">
              <button class="text-link" [disabled]="saving()" (click)="act(item,'copy')">Duplicar</button>
              @if(item.canManage){<button class="text-link" [disabled]="saving()" (click)="act(item,'archive')">{{item.archivedAt?'Restaurar':'Arquivar'}}</button>}
            </div></details></div>}
          </article>
          }
        }@empty{ @if(!error()){<p class="muted">{{characters().length?'Nenhum personagem encontrado. Tente outro nome ou limpe a busca.':'Nenhuma ficha disponível.'}}</p>}}
      </div>
      @if(error()){<button type="button" class="button secondary" (click)="load()">Tentar carregar novamente</button>}
    }
    <form *ngIf="creating && !guideId() && role() && role() !== 'spectator'" class="editor-panel character-create" (ngSubmit)="create()" #form="ngForm"><div class="panel-heading"><h2>Nova ficha</h2></div>
      <label>Nome<input name="name" [(ngModel)]="newName" required minlength="2" maxlength="120" placeholder="Nome do personagem"></label>
      <label *ngIf="!campaignId">Sistema<select name="system" [(ngModel)]="systemChoice" [disabled]="saving() || systemsLoading()">
        <option value="">Ficha livre</option>
        <optgroup *ngIf="personalSystems().length" label="Meus sistemas"><option *ngFor="let system of personalSystems()" [value]="system.id">{{system.name}} · {{system.templateId==='ordem_paranormal' ? (system.managedEdition ? 'Base Crônicas · ' : system.equivalent ? 'Cópia da base · ' : 'Personalizado · ') : ''}}{{system.rulesetVersion || "Livre"}} · v{{system.templateVersion}} · rev. {{system.revision}} · {{system.updatedAt|date:'dd/MM/yyyy'}}</option></optgroup>
        <optgroup *ngIf="availableTemplates().length" label="Modelos prontos"><option *ngFor="let template of availableTemplates()" [value]="'template:' + template.id">{{template.name}} · Crônicas · {{template.rulesetVersion}} · v{{template.version}}</option></optgroup>
      </select><small *ngIf="systemChoice.startsWith('template:')">{{systemChoice === 'template:ordem_paranormal' ? 'A edição fixa do Crônicas ficará disponível em Seus sistemas.' : 'Uma cópia do modelo será salva em Seus sistemas.'}}</small></label>
      <a *ngIf="!campaignId" routerLink="/systems" class="text-link">Gerenciar meus sistemas</a>
      @if (orderSystem()) {
        <button class="button" type="button" [disabled]="saving() || systemsLoading()" (click)="startGuide()">Criação guiada de Ordem</button>
        <small *ngIf="freeCreation()">Ou use o formulário livre com valores manuais.</small>
      }
      <button *ngIf="freeCreation()" class="button" type="submit" [disabled]="form.invalid || saving() || systemsLoading()">{{ saving() ? 'Criando...' : 'Criar personagem' }}</button>
    </form>
    @if (guideId(); as id) {
      <app-agent-guide [systemId]="id" [campaignId]="campaignId" [initialName]="newName" (back)="guideId.set('')" />
    }
  </main>` })
export class CharactersPage {
  api = inject(ApiService); private route = inject(ActivatedRoute); private router=inject(Router);
  campaignId = this.route.snapshot.paramMap.get('id');
  readonly guideId = signal('');
  readonly guidedSystem = signal('');
  readonly freeCreation = signal(true);
  orderSystem() {
    if (this.systemChoice === 'template:ordem_paranormal') return true;
    if (this.campaignId) return !!this.guidedSystem();
    const system = this.personalSystems().find(item => item.id === this.systemChoice);
    return system?.templateId === 'ordem_paranormal' && system.rulesetVersion === '1.3' && system.templateVersion >= 6;
  }
  startGuide() {
    if (!this.orderSystem() || this.saving()) return;
    if (this.campaignId) return this.guideId.set(this.guidedSystem());
    if (!this.systemChoice.startsWith('template:')) return this.guideId.set(this.systemChoice);
    this.saving.set(true);
    this.saveTemplate().pipe(finalize(() => this.saving.set(false))).subscribe({
      next: system => this.guideId.set(system.id), error: error => this.error.set(apiError(error))
    });
  }
  private saveTemplate() {
    const template = SHEET_TEMPLATES.find(item => this.systemChoice === 'template:' + item.id)!;
    const save = template.id === 'ordem_paranormal' ? this.api.ordemBase() : this.api.createSystem({
      name: template.name, description: template.summary, fields: template.fields, layout: template.layout,
      templateId: template.id, templateVersion: template.version, rulesetVersion: template.rulesetVersion,
      rendererMode: 'specialized', npcTemplates: [], cthulhuOccupations: template.cthulhuOccupations ?? null
    });
    return save.pipe(tap(system => {
      this.personalSystems.update(systems => [...systems.filter(s=>s.id!==system.id), system]);
      this.systemChoice = system.id;
    }));
  }
  personalSystems = signal<RpgSystem[]>([]); systemChoice = '';
  systemsLoading = signal(false);
  availableTemplates = computed(() => SHEET_TEMPLATES.filter(template => !this.personalSystems().some(system =>
    (template.id !== 'ordem_paranormal' || !!system.managedEdition) &&
    system.templateId === template.id && system.templateVersion === template.version && system.rulesetVersion === template.rulesetVersion)));
  characters = signal<SheetRow[]>([]); role = signal<string | null>(null); loading = signal(true); saving = signal(false); error = signal(''); newName = '';
  query='';sort='name';status='active';deletedNotice=this.route.snapshot.queryParamMap.get('deleted')==='1';
  ws=inject(Workspace);creating=this.route.snapshot.queryParamMap.has('new')||this.route.snapshot.queryParamMap.has('system');
  list=this.ws.get('sheetView')==='list';stars=false;owner='';systemFilter='';campaignFilter='';
  systems(){return [...new Set(this.characters().map(i=>i.systemName||'Ficha livre'))];}
  campaigns(){return [...new Map(this.characters().filter(i=>i.campaignId).map(i=>[i.campaignId,{id:i.campaignId,name:i.campaignName}])).values()];}
  identity(i:SheetRow){return [readable(i.className),readable(i.origin),readable(i.path),i.level?'Nível '+i.level:'',i.nex?'NEX '+i.nex+'%':''].filter(Boolean).join(' · ');}
  view(list:boolean){this.list=list;this.ws.set('sheetView',list?'list':'grid');}
  filteredCharacters(){
    const q=fold(this.query);
    return this.characters().filter(i=>(!this.stars||i.favorite)&&(!this.owner||(this.owner==='mine')===(i.ownerId===this.api.user()?.id))&&
      (!this.campaignFilter||this.campaignFilter===(i.campaignId||'personal'))&&(!this.systemFilter||this.systemFilter===(i.systemName||'Ficha livre'))&&
      (this.status==='all'||!!i.archivedAt===(this.status==='archived'))&&fold(i.name+' '+i.player).includes(q))
      .sort((a,b)=>this.sort==='campaign'?(a.campaignName||'').localeCompare(b.campaignName||'','pt-BR'):this.sort==='name'?a.name.localeCompare(b.name,'pt-BR'):(this.sort==='recent'?1:-1)*(Date.parse(b.updatedAt)-Date.parse(a.updatedAt)));
  }
  libraryGroups(){
    const items=this.filteredCharacters();
    if(this.sort!=='campaign')return items.length?[{id:'all',label:'',items}]:[];
    const byCampaign=new Map<string,{id:string;label:string;items:SheetRow[]}>();
    for(const item of items){
      const id=item.campaignId||'personal';
      if(!byCampaign.has(id))byCampaign.set(id,{id,label:item.campaignName||'Sem campanha',items:[]});
      byCampaign.get(id)!.items.push(item);
    }
    return [...byCampaign.values()];
  }
  act(item:SheetRow,action:string){
    if(this.saving()||action==='archive'&&!item.archivedAt&&!confirm('Arquivar '+item.name+'?'))return;
    this.saving.set(true);this.error.set('');
    const request:Observable<unknown>=action==='star'?(item.favorite?this.api.removeCharacterFavorite(item.id):this.api.addCharacterFavorite(item.id)):
      action==='copy'?this.api.duplicateCharacter(item.id):this.api.changeSheetManagement(item.id,{action:item.archivedAt?'unarchive':'archive',version:item.version});
    request.pipe(finalize(()=>this.saving.set(false))).subscribe({next:()=>this.load(),error:e=>this.error.set(apiError(e))});
  }
  constructor() {
    this.load();
    if (!this.campaignId) {
      this.systemsLoading.set(true);
      const selected = this.route.snapshot.queryParamMap.get('system');
      this.api.systems().pipe(finalize(() => this.systemsLoading.set(false))).subscribe({
        next: systems => {
          this.personalSystems.set(systems);
          if (selected && systems.some(system => system.id === selected)) this.systemChoice = selected;
          else if (selected) this.error.set('O sistema solicitado não está disponível em Seus sistemas. Escolha um sistema para continuar.');
        },
        error: error => this.error.set(apiError(error))
      });
    }
  }
  load() { this.loading.set(true);this.error.set('');this.role.set(this.campaignId ? null : 'owner'); if (this.campaignId) this.api.campaign(this.campaignId).subscribe({ next: campaign => {
    this.role.set(campaign.role);
    if (!campaign.systemId || campaign.role === 'spectator') return;
    this.systemsLoading.set(true);
    this.api.creationMode(campaign.id).pipe(finalize(() => this.systemsLoading.set(false))).subscribe({
      next: mode => {
        this.freeCreation.set(mode.free);
        this.guidedSystem.set(mode.guided ? mode.systemId ?? '' : '');
        if (!mode.free && !mode.guided) this.error.set('O mestre precisa atualizar o modelo para habilitar a criação guiada.');
      },
      error: error => this.error.set(apiError(error))
    });
  }, error: error => this.error.set(apiError(error)) }); this.ws.sheets(this.campaignId).pipe(finalize(() => this.loading.set(false))).subscribe({ next: items => this.characters.set(items), error: error => this.error.set(apiError(error)) }); }
  create() {
    const name = this.newName.trim();
    if (!this.freeCreation() || this.saving() || this.systemsLoading() || name.length < 2 || !this.role() || this.role() === 'spectator') return;
    const template = !this.campaignId && this.availableTemplates().find(item => this.systemChoice === 'template:' + item.id);
    const input = { ...emptyCharacter(), name };
    this.saving.set(true);
    this.error.set('');
    const request = template
      ? this.saveTemplate().pipe(switchMap(system => this.api.createCharacter(null, input, system.id)))
      : this.api.createCharacter(this.campaignId, input, this.systemChoice);
    request.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: item => { this.newName = ''; void this.router.navigate(['/characters', item.id]); },
      error: error => this.error.set(apiError(error))
    });
  }
}

@Component({ selector: 'app-sheet-fields-view', standalone: true, imports: [CommonModule], template: `
  <section *ngFor="let section of sections()" class="sheet-view-section"><h3>{{ section }}</h3><div class="sheet-view-grid">
    <div *ngFor="let field of sectionFields(section)" class="sheet-view-field" [style.grid-column]="'span ' + (field.span || 6)">
      <span>{{ field.label }}</span><strong [class.longtext]="field.type === 'longtext'">{{ display(field) }}</strong>
    </div>
  </div></section>` })
export class SheetFieldsViewComponent {
  @Input() fields: SystemField[] = [];
  @Input() values: Record<string, SheetFieldValue> = {};
  sections() { return [...new Set(this.fields.map(field => field.section))]; }
  sectionFields(section: string) { return this.fields.filter(field => field.section === section); }
  display(field: SystemField) {
    const value = this.values[field.key];
    if (value === undefined || value === '') return '—';
    return field.type === 'boolean' ? value ? 'Sim' : 'Não' : String(value);
  }
}

@Component({ standalone: true, imports: [CommonModule, FormsModule, RouterLink, SheetFieldsViewComponent, SheetLayoutComponent, SheetPluginHostComponent, SheetRuleControlsComponent, SheetCollectionFieldComponent, SheetRollComponent, forwardRef(() => OverlayCardComponent), CharacterDeleteComponent, CharacterManagementComponent, CharacterImagesComponent, CharacterHistoryPanelComponent, CharacterInventoryComponent, CharacterAbilitiesComponent, CharacterSystemMigrationComponent], template: `
  <main class="page" [class.narrow]="!renderer()" [class.immersive-sheet-page]="renderer()" *ngIf="!loading() && !systemLoading() && !systemFailed() && character() as item"><a [routerLink]="item.campaignId ? ['/campaigns', item.campaignId, 'characters'] : ['/characters']" class="back-link">{{ item.campaignId ? '← Personagens' : '← Minhas fichas' }}</a>
    <div *ngIf="!renderer()" class="page-heading"><div><h1>{{ item.name }}</h1></div></div>
    <ng-template #management>
      <div class="character-management"><button type="button" class="text-link character-favorite" [attr.aria-pressed]="favorite()" [disabled]="favoriteBusy()" (click)="toggleFavorite()">{{ favorite() ? 'Remover dos favoritos' : 'Adicionar aos favoritos' }}</button><app-character-delete [character]="item" [available]="canDuplicate()" (working)="deleting.set($event)" (deleted)="onDeleted($event.campaignId)" /></div>
      <app-character-management *ngIf="item.canManage" [item]="item" [available]="canDuplicate()" (changed)="reloadManagement(item.id)" />
      <app-character-images [item]="item" [editable]="item.ownerId === api.user()?.id && item.canEdit" [available]="!pendingChanges()" (changed)="reloadManagement(item.id)" />
    </ng-template>
    <ng-container *ngIf="!ordemSession()" [ngTemplateOutlet]="management" />
    <p *ngIf="realtimeOffline()" class="form-hint" role="status">Sincronização em tempo real indisponível. Salvamento e revisão do servidor continuam ativos.</p>
    <div *ngIf="remoteRevision()" class="form-error" role="alert">A ficha foi alterada em outra sessão. Seu rascunho foi preservado e o salvamento foi pausado. Copie ou exporte suas alterações antes de recarregar. <button type="button" class="button button-small secondary" (click)="reloadRemoteSheet()">Recarregar ficha</button></div>
    <details *ngIf="!renderer()" class="obs-actions"><summary>Dados estruturados</summary><p>Exporte ou importe os campos da ficha em JSON.</p><button type="button" class="button button-small secondary" (click)="exportCharacter()">Exportar JSON</button><label *ngIf="item.canEdit" class="button button-small secondary">Importar JSON<input type="file" accept="application/json,.json" (change)="importCharacter($event)" [disabled]="saving()" hidden></label></details>
    <div *ngIf="error()" class="notice error" role="alert">{{ error() }}</div>
    <section *ngIf="system() && !item.systemVersionId && !renderer() && (canChangeSheetRenderer() || compatibleSheetTemplates().length)" class="sheet-renderer-choice" aria-label="Apresentação da ficha"><div><strong>Esta campanha usa a composição personalizada de {{ system()?.name }}.</strong><small>Escolha um modelo visual para este mesmo sistema. Ao vincular outro modelo, campos faltantes são acrescentados. Os dados e a composição atual são preservados.</small></div><div *ngIf="canChangeSheetRenderer()" class="sheet-renderer-choice-actions"><label>Modelo visual<select [(ngModel)]="selectedSheetTemplate"><option value="">Escolha o sistema</option><option *ngFor="let template of sheetTemplateOptions" [value]="template.id">{{ template.name }}</option></select></label><button type="button" class="button button-small" [disabled]="systemBusy() || !selectedSheetTemplate" (click)="enableSpecializedSheet()">{{ systemBusy() ? 'Aplicando...' : 'Usar ficha visual especializada' }}</button></div><a *ngIf="!canChangeSheetRenderer()" [routerLink]="['/systems', system()?.id]" class="text-link">Ver configuração do sistema</a></section>
    <div *ngIf="system() as model" class="form-actions sheet-version-status"><small>{{ item.systemVersionId ? 'Vínculo direto com o sistema' : 'Acompanha o modelo da campanha' }} · {{ model.name }} · revisão {{ model.revision }}</small><button *ngIf="master() && !item.systemVersionId && activeTab === 'sheet'" type="button" class="text-link" [disabled]="!canPinSystemVersion()" (click)="pinSystemVersion()">Vincular ao sistema atual</button><small *ngIf="master() && !item.systemVersionId">O vínculo mantém a origem da ficha se a campanha trocar de sistema. A ficha acompanha as revisões dessa origem.</small></div>
    <app-character-system-migration *ngIf="master() && item.systemVersionId && system() && activeTab === 'sheet'" [character]="item" [system]="system()!" [available]="canMigrateSystemVersion()" (migrated)="onSystemMigrated($event)" />
    <div *ngIf="!system()?.layout && !renderer()" class="sheet-summary"><span class="character-thumb"><img *ngIf="draft.portraitUrl" [src]="draft.portraitUrl" alt=""></span><div><span class="overline">{{ systemLoading() ? 'CARREGANDO SISTEMA' : system()?.name || 'FICHA LIVRE' }}</span><h2>{{ draft.name }}</h2></div><div class="sheet-resource-summary"><span *ngFor="let resource of visibleResources()"><small>{{ resource.label }}</small><strong>{{ draft[resource.key] }} / {{ draft[maxKey(resource.key)] }}</strong></span></div></div>
    <nav *ngIf="!ordemSession()" class="sheet-tabs" aria-label="Seções da ficha"><button type="button" [class.active]="activeTab === 'sheet'" (click)="activeTab = 'sheet'">Ficha</button><ng-container><button type="button" [class.active]="activeTab === 'inventory'" (click)="activeTab = 'inventory'">Inventário</button><button type="button" [class.active]="activeTab === 'abilities'" (click)="activeTab = 'abilities'">Habilidades</button><button type="button" [class.active]="activeTab === 'history'" (click)="activeTab = 'history'">Histórico</button></ng-container><button *ngIf="master()" type="button" [class.active]="activeTab === 'secret'" (click)="activeTab = 'secret'">{{ item.campaignId ? 'Mestre' : 'Anotações privadas' }}</button></nav>
    <div *ngIf="activeTab === 'sheet' && !system()?.layout && !renderer()" class="character-editor"><form *ngIf="item.canEdit" class="editor-panel" (ngSubmit)="save()" #form="ngForm">
      <div class="panel-heading"><span>IDENTIDADE VISUAL</span><h2>Portrait e recursos</h2></div>
      <label>Nome<input name="name" [(ngModel)]="draft.name" (ngModelChange)="scheduleSave()" required minlength="2" maxlength="120"></label>
      <label>URL HTTPS do portrait<input name="portraitUrl" [(ngModel)]="draft.portraitUrl" (ngModelChange)="scheduleSave()" type="url" placeholder="https://..."></label>
      <label>URL HTTPS do fundo<input name="backgroundUrl" [(ngModel)]="draft.backgroundUrl" (ngModelChange)="scheduleSave()" type="url" placeholder="https://..."></label>
      <div class="resource-fields"><div *ngFor="let resource of resources"><label>{{ resource.label }}<input type="number" [name]="resource.key" [(ngModel)]="draft[resource.key]" (ngModelChange)="scheduleSave()" min="0" max="9999" required></label><label>Máximo<input type="number" [name]="resource.max" [(ngModel)]="draft[resource.max]" (ngModelChange)="scheduleSave()" min="0" max="9999" required></label></div></div>
      <div *ngIf="!systemLoading() && system()?.fields?.length" class="dynamic-fields"><div class="panel-heading"><span>SISTEMA / {{ system()?.name }}</span><h2>Campos da ficha</h2></div>
        <section *ngFor="let section of sheetSections()" class="sheet-field-section"><h3>{{ section }}</h3><div class="sheet-field-grid"><div *ngFor="let field of sectionFields(section)" class="dynamic-field" [style.grid-column]="'span ' + (field.span || 6)">
          <label *ngIf="field.type === 'text' || field.type === 'number'">{{ field.label }}<input [name]="field.key" [type]="field.type === 'number' ? 'number' : 'text'" [min]="field.min" [max]="field.max" [ngModel]="fieldValue(field.key)" (ngModelChange)="setField(field, $event)" [readonly]="!!field.formula || !fieldEditable(field)"></label>
          <app-sheet-roll *ngIf="field.rollExpression" [campaignId]="item.campaignId || ''" [expression]="field.rollExpression" [values]="draft.fields" [label]="field.label" />
          <label *ngIf="field.type === 'longtext'">{{ field.label }}<textarea [name]="field.key" [ngModel]="fieldValue(field.key)" (ngModelChange)="setField(field, $event)" [readonly]="!fieldEditable(field)" rows="5" maxlength="10000"></textarea></label>
          <label *ngIf="field.type === 'select'">{{ field.label }}<select [name]="field.key" [ngModel]="fieldValue(field.key)" (ngModelChange)="setField(field, $event)" [disabled]="!fieldEditable(field)"><option value="">Selecione</option><option *ngFor="let option of field.options" [value]="option">{{ option }}</option></select></label>
          <label *ngIf="field.type === 'boolean'" class="checkbox-field"><input type="checkbox" [name]="field.key" [ngModel]="fieldValue(field.key)" (ngModelChange)="setField(field, $event)" [disabled]="!fieldEditable(field)"> {{ field.label }}</label>
          <app-sheet-collection-field *ngIf="field.type === 'list' || field.type === 'table'" [field]="field" [draft]="draft" [campaignId]="item.campaignId || ''" [mode]="fieldEditable(field) ? 'edit' : 'read'" (changed)="scheduleSave()" />
        </div></div></section>
      </div>
      <div *ngIf="!systemLoading() && !system()?.fields?.length" class="dynamic-fields"><div class="panel-heading"><span>FICHA LIVRE</span><h2>Campos pessoais</h2></div><p class="room-note">Adicione informações para este personagem. Cada campo é salvo junto à ficha.</p>
        <div *ngFor="let field of manualFields(); trackBy: trackManualField" class="manual-field"><label>{{ manualLabel(field.key) }}<input *ngIf="field.type !== 'boolean'" [name]="field.key" [type]="field.type === 'number' ? 'number' : 'text'" [ngModel]="field.value" (ngModelChange)="setManualField(field.key, $event, field.type)" maxlength="10000"><input *ngIf="field.type === 'boolean'" type="checkbox" [name]="field.key" [ngModel]="field.value" (ngModelChange)="setManualField(field.key, $event, field.type)"></label><button type="button" class="text-link danger" (click)="removeManualField(field.key)">Remover</button></div>
        <div class="manual-field-add"><label>Nome do campo<input name="manualLabel" [(ngModel)]="newManualLabel" maxlength="40" placeholder="Ex.: Objetivo pessoal"></label><label>Tipo<select name="manualType" [(ngModel)]="newManualType"><option value="text">Texto</option><option value="number">Número</option><option value="boolean">Sim/não</option></select></label><button type="button" class="button button-small secondary" [disabled]="!newManualLabel.trim() || manualFields().length >= 50" (click)="addManualField()">Adicionar campo</button></div>
      </div>
      <button class="button" [disabled]="form.invalid || saving()">{{ saving() ? 'Salvando...' : 'Salvar ficha' }}</button><p *ngIf="saved()" class="form-success" role="status">Ficha salva automaticamente.</p>
    </form><div *ngIf="!item.canEdit" class="editor-panel"><div class="panel-heading"><span>FICHA</span><h2>{{ system()?.name || 'Personagem' }}</h2></div><app-sheet-fields-view *ngIf="system()?.fields?.length" [fields]="system()?.fields || []" [values]="draft.fields" /><div *ngIf="!system()?.fields?.length"><div *ngFor="let field of manualFields(); trackBy: trackManualField" class="sheet-read-row"><span>{{ manualLabel(field.key) }}</span><strong>{{ field.value }}</strong></div></div></div><div class="character-preview"><app-overlay-card [character]="draft" [system]="system()" /><div class="character-actions"><button type="button" class="button button-small print-action" (click)="printSheet()">Imprimir / salvar PDF</button><button *ngIf="item.canEdit" type="button" class="button button-small secondary" [disabled]="!canDuplicate()" (click)="duplicate()">Duplicar ficha</button></div><details *ngIf="item.ownerId === api.user()?.id" class="obs-actions"><summary>Fontes para OBS</summary><p role="status" *ngIf="copyMessage()">{{ copyMessage() }}</p><h2>Portrait e recursos</h2><p>Gere uma URL de Browser Source. Qualquer pessoa com o link pode ver este portrait e seus recursos. A chave anterior deixa de funcionar a cada nova geração.</p><button class="button button-small" type="button" (click)="createOverlayKey()" [disabled]="saving()">Gerar nova URL</button><p *ngIf="overlayUrl()" class="obs-url"><code>{{ overlayUrl() }}</code><button type="button" (click)="copyUrl()">Copiar</button></p><small *ngIf="overlayUrl()">Guarde esta URL agora; ela não pode ser recuperada depois.</small><ng-container *ngIf="item.campaignId"><h3>Câmera e ficha juntas</h3><p>Entre na conta pelo botão Interagir do OBS para mostrar a câmera publicada pelo dono da ficha.</p><p class="obs-url"><code>{{ cameraUrl(item) }}</code><button type="button" (click)="copyCameraUrl(item)">Copiar</button></p></ng-container></details></div></div>
    <ng-template #sessionTools let-showTab>
      <div class="ordem-tools">
        <small *ngIf="item.canEdit" role="status" aria-live="polite">{{ sheetSaveStatus() }}</small>
        <button *ngIf="item.canEdit" type="button" class="button button-small secondary" [attr.aria-pressed]="editingSheet()" (click)="editingSheet.update(value => !value)">{{ editingSheet() ? 'Concluir edição' : 'Editar ficha' }}</button>
        <details #toolsMenu class="ordem-tools-menu">
          <summary>Ficha</summary>
          <div class="ordem-tools-actions">

            <button type="button" class="text-link" (click)="exportCharacter()">Exportar JSON</button>
            <button *ngIf="item.canEdit" type="button" class="text-link" [disabled]="!canDuplicate()" (click)="duplicate()">Duplicar ficha</button>
            <button type="button" class="text-link" (click)="copySheetUrl(item)">Copiar link da ficha</button>
            <button type="button" class="text-link" (click)="toolsMenu.open = false; showTab('anotacoes')">Consultar histórico</button>
            <a href="#ordem-management" (click)="toolsMenu.open = false; openSheetManagement($event)">Retrato e configurações</a>
            <button type="button" class="text-link" (click)="printSheet()">Imprimir / salvar PDF</button>
            <small *ngIf="sheetLinkStatus()" role="status">{{ sheetLinkStatus() }}</small>
          </div>
        </details>
      </div>
    </ng-template>
    <div *ngIf="ordemSession() || activeTab === 'sheet' && (system()?.layout || renderer())" class="character-editor custom-character-editor" [class.ordem-session-editor]="ordemSession()">
      <div class="custom-sheet-main" [attr.inert]="ruleBusy() ? '' : null"><div *ngIf="!ordemSession()" class="sheet-play-toolbar"><span>{{ editingSheet() ? 'Editando ficha' : 'Ficha de jogo' }}</span><button *ngIf="item.canEdit" type="button" class="button button-small secondary" [attr.aria-pressed]="editingSheet()" (click)="editingSheet.update(value => !value)">{{ editingSheet() ? 'Concluir edição' : 'Editar ficha' }}</button><small *ngIf="saved()" role="status">Alterações salvas</small></div>
        <app-sheet-plugin-host *ngIf="renderer(); else customLayout" [rulesReady]="rulesReady()" (working)="ruleBusy.set($event)" [system]="system()!" [isMaster]="master()" [draft]="draft" [character]="item" [mode]="item.canEdit && editingSheet() ? 'edit' : 'read'" [sessionTools]="ordemSession() ? sessionTools : null" [privateNotes]="ordemSession() ? privateNotes : null" (changed)="scheduleSave()" (restored)="onRestored($event)" />
        <ng-template #customLayout><app-sheet-layout *ngIf="system()?.layout as layout" [layout]="layout" [isMaster]="master()" [fields]="system()?.fields || []" [draft]="draft" [character]="item" [mode]="item.canEdit && editingSheet() ? 'edit' : 'read'" (changed)="scheduleSave()" (restored)="onRestored($event)" /></ng-template>
        <div *ngIf="item.canEdit && editingSheet() && !ordemSession()" class="form-actions"><button type="button" class="button" [disabled]="saving()" (click)="save()">{{ saving() ? 'Salvando...' : 'Salvar ficha' }}</button></div>
      </div>
      <app-sheet-rule-controls *ngIf="!ordemSession() && (system()?.fields?.length || system()?.customEffects?.length)" [character]="item" [draft]="draft" [system]="system()!" (changed)="scheduleSave()" [ready]="rulesReady()" [isMaster]="master()" (working)="ruleBusy.set($event)" (applied)="onRestored($event)" />
      <details #ordemManagement [attr.id]="ordemSession() ? 'ordem-management' : null" class="character-preview sheet-utilities"><summary>{{ ordemSession() ? 'Retrato e configurações da ficha' : 'Ferramentas da ficha e OBS' }}</summary><ng-container *ngIf="ordemSession()" [ngTemplateOutlet]="management" />
        <details class="obs-actions"><summary>Dados estruturados</summary><button type="button" class="button button-small secondary" (click)="exportCharacter()">Exportar JSON</button><label *ngIf="item.canEdit" class="button button-small secondary">Importar JSON<input type="file" accept="application/json,.json" (change)="importCharacter($event)" [disabled]="saving()" hidden></label></details><app-overlay-card [character]="draft" [system]="system()" /><div class="character-actions"><button type="button" class="button button-small print-action" (click)="printSheet()">Imprimir / salvar PDF</button><button *ngIf="item.canEdit" type="button" class="button button-small secondary" [disabled]="!canDuplicate()" (click)="duplicate()">Duplicar ficha</button></div>
        <details *ngIf="item.ownerId === api.user()?.id" class="obs-actions"><summary>Fontes para OBS</summary><p role="status" *ngIf="copyMessage()">{{ copyMessage() }}</p><p>Gere uma URL de retrato para a fonte de navegador ou use a câmera junto à ficha. Qualquer pessoa com o link do retrato pode ver seus recursos. Gerar outra URL revoga a anterior.</p><button class="button button-small" type="button" (click)="createOverlayKey()" [disabled]="saving()">Gerar nova URL</button><p *ngIf="overlayUrl()" class="obs-url"><code>{{ overlayUrl() }}</code><button type="button" (click)="copyUrl()">Copiar</button></p><p *ngIf="item.campaignId" class="obs-url"><code>{{ cameraUrl(item) }}</code><button type="button" (click)="copyCameraUrl(item)">Copiar câmera</button></p></details>
      </details>
    </div>
    <app-sheet-rule-controls *ngIf="activeTab === 'sheet' && !renderer() && !system()?.layout && system()?.customEffects?.length" [character]="item" [draft]="draft" [system]="system()!" [ready]="rulesReady()" [isMaster]="master()" (working)="ruleBusy.set($event)" (applied)="onRestored($event)" />
    <section class="print-sheet"><app-sheet-plugin-host *ngIf="renderer(); else printCustom" [system]="system()!" [isMaster]="master()" [draft]="draft" [character]="item" mode="print" /><ng-template #printCustom><app-sheet-layout *ngIf="system()?.layout as layout; else legacyPrint" [layout]="layout" [isMaster]="master()" [fields]="system()?.fields || []" [draft]="draft" [character]="item" mode="print" /></ng-template>
      <ng-template #legacyPrint><h2>{{ draft.name }}</h2><p>Vida {{ draft.health }}/{{ draft.maxHealth }} · Sanidade {{ draft.sanity }}/{{ draft.maxSanity }} · Mana {{ draft.mana }}/{{ draft.maxMana }}</p><app-sheet-fields-view *ngIf="system()?.fields?.length" [fields]="system()?.fields || []" [values]="draft.fields" /><div *ngIf="!system()?.fields?.length"><div *ngFor="let field of manualFields(); trackBy: trackManualField" class="sheet-read-row"><span>{{ manualLabel(field.key) }}</span><strong>{{ field.value }}</strong></div></div></ng-template>
    </section>
    <app-character-inventory *ngIf="activeTab === 'inventory'" [character]="item" />
    <app-character-abilities *ngIf="activeTab === 'abilities'" [character]="item" />
    <app-character-history *ngIf="activeTab === 'history'" [character]="item" (restored)="onRestored($event)" />
    <ng-template #privateNotes><section *ngIf="master()" class="editor-panel character-secret"><label>{{ item.campaignId ? 'Notas da mestragem' : 'Notas pessoais' }}<textarea [(ngModel)]="secretDraft" rows="7" maxlength="10000"></textarea></label><div class="form-actions"><button type="button" class="button" [disabled]="secretBusy() || !secret()" (click)="saveSecret()">{{ secretBusy() ? 'Salvando...' : 'Salvar notas secretas' }}</button><span *ngIf="secretSaved()" class="form-success" role="status">Notas salvas.</span></div></section></ng-template>
    <ng-container *ngIf="!ordemSession() && activeTab === 'secret'" [ngTemplateOutlet]="privateNotes" />
  </main><main class="page" *ngIf="loading() || systemLoading()"><div class="loading">Abrindo ficha...</div></main><main class="page" *ngIf="!loading() && !systemLoading() && (!character() || systemFailed()) && error()"><div class="notice error" role="alert">{{ error() }}</div></main>` })
export class CharacterEditorPage implements OnDestroy {
  api = inject(ApiService); private route = inject(ActivatedRoute); private router = inject(Router); private document = inject(DOCUMENT);
  character = signal<Character | null>(null); system = signal<RpgSystem | null>(null); systemLoading = signal(true); systemFailed = signal(false); systemBusy = signal(false); selectedSheetTemplate = ''; draft: CharacterInput = emptyCharacter(); loading = signal(true); saving = signal(false); saved = signal(false); error = signal(''); overlayUrl = signal(''); copyMessage = signal('');
  master = signal(false); secret = signal<CharacterSecret | null>(null); secretDraft = ''; secretBusy = signal(false); secretSaved = signal(false);
  favorite = signal(false); favoriteBusy = signal(false);
  ruleBusy = signal(false);
  deleting=signal(false);
  rulesReady() { return !this.saving() && !this.ruleBusy() && !this.remoteRevision() && (this.editRevision === 0 || this.saved()); }
  editingSheet = signal(false);
  remoteRevision = signal(false); realtimeOffline = signal(false);
  private observedRemoteVersion = 0;
  private updates?: SheetUpdates;
  renderer = () => resolveSheetRenderer(this.system());
  ordemSession = () => this.renderer()?.id === 'ordem_paranormal';
  sheetLinkStatus = signal('');
  sheetSaveStatus() {
    if (this.remoteRevision()) return 'Conflito de edição';
    if (this.saving()) return 'Salvando…';
    if (this.editRevision > 0 && !this.saved()) return this.error() ? 'Alterações pendentes' : 'Aguardando salvamento';
    return 'Ficha salva';
  }
  async copySheetUrl(item: Character) {
    const tree = this.router.createUrlTree(['/characters', item.id]);
    this.sheetLinkStatus.set(await copyLink(this.document, new URL(this.router.serializeUrl(tree), this.document.baseURI).href));
  }
  openSheetManagement(event: MouseEvent) {
    const details = this.document.getElementById('ordem-management') as HTMLDetailsElement | null;
    if (!details) return;
    event.preventDefault();
    details.open = true;
    details.scrollIntoView({ block: 'start' });
    details.querySelector('summary')?.focus();
  }
  sheetTemplateOptions = SHEET_TEMPLATES;
  compatibleSheetTemplates = () => SHEET_TEMPLATES.filter(template => canAssociateTemplate(template.id, this.system()?.fields || []));
  canChangeSheetRenderer = () => !this.character()?.systemVersionId && !!this.system() && this.system()?.ownerId === this.api.user()?.id;
  enableSpecializedSheet() {
    const system = this.system();
    const template = this.sheetTemplateOptions.find(item => item.id === this.selectedSheetTemplate);
    if (!system || !template || !this.canChangeSheetRenderer() || this.systemBusy()) return;
    const preserveVersion = system.templateId === template.id && !!resolveSheetRenderer({ ...system, rendererMode: 'specialized' });
    if (preserveVersion) {
      this.error.set(''); this.systemBusy.set(true);
      this.api.updateSystem(system.id, { name: system.name, description: system.description, fields: system.fields, layout: system.layout, templateId: system.templateId, templateVersion: system.templateVersion, rulesetVersion: system.rulesetVersion, rendererMode: 'specialized', revision: system.revision, npcTemplates: system.npcTemplates }).pipe(finalize(() => this.systemBusy.set(false))).subscribe({ next: updated => this.system.set(updated), error: e => this.error.set(apiError(e)) });
      return;
    }
    const conflicting = template.fields.find(field => system.fields.some(current => current.key === field.key && current.type !== field.type));
    if (conflicting) { this.error.set(`O campo ${conflicting.label} já existe com outro tipo. Ajuste o sistema antes de aplicar este visual.`); return; }
    const missing = template.fields.filter(field => !system.fields.some(current => current.key === field.key));
    if (system.fields.length + missing.length > 100) { this.error.set('Este modelo excede o limite de 100 campos. Ajuste o sistema antes de aplicar.'); return; }
    this.error.set(''); this.systemBusy.set(true);
    this.api.updateSystem(system.id, { name: system.name, description: system.description, fields: [...system.fields, ...structuredClone(missing)], layout: system.layout, templateId: template.id, templateVersion: template.version, rulesetVersion: template.rulesetVersion, rendererMode: 'specialized', revision: system.revision, npcTemplates: system.npcTemplates }).pipe(finalize(() => this.systemBusy.set(false))).subscribe({ next: updated => { this.system.set(updated); this.recalculate(); }, error: e => this.error.set(apiError(e)) });
  }
  visibleResources = () => sheetResources(this.system());
  maxKey(key: 'health' | 'sanity' | 'mana'): 'maxHealth' | 'maxSanity' | 'maxMana' { return key === 'health' ? 'maxHealth' : key === 'sanity' ? 'maxSanity' : 'maxMana'; }
  activeTab: 'sheet' | 'inventory' | 'abilities' | 'history' | 'secret' = 'sheet';
  newManualLabel = ''; newManualType: 'text' | 'number' | 'boolean' = 'text';
  private saveTimer?: ReturnType<typeof setTimeout>; private editRevision = 0; private routeSubscription: Subscription;
  resources: { label: string; key: 'health' | 'sanity' | 'mana'; max: 'maxHealth' | 'maxSanity' | 'maxMana' }[] = [
    { label: 'Vida', key: 'health', max: 'maxHealth' }, { label: 'Sanidade', key: 'sanity', max: 'maxSanity' }, { label: 'Mana', key: 'mana', max: 'maxMana' }
  ];
  constructor() { this.routeSubscription = this.route.paramMap.subscribe(params => this.loadCharacter(params.get('id')!)); }
  private loadCharacter(id: string) {
    clearTimeout(this.saveTimer); this.updates?.stop(); this.remoteRevision.set(false); this.observedRemoteVersion = 0; this.editRevision = 0; this.saved.set(false);
    this.loading.set(true); this.systemLoading.set(true); this.systemFailed.set(false); this.character.set(null); this.system.set(null);
    const initialTab = this.route.snapshot.queryParamMap.get('tab');
    this.activeTab = initialTab === 'inventory' || initialTab === 'abilities' ? initialTab : 'sheet'; this.editingSheet.set(false); this.favorite.set(false); this.master.set(false); this.secret.set(null); this.selectedSheetTemplate = '';
    this.secretDraft = ''; this.overlayUrl.set(''); this.error.set('');
    this.api.character(id).pipe(finalize(() => this.loading.set(false))).subscribe({
      next: item => {
        this.character.set(item); this.draft = { ...item, fields: { ...item.fields } };
        this.updates = new SheetUpdates();
        this.updates.watch(id, event => this.refreshFromServer(event), () => this.realtimeOffline.set(true), () => this.loadCharacter(id));
        this.api.characterFavorite(id).subscribe({ next: value => this.favorite.set(value.favorite), error: e => this.error.set(apiError(e)) });
        (item.campaignId ? this.api.campaign(item.campaignId) : of({ role: item.ownerId === this.api.user()?.id ? 'owner' : 'shared' })).subscribe({
          next: campaign => {
            const master = ['owner', 'gm', 'co-gm'].includes(campaign.role); this.master.set(master);
            if (master) this.api.characterSecret(id).subscribe({ next: secret => { this.secret.set(secret); this.secretDraft = secret.notes; }, error: e => this.error.set(apiError(e)) });
            this.api.characterSystem(id).pipe(finalize(() => this.systemLoading.set(false))).subscribe({ next: system => { this.system.set(system); const compatible = this.compatibleSheetTemplates(); this.selectedSheetTemplate = compatible.find(template => template.id === system?.templateId)?.id || (compatible.length === 1 ? compatible[0].id : ''); this.recalculate(); }, error: e => { this.systemFailed.set(true); this.error.set(apiError(e)); } });
          }, error: e => { this.systemFailed.set(true); this.systemLoading.set(false); this.error.set(apiError(e)); }
        });
      }, error: error => { this.systemLoading.set(false); this.error.set(apiError(error)); }
    });
  }
  private refreshFromServer(event: SheetInvalidation | null) {
    const current = this.character(); if (!current || event && event.characterId !== current.id) return;
    this.realtimeOffline.set(false);
    if (event && event.type !== 'CharacterDeleted' && event.revision !== null && event.revision <= current.version) return;
    const modelChanged = event?.type === 'CampaignSystemChanged';
    if (this.pendingChanges() || this.secretBusy() || this.secret() && this.secretDraft.trim() !== this.secret()?.notes) {
      // Never merge a remote snapshot into a pending local edit. The server still enforces expectedVersion.
      if (event) { clearTimeout(this.saveTimer); this.observedRemoteVersion = Math.max(this.observedRemoteVersion, event.type === 'CharacterDeleted' || modelChanged ? Infinity : event.revision ?? 0); this.remoteRevision.set(true); }
      return;
    }
    if (modelChanged && !current.systemVersionId) {
      // A queued association event can arrive after this sheet has already loaded the new model.
      this.api.characterSystem(current.id).subscribe({
        next: model => {
          if (this.character()?.id !== current.id || this.systemLoading() ||
              model?.id === this.system()?.id && model?.revision === this.system()?.revision) return;
          if (this.pendingChanges() || this.secretBusy() || this.secret() && this.secretDraft.trim() !== this.secret()?.notes) {
            clearTimeout(this.saveTimer);
            this.observedRemoteVersion = Infinity;
            this.remoteRevision.set(true);
          } else this.loadCharacter(current.id);
        },
        error: e => this.error.set(apiError(e))
      });
      return;
    }
    const revision = this.editRevision;
    this.api.character(current.id).subscribe({ next: item => {
      if (this.character()?.id !== current.id || this.editRevision !== revision || this.saving() || this.ruleBusy()) return;
      if (current.campaignId !== item.campaignId || current.canEdit !== item.canEdit || current.systemVersionId !== item.systemVersionId || current.systemRevision !== item.systemRevision) { this.loadCharacter(current.id); return; }
      this.character.set(item); this.draft = { ...item, fields: { ...item.fields } }; this.remoteRevision.set(false);
    }, error: error => this.error.set(apiError(error)) });
  }
  reloadRemoteSheet() {
    if (!this.document.defaultView?.confirm('Recarregar a ficha e descartar suas alterações locais não salvas?')) return;
    const current = this.character(); if (current) this.loadCharacter(current.id);
  }
  sheetSections() { return [...new Set(this.system()?.fields.map(field => field.section) || [])]; }
  sectionFields(section: string) { return this.system()?.fields.filter(field => field.section === section) || []; }
  trackManualField(_index: number, field: { key: string }) { return field.key; }
  manualFields() { return Object.entries(this.draft.fields).map(([key, value]) => ({ key, value, type: typeof value as 'string' | 'number' | 'boolean' })); }
  manualLabel(key: string) { return key.replaceAll('_', ' ').replace(/^./, letter => letter.toUpperCase()); }
  setManualField(key: string, value: string | number | boolean, type: string) { this.draft.fields[key] = type === 'number' ? Number(value) : value; this.scheduleSave(); }
  addManualField() { const key = this.newManualLabel.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, ''); if (!/^[a-z][a-z0-9_]{1,39}$/.test(key) || this.draft.fields[key] !== undefined) { this.error.set('Use outro nome para este campo.'); return; } this.draft.fields[key] = this.newManualType === 'number' ? 0 : this.newManualType === 'boolean' ? false : ''; this.newManualLabel = ''; this.error.set(''); this.scheduleSave(); }
  removeManualField(key: string) { delete this.draft.fields[key]; this.scheduleSave(); }
  fieldValue(key: string) { return this.draft.fields[key] ?? ''; }
  fieldEditable(field: SystemField) { return !field.formula && (field.editRole !== 'gm' || this.master()); }
  setField(field: SystemField, value: string | number | boolean) { if (!this.fieldEditable(field)) return; if (value === '' || value === null) delete this.draft.fields[field.key]; else this.draft.fields[field.key] = field.type === 'number' ? Number(value) : value; this.scheduleSave(); }
  private recalculate() { const before = JSON.stringify(this.draft.fields); const error = calculateSheet(this.system()?.fields || [], this.draft.fields); if (error) this.error.set(error); else if (before !== JSON.stringify(this.draft.fields) && this.character()?.canEdit) this.scheduleSave(); }
  scheduleSave() { this.editRevision++; this.saved.set(false); clearTimeout(this.saveTimer); if (calculateSheet(this.system()?.fields || [], this.draft.fields)) { this.error.set('Confira as fórmulas e os valores da ficha.'); return; } this.error.set(''); this.saveTimer = setTimeout(() => { if (this.validDraft()) this.save(); }, 900); }
  private validDraft() { return this.draft.name.trim().length >= 2 && this.resources.every(r => this.draft[r.key] >= 0 && this.draft[r.key] <= this.draft[r.max] && this.draft[r.max] >= 0); }
  save() {
    const current = this.character(); if (!current || this.saving() || this.remoteRevision() || !this.validDraft()) return;
    clearTimeout(this.saveTimer); this.error.set(''); this.saved.set(false); this.saving.set(true);
    const revision = this.editRevision; const payload = { ...this.draft, fields: { ...this.draft.fields }, version: current.version };
    this.api.updateCharacter(current.id, payload).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: item => { this.character.set(item); this.draft.version = item.version; if (item.version >= this.observedRemoteVersion) this.remoteRevision.set(false); this.saved.set(revision === this.editRevision); if (revision !== this.editRevision && !this.remoteRevision()) this.saveTimer = setTimeout(() => this.save(), 0); },
      error: error => this.error.set(apiError(error))
    });
  }
  onRestored(item: Character) { clearTimeout(this.saveTimer); this.editRevision++; this.character.set(item); this.draft = { ...item, fields: { ...item.fields } }; this.error.set(''); this.saved.set(true); this.remoteRevision.set(false); }
  printSheet() { this.document.defaultView?.print(); }
  exportCharacter() {
    const item = this.character(); if (!item) return;
    const { name, portraitUrl, backgroundUrl, health, maxHealth, sanity, maxSanity, mana, maxMana, fields } = this.draft;
    const document = { format: 'cronicas-character', formatVersion: 1, systemId: this.system()?.id || null, systemVersionId: item.systemVersionId ?? null, systemDefinition: item.systemVersionId ? this.system() : null, templateId: this.system()?.templateId || null, templateVersion: this.system()?.templateVersion || 1, character: { name, portraitUrl, backgroundUrl, health, maxHealth, sanity, maxSanity, mana, maxMana, fields } };
    const blob = new Blob([JSON.stringify(document, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const link = this.document.createElement('a'); link.href = url; link.download = `cronicas-${item.id}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async importCharacter(event: Event) {
    const input = event.target as HTMLInputElement; const file = input.files?.[0]; input.value = '';
    const current = this.character(); if (!file || !current?.canEdit || this.saving()) return;
    try {
      if (file.size > 256_000) throw new Error('Arquivo JSON acima de 256 KB.');
      const document = JSON.parse(await file.text()) as { format?: string; formatVersion?: number; systemId?: string | null; character?: Partial<CharacterInput> };
      if (document.format !== 'cronicas-character' || document.formatVersion !== 1 || document.systemId !== (this.system()?.id || null) || !document.character || typeof document.character.name !== 'string' || !document.character.fields || typeof document.character.fields !== 'object' || Array.isArray(document.character.fields))
        throw new Error('Arquivo de ficha incompatível com o sistema desta campanha.');
      const source = document.character;
      const fields = { ...source.fields };
      for (const field of this.system()?.fields || []) if (!this.fieldEditable(field) && JSON.stringify(fields[field.key]) !== JSON.stringify(this.draft.fields[field.key])) throw new Error(`O campo ${field.label} só pode ser alterado pelo mestre.`);
      const resources = ['health', 'maxHealth', 'sanity', 'maxSanity', 'mana', 'maxMana'] as const;
      if (resources.some(key => typeof source[key] !== 'number' || !Number.isInteger(source[key]))) throw new Error('Recursos inválidos no arquivo.');
      const previous = this.draft;
      this.draft = { ...this.draft, name: source.name!, portraitUrl: source.portraitUrl || '', backgroundUrl: source.backgroundUrl || '', fields, health: source.health!, maxHealth: source.maxHealth!, sanity: source.sanity!, maxSanity: source.maxSanity!, mana: source.mana!, maxMana: source.maxMana! };
      if (!this.validDraft()) { this.draft = previous; throw new Error('Os valores importados estão fora dos limites da ficha.'); }
      this.scheduleSave();
    } catch (error) { this.error.set(error instanceof Error ? error.message : 'Não foi possível importar a ficha.'); }
  }
  reloadManagement(id: string) { if (id === this.character()?.id) this.refreshFromServer(null); }
  canDuplicate() { return (this.character()?.canManage ?? this.character()?.canEdit) === true&&!this.pendingChanges()&&!this.remoteRevision()&&!this.systemBusy()&&!this.deleting(); }
  canPinSystemVersion() { return this.master() && !this.character()?.systemVersionId && !this.systemBusy() && this.canDuplicate() && (!this.secret() || this.secretDraft.trim() === this.secret()?.notes); }
  canMigrateSystemVersion() { return this.master() && !this.systemBusy() && !this.ruleBusy() && !this.secretBusy() && this.canDuplicate() && (!this.secret() || this.secretDraft.trim() === this.secret()?.notes); }
  onSystemMigrated(item: Character) { this.loadCharacter(item.id); }
  pinSystemVersion() { const current = this.character(), model = this.system(); if (!current || !model || !this.canPinSystemVersion()) return; this.error.set(''); this.systemBusy.set(true); this.api.pinCharacterSystem(current.id, current.version, model.id, model.revision).pipe(finalize(() => this.systemBusy.set(false))).subscribe({ next: () => this.loadCharacter(current.id), error: e => this.error.set(apiError(e)) }); }
  duplicate() { const current = this.character(); if (!current||!this.canDuplicate()) return; this.error.set(''); this.saving.set(true); this.api.duplicateCharacter(current.id).pipe(finalize(() => this.saving.set(false))).subscribe({ next: item => void this.router.navigate(['/characters', item.id]), error: e => this.error.set(apiError(e)) }); }
  onDeleted(campaignId: string | null){clearTimeout(this.saveTimer);this.updates?.stop();this.deleting.set(false);this.editRevision=0;this.saved.set(true);void this.router.navigate(campaignId ? ['/campaigns', campaignId, 'characters'] : ['/characters'],{queryParams:{deleted:'1'}});}
  saveSecret() { const current = this.character(), secret = this.secret(); if (!current || !secret) return; this.error.set(''); this.secretSaved.set(false); this.secretBusy.set(true); this.api.updateCharacterSecret(current.id, this.secretDraft, secret.revision, secret.updatedAt !== null).pipe(finalize(() => this.secretBusy.set(false))).subscribe({ next: result => { this.secret.set(result); this.secretSaved.set(true); }, error: e => this.error.set(apiError(e)) }); }
  toggleFavorite() { const current = this.character(); if (!current) return; this.error.set(''); this.favoriteBusy.set(true); const request = this.favorite() ? this.api.removeCharacterFavorite(current.id) : this.api.addCharacterFavorite(current.id); request.pipe(finalize(() => this.favoriteBusy.set(false))).subscribe({ next: () => this.favorite.update(value => !value), error: e => this.error.set(apiError(e)) }); }
  ngOnDestroy() { clearTimeout(this.saveTimer); this.updates?.stop(); this.routeSubscription.unsubscribe(); }
  protected pendingChanges() { return this.saving() || this.ruleBusy() || this.secretBusy() || !!this.secret() && this.secretDraft.trim() !== this.secret()?.notes || this.editRevision > 0 && !this.saved(); }
  canLeave() { return !this.deleting()&&(!this.pendingChanges() || !!this.document.defaultView?.confirm('Há alterações não salvas na ficha. Sair e descartar o rascunho?')); }
  @HostListener('window:beforeunload', ['$event']) preventUnsavedUnload(event: BeforeUnloadEvent) {
    if (this.pendingChanges()) { event.preventDefault(); event.returnValue = ''; }
  }
  createOverlayKey() { const current = this.character(); if (!current || this.saving()) return; if (this.overlayUrl() && !this.document.defaultView?.confirm('Gerar outra URL? A fonte OBS que usa o link atual perderá o acesso.')) return; this.copyMessage.set(''); this.error.set(''); this.saving.set(true); this.api.rotateOverlayKey(current.id).pipe(finalize(() => this.saving.set(false))).subscribe({ next: result => this.overlayUrl.set(`${this.document.location?.origin}/obs/${result.key}`), error: error => this.error.set(apiError(error)) }); }
  async copyUrl() { this.copyMessage.set(await copyLink(this.document, this.overlayUrl())); }
  cameraUrl(item: Character) { return `${this.document.location?.origin}/obs-camera/${item.campaignId}/${item.id}`; }
  async copyCameraUrl(item: Character) { this.copyMessage.set(await copyLink(this.document, this.cameraUrl(item))); }
}

@Component({ selector: 'app-overlay-card', standalone: true, imports: [CommonModule], template: `
  <div class="obs-card" [class.obs-order]="templateId() === 'ordem_paranormal'" [class.obs-dnd]="templateId() === 'dnd_5e'" [class.obs-t20]="templateId() === 'tormenta20'" [class.obs-coc]="templateId() === 'call_of_cthulhu_7e'" [style.background-image]="character.backgroundUrl ? 'url(' + character.backgroundUrl + ')' : null">
    <div class="obs-portrait"><img *ngIf="character.portraitUrl" [src]="character.portraitUrl" alt=""><span *ngIf="!character.portraitUrl">{{ character.name.slice(0, 1) || 'C' }}</span></div>
    <div class="obs-info"><h2>{{ character.name || 'Personagem' }}</h2><div *ngIf="indicators().length" class="obs-indicators"><span *ngFor="let item of indicators()"><small>{{ item.label }}</small><strong>{{ item.value }}</strong></span></div><div class="obs-resources">
      <div *ngFor="let item of resources()"><span>{{ item.label }}</span><b>{{ item.current }} / {{ item.max }}</b><i [style.width.%]="percent(item.current, item.max)"></i></div>
    </div></div>
  </div>` })
export class OverlayCardComponent {
  @Input() character: CharacterInput | OverlayCharacter = emptyCharacter();
  @Input() system: RpgSystem | null = null;
  templateId() { return this.system?.templateId || ('templateId' in this.character ? this.character.templateId : null); }
  resources(): OverlayResource[] {
    if ('resources' in this.character) return this.character.resources;
    return sheetOverlayResources(this.system, this.character);
  }
  indicators(): OverlayIndicator[] { return 'indicators' in this.character ? this.character.indicators : sheetIndicators(this.system, this.character.fields, this.character.health); }
  maxKey(key: 'health' | 'sanity' | 'mana'): 'maxHealth' | 'maxSanity' | 'maxMana' { return key === 'health' ? 'maxHealth' : key === 'sanity' ? 'maxSanity' : 'maxMana'; }
  percent(value: number, max: number) { return Math.max(0, Math.min(100, max ? value / max * 100 : 0)); }
}

@Component({ standalone: true, imports: [CommonModule, OverlayCardComponent], template: `<div class="obs-page"><app-overlay-card *ngIf="character() as item" [character]="item" /><p *ngIf="error()" role="alert">Fonte indisponível. Gere uma nova URL na ficha.</p></div>` })
export class ObsOverlayPage implements OnDestroy {
  private api = inject(ApiService); private route = inject(ActivatedRoute);
  character = signal<OverlayCharacter | null>(null); error = signal(false);
  private polling: Subscription;
  constructor() { const key = this.route.snapshot.paramMap.get('key')!; this.polling = timer(0, 3000).subscribe(() => this.api.overlay(key).subscribe({ next: item => { this.character.set(item); this.error.set(false); }, error: () => { this.character.set(null); this.error.set(true); } })); }
  ngOnDestroy() { this.polling.unsubscribe(); }
}
