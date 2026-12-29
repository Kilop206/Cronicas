import { Injectable, signal } from '@angular/core';

/** Browser preferences only. Labels, values and roll formulas always come from the current sheet. */
@Injectable()
export class SheetPins {
  private scope = '';
  private keys = signal<ReadonlySet<string>>(new Set());
  readonly temporary = signal(false);

  load(user: string | undefined, character: string) {
    this.scope = user ? `cronicas:pins:1:${user}:${character}` : '';
    this.temporary.set(false);
    this.keys.set(new Set());
    if (!this.scope) return;
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(this.scope) ?? '[]');
      if (Array.isArray(stored)) this.keys.set(new Set(stored.filter(item => typeof item === 'string')));
    } catch { this.temporary.set(true); }
  }

  has(key: string) { return this.keys().has(key); }
  includesGroup(group: string) { return [...this.keys()].some(key => key.startsWith(group + ':')); }
  toggle(key: string) {
    const next = new Set(this.keys());
    if (next.has(key)) next.delete(key);
    else next.add(key);
    this.keys.set(next);
    if (!this.scope) { this.temporary.set(true); return; }
    try {
      if (next.size) localStorage.setItem(this.scope, JSON.stringify([...next]));
      else localStorage.removeItem(this.scope);
      this.temporary.set(false);
    } catch { this.temporary.set(true); }
  }
}
