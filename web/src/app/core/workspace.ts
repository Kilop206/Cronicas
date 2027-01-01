import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ApiService, Campaign, Character, NarrativeKind, NarrativeInput, Page } from '../api';

export type Chronicle = Campaign & { systemName?: string; nextSession?: string; coverUrl?: string };
export type SheetRow = Pick<
  Character,
  | 'id'
  | 'campaignId'
  | 'ownerId'
  | 'name'
  | 'portraitUrl'
  | 'health'
  | 'maxHealth'
  | 'mana'
  | 'maxMana'
  | 'sanity'
  | 'maxSanity'
  | 'updatedAt'
  | 'version'
  | 'archivedAt'
  | 'canManage'
  | 'canEdit'
  | 'systemRevision'
> & {
  player: string;
  campaignName?: string;
  systemName?: string;
  className?: string;
  origin?: string;
  path?: string;
  level?: string;
  nex?: string;
  favorite: boolean;
};
export interface Activity {
  title: string;
  campaignId: string;
  id: string;
  campaignName: string;
  kind: NarrativeKind;
  updatedAt: string;
}
export interface Space {
  campaigns: Chronicle[];
  activity: Activity[];
  quests: Activity[];
}
export interface Group {
  id?: string;
  name: string;
  revision: number;
  members: string[];
  characters: string[];
}
export interface Reference {
  id: string;
  name: string;
  kind: string;
  source: string;
  page?: number;
  summary: string;
}
export interface Catalogue extends Page<Reference> {
  kinds: string[];
  sources: string[];
}
export const master = (role?: string) => ['owner', 'gm', 'co-gm'].includes(role || '');
export const roles: Record<string, string> = {
  owner: 'Proprietário',
  gm: 'Mestre',
  'co-gm': 'Co-mestre',
  player: 'Jogador',
  spectator: 'Espectador',
};
export const statuses: Record<string, string> = {
  active: 'Em andamento',
  planning: 'Em planejamento',
  paused: 'Pausada',
  completed: 'Concluída',
  archived: 'Arquivada',
};
export const materials: Record<string, string> = {
  'ordem-1.3': 'Ordem Paranormal 1.3',
  'sobrevivendo-1.3': 'Sobrevivendo ao Horror 1.3',
  'estudos-outro-lado': 'Estudos do Outro Lado',
};
export function readable(value?: string | null) {
  if (!value) return '';
  if (Object.hasOwn(materials,value)) return materials[value];
  return (

    value
      .replace(/^(op|sh|eo)-/, '')
      .replace(/[-_]/g, ' ')
      .replace(/^./, (v) => v.toLocaleUpperCase('pt-BR'))
  );
}
export const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .trim();

@Injectable({ providedIn: 'root' })
export class Workspace {
  private readonly api = inject(ApiService);
  private readonly http = inject(HttpClient);
  readonly changed = signal(0);
  private key(name: string) {
    return 'cronicas.' + this.api.user()?.id + '.' + name;
  }
  get(name: string, fallback = '') {
    this.changed();
    try {
      return localStorage.getItem(this.key(name)) ?? fallback;
    } catch {
      return fallback;
    }
  }
  set(name: string, value: string) {
    try {
      localStorage.setItem(this.key(name), value);
      this.changed.update((i) => i + 1);
    } catch {
      return false;
    }
    return true;
  }
  list(name: string) {
    return this.get(name).split('|').filter(Boolean);
  }
  toggle(name: string, key: string) {
    const keys = this.list(name);
    this.set(name, (keys.includes(key) ? keys.filter((v) => v !== key) : [key, ...keys]).join('|'));
  }
  remember(name: string, key: string) {
    this.set(name, [key, ...this.list(name).filter((v) => v !== key)].slice(0, 10).join('|'));
  }
  apply() {
    const data = document.documentElement.dataset;
    data['theme'] = this.get('theme', 'dark');
    data['density'] = this.get('density', 'comfortable');
    data['motion'] = this.get('motion', 'auto');
  }
  space(campaign?: string) {
    return this.http.get<Space>('/api/workspace', { params: { ...(campaign ? { campaign } : {}) } });
  }
  sheets(campaign?: string | null, ordem=false) {
    return this.http.get<SheetRow[]>('/api/workspace/sheets', {
      params: { ...(ordem?{ordem:true}:{}), ...(campaign ? { campaign } : {}) },
    });
  }
  cover(id: string, url: string) {
    return this.http.patch<void>('/api/campaigns/' + id + '/cover', { url });
  }
  preview(id: string, user: string, page: number) {
    return this.http.get<{items: Pick<Activity, 'title' | 'kind' | 'id'>[]; more: boolean}>(
      '/api/campaigns/' + id + '/preview/' + user, {params:{page}},
    );
  }
  groups(id: string) {
    return this.http.get<Group[]>('/api/campaigns/' + id + '/groups');
  }
  saveGroup(id: string, group: Group) {
    return this.http.post<Group>('/api/campaigns/' + id + '/groups', group);
  }
  versions(id: string) {
    return this.http.get<{ updatedAt: string; value: NarrativeInput }[]>('/api/entries/' + id + '/versions');
  }
  catalogue(q: string, kind: string, source: string, page: number, keys = '', systemId = '') {
    return this.http.get<Catalogue>('/api/compendium', { params: { q, kind, source, page, keys, ...(systemId && {systemId}) } });
  }
}
