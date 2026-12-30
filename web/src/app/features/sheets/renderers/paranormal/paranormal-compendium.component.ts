import { Component, computed, input, output, signal } from '@angular/core';
import type { RitualDefinition } from '../../../../core/models/paranormal-rituals';
import type { ParanormalProgression } from '../../rules/d20-rule-roll-context';

const books: Partial<Record<string, string>> = {
  'ordem-1.3': 'Livro de Regras 1.3', 'sobrevivendo-1.3': 'Sobrevivendo ao Horror 1.3',
  'estudos-outro-lado': 'Estudos do Outro Lado'
};
const normalize = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
const distinct = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a,b) => a.localeCompare(b, 'pt-BR'));

export interface CompendiumEntry {
  id: string;
  kind: 'Equipamento' | 'Arma' | 'Munição' | 'Ritual' | 'Origem';
  name: string;
  source: string;
  page?: number;
  element?: string;
  preview: string;
  requirement?: string;
  masterOnly?: boolean;
}

export function catalogueEntries(model: ParanormalProgression, rituals: RitualDefinition[]) {
  const entries: CompendiumEntry[] = [];
  for (const item of model.inventory?.catalogue ?? []) {
    const weapon = item.weapon;
    entries.push({
      id: item.id, name: item.label, source: item.material, page: item.page,
      kind: weapon ? 'Arma' : item.ammoUse ? 'Munição' : 'Equipamento',
      preview: [`Categoria ${item.tier}`, `${item.spaces} espaço(s)`, weapon && `${weapon.damage} (${weapon.damageType})`,
        weapon && `Crítico ${weapon.margin}/×${weapon.multiplier}`, weapon?.range, weapon?.ammunition,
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
  for (const origin of model.training?.origins ?? []) {
    const power = origin.details;
    entries.push({
      id: origin.value, kind: 'Origem', name: origin.label, source: origin.material, masterOnly: origin.masterOnly,
      preview: [power?.power, power?.context, power?.effort && power.effort + ' PE', power?.limit && '1 por ' + power.limit]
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
          <label>Elemento<select [disabled]="!!kind() && kind() !== 'Ritual'" [value]="element()" (change)="element.set($any($event.target).value)">
            <option value="">Todos</option>
            @for (e of elements(); track e) { <option [value]="e">{{ e }}</option> }
          </select></label>
        </div>
        @if (loading()) { <p role="status">Buscando rituais…</p> }
        @if (error()) { <p role="alert">{{ error() }} <button type="button" (click)="retry.emit()">Recarregar rituais</button></p> }
        <div role="status">{{ matches().length }} resultado(s) {{ message() }}</div>
        <div class="results">
          @for (row of matches().slice(0, limit()); track row.kind + ':' + row.id) {
            <details>
              <summary>{{ row.name }} <small [class.study]="row.source === 'estudos-outro-lado'">{{ row.kind }} · {{ books[row.source] ?? row.source }}
                @if (row.page) { · p. {{ row.page }} } @if (row.element) { · {{ row.element }} }</small></summary>
              @if (row.requirement) { <strong>{{ row.requirement }}</strong> }
              @if (row.preview) { <p>{{ row.preview }}</p> }
              @if (row.kind === 'Ritual') {
                <button type="button" (click)="choose.emit(row); book.open = false">Abrir em Rituais</button>
              } @else if (row.kind === 'Origem') {
                @if (row.masterOnly && requiresMaster()) { <p>Requer confirmação do mestre.</p> }
                @else if (canEdit() && !model().training?.registered) {
                  <button type="button" (click)="choose.emit(row); book.open = false">Escolher para treinamento</button>
                }
              } @else if (canEdit()) {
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
  readonly entries = computed(() => catalogueEntries(this.model(), this.rituals()));
  readonly kinds = computed(() => distinct(this.entries().map(e => e.kind)));
  readonly sources = computed(() => distinct(this.entries().map(e => e.source)));
  readonly elements = computed(() => distinct(this.entries().map(e => e.element ?? '')));
  readonly matches = computed(() => {
    const term = normalize(this.query());
    return this.entries().filter(e => (!this.kind() || e.kind === this.kind()) &&
      (!this.source() || e.source === this.source()) && (!this.element() || e.element === this.element()) && e.search.includes(term));
  });
}
