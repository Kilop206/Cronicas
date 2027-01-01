import { signal } from '@angular/core';
import type { Workspace } from '../../core/workspace';

const panelLabels = {characters:'Fichas', dice:'Rolagens', notes:'Notas'};
type Panel = keyof typeof panelLabels;
type Layout = {order:Panel[]; hidden:Panel[]; weights:Record<Panel,number>; compact:boolean};
type Preset = {name:string; layout:Layout};
const ids = Object.keys(panelLabels) as Panel[];
const defaults = (): Layout => ({order:[...ids], hidden:[], weights:{characters:34,dice:33,notes:33}, compact:false});
function normalize(raw: Layout): Layout {
  const value = defaults();
  if (Array.isArray(raw?.order)) value.order = [...new Set([...raw.order.filter(id => ids.includes(id)), ...ids])];
  value.hidden = ids.filter(id => Array.isArray(raw?.hidden) && raw.hidden.includes(id));
  for (const id of ids) {
    const weight = raw?.weights?.[id];
    if (Number.isInteger(weight) && weight >= 24 && weight <= 55) value.weights[id] = weight;
  }
  value.compact = raw?.compact === true;
  return value;
}

export class ScreenLayout {
  readonly labels = panelLabels;
  readonly active = signal(defaults());
  readonly presets = signal<Preset[]>([]);
  readonly feedback = signal('');
  name = '';
  constructor(private readonly workspace:Workspace, private readonly key:string) {}
  load(first:string) {
    try {
      const stored = this.workspace.get(this.key+'layout');
      if (stored) this.active.set(normalize(JSON.parse(stored)));
      else {
        const initial = defaults();
        if (ids.includes(first as Panel)) initial.order = [first as Panel, ...ids.filter(id => id !== first)];
        initial.weights[initial.order[0]] = Number(this.workspace.get(this.key+'width')) || 34;
        initial.hidden = this.workspace.list(this.key+'hidden') as Panel[];
        initial.compact = this.workspace.get(this.key+'compact') === 'yes';
        this.active.set(normalize(initial));
      }
      const presets: Preset[] = JSON.parse(this.workspace.get(this.key+'presets','[]'));
      this.presets.set(presets.slice(0,16).filter(p => typeof p?.name === 'string' && p.name.length <= 50)
        .map(p => ({name:p.name,layout:normalize(p.layout)})));
    } catch { this.feedback.set('Não foi possível recuperar todas as disposições deste navegador.'); }
  }
  private update(change:Partial<Layout>) {
    const value = normalize({...this.active(),...change});
    this.active.set(value);
    this.feedback.set(this.workspace.set(this.key+'layout',JSON.stringify(value)) ? '' : 'Ajustes válidos apenas nesta sessão.');
  }
  show(id:Panel) { return !this.active().hidden.includes(id); }
  toggle(id:Panel) {
    const hidden = this.active().hidden;
    this.update({hidden:this.show(id) ? [...hidden,id] : hidden.filter(key => key !== id)});
  }
  move(id:Panel,to:number) {
    if (to < 0 || to >= ids.length) return;
    const order = this.active().order.filter(key => key !== id);
    order.splice(to,0,id);
    this.update({order});
  }
  resize(id:Panel, weight:number) { this.update({weights:{...this.active().weights,[id]:Number(weight)}}); }
  density() { this.update({compact:!this.active().compact}); }
  reset() { this.update(defaults()); }
  apply(preset:Preset) { this.update(preset.layout); }
  save() {
    const name = this.name.trim();
    const list = this.presets();
    if (!name || name.length > 50 || list.some(p => p.name === name) || list.length >= 16) {
      this.feedback.set('Escolha um nome único. É possível guardar até 16 disposições.'); return;
    }
    this.store([...list,{name,layout:normalize(this.active())}]);
  }
  remove(preset:Preset) {
    if (confirm('Excluir a disposição “' + preset.name + '” deste navegador?')) this.store(this.presets().filter(p => p !== preset));
  }
  private store(list:Preset[]) {
    if (!this.workspace.set(this.key+'presets',JSON.stringify(list))) {
      this.feedback.set('Não foi possível guardar as disposições neste navegador.'); return;
    }
    this.presets.set(list);
    this.feedback.set('Disposições atualizadas neste navegador.');
    this.name = '';
  }
}
