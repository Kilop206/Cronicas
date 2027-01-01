import type { CatalogItem, RpgSystem } from '../../api';

export type {CatalogItem} from '../../api';

// Ids only break ties between copies created in the same instant.
export function systemLabels(items: CatalogItem[]) {
  const labels = new Map<string,string>();
  const totals = new Map<string,number>();
  const formatter = new Intl.DateTimeFormat('pt-BR', {dateStyle:'short',timeStyle:'medium'});
  const names = [...items].sort((a,b) => (a.createdAt || '').localeCompare(b.createdAt || '') || a.id.localeCompare(b.id));
  for (const item of names) {
    if (item.projectId) {
      labels.set(item.id, item.name + ' · ' + item.author + ' · ' + item.publicationVersion);
      continue;
    }
    if (item.ownerId === null && item.managedEdition) {
      labels.set(item.id, item.name + ' · ' + item.rulesetVersion + ' · v' + item.templateVersion);
      continue;
    }
    const kind = item.managedEdition ? 'Edição pessoal anterior' : item.equivalent ? 'Cópia da base' : 'Personalizado';
    const key = item.name + ' · ' + kind;
    const index = (totals.get(key) ?? 0) + 1;
    totals.set(key,index);
    const date = Date.parse(item.createdAt || item.updatedAt);
    const edition = item.templateId ? (item.rulesetVersion || 'Livre') + ' · v' + item.templateVersion : 'Livre';
    labels.set(item.id, key + (item.managedEdition && index === 1 ? '' : ' ' + index) + ' · ' + edition +
      ' · rev. ' + item.revision + (Number.isFinite(date) ? ' · ' + formatter.format(date) : ''));
  }
  return labels;
}

function canonical(data: unknown): string {
  return JSON.stringify(data, (_, value) => value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value);
}

export function systemChanges(a: RpgSystem, b: RpgSystem) {
  const old = new Map(a.fields.map(f => [f.key, f]));
  const changes: string[] = [];
  for (const field of b.fields) {
    const previous = old.get(field.key);
    if (!previous) changes.push('Campo incluído · ' + field.label);
    else if (canonical(previous) !== canonical(field)) {
      const labels: Record<string,string> = {type:'tipo', label:'nome', section:'seção', defaultValue:'valor inicial',
        min:'mínimo', max:'máximo', options:'opções', span:'largura', rollExpression:'rolagem', editRole:'permissão',
        columns:'colunas', formula:'fórmula'};
      const fields = Object.keys(labels) as (keyof typeof field)[];
      const details = fields.filter(k => canonical(previous[k]) !== canonical(field[k])).map(k => labels[k]);
      changes.push('Campo alterado · ' + field.label + (details.length ? ' (' + details.join(', ') + ')' : ''));
    }
    old.delete(field.key);
  }
  for (const removed of old.values()) changes.push('Campo removido · ' + removed.label);
  const sections = {templateId:'Sistema de origem',templateVersion:'Modelo',rulesetVersion:'Edição',
    layout:'Diagramação', rendererMode:'Apresentação',npcTemplates:'Modelos de NPC',
    customEffects:'Efeitos personalizados',cthulhuOccupations:'Ocupações'};
  for (const k of Object.keys(sections) as (keyof typeof sections)[]) {
    if (canonical(a[k]) !== canonical(b[k])) changes.push(sections[k] + ' · alteração');
  }
  if (!changes.length && canonical(a.fields) !== canonical(b.fields)) changes.push('Ordem dos campos alterada');
  return changes;
}
