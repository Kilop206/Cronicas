import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { ApiService, Character, CharacterInput, RpgSystem, SheetCellValue, apiError } from '../../../api';
import { SheetCollectionFieldComponent, numericColumnOptions } from './sheet-collection-field.component';
import { SheetPins } from './sheet-pins';
import type { ParanormalEquipmentEntry } from '../../../core/models/paranormal-campaign-rules';
type SheetRow = Record<string, SheetCellValue>;

@Component({ selector: 'app-sheet-weapon-list', standalone: true, imports: [CommonModule, FormsModule, SheetCollectionFieldComponent], template: `
  <section *ngIf="field()" class="weapon-list" aria-label="Ataques do personagem">
    <div *ngIf="mode !== 'print' && (rows().length || equipped.length)" class="weapon-config"><label *ngIf="!paranormal() && system.templateId !== 'call_of_cthulhu_7e'">Defesa do alvo<input type="number" aria-label="Defesa do alvo dos ataques" [(ngModel)]="target" [ngModelOptions]="{standalone:true}" min="0" max="9999"></label>
      <label class="hostile-confirm" *ngIf="system.templateId==='dnd_5e' && system.templateVersion===5"><input type="checkbox" aria-label="Alvo dos ataques é criatura hostil" [(ngModel)]="hostile" [ngModelOptions]="{standalone:true}"> Alvo é criatura hostil</label>
      <ng-container *ngIf="barbarianAttacks()">
        <label class="hostile-confirm"><input type="checkbox" aria-label="Ataque fora do meu turno" [(ngModel)]="outsideTurn" (ngModelChange)="reckless=false" [ngModelOptions]="{standalone:true}"> Fora do meu turno (reação)</label>
        <label class="hostile-confirm"><input type="checkbox" aria-label="Usar Ataque Descuidado no primeiro ataque" [(ngModel)]="reckless" [ngModelOptions]="{standalone:true}" [disabled]="outsideTurn || ruleState('ataques_turno')>0"> Ataque Descuidado no primeiro ataque</label>
        <label *ngIf="ruleState('nivel_barbaro')>=9">Dado da arma para Crítico Brutal<select aria-label="Dado da arma para Crítico Brutal" [(ngModel)]="brutalDie" [ngModelOptions]="{standalone:true}"><option [ngValue]="0">Automático</option><option *ngFor="let die of weaponDice" [ngValue]="die">d{{ die }}</option></select></label>
      </ng-container>
      <label *ngIf="system.templateId === 'call_of_cthulhu_7e'">Dificuldade<select [(ngModel)]="difficulty" [ngModelOptions]="{standalone:true}"><option [ngValue]="1">Regular</option><option [ngValue]="2">Difícil</option><option [ngValue]="5">Extrema</option></select></label>
      <label *ngIf="paranormal()">Modificador circunstancial<input type="number" [(ngModel)]="circumstance" [ngModelOptions]="{standalone:true}" min="-999" max="999"></label>
      <label *ngIf="paranormal() && narrativeAvailable" class="hostile-confirm">
        <input type="checkbox" [(ngModel)]="narrative" [ngModelOptions]="{standalone:true}"> Combate Narrativo nesta cena
      </label>
      <label *ngIf="paranormal() && damageStepsAvailable">Passos de dano (saldo)
        <input type="number" [(ngModel)]="damageSteps" [ngModelOptions]="{standalone:true}" min="-80" max="80">
      </label>
      <label *ngIf="!paranormalVisibility">Visibilidade<select [(ngModel)]="visibility" [ngModelOptions]="{standalone:true}"><option value="campaign">Mesa</option><option value="private">Privada</option><option *ngIf="isMaster && character.campaignId" value="gm">Mestres</option></select></label>
    </div>
    <p *ngIf="barbarianAttacks() && ruleState('descuidado_exposto')" role="status">Ataque Descuidado: ataques contra você têm vantagem até o início do seu próximo turno. {{ ruleState('descuidado_turno') && !outsideTurn ? 'Seus ataques com arma corpo a corpo e FOR recebem vantagem neste turno.' : '' }}</p>
    <p *ngIf="barbarianAttacks() && ruleState('nivel_barbaro')>=9">Crítico Brutal acrescenta dados da arma em críticos corpo a corpo. Informe somente o dano da arma em Dano base; efeitos adicionais pertencem a Dano extra.</p>
    @for (item of equipped; track item.value) {
      <div class="weapon-row">
        <div><strong>{{item.label}}</strong><small>Equipada · inventário</small></div>
        @if (mode !== 'print' && character.canEdit) {
          <div class="weapon-rolls">
            <button type="button" [disabled]="!ready || busy()" (click)="attack(item.value)">Rolar ataque</button>
            <button type="button" [disabled]="!ready || busy()" (click)="attack(item.value,'attack-damage')">{{narrativeActive() ? 'Dano narrativo' : 'Rolar dano'}}</button>
            <button type="button" [disabled]="!ready || busy()" (click)="attack(item.value,'attack-critical')">{{narrativeActive() ? 'Crítico narrativo' : 'Rolar dano crítico'}}</button>
          </div>
        }
      </div>
    }
    <div *ngFor="let row of rows(); let index=index" class="weapon-row"><div><strong>{{ text(row,'nome') || 'Ataque sem nome' }}</strong><small>{{ baseLabel(row) }}<span *ngIf="ammo(row) >= 0"> · munição {{ ammo(row) }}</span></small></div><div class="damage"><b>{{ text(row,'dano') || '1' }}</b><small *ngIf="text(row,'dano_extra')">+ {{ text(row,'dano_extra') }} extra</small></div>
      <button *ngIf="!paranormal() && mode !== 'print' && character.canEdit" type="button" [disabled]="!ready || busy() || ammo(row) === 0 || !text(row,'nome')" [attr.aria-label]="'Atacar com ' + text(row,'nome')" (click)="attack(index)">{{ busy() ? '…' : 'Rolar' }}</button>
      <div *ngIf="paranormal() && mode !== 'print' && character.canEdit" class="weapon-rolls">
        <button *ngIf="pins && text(row,'nome')" type="button" [attr.aria-pressed]="pins.has(pinKey(index))"
          [attr.aria-label]="'Fixar ataque ' + text(row,'nome')" (click)="pins.toggle(pinKey(index))">{{ pins.has(pinKey(index)) ? '★' : '☆' }}</button>
        <button type="button" [disabled]="!ready || busy() || !text(row,'nome')" (click)="attack(index)">Rolar ataque</button>
        <button type="button" [disabled]="!ready || busy() || !text(row,'nome')" (click)="attack(index,'attack-damage')">{{ narrativeActive() ? 'Calcular dano narrativo' : 'Rolar dano' }}</button>
        <button type="button" [disabled]="!ready || busy() || !text(row,'nome')" (click)="attack(index,'attack-critical')">{{ narrativeActive() ? 'Calcular crítico narrativo' : 'Rolar dano crítico' }}</button>
        @if (countAmmo && text(row,'base') === 'per_pontaria' && (field()?.editRole !== 'gm' || isMaster)) {
          <details class="weapon-manager">
            <summary>Contagem de munição · {{ammo(row) < 0 ? 'sem saldo definido' : ammo(row)}}</summary>
            <div class="weapon-config">
              <label>Saldo de {{text(row,'nome')}}<input #balance type="number" min="0" max="9999" step="1" [value]="ammo(row) < 0 ? '' : ammo(row)"></label>
              <button type="button" [disabled]="!ready || busy()" (click)="setAmmo(index,balance.valueAsNumber)">Registrar saldo</button>
              @if (ammo(row) >= 0) {
                <button type="button" [disabled]="!ready || busy() || ammo(row)<1" (click)="setAmmo(index,ammo(row)-1)">Gastar 1</button>
                <button type="button" [disabled]="!ready || busy() || ammo(row)<10" (click)="setAmmo(index,ammo(row)-10)">Gastar 10</button>
                <button type="button" [disabled]="!ready || busy() || ammo(row)>=9999" (click)="setAmmo(index,ammo(row)+1)">Repor 1</button>
              }
            </div>
            <small>Rolagens preservam o saldo. Para desfazer um gasto ou recarregar, registre o novo total. Rajada, quando disponível, gasta 10 balas e acrescenta dois dados de dano. Livro de Regras, p. 174.</small>
          </details>
        }
      </div>
    </div>
    <p *ngIf="!rows().length && !equipped.length">Nenhum ataque registrado neste modelo.</p>
    @if (mode !== 'print' && weapons().length) {
      <details class="weapon-manager">
        <summary>Catálogo de armas</summary>
        <div class="weapon-config">
          <label>Buscar arma <input type="search" [ngModel]="search()" (ngModelChange)="search.set($event)" [ngModelOptions]="{standalone:true}"></label>
          <label>Arma do catálogo <select [ngModel]="selectedWeapon()" (ngModelChange)="selectWeapon($event)" [ngModelOptions]="{standalone:true}">
            <option value="">Selecione</option>
            @for (entry of filteredWeapons(); track entry.id) { <option [value]="entry.id">{{ entry.label }}</option> }
          </select></label>
        </div>
        @if (weaponEntry(); as entry) {
          @if (entry.weapon; as weapon) {
            <p>{{ entry.label }} · {{ entry.material === 'ordem-1.3' ? 'Livro de Regras' : 'Sobrevivendo ao Horror' }}, p. {{ entry.page }}
              · categoria {{ tiers[entry.tier] }} · {{ entry.spaces }} espaço(s)</p>
            <p>Base {{ weapon.damage }}<span *ngIf="weapon.style === 'melee' || weapon.style === 'thrown' || weapon.addsStrength"> + FOR</span> · {{ damageType(weapon.damageType) }} · crítico {{ weapon.margin }}/×{{ weapon.multiplier }}
              · {{ proficiency[weapon.proficiency] }} · {{ grips[weapon.grip] }}<span *ngIf="weapon.range"> · alcance {{ weapon.range }}</span></p>
            <p *ngIf="weapon.ammunition">Munição de referência: {{ ammunitionLabel(weapon.ammunition) }}</p>
            <p *ngIf="entry.magazine">Capacidade antes de recarregar · {{entry.magazine}}</p>
            @if (canAddWeapon()) {
              @if (bookAvailable() && entry.modificationOptions?.length) {
                <fieldset class="weapon-upgrades"><legend>Modificações na arma</legend>
                  @for (item of entry.modificationOptions; track item.id) {
                    <label><input type="checkbox" [checked]="weaponMods().includes(item.id)"
                      [disabled]="!weaponMods().includes(item.id) && entry.tier + weaponMods().length >= 4"
                      (change)="toggleModification(weaponMods, item.id, $event)"> {{ item.label }}</label>
                  }
                  <small>Categoria {{ tiers[entry.tier + weaponMods().length] }}</small>
                </fieldset>
              }
              @if (bookAvailable() && weapon.ammunition && ammunition(weapon.ammunition); as ammo) {
                @if (ammo.modificationOptions?.length) {
                  <fieldset class="weapon-upgrades"><legend>Modificações na munição</legend>
                    @for (item of ammo.modificationOptions; track item.id) {
                      <label><input type="checkbox" [checked]="ammoMods().includes(item.id)"
                        [disabled]="!ammoMods().includes(item.id) && ammo.tier + ammoMods().length >= 4"
                        (change)="toggleModification(ammoMods, item.id, $event)"> {{ item.label }}</label>
                    }
                    <small>Categoria {{ tiers[ammo.tier + ammoMods().length] }}</small>
                  </fieldset>
                }
              }
              <div class="weapon-config">
                @if (weapon.twoHandedDamage || weapon.style === 'melee' && weapon.range) {
                  <label>Modo da arma <select [(ngModel)]="weaponMode" [ngModelOptions]="{standalone:true}">
                    <option value="standard">Padrão</option>
                    <option *ngIf="weapon.twoHandedDamage" value="two-handed">Duas mãos · {{ weapon.twoHandedDamage }}</option>
                    <option *ngIf="weapon.style === 'melee' && weapon.range" value="thrown">Arremesso</option>
                  </select></label>
                }
                <button type="button" [disabled]="!ready || busy() || rows().length >= 30" (click)="addWeapon(entry.id)">Adicionar ataque à ficha</button>
              </div>
            }
          }
        }
      </details>
    }
    <p *ngIf="message()" role="status">{{ message() }}</p><p *ngIf="error()" role="alert" class="form-error">{{ error() }}</p>
    <details *ngIf="rolls().length"><summary>Dados e composição</summary><p *ngFor="let roll of rolls()"><code>{{ roll.expression }} [{{ roll.rolls.join(', ') }}] = {{ roll.total }}</code></p></details>
    <details *ngIf="mode === 'edit' && character.canEdit && (field()?.editRole !== 'gm' || isMaster) && field() as attackField" class="weapon-manager"><summary>Editar ataques e munição</summary><p>Base: chave de um modificador ou perícia da ficha. Munição −1 indica ataque sem limite. Dano base e extra são calculados separadamente conforme o sistema.</p><app-sheet-collection-field [field]="attackField" [columnOptions]="baseOptions()" [draft]="draft" [campaignId]="character.campaignId" mode="edit" (changed)="changed.emit()" /></details>
  </section>
`, styles: [`
  :host{display:block;min-width:0}.weapon-list{min-width:0;color:inherit;font:11px Arial,sans-serif}.weapon-config{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:7px}.weapon-config label{display:grid;gap:3px;font-size:9px;color:inherit}.weapon-config input,.weapon-config select{width:110px;min-height:27px;padding:3px 5px;border:1px solid currentColor;border-radius:2px;background:var(--surface-raised,#fff);color:var(--text,inherit)}.weapon-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(55px,.65fr) 46px;align-items:center;gap:7px;padding:8px 5px;border-block-end:1px solid currentColor}.weapon-row>div{min-width:0}.weapon-row strong,.weapon-row b{display:block;overflow-wrap:anywhere}.weapon-row small{display:block;font-size:9px;opacity:.8;margin-top:3px;overflow-wrap:anywhere}.weapon-row button{padding:5px 3px;min-height:28px;border:1px solid currentColor;border-radius:3px;background:transparent;color:inherit;font:700 10px Arial,sans-serif;cursor:pointer}.weapon-row button:disabled{opacity:.45;cursor:default}.weapon-row button:focus-visible{outline:2px solid currentColor;outline-offset:3px}.weapon-manager,details{margin-top:8px}summary{font-weight:700;cursor:pointer}p{font-size:11px;line-height:1.5;overflow-wrap:anywhere}code{white-space:normal;overflow-wrap:anywhere}@media(max-width:500px){.weapon-config{display:grid;grid-template-columns:1fr 1fr}.weapon-config input,.weapon-config select{width:100%;min-width:0}.weapon-row{grid-template-columns:minmax(0,1fr) minmax(60px,.7fr) 43px}}@media print{.weapon-config,.weapon-row button,.weapon-manager{display:none}}
.weapon-rolls{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px}.weapon-rolls button{padding-inline:8px}.weapon-config input[type=checkbox]{width:15px;min-height:15px;height:15px;margin:0;padding:0}.weapon-config label.hostile-confirm{display:flex;align-items:center;gap:5px}
.weapon-upgrades{display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px;min-width:0;margin:8px 0;padding:6px 8px}.weapon-upgrades label{display:flex;align-items:center;gap:4px}.weapon-upgrades input{width:auto}
`] })
export class SheetWeaponListComponent {
  @Input({ required: true }) character!: Character;
  @Input({ required: true }) draft!: CharacterInput;
  @Input({ required: true }) system!: RpgSystem;
  @Input() equipped: {value:string;label:string}[] = [];
  @Input() ready = false;
  @Input() isMaster = false;
  @Input() narrativeAvailable = false;
  @Input() countAmmo = false;
  @Input() damageStepsAvailable = false;
  @Input() paranormalVisibility?: 'campaign' | 'private';
  readonly catalogue = input<ParanormalEquipmentEntry[]>([]);
  @Input() mode: 'read' | 'edit' | 'print' = 'read';
  @Output() working = new EventEmitter<boolean>();
  @Output() applied = new EventEmitter<Character>();
  @Output() changed = new EventEmitter<void>();
  private api = inject(ApiService);
  busy = signal(false); message = signal(''); error = signal('');
  rolls = signal<{ expression: string; rolls: number[]; total: number }[]>([]);
  readonly weapons = computed(() => this.catalogue().filter(item => !!item.weapon).sort((a, b) => a.label.localeCompare(b.label, 'pt-BR')));
  readonly search = signal('');
  readonly selectedWeapon = signal('');
  readonly weaponMods = signal<string[]>([]);
  readonly ammoMods = signal<string[]>([]);
  readonly bookAvailable = computed(() => this.catalogue().some(item => item.material === 'ordem-1.3'));
  readonly weaponEntry = computed(() => this.weapons().find(item => item.id === this.selectedWeapon()));
  readonly filteredWeapons = computed(() => {
    const term = this.normalize(this.search().trim());
    return this.weapons().filter(item => this.normalize(item.label).includes(term));
  });
  readonly tiers = ['0', 'I', 'II', 'III', 'IV'];
  readonly proficiency = { simple: 'Simples', tactical: 'Tática', heavy: 'Pesada' };
  readonly grips = { light: 'Leve', one: 'Uma mão', two: 'Duas mãos' };
  weaponMode = 'standard';
  target = 0; circumstance = 0; difficulty = 1; visibility: 'campaign' | 'private' | 'gm' = 'campaign';
  narrative = false;
  damageSteps: number | null = 0;
  readonly pins = inject(SheetPins, { optional: true });
  // Legacy rows have no ID. Match by name, base and occurrence, never by position alone.
  pinKey(index: number) {
    const rows = this.rows();
    const row = rows[index];
    const occurrence = rows.slice(0, index).filter(other => other['nome'] === row['nome'] && other['base'] === row['base']).length;
    return 'weapon:' + JSON.stringify([row['nome'], row['base'], occurrence]);
  }
  pinned() {
    if (!this.draft || !this.pins?.includesGroup('weapon')) return [];
    return this.rows().map((row, index) => ({ row, index })).filter(item => this.pins?.has(this.pinKey(item.index)));
  }
  field() { return this.system.fields.find(field => field.key === 'ataques_regras'); }
  baseOptions() { return {...numericColumnOptions(this.system.fields),...(this.system.templateId==='dnd_5e'?{tipo:[{value:'corpo',label:'Arma corpo a corpo'},{value:'distancia',label:'Arma a distância ou arremessada'}]}:{})}; }
  hostile=false;
  reckless=false; outsideTurn=false; brutalDie=0; weaponDice=[3,4,6,8,10,12,20,100];
  ruleState(key:string){const rows=this.draft.fields['estado_regras'];if(!Array.isArray(rows))return 0;const row=rows.find(row=>row && typeof row==='object' && row['chave']===key);return row && typeof row==='object' && typeof row['valor']==='number'?row['valor']:0;}
  barbarianAttacks(){return this.system.templateId==='dnd_5e' && this.system.templateVersion===5 && this.system.rulesetVersion==='2014' && this.ruleState('nivel_barbaro')>=2;}
  rows(): SheetRow[] { const value = this.draft.fields['ataques_regras']; return Array.isArray(value) && value.every(row => row && typeof row === 'object' && !Array.isArray(row)) ? value as SheetRow[] : []; }
  text(row: SheetRow, key: string) { return typeof row[key] === 'string' ? row[key] as string : ''; }
  baseLabel(row: SheetRow) { return this.system.fields.find(field => field.key === this.text(row, 'base'))?.label || 'Teste de ataque'; }
  ammo(row: SheetRow) { return typeof row['municao'] === 'number' ? row['municao'] : -1; }
  paranormal() { return this.system.templateId === 'ordem_paranormal'; }
  narrativeActive() { return this.paranormal() && this.narrativeAvailable && this.narrative; }
  private normalize(text: string) { return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase(); }
  selectWeapon(id: string) {
    this.selectedWeapon.set(id);
    this.weaponMode = 'standard';
    this.weaponMods.set([]);
    this.ammoMods.set([]);
  }
  toggleModification(selection: typeof this.weaponMods, id: string, event: Event) {
    const checked = (event.target as HTMLInputElement).checked;
    selection.update(items => checked ? [...items, id] : items.filter(item => item !== id));
  }
  damageType(type: string) { return ({ balistico: 'balístico', perfuracao: 'perfuração' } as Record<string, string>)[type] ?? type; }
  ammunition(id: string) { return this.catalogue().find(entry => entry.id === id); }
  ammunitionLabel(id: string) {
    const item = this.ammunition(id);
    return item ? `${item.label} (${item.ammoUse})` : id.replaceAll('-', ' ');
  }
  canAddWeapon() {
    const field = this.field();
    return this.character.canEdit && !!field && (field.editRole !== 'gm' || this.isMaster) &&
      ['nome', 'base', 'dano', 'margem', 'multiplicador'].every(key => field.columns?.some(column => column.key === key));
  }
  addWeapon(id: string) {
    if (!this.ready || this.busy() || !this.canAddWeapon()) return;
    this.busy.set(true); this.working.emit(true); this.error.set(''); this.message.set(''); this.rolls.set([]);
    this.api.applyCharacterRule(this.character.id, this.character.version, {
      action: 'weapon-catalogue-add', amount: 0, option: id, expression: this.weaponMode, visibility: 'private',
      weaponModifications: this.bookAvailable() ? { weapon: this.weaponMods(), ammunition: this.ammoMods() } : undefined
    }).pipe(finalize(() => { this.busy.set(false); this.working.emit(false); })).subscribe({
      next: result => { this.message.set(result.message); this.applied.emit(result.character); },
      error: error => this.error.set(apiError(error))
    });
  }
  setAmmo(index: number, amount: number) {
    if (!this.character.canEdit || !this.countAmmo || !this.ready || this.busy()) return;
    if (!Number.isInteger(amount) || amount < 0 || amount > 9999) {
      this.error.set('Informe um saldo inteiro entre 0 e 9999.');
      return;
    }
    this.busy.set(true); this.working.emit(true); this.error.set(''); this.message.set(''); this.rolls.set([]);
    this.api.applyCharacterRule(this.character.id, this.character.version, {
      action: 'ammo-set', amount, option: String(index), visibility: 'private'
    }).pipe(finalize(() => { this.busy.set(false); this.working.emit(false); })).subscribe({
      next: result => { this.message.set(result.message); this.applied.emit(result.character); },
      error: error => this.error.set(apiError(error))
    });
  }
  attack(index: number | string, action = 'attack') {
    if (!this.character.canEdit || !this.ready || this.busy()) return;
    this.busy.set(true); this.working.emit(true); this.error.set(''); this.message.set(''); this.rolls.set([]);
    this.api.applyCharacterRule(this.character.id, this.character.version, {
      action, amount: this.system.templateId === 'call_of_cthulhu_7e' ? this.difficulty : this.paranormal() ? 0 : this.target,
      circumstance: this.paranormal() ? this.circumstance || 0 : 0, option: String(index), visibility: this.paranormalVisibility ?? this.visibility,
      narrative: action !== 'attack' && this.narrativeActive(),
      damageSteps: this.paranormal() && this.damageStepsAvailable && action !== 'attack' ? this.damageSteps ?? 0 : undefined,
      ...(this.system.templateId === 'dnd_5e' && this.hostile ? { expression: 'hostile' } : {}),
      ...(this.barbarianAttacks() ? { weapon: { reckless: this.reckless, outsideTurn: this.outsideTurn, brutalDie: this.brutalDie } } : {})
    })
      .pipe(finalize(() => { this.busy.set(false); this.working.emit(false); })).subscribe({ next: result => { this.reckless=false;this.message.set(result.message); this.rolls.set(result.rolls); this.applied.emit(result.character); }, error: error => this.error.set(apiError(error)) });
  }
}
