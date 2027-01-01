import { narrativeHeading } from '../session/narrative-sections';
import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin, finalize } from 'rxjs';
import { CampaignMember, apiError } from '../../api';
import { Activity, Group, SheetRow, Workspace } from '../../core/workspace';

@Component({
  selector: 'app-groups',
  imports: [FormsModule],
  template: ` <section class="editor-panel">
    <div class="cr-row">
      <h2>Grupos</h2>
      <button class="button secondary" (click)="edit()" [disabled]="loading()||busy()">Novo grupo</button>
    </div>
    @if(loading()){<div class="loading" role="status">Abrindo grupos…</div>}
    @if (error()) {
      <p class="form-error" role="alert">{{ error() }}</p>
    }
    @for (group of groups(); track group.id) {
      <button class="activity" [disabled]="busy()" (click)="edit(group)">
        {{ group.name }} · {{ group.members.length }}
      </button>
    }
    @if (draft; as g) {
      <form (ngSubmit)="save(g)" #form="ngForm">
        <label
          >Nome do grupo<input name="name" [(ngModel)]="g.name" required minlength="2" maxlength="100"
        /></label>
        <fieldset>
          <legend>Participantes com acesso aos registros do grupo</legend>
          @for (person of members; track person.userId) {
            <label
              ><input
                type="checkbox"
                [checked]="g.members.includes(person.userId)"
                (change)="toggle(g, person.userId)"
              />{{ person.displayName }}</label
            >
          }
        </fieldset>
        <fieldset>
          <legend>Personagens associados</legend>
          <p>A associação não muda as permissões de leitura das fichas.</p>
          @for (sheet of sheets; track sheet.id) {
            <label
              ><input
                type="checkbox"
                [checked]="g.characters.includes(sheet.id)"
                (change)="toggle(g, sheet.id, 'characters')"
              />{{ sheet.name }} · {{ sheet.player }}</label
            >
          }
        </fieldset>
        <div class="cr-actions">
          <button class="button" [disabled]="busy() || form.invalid">Salvar grupo</button
          ><button type="button" class="text-link" (click)="draft = null">Cancelar</button>
        </div>
      </form>
    }
    <h2>Visão do jogador</h2>
    <p>Prévia de leitura dos registros narrativos visíveis para vocês dois. Anotações privadas ficam de fora.</p>
    <label
      >Participante<select #person (change)="preview(person.value)" [disabled]="busy()">
        <option value="">Selecione</option>
        @for (member of members; track member.userId) {
          @if (member.role === 'player' || member.role === 'spectator') {
            <option [value]="member.userId">{{ member.displayName }}</option>
          }
        }
      </select></label
    >
    @if (shared(); as entries) {
      @for (entry of entries; track entry.id) {
        <div class="activity">{{ entry.title }} · {{ heading[entry.kind] }}</div>
      } @empty {
        <p>Nenhum registro em comum nesta página.</p>
      }
      <div class="cr-actions">
        <button type="button" [disabled]="busy() || page === 1" (click)="preview(person.value,page-1)">Anterior</button>
        <span role="status">Página {{page}}</span>
        <button type="button" [disabled]="busy() || !more" (click)="preview(person.value,page+1)">Próxima</button>
      </div>
    }
  </section>`,
})
export class Groups implements OnInit {
  @Input({ required: true }) id = '';
  private ws = inject(Workspace);
  groups = signal<Group[]>([]);
  sheets: SheetRow[] = [];
  @Input({required:true}) set participants(value:CampaignMember[]){
    this.generation++;
    this.members=value;
    this.shared.set(null);
    const ids=new Set(value.map(person=>person.userId));
    if(this.draft)this.draft.members=this.draft.members.filter(id=>ids.has(id));
    this.groups.update(groups=>groups.map(g=>({...g,members:g.members.filter(id=>ids.has(id))})));
  }
  members: CampaignMember[] = [];
  loading=signal(true);
  draft: Group | null = null;
  error = signal('');
  busy = signal(false);
  heading = narrativeHeading;
  shared = signal<Pick<Activity, 'id' | 'kind' | 'title'>[] | null>(null);
  page = 1;
  more = false;
  private generation = 0;
  preview(user: string, page = 1) {
    const generation = ++this.generation;
    this.error.set('');
    this.shared.set(null);
    if (!user) return;
    this.busy.set(true);
    this.ws
      .preview(this.id, user, page)
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({ next: (result) => {
        if (generation !== this.generation) return;
        this.page = page;
        this.more = result.more;
        this.shared.set(result.items);
      }, error: (e) => this.error.set(apiError(e)) });
  }
  ngOnInit() {
    forkJoin([this.ws.groups(this.id),this.ws.sheets(this.id)]).pipe(finalize(()=>this.loading.set(false))).subscribe({
      next: ([g, sheets]) => {
        this.sheets = sheets;
        this.groups.set(g);

      },
      error: (e) => this.error.set(apiError(e)),
    });
  }
  edit(group?: Group) {
    this.draft = group ? structuredClone(group) : { name: '', members: [], characters: [], revision: 0 };
  }
  toggle(g: Group, id: string, key: 'members' | 'characters' = 'members') {
    g[key] = g[key].includes(id) ? g[key].filter((m) => m !== id) : [...g[key], id];
  }
  save(g: Group) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.ws
      .saveGroup(this.id, g)
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: (v) => {
          this.groups.update((list) => [...list.filter((x) => x.id !== v.id), v]);
          this.draft = null;
          this.shared.set(null);
        },
        error: (e) => this.error.set(apiError(e)),
      });
  }
}
