import { HttpClient } from '@angular/common/http';
import { Workspace } from '../../core/workspace';
import { CommonModule, DOCUMENT } from '@angular/common';
import { Component, DestroyRef, OnDestroy, OnInit, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { EMPTY, Subject, auditTime, catchError, filter, finalize, forkJoin, fromEvent, merge, of, switchMap, timer } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DicePanelComponent } from '../dice/dice-panel.component';
import { ScreenUpdates } from '../sheets/data-access/sheet-updates';
import { ParanormalThreatSheetComponent } from '../sheets/renderers/paranormal/paranormal-threat-sheet.component';
import { ScreenSheetComponent } from './screen-sheet.component';
import { SessionNotesComponent } from './session-notes.component';
import { ParanormalClocksComponent } from './paranormal-clocks.component';
import { confirmDiscard } from '../../core/unsaved-changes';
import { ApiService, Character, Encounter, EncounterParticipant, EncounterSummary, Npc, apiError } from '../../api';

@Component({ standalone: true, imports: [CommonModule, FormsModule, RouterLink, DicePanelComponent, ScreenSheetComponent, SessionNotesComponent, ParanormalThreatSheetComponent, ParanormalClocksComponent], template: `
  <main #surface class="page" [class.shield]="screen" [class.tight]="screen && pref.get(key+'compact')==='yes'"><a [routerLink]="['/campaigns', campaignId]" class="back-link">← Voltar à campanha</a>
    <div class="page-heading"><div><h1>{{ screen ? 'Escudo do mestre' : 'Encontros' }}</h1></div></div>
    <div *ngIf="error()" class="notice error" role="alert">{{ error() }}</div>
    <p *ngIf="screen && ready() && !master()" class="notice" role="status">O escudo está disponível para mestres desta campanha. <a [routerLink]="['/campaigns', campaignId, 'encounters']">Ver encontros</a></p>
    <div *ngIf="!screen || master()" class="narrative-layout" [class.no-encounter]="screen && !selected()"><section class="narrative-list"><form *ngIf="master()" class="encounter-create" (ngSubmit)="create()" #createForm="ngForm"><label>Novo encontro<input name="title" [(ngModel)]="newTitle" required minlength="2" maxlength="160" placeholder="Ex.: O corredor inundado"></label><button class="button button-small" [disabled]="createForm.invalid || busy()">Criar</button></form>
      <div *ngIf="loadingList()" role="status">Carregando encontros…</div>
      <div *ngIf="ready() && !loadingList() && !error() && !screen && !encounters().length" class="empty-state small"><h3>Nenhum encontro</h3><p>Os mestres podem preparar a próxima cena aqui.</p></div>
      @if(screen && encounters().length){
        <button type="button" class="text-link choose-encounter" [attr.aria-expanded]="showList" (click)="showList=!showList">
          {{showList?'Recolher lista':'Selecionar encontro'}} ({{encounters().length}})
        </button>
      }
      @if(!screen||showList){
      @if(encounters().length>1){<div class="cr-filters"><label>Buscar encontros<input type="search" [(ngModel)]="encounterQuery"></label>
        <label>Status<select [(ngModel)]="encounterState"><option value="">Todos</option><option value="planning">Em preparação</option><option value="active">Em andamento</option><option value="completed">Concluídos</option></select></label></div>}
      <button *ngFor="let item of filteredEncounters()" type="button" class="narrative-row" [class.selected]="selected()?.id === item.id" (click)="select(item.id)"><strong>{{ item.title }}</strong><span>{{ statusLabel(item.status) }}</span><small>Atualizado {{ item.updatedAt | date:'dd/MM/yyyy' }}</small></button>
      @if(!loadingList()&&encounters().length&&!filteredEncounters().length){<p role="status">Nenhum encontro com estes filtros.</p>}
      }
    </section><section *ngIf="selected() as encounter" class="editor-panel narrative-detail"><div class="panel-heading"><span>{{ statusLabel(encounter.status) }}</span><h2>{{ encounter.title }}</h2></div>
      <div class="encounter-toolbar"><strong>Rodada {{ encounter.round }}</strong><span>Turno {{ encounter.participants.length ? encounter.turnIndex + 1 : '—' }}</span><button type="button" class="text-link" (click)="select(encounter.id)">Atualizar</button></div>
      <div *ngIf="master()" class="form-actions"><button *ngIf="encounter.status !== 'active'" type="button" class="button button-small" [disabled]="busy()" (click)="setStatus('active')">Iniciar encontro</button>
        <button class="button secondary" type="button" [disabled]="busy()" (click)="duplicate(encounter)">Duplicar encontro</button>
        <button *ngIf="encounter.status === 'active'" type="button" class="button button-small"
          [disabled]="busy() || !encounter.participants.length || (encounter.round <= 1 && encounter.turnIndex === 0)"
          (click)="advance(true)">← Turno anterior</button><button *ngIf="encounter.status === 'active'" type="button" class="button button-small" [disabled]="busy() || !encounter.participants.length" (click)="advance()">Próximo turno →</button><button *ngIf="encounter.status === 'active'" type="button" class="text-link" [disabled]="busy()" (click)="setStatus('completed')">Concluir</button><button type="button" class="text-link danger" [disabled]="busy()" (click)="removeEncounter()">Excluir</button></div>
      <div *ngIf="encounter.status === 'planning'" class="room-note">Preparação visível apenas aos mestres.</div>
      <div class="initiative-list"><div *ngFor="let member of encounter.participants; let index = index" class="initiative-row" [class.current]="encounter.status === 'active' && index === encounter.turnIndex"><div class="initiative-number">{{ member.initiative }}</div><div class="initiative-name"><strong>{{ member.name }}</strong><small>{{ member.health }}/{{ member.maxHealth }} PV · {{ member.conditions || 'Sem condições' }}</small></div>
        <a *ngIf="master() && member.npcId && !member.threatInstance" [routerLink]="['/campaigns', campaignId, 'npcs']" [queryParams]="{npc:member.npcId}" class="text-link">Ficha</a><button *ngIf="master() && member.threatInstance && encounter.status !== 'completed'" type="button" class="text-link" [disabled]="busy()" (click)="openThreat(member.id)">Ficha da instância</button><button *ngIf="master() && encounter.status !== 'completed'" type="button" class="text-link" (click)="editParticipant(member)">Editar</button></div></div>
      <section *ngIf="master() && encounter.status !== 'completed' && threat() as instance" aria-label="Instância de ameaça">
        <button type="button" class="text-link" [disabled]="busy()" (click)="threat.set(null)">Fechar ficha da instância</button>
        <app-paranormal-threat-sheet [npc]="instance" [instance]="true" (working)="busy.set($event)" (applied)="threatApplied($event)" />
      </section>
      <p *ngIf="!encounter.participants.length" class="room-note">Adicione personagens ou NPCs para formar a iniciativa.</p>
      <p *ngIf="master() && encounter.status !== 'completed'" class="room-note">Ao iniciar o encontro, nomes e recursos dos participantes, inclusive NPCs privados, ficam visíveis aos jogadores. Os segredos da ficha continuam privados.</p>
      <form *ngIf="master() && encounter.status !== 'completed'" class="encounter-add" (ngSubmit)="addParticipant()" #addForm="ngForm">
        <label>Participante<select name="actor" [(ngModel)]="newActor" (ngModelChange)="hordeCount = null; initiativeResult.set(''); newInitiative = 0" [disabled]="busy()" required><option value="">Selecione</option><optgroup label="Personagens"><option *ngFor="let character of availableCharacters()" [value]="'character:' + character.id">{{ character.name }}</option></optgroup><optgroup label="NPCs"><option *ngFor="let npc of availableNpcs()" [value]="'npc:' + npc.id">{{ npc.name }}</option></optgroup></select></label>
        <label>Buscar NPC<input name="npcSearch" [(ngModel)]="npcSearch" (ngModelChange)="searchNpcs()" maxlength="100" placeholder="Nome do NPC"></label>
        <label>Iniciativa<input type="number" name="initiative" [(ngModel)]="newInitiative" required min="-999" max="999"></label>
        @if (paranormal() && newActor.startsWith('character:')) {
          <button type="button" class="button button-small" [disabled]="busy()" (click)="rollInitiative()">Rolar iniciativa · mestres</button>
          <small role="status">{{initiativeResult()}}</small>
        }
        <label *ngIf="hordeMaximum() >= 2">Integrantes da horda <small>(opcional)</small><input type="number" name="hordeCount" [(ngModel)]="hordeCount" min="2" [max]="hordeMaximum()" step="1"></label>
        <button class="button button-small" [disabled]="addForm.invalid || busy()">Adicionar</button>
      </form>
      <form *ngIf="editing() as member" class="encounter-edit" (ngSubmit)="saveParticipant()" #editForm="ngForm"><div class="panel-heading"><span>PARTICIPANTE</span><h3>{{ member.name }}</h3></div><div class="resource-fields"><label>Iniciativa<input type="number" name="initiative" [(ngModel)]="member.initiative" min="-999" max="999" required></label><label>Vida<input type="number" name="health" [(ngModel)]="member.health" min="0" [max]="member.maxHealth" required></label><label>Vida máxima<input type="number" name="maxHealth" [(ngModel)]="member.maxHealth" min="1" max="9999" required></label></div><label>Condições<input name="conditions" [(ngModel)]="member.conditions" [disabled]="!!member.npcSheet" maxlength="1000" placeholder="Ex.: atordoado, envenenado"></label><p *ngIf="member.npcSheet" class="room-note">Condições mecânicas são alteradas na ficha da ameaça.</p><div class="form-actions"><button type="button" class="text-link" (click)="editing.set(null)">Cancelar</button><button type="button" class="text-link danger" (click)="removeParticipant(member)">Remover</button><button class="button button-small" [disabled]="editForm.invalid || busy()">Salvar</button></div></form>
    </section><div *ngIf="!selected() && !screen" class="narrative-placeholder"><p>Selecione um encontro para abrir a cena.</p></div></div>
    <app-paranormal-clocks *ngIf="ready() && (screen ? master() : !master())" [campaignId]="campaignId" [master]="master()" />
    @if (screen && master()) {
      <div class="screen-tools-header"><div class="cr-actions">
          <button class="chip" type="button" (click)="fullscreen(surface)">Tela cheia</button>
          <button class="chip" [attr.aria-pressed]="pref.get(key+'compact')==='yes'" (click)="pref.set(key+'compact',pref.get(key+'compact')==='yes'?'no':'yes')">Compacto</button>
          @for(p of panels;track p[0]){<button class="chip" [attr.aria-pressed]="shown(p[0])" (click)="pref.toggle(key+'hidden',p[0])">{{p[1]}}</button>}
        </div>
        <label class="screen-width">Largura principal<input type="range" min="24" max="55" [ngModel]="width()" (ngModelChange)="pref.set(key+'width',$event.toString())"></label>
        <label>Primeiro painel
          <select [ngModel]="firstPanel()" (ngModelChange)="orderPanels($event)">
            <option value="characters">Fichas</option><option value="dice">Rolagens</option><option value="notes">Notas e documentos</option>
          </select>
        </label>
        <small role="status">{{online() ? 'Conectado' : 'Reconectando · atualização periódica'}}</small>
      </div>
      <div class="gm-session-tools" [style.--panel]="width()+'%'" [class.partial]="pref.list(key+'hidden').length">
        <section [hidden]="!shown('characters')" aria-label="Fichas da campanha" [class.first-panel]="firstPanel()==='characters'">
          <h2>Fichas da campanha</h2>
          <label>Buscar personagem<input type="search" [(ngModel)]="query"></label>
          @for (character of filteredCharacters(); track character.id) {
            <div class="sheet-row">
              <a [routerLink]="['/characters', character.id]">{{character.name}}</a>
              <button type="button" class="text-link" (click)="openSheet(character.id)" [attr.aria-label]="'Consultar ' + character.name + ' no escudo'">Consultar</button>
              <small>Vida {{ character.health }}/{{ character.maxHealth }} · Sanidade {{ character.sanity }}/{{ character.maxSanity }} · Recurso {{ character.mana }}/{{ character.maxMana }}</small>
            </div>
          } @empty { <p class="muted">Nenhuma ficha encontrada.</p> }
          <details>
            <summary>NPCs e ameaças</summary>
            <label>Nome do NPC<input type="search" [(ngModel)]="npcSearch" (ngModelChange)="searchNpcs()"></label>
            @for (npc of npcs(); track npc.id) {
              <p><a [routerLink]="['/campaigns',campaignId,'npcs']" [queryParams]="{npc:npc.id}">{{npc.name}}</a> · {{npc.health}}/{{npc.maxHealth}} PV</p>
            }
          </details>
        </section>
        <app-dice-panel *ngIf="shown('dice')" [class.first-panel]="firstPanel()==='dice'" [campaignId]="campaignId" />
        <app-session-notes [hidden]="!shown('notes')" [class.first-panel]="firstPanel()==='notes'" [campaignId]="campaignId" [refresh]="documentsRefresh()" />
      </div>
      @if (openCharacter(); as character) {
        <app-screen-sheet [summary]="character" (closePanel)="sheetId.set('')" (saved)="sheetSaved($event)" />
      }
    }
  </main>`, styles: [`
    .gm-session-tools { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1.25rem; margin-block-start: 1.5rem; }
    .gm-session-tools > * { min-width: 0; border-block-start: 1px solid var(--border); padding-block-start: 1rem; }
    .shield:fullscreen{background:var(--bg);overflow:auto;max-width:none}
    .shield.tight .sheet-row{padding:.2rem 0;font-size:13px}
    .shield .no-encounter{grid-template-columns:1fr;margin-bottom:1rem}
    .no-encounter .narrative-list{max-height:none}
    .choose-encounter{margin-top:8px}
    @media(max-width:1100px){.screen-width{display:none}.gm-session-tools>*{max-height:none}}
    .gm-session-tools:not(.partial){grid-template-columns:minmax(0,var(--panel)) repeat(2,minmax(0,1fr))}
    .gm-session-tools.partial{grid-template-columns:repeat(auto-fit,minmax(min(100%,330px),1fr))}
    .first-panel { order:-1 }
    .screen-tools-header,.sheet-row { display:flex; flex-wrap:wrap; align-items:center; gap:.5rem; justify-content:space-between }
    .sheet-row { padding:.45rem 0; overflow-wrap:anywhere; border-bottom:1px solid var(--border) }
    .sheet-row small { width:100% }
    .gm-session-tools > * { max-height:60dvh; overflow:auto; padding-inline:.25rem; }
    app-screen-sheet { scroll-margin-top:5rem; }
    @media (max-width: 1100px) { .gm-session-tools:not(.partial),.gm-session-tools.partial { grid-template-columns: 1fr; } }
  `] })
export class EncountersPage implements OnInit, OnDestroy {
  private api = inject(ApiService); private destroy = inject(DestroyRef); private document = inject(DOCUMENT); private route = inject(ActivatedRoute);
  campaignId = this.route.snapshot.paramMap.get('id')!;
  screen = this.route.snapshot.data['screen'] === true;
  ready = signal(false); encounters = signal<EncounterSummary[]>([]); selected = signal<Encounter | null>(null); characters = signal<Character[]>([]); npcs = signal<Npc[]>([]); editing = signal<EncounterParticipant | null>(null); threat = signal<Npc | null>(null);
  master = signal(false); busy = signal(false); error = signal(''); newTitle = ''; newActor = ''; newInitiative = 0; npcSearch = '';
  hordeCount: number | null = null;
  showList=false;
  readonly online = signal(false);
  readonly sheetId = signal('');
  pref=inject(Workspace);get key(){return 'shield.'+this.campaignId+'.';}
  panels=[['characters','Fichas'],['dice','Rolagens'],['notes','Notas']];
  shown(id:string){return !this.pref.list(this.key+'hidden').includes(id);}
  width(){return Math.min(55,Math.max(24,Number(this.pref.get(this.key+'width'))||34));}
  fullscreen(surface:HTMLElement){(this.document.fullscreenElement?this.document.exitFullscreen():surface.requestFullscreen()).catch(()=>this.error.set('Tela cheia indisponível neste navegador.'));}
  readonly firstPanel = signal('characters');
  private get orderKey() { return 'screen.panel.' + this.api.user()?.id + '.' + this.campaignId; }
  query = '';
  filteredCharacters() { return this.characters().filter(c => c.name.toLocaleLowerCase('pt-BR').includes(this.query.trim().toLocaleLowerCase('pt-BR'))); }
  openCharacter() { return this.characters().find(c => c.id === this.sheetId()); }
  openSheet(id: string) {
    this.sheetId.set(id);
    requestAnimationFrame(() => this.document.querySelector('app-screen-sheet')?.scrollIntoView({block:'start'}));
  }
  sheetSaved(character: Character) {
    this.characters.update(list => list.map(c => c.id === character.id && c.version < character.version ? character : c));
  }
  orderPanels(panel: string) {
    this.firstPanel.set(panel);
    try { localStorage.setItem(this.orderKey,panel); } catch { /* Session-only layout. */ }
  }
  readonly guideEnabled = signal(false);
  readonly paranormal = signal(false);
  readonly initiativeResult = signal('');
  readonly documentsRefresh = signal(0);
  @ViewChild(SessionNotesComponent) private notes?: SessionNotesComponent;
  canLeave() { return confirmDiscard(this.notes?.pending() ?? false); }
  private screenUpdates?: ScreenUpdates;
  private npcTimer?: ReturnType<typeof setTimeout>;
  ngOnInit() {
    this.api.campaign(this.campaignId).subscribe({ next: c => { const master = ['owner', 'gm', 'co-gm'].includes(c.role); this.master.set(master); this.ready.set(true); if (master) { this.loadNpcs(); this.loadGuideOption(); if (this.screen) this.watchScreen(); } }, error: e => this.error.set(apiError(e)) }); this.api.characters(this.campaignId).subscribe({ next: items => this.characters.set(items), error: e => this.error.set(apiError(e)) }); this.load(); }
  private loadGuideOption() {
    this.api.paranormalCampaignRules(this.campaignId).pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: rules => { this.paranormal.set(true); this.guideEnabled.set(rules.settings.options.includes('guia-ameacas')); },
      error: () => this.guideEnabled.set(false)
    });
  }
  private watchScreen() {
    const refresh = new Subject<void>();
    const documents = new Subject<void>();
    try { this.firstPanel.set(localStorage.getItem(this.orderKey) || 'characters'); } catch { /* Keep the default order. */ }
    this.screenUpdates = new ScreenUpdates();
    const recovering = merge(timer(15000, 15000).pipe(filter(() => !this.online())), fromEvent(this.document, 'visibilitychange'));
    merge(documents, recovering).pipe(auditTime(150), filter(() => this.master() && !this.document.hidden), takeUntilDestroyed(this.destroy))
      .subscribe(() => this.documentsRefresh.update(count => count + 1));
    void this.screenUpdates.start(this.campaignId, type => {
      if (!type || type === 'NarrativeChanged') documents.next();
      if ((!type || type === 'NpcChanged') && !this.document.hidden) this.searchNpcs();
      if (type !== 'NarrativeChanged') refresh.next();
    }, online => this.online.set(online), () => this.master.set(false));
    merge(refresh, recovering)
      .pipe(auditTime(150), filter(() => !this.document.hidden), switchMap(() => {
      if (!this.master()) return EMPTY;
      const selectedId = this.selected()?.id;
      return this.api.campaign(this.campaignId).pipe(switchMap(campaign => {
        const master = ['owner', 'gm', 'co-gm'].includes(campaign.role);
        if (master !== this.master()) this.master.set(master);
        if (!master) return EMPTY;
        return forkJoin({ characters: this.api.characters(this.campaignId), encounters: this.api.encounters(this.campaignId),
          selected: selectedId && !this.editing() && !this.busy() ? this.api.encounter(selectedId).pipe(catchError(() => of(null))) : of(null) });
      }), catchError(error => {
        if (error?.status === 401 || error?.status === 403 || error?.status === 404) this.master.set(false);
        return EMPTY;
      }));
    }), takeUntilDestroyed(this.destroy)).subscribe(({ characters, encounters, selected }) => {
      this.characters.set(characters); this.encounters.set(encounters);
      if (this.selected() && !this.editing() && !this.busy() && !encounters.some(item => item.id === this.selected()?.id)) this.selected.set(null);
      if (!this.selected() && !this.busy()) { const active = encounters.find(item => item.status === 'active'); if (active) this.select(active.id); }
      if (selected && selected.id === this.selected()?.id && !this.busy() && !this.editing() && selected.updatedAt >= this.selected()!.updatedAt)
        this.selected.set(selected);
    });
  }
  ngOnDestroy() { clearTimeout(this.npcTimer); this.screenUpdates?.stop(); }
  loadNpcs() { this.api.npcs(this.campaignId, 1, this.npcSearch).subscribe({ next: page => this.npcs.set(page.items), error: e => this.error.set(apiError(e)) }); }
  searchNpcs() { clearTimeout(this.npcTimer); this.npcTimer = setTimeout(() => this.loadNpcs(), 250); }
  loadingList=signal(true);encounterState='';encounterQuery='';
  filteredEncounters(){return this.encounters().filter(e=>(!this.encounterState||e.status===this.encounterState)&&e.title.toLowerCase().includes(this.encounterQuery.trim().toLowerCase()));}
  load() { this.api.encounters(this.campaignId).subscribe({ next: items => { this.loadingList.set(false);this.encounters.set(items); const active = items.find(item => item.status === 'active'); if (this.screen && active && !this.selected()) this.select(active.id); }, error: e => {this.loadingList.set(false);this.error.set(apiError(e));} }); }
  select(id: string) { this.editing.set(null); if (id !== this.selected()?.id) this.threat.set(null); this.api.encounter(id).subscribe({ next: value => {this.selected.set(value);this.showList=false;}, error: e => this.error.set(apiError(e)) }); }
  statusLabel(status: Encounter['status']) { return status === 'active' ? 'Em andamento' : status === 'completed' ? 'Concluído' : 'Em preparação'; }
  availableCharacters() { return this.characters().filter(x => !x.archivedAt && x.visibility !== 'private' && !this.selected()?.participants.some(p => p.characterId === x.id)); }
  availableNpcs() { return this.npcs().filter(x => x.sheet || !this.selected()?.participants.some(p => p.npcId === x.id)); }
  private http=inject(HttpClient);
  duplicate(encounter:Encounter) {
    if(this.busy() || !confirm('Criar uma cópia em preparação com a iniciativa, os recursos e as condições atuais?')) return;
    this.busy.set(true);this.error.set('');
    this.http.post<Encounter>('/api/encounters/'+encounter.id+'/copies',{}).pipe(finalize(()=>this.busy.set(false))).subscribe({
      next:copy=>{this.editing.set(null);this.threat.set(null);this.selected.set(copy);this.load();},
      error:e=>this.error.set(apiError(e))
    });
  }
  create() { if (this.busy()) return; this.busy.set(true); this.error.set(''); this.api.createEncounter(this.campaignId, this.newTitle).pipe(finalize(() => this.busy.set(false))).subscribe({ next: encounter => { this.newTitle = ''; this.selected.set(encounter); this.load(); }, error: e => this.error.set(apiError(e)) }); }
  setStatus(status: Encounter['status']) { const item = this.selected(); if (!item || this.busy()) return; this.busy.set(true); this.error.set(''); this.api.setEncounterStatus(item.id, status).pipe(finalize(() => this.busy.set(false))).subscribe({ next: () => { this.select(item.id); this.load(); }, error: e => this.error.set(apiError(e)) }); }
  advance(previous = false) { const item = this.selected(); if (!item || this.busy()) return; this.busy.set(true); this.error.set(''); this.api.advanceEncounter(item.id, item.round, item.turnIndex, previous).pipe(finalize(() => this.busy.set(false))).subscribe({ next: value => this.selected.set(value), error: e => this.error.set(apiError(e)) }); }
  rollInitiative() {
    const actor = this.availableCharacters().find(c => this.newActor === 'character:' + c.id);
    if (!actor || this.busy() || !this.paranormal() || !this.master()) return;
    this.busy.set(true);
    this.error.set('');
    this.initiativeResult.set('');
    this.api.applyCharacterRule(actor.id,actor.version,{action:'test',option:'per_iniciativa',amount:0,visibility:'gm'})
      .pipe(takeUntilDestroyed(this.destroy),finalize(() => this.busy.set(false))).subscribe({
        next: result => {
          const roll = result.rolls[0];
          if (roll && this.newActor === 'character:' + actor.id) {
            this.newInitiative = roll.total;
            this.initiativeResult.set(actor.name + ' · ' + roll.expression + ' = ' + roll.total + '. Confirme ao adicionar.');
          }
        },
        error: e => this.error.set(apiError(e))
      });
  }
  hordeMaximum() {
    if (!this.guideEnabled()) return 0;
    const npc = this.npcs().find(item => 'npc:' + item.id === this.newActor);
    const vd = npc?.sheet?.challenge ?? 0;
    return npc && vd >= 1 && vd <= 1000 ? Math.floor(9999 / Math.max(npc.maxHealth, vd)) : 0;
  }
  addParticipant() {
    const item = this.selected();
    if (!item || this.busy()) return;
    const [kind, actorId] = this.newActor.split(':');
    if (!actorId || !['character', 'npc'].includes(kind)) return;
    const count = this.hordeMaximum() >= 2 ? this.hordeCount : null;
    if (count !== null && (!Number.isInteger(count) || count < 2 || count > this.hordeMaximum())) return;
    this.busy.set(true); this.error.set('');
    this.api.addEncounterParticipant(item.id, kind === 'character' ? actorId : null, kind === 'npc' ? actorId : null, this.newInitiative, count)
      .pipe(finalize(() => this.busy.set(false))).subscribe({
        next: () => { this.newActor = ''; this.newInitiative = 0; this.hordeCount = null; this.select(item.id); },
        error: error => this.error.set(apiError(error))
      });
  }
  openThreat(id: string) {
    if (this.busy()) return;
    this.busy.set(true); this.error.set(''); this.editing.set(null);
    this.api.encounterThreat(id).pipe(finalize(() => this.busy.set(false))).subscribe({
      next: npc => { if (this.selected()?.participants.some(member => member.id === id)) this.threat.set(npc); },
      error: error => this.error.set(apiError(error))
    });
  }
  threatApplied(npc: Npc) {
    const changed = this.threat()?.version !== npc.version;
    this.threat.set(npc);
    if (changed && this.selected()) this.select(this.selected()!.id);
  }
  editParticipant(member: EncounterParticipant) { this.threat.set(null); this.editing.set({ ...member }); }
  saveParticipant() { const member = this.editing(); const item = this.selected(); if (!member || !item || this.busy()) return; this.busy.set(true); this.error.set(''); this.api.updateEncounterParticipant(member.id, { initiative: member.initiative, health: member.health, maxHealth: member.maxHealth, conditions: member.conditions, expectedRevision: member.revision }).pipe(finalize(() => this.busy.set(false))).subscribe({ next: () => { this.editing.set(null); this.select(item.id); }, error: e => this.error.set(apiError(e)) }); }
  removeParticipant(member: EncounterParticipant) { const item = this.selected(); if (!item || this.busy() || !confirm(`Remover ${member.name} deste encontro?`)) return; this.busy.set(true); this.api.deleteEncounterParticipant(member.id).pipe(finalize(() => this.busy.set(false))).subscribe({ next: () => this.select(item.id), error: e => this.error.set(apiError(e)) }); }
  removeEncounter() { const item = this.selected(); if (!item || this.busy() || !confirm(`Excluir ${item.title}?`)) return; this.busy.set(true); this.api.deleteEncounter(item.id).pipe(finalize(() => this.busy.set(false))).subscribe({ next: () => { this.selected.set(null); this.load(); }, error: e => this.error.set(apiError(e)) }); }
}
