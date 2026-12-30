import { AgentOptions, describeStudy, matchesClass, requirement } from '../../../../core/models/agent-guide';
import { Component, computed, input, output, signal } from '@angular/core';
import type { RitualDefinition } from '../../../../core/models/paranormal-rituals';
import type { ParanormalProgression } from '../../rules/d20-rule-roll-context';

const books: Partial<Record<string, string>> = {
  'ordem-1.3': 'Livro de Regras 1.3', 'sobrevivendo-1.3': 'Sobrevivendo ao Horror 1.3',
  'estudos-outro-lado': 'Estudos do Outro Lado · 27/12/2026'
};
const normalize = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
const distinct = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a,b) => a.localeCompare(b, 'pt-BR'));

export interface CompendiumEntry {
  id: string;
  kind: string;
  action?: string;
  stage?: number;
  name: string;
  source: string;
  page?: number;
  element?: string;
  preview: string;
  requirement?: string;
  masterOnly?: boolean;
}

export function catalogueEntries(model: ParanormalProgression, rituals: RitualDefinition[], options?: AgentOptions, classId = '') {
  const entries: CompendiumEntry[] = [];
  for (const [id, name, page] of [['combatente','Combatente',25],['especialista','Especialista',29],['ocultista','Ocultista',33]] as const) {
    entries.push({id,name,kind:'Classe',source:'ordem-1.3',page,preview:'Consulte recursos, treinamento e habilidades na Progressão.'});
  }
  if (options?.paths.some(p => p.classId === 'sobrevivente') || model.survivorStage)
    entries.push({id:'sobrevivente',name:'Sobrevivente',kind:'Classe',source:'sobrevivendo-1.3',page:30,preview:'NEX 0% · 5 estágios de missão · limite de 1 PE por turno'});
  for (const path of options?.paths ?? []) {
    const unit = path.classId === 'sobrevivente' ? 'estágio' : 'nível';
    entries.push({id:path.id,name:path.name,kind:'Trilha',source:path.material,page:path.page,
      preview:path.skills.filter(Boolean).join(' · '), requirement:path.classId + ' · ' + unit + ' 2',
      action: classId===path.classId && (model.survivorStage || model.level)>=2 && !model.benefits?.path ? 'path-select' : undefined});
    path.skills.forEach((name,i) => {
      if (name) entries.push({id:path.id+'-'+i, name, kind:'Habilidade', source:path.material, page:path.page,
        preview:path.name, requirement:path.classId+' · '+unit+' '+path.milestones[i]});
    });
  }
  for (const power of options?.powers ?? []) {
    if (power.id==='op-transcender') {
      entries.push({id:power.id,name:power.name,kind:'Poder de classe',source:power.material,page:114,
        preview:'Selecione um poder paranormal e o marco de classe. O máximo calculado desconta o ganho de SAN do marco.'});
      continue;
    }
    const learned = model.benefits?.powers.some(p => p.power.id === power.id);
    entries.push({id:power.id,name:power.name,kind:power.paranormal ? 'Poder paranormal' : power.group ? 'Poder de classe' : 'Poder geral',
      source:power.material,page:power.page, element:power.paranormal ? power.group : undefined,
      requirement:[power.group,requirement(power),learned && 'Adquirido'].filter(Boolean).join(' · '),
      preview:'Consulte a seção de poderes do material. Confirme os efeitos na mesa.',
      action: learned || !matchesClass(power,classId) ? undefined : power.paranormal ?
        model.benefits?.freeRemaining ? 'power-free' : model.benefits?.canTranscend ? 'power-class' : undefined : model.benefits?.slots.length ? 'power-class' : undefined});
  }
  for (const ref of options?.studies ?? []) {
    const registered = model.studies?.some(s => s.entry.id === ref.id);
    entries.push({id:ref.id,name:ref.name,kind:ref.kind,source:'estudos-outro-lado',
      masterOnly:ref.masterOnly, element: String(ref.stats['Elemento'] ?? ''),preview:describeStudy(ref),requirement:registered?'Na ficha':undefined,
      stage:ref.health ?? 0, action:registered?undefined:'study-mark'});
  }
  const curses = new Set<string>();
  for (const item of model.inventory?.catalogue ?? []) {
    for (const curse of item.curseOptions ?? []) {
      if (curses.has(curse.id)) continue;
      curses.add(curse.id);
      entries.push({id:curse.id,name:curse.name,kind:'Maldição',source:'estudos-outro-lado',element:curse.element,
        requirement:curse.required,preview:'Em Inventário, edite um item compatível e confirme a maldição.'});
    }
    const weapon = item.weapon;
    entries.push({
      id: item.id, name: item.label, source: item.material, page: item.page,
      kind: weapon ? 'Arma' : item.ammoUse ? 'Munição' : item.element ? 'Item amaldiçoado' :
        item.id.startsWith('protecao-') || item.id === 'escudo' ? 'Proteção' : 'Equipamento', element:item.element ?? undefined,
      preview: [`Categoria ${item.tier}`, `${item.spaces} espaço(s)`, weapon && `${weapon.damage} (${weapon.damageType})`,
        weapon && `Crítico ${weapon.margin}/×${weapon.multiplier}`, weapon?.range, weapon?.ammunition, item.ammoUse,
        item.magazine && 'Capacidade ' + item.magazine,
        item.modificationOptions?.map(m => m.label).join(', ')].filter(Boolean).join(' · '),
      requirement: weapon ? 'Proficiência para uso sem penalidade · ' +
        ({ simple: 'Simples', tactical: 'Tática', heavy: 'Pesada' }[weapon.proficiency] ?? weapon.proficiency) : undefined
    });
  }
  for (const ritual of rituals) {
    entries.push({
      id: ritual.id, kind: 'Ritual', name: ritual.name, source: ritual.material, page: ritual.page, element: ritual.element,
      preview: [ritual.baseEffort && ritual.baseEffort + ' PE', ritual.execution, ritual.range, ritual.target, ritual.area, ritual.effect, ritual.duration,
        ritual.resistance, ritual.formula].filter(Boolean).join(' · '),
      requirement: [`${ritual.circle}º círculo`, ritual.requiredPath, model.rituals?.known.some(r => r.id === ritual.id) && 'Aprendido']
        .filter(Boolean).join(' · ')
    });
  }
  for (const origin of model.training?.origins ?? options?.origins ?? []) {
    const power = origin.details;
    entries.push({
      id: origin.value, kind: 'Origem', name: origin.label, source: origin.material, masterOnly: origin.masterOnly,
      page:origin.baseAbility?.page, preview: [origin.baseAbility?.name, power?.power, power?.context, power?.effort && power.effort + ' PE', power?.limit && '1 por ' + power.limit]
        .filter(Boolean).join(' · '),
      requirement: origin.slots.map(group => group.map(s => s.label).join(' ou ')).join(' + ')
    });
  }
  return entries.map(entry => ({ ...entry, search: normalize([entry.name, entry.preview, entry.requirement].join(' ')) }))
    .sort((a,b) => a.name.localeCompare(b.name, 'pt-BR'));
}

@Component({
  selector: 'app-paranormal-compendium',
  template: `
    <details #book (toggle)="open.set(book.open); book.open && opened.emit()">
      <summary>Compêndio da ficha</summary>
      @if (open()) {
        <div class="filters">
          <label>Buscar no compêndio<input type="search" [value]="query()" (input)="query.set($any($event.target).value)" placeholder="Nome ou característica"></label>
          <label>Categoria<select [value]="kind()" (change)="kind.set($any($event.target).value); element.set('')">
            <option value="">Todas</option>
            @for (k of kinds(); track k) { <option [value]="k">{{ k }}</option> }
          </select></label>
          <label>Fonte<select [value]="source()" (change)="source.set($any($event.target).value)">
            <option value="">Todas</option>
            @for (s of sources(); track s) { <option [value]="s">{{ books[s] ?? s }}</option> }
          </select></label>
          <label>Elemento<select  [value]="element()" (change)="element.set($any($event.target).value)">
            <option value="">Todos</option>
            @for (e of elements(); track e) { <option [value]="e">{{ e }}</option> }
          </select></label>
        </div>
        @if (loading()) { <p role="status">Buscando rituais…</p> }
        @if (error()) { <p role="alert">{{ error() }} <button type="button" (click)="retry.emit()">Recarregar rituais</button></p> }
        <div role="status">{{ matches().length }} resultado(s) {{ message() }}</div>
        <div class="results">
          @for (row of matches().slice(0, limit()); track row.kind + ':' + row.id) {
            <details #entry (toggle)="reveal(entry)">
              <summary>{{ row.name }} <small [class.study]="row.source === 'estudos-outro-lado'">{{ row.kind }} · {{ books[row.source] ?? row.source }}
                @if (row.page) { · p. {{ row.page }} } @if (row.element) { · {{ row.element }} }</small></summary>
              @if (row.requirement) { <strong>{{ row.requirement }}</strong> }
              @if (row.preview) { <p>{{ row.preview }}</p> }
              @if (row.kind === 'Ritual') {
                <button type="button" (click)="choose.emit(row); book.open = false">Abrir em Rituais</button>
              } @else if (row.kind === 'Origem') {
                @if (row.masterOnly && requiresMaster()) { <p>Requer confirmação do mestre.</p> }
                @else if (canEdit() && model().training && !model().training?.registered) {
                  <button type="button" (click)="choose.emit(row); book.open = false">Escolher para treinamento</button>
                } @else if (canEdit() && !model().training) { <p>Registre a classe e os atributos em Progressão para escolher a origem.</p> }
              } @else if (row.action && row.masterOnly && requiresMaster()) { <p>Requer confirmação do mestre.</p> } @else if (row.action && canEdit()) {
                @if (row.kind === 'Poder paranormal' && model().benefits?.canTranscend) {
                  <p>Transcender usa a vaga de classe e desconta o ganho de SAN desse nível.</p>
                  @for (level of model().benefits?.slots; track level) {
                    <button type="button" [disabled]="busy()" (click)="register(row,level)">Transcender no nível {{level}}</button>
                  }
                }
                @if (row.action === 'power-class' && row.kind !== 'Poder paranormal') {
                  @for (level of model().benefits?.slots; track level) {
                    <button type="button" [disabled]="busy()" (click)="register(row,level)">Registrar no nível {{level}}</button>
                  }
                } @else if (row.action !== 'power-class') {
                  <button type="button" [disabled]="busy()" (click)="choose.emit(row)">{{row.action==='study-mark' ? 'Registrar em Paranormal' : row.action==='power-free' ? 'Registrar poder gratuito' : 'Confirmar trilha'}}</button>
                }
              } @else if (canEdit() && ['Arma','Equipamento','Munição','Item amaldiçoado','Proteção'].includes(row.kind)) {
                <button type="button" [disabled]="busy()" (click)="choose.emit(row)">Adicionar ao inventário</button>
              }
            </details>
          }
          @if (matches().length > limit()) { <button type="button" (click)="limit.update(more)">Mostrar mais</button> }
        </div>
      }
    </details>
  `,
  styles: [`
    :host { display:block; min-width:0; font-size:.86rem; border-bottom:1px solid var(--border); }
    summary { padding:.55rem .25rem; cursor:pointer; }
    .filters { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%, 9rem),1fr)); gap:.45rem; margin-bottom:.5rem; }
    input, select { width:100%; min-width:0; }
    .results { max-height:min(46vh,28rem); overflow:auto; overscroll-behavior:contain; overflow-wrap:anywhere; }
    .results details { padding:.2rem 0; border-top:1px solid var(--border); }
    small { color:var(--muted); margin-left:.3rem; }
    small.study { color:var(--accent); }
    p { margin:.3rem 0; }
    button { display:block; min-height:2.35rem; margin:.35rem 0; }
  `]
})
export class ParanormalCompendiumComponent {
  reveal(entry: HTMLDetailsElement) {
    if (entry.open) entry.scrollIntoView({block:'center', inline:'nearest'});
  }
  readonly options = input<AgentOptions>();
  readonly classId = input('');
  register(row: CompendiumEntry, stage: number) { this.choose.emit({...row,action:'power-class',stage}); }
  readonly books = books;
  readonly model = input.required<ParanormalProgression>();
  readonly rituals = input.required<RitualDefinition[]>();
  readonly loading = input(false);
  readonly busy = input(false);
  readonly message = input('');
  readonly error = input('');
  readonly canEdit = input(false);
  readonly requiresMaster = input(false);
  readonly opened = output<void>();
  readonly retry = output<void>();
  readonly choose = output<CompendiumEntry>();
  readonly open = signal(false);
  readonly query = signal('');
  readonly kind = signal('');
  readonly source = signal('');
  readonly element = signal('');
  readonly limit = signal(24);
  readonly more = (n: number) => n + 24;
  readonly entries = computed(() => catalogueEntries(this.model(), this.rituals(), this.options(), this.classId()));
  readonly kinds = computed(() => distinct(this.entries().map(e => e.kind)));
  readonly sources = computed(() => distinct(this.entries().map(e => e.source)));
  readonly elements = computed(() => distinct(this.entries().map(e => e.element ?? '')));
  readonly matches = computed(() => {
    const term = normalize(this.query());
    return this.entries().filter(e => (!this.kind() || e.kind === this.kind()) &&
      (!this.source() || e.source === this.source()) && (!this.element() || e.element === this.element()) && e.search.includes(term));
  });
}
