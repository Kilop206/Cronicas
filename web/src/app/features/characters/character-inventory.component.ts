import { fold } from '../../core/workspace';
import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnInit, Output, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { ApiService, Character, InventoryInput, InventoryItem, ParanormalItemProfile, apiError } from '../../api';
import type { ParanormalEquipmentEntry, ParanormalInventoryView } from '../../core/models/paranormal-campaign-rules';

const blank = (): InventoryInput => ({ name: '', category: 'item', quantity: 1, weight: 0, notes: '', version: 1 });
const blankProfile = (): ParanormalItemProfile => ({ spaces: 1, tier: null, carried: true, requisitioned: false });

@Component({
  selector: 'app-character-inventory', standalone: true, imports: [CommonModule, FormsModule],
  template: `
    <section class="editor-panel inventory-panel" [class.compact-inventory]="compact">
      <div *ngIf="!compact" class="panel-heading"><span>PERTENCES</span><h2>Inventário</h2></div>
      @if (paranormal; as load) {
        <p class="inventory-summary" role="status">{{ load.spaces | number:'1.0-2' }} espaços carregados · {{ load.capacity }} sem penalidade · máximo {{ load.maximum }}</p>
        <progress aria-label="Ocupação do inventário" style="width:100%;accent-color:var(--gold)" [value]="load.spaces" [max]="load.maximum||1"></progress>
        @if (load.overMaximum) { <p class="notice error">A carga excede o máximo. Guarde ou descarte parte do equipamento.</p> }
        @else if (load.overloaded) { <p class="notice">Sobrecarregado. −5 em Defesa e perícias afetadas por carga, −3 m de deslocamento.</p> }
        @if (load.unclassified) { <p class="inventory-summary">{{ load.unclassified }} registros aguardam a definição de espaços.</p> }
        <details class="inventory-quotas">
          <summary>Patente e requisições</summary>
          @if (load.rank.id === 'sobrevivente') {
            <p>Sem patente. Na criação, escolha um item de categoria I e itens de categoria 0 compatíveis com a origem.</p>
          } @else {
          <p>{{ load.rank.name }} · crédito {{ load.rank.credit }} · referência de {{ load.rank.prestige }} pontos de prestígio</p>
          <ul>
            @for (label of tierLabels.slice(1); track label; let index = $index) {
              <li>Categoria {{ label }} · {{ load.requisitioned[index] }}/{{ load.rank.limits[index] }} no inventário
                @if (load.requisitioned[index] > load.rank.limits[index]) { <strong> · acima da referência</strong> }
              </li>
            }
          </ul>
          <p>Categoria 0 é livre. A mesa confere o total requisitado durante a missão.</p>
          }
        </details>
      } @else {
        <p class="inventory-summary">{{ items().length }} itens · Peso total {{ totalWeight().toLocaleString('pt-BR', { maximumFractionDigits: 2 }) }}</p>
      }
      <p *ngIf="loading()" class="muted">Carregando inventário...</p>
      <p *ngIf="error()" class="notice error" role="alert">{{ error() }}</p>
      @if(!loading() && items().length) {
        <div class="cr-filters">
          <label>Buscar no inventário<input type="search" [(ngModel)]="term"></label>
          <label>Exibir<select [(ngModel)]="state"><option value="">Todos os itens</option>
          @if(paranormal){<option value="equipped">Equipados</option><option value="carried">Carregados</option>
          <option value="stored">Armazenados</option><option value="requisitioned">Requisitados</option>}
          @for(group of inventoryGroups();track group){<option [value]="'category:'+group">{{categoryLabel(group)}}</option>}
          </select></label>
          <label>Ordenar por<select [(ngModel)]="order"><option value="">Categoria</option><option value="name">Nome</option><option value="quantity">Quantidade</option></select></label>
        </div>
        @if(!filtered().length){<p role="status">Nenhum item combina com a busca.</p>}
      }
      <div *ngIf="!loading() && (!paranormal || !compact)" class="inventory-list">
        <article *ngFor="let item of filtered()" class="inventory-row">
          <div>
            <strong>{{ item.name }}</strong>
            @if (paranormal) {
              @if (item.paranormal; as profile) {
                <small>{{ item.quantity }} × {{ profile.spaces | number:'1.0-2' }} espaços · {{ profile.carried ? 'Carregado' : 'Armazenado' }}
                  @if (profile.tier !== null) { · categoria {{ tierLabels[profile.tier] }} }
                  @if (profile.requisitioned) { · requisitado }
                </small>
              } @else { <small>{{ item.quantity }} unidades · espaços a definir</small> }
            } @else { <small>{{ categoryLabel(item.category) }} · {{ item.quantity }} × {{ item.weight }} de peso</small> }
            <p *ngIf="item.notes">{{ item.notes }}</p>
          </div>
          <div *ngIf="character.canEdit" class="inventory-actions">
            <div class="inventory-quantity" role="group" [attr.aria-label]="'Quantidade de ' + item.name">
              <button type="button" [attr.aria-label]="'Diminuir quantidade de ' + item.name" [disabled]="busy() || !!editingId() || item.quantity <= 1" (click)="adjustQuantity(item, -1)">−</button>
              <span aria-hidden="true">{{ item.quantity }}</span>
              <button type="button" [attr.aria-label]="'Aumentar quantidade de ' + item.name" [disabled]="busy() || !!editingId() || item.quantity >= 9999" (click)="adjustQuantity(item, 1)">+</button>
            </div>
            <button type="button" class="text-link" (click)="edit(item)" [disabled]="busy()">Editar</button>
            @if (paranormal && item.paranormal; as profile) {
              <button type="button" class="text-link" [disabled]="busy() || !!editingId()" (click)="move(item, profile)"
                [attr.aria-label]="(profile.carried ? 'Armazenar ' : 'Carregar ') + item.name">{{ profile.carried ? 'Armazenar' : 'Carregar' }}</button>
            }
            <button type="button" class="text-link danger" (click)="remove(item)" [disabled]="busy()">{{ removingId() === item.id ? 'Confirmar exclusão' : 'Excluir' }}</button>
          </div>
        </article>
        <p *ngIf="items().length === 0" class="muted">Nenhum item registrado.</p>
      </div>
      <div *ngIf="!loading() && paranormal && compact" class="inventory-list inventory-table-wrap">
        <p *ngIf="!items().length" class="muted">Nenhum item registrado.</p>
        <table *ngIf="items().length" class="inventory-table" aria-label="Inventário do agente">
          <thead><tr><th scope="col">Item</th><th scope="col">Qtd.</th><th scope="col">Cat.</th>
            <th scope="col">Espaços</th><th scope="col">Estado</th><th scope="col" *ngIf="character.canEdit">Ações</th></tr></thead>
          <tbody><tr *ngFor="let item of filtered()">
            <th scope="row">
              <details>
                <summary>{{ item.name }}</summary>
                <p *ngIf="item.notes">{{ item.notes }}</p>
                <p *ngIf="referenceOf(item) as reference">{{ sourceLabel(reference.material) }} {{ reference.page ? '· p. ' + reference.page : '· 27/12/2026' }}</p>
                <small *ngIf="item.paranormal?.equipped">Equipado</small>
                <small *ngIf="item.paranormal?.curses?.length">Maldições · {{curseNames(item)}}</small>
                <small *ngIf="item.paranormal?.modifications?.length">Modificações: {{ modificationNames(item).join(', ') }}</small>
              </details>
            </th>
            <td>
              <div *ngIf="character.canEdit; else quantity" class="inventory-quantity">
                <button type="button" [attr.aria-label]="'Diminuir quantidade de ' + item.name" [disabled]="busy() || !!editingId() || item.quantity <= 1" (click)="adjustQuantity(item, -1)">−</button>
                <input type="number" inputmode="numeric" min="1" max="9999" [value]="item.quantity"
                  [disabled]="busy() || !!editingId()" [attr.aria-label]="'Quantidade de ' + item.name" (change)="setQuantity(item, $event)">
                <button type="button" [attr.aria-label]="'Aumentar quantidade de ' + item.name" [disabled]="busy() || !!editingId() || item.quantity >= 9999" (click)="adjustQuantity(item, 1)">+</button>
              </div>
              <ng-template #quantity>{{ item.quantity }}</ng-template>
            </td>
            <td>{{ item.paranormal?.tier != null ? tierLabels[item.paranormal!.tier!] : '—' }}</td>
            <td>{{ item.paranormal ? (item.paranormal.spaces * item.quantity | number:'1.0-2') : '—' }}</td>
            <td>{{ item.paranormal ? item.paranormal.carried ? 'Carregado' : 'Armazenado' : 'Sem perfil' }}</td>
            <td *ngIf="character.canEdit" class="table-actions">
              <button type="button" class="text-link" [disabled]="busy()" (click)="edit(item)">Editar</button>
              <button *ngIf="item.paranormal as profile" type="button" class="text-link" [disabled]="busy() || !!editingId()"
                [attr.aria-label]="(profile.carried ? 'Armazenar ' : 'Carregar ') + item.name"
                (click)="move(item, profile)">{{ profile.carried ? 'Armazenar' : 'Carregar' }}</button>
              <button type="button" class="text-link danger" [disabled]="busy()" (click)="remove(item)">{{ removingId() === item.id ? 'Confirmar exclusão' : 'Excluir' }}</button>
            </td>
          </tr></tbody>
        </table>
      </div>
      <form *ngIf="character.canEdit && !loading()" class="inventory-form" (ngSubmit)="save()" #form="ngForm">
        <div class="section-heading"><h3>{{ editingId() ? 'Editar item' : 'Adicionar item' }}</h3><button *ngIf="editingId()" type="button" class="text-link" (click)="cancel()">Cancelar</button></div>
        @if (paranormal && !editingId()) {
          @if (compact) {
            <div class="catalogue-filters">
              <label>Buscar equipamento<input type="search" name="equipmentFilter" [(ngModel)]="equipmentQuery"></label>
              <label>Fonte<select name="equipmentSource" [(ngModel)]="equipmentSource">
                <option value="">Todas</option>
                @for (material of materials; track material.id) {
                  <option [value]="material.id">{{ material.name }}</option>
                }
              </select></label>
            </div>
          }
          <label>Referência de equipamento
            <select name="reference" [ngModel]="profileDraft.reference || ''" (ngModelChange)="selectReference($event)">
              <option value="">Cadastro manual</option>
              @for (material of materials; track material.id) {
                <optgroup [label]="material.name">
                  @for (entry of references(material.id); track entry.id) {
                    <option [value]="entry.id">{{ entry.label }} (p. {{ entry.page }})</option>
                  }
                </optgroup>
              }
            </select>
          </label>
          <small *ngIf="chosenReference() as entry">{{ sourceLabel(entry.material) }} {{ entry.page ? '· p. ' + entry.page : '· 27/12/2026' }} · categoria {{ tierLabels[entry.tier] }} · {{ entry.spaces }} espaços</small>
        }
        <div class="inventory-fields">
          <label class="inventory-name">Nome<input name="name" [(ngModel)]="draft.name" required maxlength="120" placeholder="Nome do item"></label>
          <label>{{ paranormal ? 'Tipo de item' : 'Categoria' }}<select name="category" [(ngModel)]="draft.category"><option value="item">Item</option><option value="equipment">Equipamento</option><option value="weapon">Arma</option><option value="consumable">Consumível</option><option value="other">Outro</option></select></label>
          <label>Quantidade<input name="quantity" [(ngModel)]="draft.quantity" type="number" required min="1" max="9999"></label>
          @if (paranormal) {
            <label>Espaços por unidade<input name="spaces" [(ngModel)]="profileDraft.spaces" type="number" required min="0" max="9999.99" step="0.01" [readonly]="!!profileDraft.modifications?.length || !!profileDraft.curses?.length"></label>
            <label>Categoria efetiva
              <select name="tier" [(ngModel)]="profileDraft.tier" [required]="profileDraft.requisitioned" [disabled]="!!profileDraft.modifications?.length || !!profileDraft.curses?.length">
                <option [ngValue]="null">Sem categoria</option>
                @for (label of tierLabels; track label; let index = $index) { <option [ngValue]="index">{{ label }}</option> }
              </select>
            </label>
          } @else {
            <label>Peso por unidade<input name="weight" [(ngModel)]="draft.weight" type="number" required min="0" max="9999.99" step="0.01"></label>
          }
        </div>
        @if (paranormal) {
          @if (modificationEntry(); as entry) {
            <fieldset class="inventory-upgrades">
              <legend>Modificações do item</legend>
              @for (item of entry.modificationOptions; track item.id) {
                <label class="inventory-check"><input type="checkbox"
                  [checked]="profileDraft.modifications?.includes(item.id) ?? false"
                  [disabled]="!profileDraft.modifications?.includes(item.id) && entry.tier + (profileDraft.modifications?.length ?? 0) >= 4"
                  (change)="toggleModification(item.id, $event)"> {{ item.label }}</label>
              }
            </fieldset>
          }
          @if (chosenReference(); as entry) {
            @if (entry.curseOptions?.length) {
              <fieldset class="inventory-upgrades">
                <legend>Maldições de Estudos</legend>
                @for (curse of entry.curseOptions; track curse.id) {
                  <label class="inventory-check"><input type="checkbox" [checked]="profileDraft.curses?.includes(curse.id)"
                    (change)="toggleCurse(curse.id,$event)">{{curse.name}} · {{curse.element}} · {{curse.required}}</label>
                }
              </fieldset>
            }
            @if (entry.weapon || ['escudo','protecao-leve','protecao-pesada'].includes(entry.id)) {
              <label class="inventory-check"><input type="checkbox" name="equipped" [(ngModel)]="profileDraft.equipped"
                [disabled]="!profileDraft.carried"> Equipado</label>
              @if (!entry.weapon) { <small>A Defesa inclui a melhor proteção e um escudo. Confira o bônus manual para evitar duplicação.</small> }
            }
          }
          <label class="inventory-check"><input type="checkbox" name="carried" [(ngModel)]="profileDraft.carried" (ngModelChange)="!$event && (profileDraft.equipped=false)"> Carregado</label>
          <label class="inventory-check"><input type="checkbox" name="requisitioned" [(ngModel)]="profileDraft.requisitioned"> Requisitado pela Ordem</label>
        }
        <label>Notas<textarea name="notes" [(ngModel)]="draft.notes" maxlength="1000" rows="2" placeholder="Propriedades, origem ou uso"></textarea></label>
        <button class="button button-small" [disabled]="form.invalid || busy()">{{ busy() ? 'Salvando...' : editingId() ? 'Salvar item' : 'Adicionar ao inventário' }}</button>
      </form>
    </section>`,
  styles: [`
    .inventory-panel { margin-top: 26px; }
    .inventory-summary { color: var(--muted); font-size: 13px; }
    .compact-inventory { margin: 0; padding: 0; border: 0; background: transparent; container-type: inline-size; }
    .compact-inventory .inventory-fields > * { min-width: 0; }
    @container (max-width: 560px) {
      .compact-inventory .inventory-fields { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .compact-inventory .inventory-name { grid-column: 1 / -1; }
    }
    .inventory-list { border-top: 1px solid var(--border); margin: 18px 0; }
    .inventory-row { display: flex; align-items: start; justify-content: space-between; gap: 18px; border-bottom: 1px solid var(--border); padding: 14px 0; }
    .inventory-row > div:first-child { min-width: 0; flex: 1; }
    .inventory-row strong { display: block; font: 20px var(--font-editorial); }
    .inventory-row small { display: block; color: var(--muted); margin-top: 3px; }
    .inventory-row p { margin: 8px 0 0; white-space: pre-wrap; }
    .inventory-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; }
    .inventory-quantity { display: inline-flex; align-items: center; gap: 8px; }
    .inventory-quantity button { min-width: 32px; min-height: 32px; border: 1px solid var(--border); background: transparent; color: var(--text); cursor: pointer; }
    .inventory-quantity button:disabled { opacity: .45; cursor: default; }
    .inventory-quantity span { min-width: 1.5em; text-align: center; font-variant-numeric: tabular-nums; }
    .inventory-form { border-top: 1px solid var(--border); padding-top: 18px; }
    .inventory-fields { display: grid; grid-template-columns: minmax(180px, 2fr) repeat(3, minmax(95px, 1fr)); gap: 12px; }
    .inventory-form label { margin-bottom: 12px; }
    .inventory-form .inventory-check { display: flex; gap: 8px; align-items: center; }
    .inventory-check input { width: auto; }
    .inventory-upgrades { display: flex; flex-wrap: wrap; gap: 4px 12px; margin-bottom: 12px; }
    .inventory-table-wrap { overflow-x: auto; }
    .inventory-table { width: 100%; border-collapse: collapse; font-size: .81rem; }
    .inventory-table :is(th, td) { padding: .32rem .4rem; border-bottom: 1px solid var(--border); text-align: start; vertical-align: top; }
    .inventory-table th[scope=row] { font-weight: 500; overflow-wrap: anywhere; }
    .inventory-table td :is(input, button) { margin: 0; }
    .inventory-table input { width: 3.2rem; min-height: 2rem; padding: .15rem; text-align: center; }
    .inventory-table summary { cursor: pointer; }
    .table-actions button { margin-inline-end: .45rem !important; }
    .catalogue-filters { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .5rem; }
    .inventory-quotas ul { margin-block: 8px; }
    @media (max-width: 720px) { .inventory-fields { grid-template-columns: repeat(2, minmax(0, 1fr)); } .inventory-name { grid-column: 1 / -1; } }
    @media (max-width: 430px) { .inventory-row { display: block; } .inventory-actions { margin-top: 10px; } }
    @media print { .inventory-panel { color: #171717; border: 0; padding: 14px 0; background: white; } .inventory-summary, .inventory-row small { color: #444; } .inventory-actions, .inventory-form { display: none; } }
  `]
})
export class CharacterInventoryComponent implements OnInit {
  @Input({ required: true }) character!: Character;
  @Input() paranormal: ParanormalInventoryView | null = null;
  @Input() compact = false;
  @Output() inventoryChanged = new EventEmitter<void>();
  private api = inject(ApiService);
  term = ''; state = ''; order = '';
  inventoryGroups() { return [...new Set(this.items().map(i=>i.category))]; }
  filtered(){
    const term=fold(this.term);
    const selected=this.items().filter(i=>{
      if(term && !fold(i.name+' '+(i.notes||'')).includes(term)) return false;
      switch(this.state){
        case 'equipped': return i.paranormal?.equipped;
        case 'carried': return i.paranormal?.carried;
        case 'stored': return i.paranormal?.carried===false;
        case 'requisitioned': return i.paranormal?.requisitioned;
        default: return !this.state || 'category:'+i.category===this.state;
      }
    });
    if(this.order==='quantity')return selected.sort((a,b)=>b.quantity-a.quantity);
    if(this.order==='name')return selected.sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
    return selected;
  }
  items = signal<InventoryItem[]>([]); loading = signal(true); busy = signal(false); error = signal('');
  editingId = signal<string | null>(null); removingId = signal<string | null>(null); draft = blank();
  profileDraft = blankProfile();
  readonly tierLabels = ['0', 'I', 'II', 'III', 'IV'];
  equipmentQuery = '';
  equipmentSource = '';
  readonly materials = [{ id: 'ordem-1.3', name: 'Livro de Regras' }, { id: 'sobrevivendo-1.3', name: 'Sobrevivendo ao Horror' },
    { id: 'estudos-outro-lado', name: 'Estudos do Outro Lado' }];
  sourceLabel(id: string) { return this.materials.find(material => material.id === id)?.name ?? id; }
  references(material: string) {
    const normalized = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    const query = normalized(this.equipmentQuery.trim());
    return this.paranormal?.catalogue.filter(entry => entry.material === material &&
      (!this.equipmentSource || entry.material === this.equipmentSource) &&
      (!query || normalized(entry.label).includes(query) || entry.id === this.profileDraft.reference)) ?? [];
  }
  chosenReference() { return this.paranormal?.catalogue.find(entry => entry.id === this.profileDraft.reference); }
  referenceOf(item: InventoryItem) { return this.paranormal?.catalogue.find(entry => entry.id === item.paranormal?.reference); }
  modificationNames(item: InventoryItem) {
    const options = this.referenceOf(item)?.modificationOptions;
    return (item.paranormal?.modifications ?? []).map(id => options?.find(option => option.id === id)?.label ?? id);
  }
  ngOnInit() { this.load(); }
  load() { this.api.inventory(this.character.id).pipe(finalize(() => this.loading.set(false))).subscribe({ next: items => this.items.set(items), error: e => this.error.set(apiError(e)) }); }
  totalWeight() { return this.items().reduce((sum, item) => sum + item.quantity * item.weight, 0); }
  categoryLabel(category: InventoryItem['category']) { return ({ item: 'Item', equipment: 'Equipamento', weapon: 'Arma', consumable: 'Consumível', other: 'Outro' })[category]; }
  edit(item: InventoryItem) {
    this.editingId.set(item.id); this.removingId.set(null); this.draft = this.input(item);
    this.profileDraft = item.paranormal ? { ...item.paranormal } : blankProfile();
  }
  cancel() { this.editingId.set(null); this.draft = blank(); this.profileDraft = blankProfile(); }
  readonly referenceMessage = signal('');
  private referenceInput(entry: ParanormalEquipmentEntry): InventoryInput {
    return { ...blank(), name: entry.label, category: entry.weapon ? 'weapon' : entry.ammoUse ? 'consumable' : 'equipment',
      paranormal: { spaces: entry.spaces, tier: entry.tier, carried: entry.carried, requisitioned: false, reference: entry.id } };
  }
  addReference(id: string) {
    const entry = this.paranormal?.catalogue.find(item => item.id === id);
    if (!entry || !this.character.canEdit || this.loading() || this.busy()) return;
    const characterId = this.character.id;
    this.busy.set(true);
    this.referenceMessage.set('');
    this.api.createInventoryItem(characterId, this.referenceInput(entry)).pipe(finalize(() => this.busy.set(false))).subscribe({
      next: item => {
        if (characterId !== this.character.id) return;
        this.items.update(items => [...items, item].sort((a,b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name)));
        this.referenceMessage.set(item.name + ' no inventário.');
        this.inventoryChanged.emit();
      },
      error: e => this.referenceMessage.set(apiError(e))
    });
  }
  selectReference(id: string) {
    const entry = this.paranormal?.catalogue.find(item => item.id === id);
    if (!entry) { this.profileDraft.reference = null; this.profileDraft.modifications = null; this.profileDraft.curses = []; this.profileDraft.equipped = false; return; }
    const input = this.referenceInput(entry);
    this.draft = { ...this.draft, name: input.name, category: input.category };
    this.profileDraft = input.paranormal!;
  }
  modificationEntry() {
    const catalogue = this.paranormal?.catalogue;
    return catalogue?.some(item => item.material === 'ordem-1.3')
      ? catalogue.find(item => item.id === this.profileDraft.reference && item.modificationOptions?.length) : undefined;
  }
  curseCost(ids: string[] | null | undefined) { return ids?.length ? ids.length+1 : 0; }
  toggleCurse(id:string,event:Event) {
    const entry = this.chosenReference();
    if (!entry) return;
    const previous = this.profileDraft.curses ?? [];
    const curses = (event.target as HTMLInputElement).checked ? [...previous,id] : previous.filter(c => c !== id);
    this.profileDraft = {...this.profileDraft,curses,tier:entry.tier + (this.profileDraft.modifications?.length ?? 0) + this.curseCost(curses)};
  }
  curseNames(item: InventoryItem) {
    const options = this.referenceOf(item)?.curseOptions;
    return (item.paranormal?.curses ?? []).map(id=>options?.find(c=>c.id===id)?.name ?? id).join(', ');
  }
  toggleModification(id: string, event: Event) {
    const entry = this.modificationEntry();
    if (!entry) return;
    const current = this.profileDraft.modifications ?? [];
    const mods = (event.target as HTMLInputElement).checked ? [...current, id] : current.filter(item => item !== id);
    const reduction = entry.modificationOptions?.filter(item => mods.includes(item.id))
      .reduce((total, item) => total + item.spacesReduction, 0) ?? 0;
    this.profileDraft = { ...this.profileDraft, modifications: mods, tier: entry.tier + mods.length + this.curseCost(this.profileDraft.curses), spaces: entry.spaces - reduction };
  }
  private input(item: InventoryItem): InventoryInput {
    return { name: item.name, category: item.category, quantity: item.quantity, weight: item.weight,
      notes: item.notes, version: item.version, paranormal: item.paranormal };
  }
  adjustQuantity(item: InventoryItem, delta: -1 | 1) {
    const quantity = item.quantity + delta;
    if (quantity < 1 || quantity > 9999) return;
    this.updateItem(item, { ...this.input(item), quantity });
  }
  setQuantity(item: InventoryItem, event: Event) {
    const input = event.target as HTMLInputElement;
    const quantity = input.valueAsNumber;
    input.value = String(item.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 9999 || quantity === item.quantity) return;
    this.updateItem(item, { ...this.input(item), quantity });
  }
  move(item: InventoryItem, profile: ParanormalItemProfile) {
    this.updateItem(item, { ...this.input(item), paranormal: { ...profile, carried: !profile.carried, equipped: false } });
  }
  private updateItem(item: InventoryItem, input: InventoryInput) {
    if (this.busy() || this.editingId()) return;
    this.error.set(''); this.busy.set(true); this.removingId.set(null);
    this.api.updateInventoryItem(this.character.id, item.id, input).pipe(finalize(() => this.busy.set(false))).subscribe({
      next: updated => {
        this.items.update(items => items.map(current => current.id === updated.id ? updated : current));
        this.inventoryChanged.emit();
      },
      error: e => this.error.set(apiError(e))
    });
  }
  save() {
    if (this.busy()) return;
    this.error.set(''); this.busy.set(true);
    const id = this.editingId();
    const input = this.paranormal ? { ...this.draft, paranormal: this.profileDraft } : this.draft;
    const request = id ? this.api.updateInventoryItem(this.character.id, id, input) : this.api.createInventoryItem(this.character.id, input);
    request.pipe(finalize(() => this.busy.set(false))).subscribe({ next: item => {
      this.items.update(items => [...items.filter(x => x.id !== item.id), item].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name)));
      this.cancel();
      this.inventoryChanged.emit();
    }, error: e => this.error.set(apiError(e)) });
  }
  remove(item: InventoryItem) {
    if (this.removingId() !== item.id) { this.removingId.set(item.id); return; }
    this.error.set(''); this.busy.set(true);
    this.api.deleteInventoryItem(this.character.id, item.id, item.version).pipe(finalize(() => this.busy.set(false))).subscribe({
      next: () => { this.items.update(items => items.filter(x => x.id !== item.id)); this.removingId.set(null); this.inventoryChanged.emit(); },
      error: e => { this.error.set(apiError(e)); this.removingId.set(null); }
    });
  }
}
