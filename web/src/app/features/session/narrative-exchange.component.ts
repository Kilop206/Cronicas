import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { apiError, NarrativeKind } from '../../api';
import { narrativeHeading } from './narrative-sections';

interface Entry { key:string; title:string; kind:NarrativeKind; category:string; body:string }
interface Package { format:string; entries:Entry[]; links:{from:string;to:string}[] }
interface Review { key:string; status:'new'|'same'|'conflict'; revision:number; canUpdate:boolean }
interface Plan { package:Package; reviews:Review[] }
interface Report {created:number;updated:number;skipped:number;addedLinks:number;skippedLinks:number}

// CSV uses commas, double quotes and doubled quotes inside a quoted field.
function parseCsv(text:string):Entry[] {
  const rows:string[][] = [];
  let row:string[] = [], field = '', quoted = false, closed = false;
  const invalid = () => new Error('CSV inválido. Use as colunas key,kind,title,category,body e vírgulas como separadores.');
  for (let i=0; i<=text.length; i++) {
    const c = text[i] ?? '\n';
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i+1] === '"') { field += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (c === ',' || c === '\n' || c === '\r') {
      row.push(field); field = ''; closed = false;
      if (row.length > 5 || rows.length > 501) throw invalid();
      if (c !== ',') {
        if (row.length !== 1 || row[0]) rows.push(row);
        row = [];
        if (c === '\r' && text[i+1] === '\n') i++;
      }
    } else if (closed || (c === '"' && field)) throw invalid();
    else if (c === '"') quoted = true;
    else field += c;
  }
  if (quoted || rows.shift()?.join(',') !== 'key,kind,title,category,body' || rows.some(r => r.length !== 5)) throw invalid();
  return rows.map(([key,kind,title,category,body]) => ({key,kind:kind as NarrativeKind,title,category,body}));
}

@Component({
  selector:'app-narrative-exchange', imports:[FormsModule],
  template:`
    <details class="editor-panel">
      <summary>Importar e exportar narrativa</summary>
      <p>Os registros entram como privados. Arquivos anexos, comentários, permissões e fichas ficam fora do pacote.</p>
      <fieldset [disabled]="busy()">
        <legend>Exportar registros visíveis</legend>
        <div class="cr-actions">
          <label>Conteúdo<select [(ngModel)]="scope"><option value="">Todas as categorias</option>
            @for (kind of kinds; track kind) { <option [value]="kind">{{labels[kind]}}</option> }
          </select></label>
          <button type="button" class="button secondary" (click)="download(false)">Exportar JSON</button>
          <button type="button" class="button secondary" (click)="download(true)">Exportar ZIP</button>
        </div>
      </fieldset>
      <fieldset [disabled]="busy()">
        <legend>Importar até 500 registros e 896 KiB</legend>
        <p>Use JSON, ZIP com manifest.json, CSV com cabeçalho key,kind,title,category,body ou arquivos Markdown.</p>
        <label>Destino dos arquivos Markdown<select [(ngModel)]="destination" [disabled]="!!plan()">
          @for (kind of kinds; track kind) { <option [value]="kind">{{labels[kind]}}</option> }
        </select></label>
        <label>Selecionar arquivos<input type="file" multiple accept=".json,.zip,.md,.csv" (change)="read($event)"></label>
        @if (plan(); as preview) {
          <h3>Revisão da importação</h3>
          <p>{{preview.reviews.length}} registros · {{preview.package.links.length}} referências. Somente registros novos recebem novas referências. Atualizar substitui o texto e os campos do registro privado.</p>
          @for (row of preview.package.entries.slice(offset,offset+10); track row.key) {
            @let index = offset + $index;
            @let review = preview.reviews[index];
            <section>
              <details><summary>{{row.title}} · {{labels[row.kind]}}</summary><p class="original">{{row.body}}</p></details>
              <label>{{status[review.status]}}<select [attr.aria-label]="'Ação para '+row.title" [(ngModel)]="decisions[index].action">
                @if (review.status === 'new') { <option value="create">Criar como privado</option> }
                @if (review.canUpdate) { <option value="update">Atualizar registro privado</option> }
                <option value="skip">Ignorar</option>
              </select></label>
            </section>
          }
          <div class="cr-actions">
            @if (preview.reviews.length > 10) {
              <button type="button" class="button secondary" [disabled]="offset===0" (click)="offset=offset-10">Anterior</button>
              <span>Página {{offset / 10 + 1}}</span>
              <button type="button" class="button secondary" [disabled]="offset+10>=preview.reviews.length" (click)="offset=offset+10">Próxima</button>
            }
            <button type="button" class="button secondary" (click)="discard()">Cancelar importação</button>
            <button type="button" class="button" (click)="apply()">Confirmar importação</button>
          </div>
        }
      </fieldset>
      @if (error()) { <p role="alert">{{error()}}</p> }
      <p role="status">{{busy() ? 'Processando pacote…' : message()}}</p>
    </details>`,
  styles:[`
    :host{display:block;min-width:0;overflow-wrap:anywhere}
    fieldset{border:0;min-inline-size:0;margin:.5rem 0;padding:.5rem 0}
    legend,summary{font-weight:600} summary{cursor:pointer;padding:.4rem 0}
    section{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,15rem);gap:.75rem;align-items:start;
      border-block-start:1px solid var(--border);padding-block:.55rem}
    label,input,select{max-width:100%;min-width:0}
    button{min-height:44px;padding:.4rem .65rem}
    .original{white-space:pre-wrap}
    @media(max-width:680px){section{grid-template-columns:minmax(0,1fr);gap:.25rem}}
  `]
})
export class NarrativeExchange {
  @Input({required:true}) campaignId = '';
  @Output() imported = new EventEmitter<void>();
  private readonly http = inject(HttpClient);
  private readonly destroy = inject(DestroyRef);
  readonly labels = narrativeHeading;
  readonly kinds = Object.keys(narrativeHeading) as NarrativeKind[];
  readonly status = {new:'Novo registro', same:'Já importado', conflict:'Conflito de conteúdo'};
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly plan = signal<Plan|null>(null);
  scope = '';
  destination:NarrativeKind = 'documents';
  offset = 0;
  decisions:{key:string;action:string;revision:number}[] = [];
  private get endpoint() { return '/api/campaigns/'+this.campaignId+'/interchange'; }
  private finish() { this.busy.set(false); }
  discard() { this.plan.set(null); this.decisions=[]; this.offset=0; this.error.set(''); this.message.set(''); }
  async read(event:Event) {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []); input.value='';
    if (this.busy() || !files.length) return;
    this.discard(); this.busy.set(true);
    try {
      if (files.length > 500 || files.reduce((sum,f)=>sum+f.size,0)>896*1024) throw new Error('Limite de 500 arquivos e 896 KiB.');
      const file = files[0];
      const zip = /\.zip$/i.test(file.name);
      let payload:Blob|Package;
      if (files.every(f=>/\.md$/i.test(f.name))) {
        const text = await Promise.all(files.map(f=>f.text()));
        const entries = files.map((f,i)=>{
          const title = f.name.slice(0,-3);
          const key = title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/gi,'-').toLowerCase();
          return {title,key,kind:this.destination,category:this.destination==='quests'?'main':'general',body:text[i]};
        });
        payload={format:'cronicas.narrativa/1',entries,links:[]};
      } else if (files.length !== 1) throw new Error('Selecione um pacote ou apenas arquivos Markdown.');
      else if (/\.csv$/i.test(file.name)) payload={format:'cronicas.narrativa/1',entries:parseCsv(await file.text()),links:[]};
      else if (zip || /\.json$/i.test(file.name)) payload=file.slice(0,file.size,zip?'application/zip':'application/json');
      else throw new Error('Formato não reconhecido.');
      if (this.destroy.destroyed) return;
      this.http.post<Plan>(this.endpoint+'/preview',payload).pipe(takeUntilDestroyed(this.destroy),finalize(()=>this.finish()))
        .subscribe({next:result=>{
          this.decisions=result.reviews.map(r=>({key:r.key,action:r.status==='new'?'create':'skip',revision:r.revision}));
          this.plan.set(result);
        },error:e=>this.error.set(apiError(e))});
    } catch(e) { this.error.set(e instanceof Error ? e.message : 'Não foi possível ler o arquivo.'); this.finish(); }
  }
  apply() {
    const preview=this.plan();
    if (this.busy() || !preview) return;
    const selected = this.decisions.filter(d=>d.action!=='skip').length;
    if (!selected) { this.message.set('Nenhum registro selecionado.'); return; }
    if (!confirm('Gravar '+selected+' registro(s) nesta campanha? Atualizações substituem o conteúdo anterior.')) return;
    this.busy.set(true); this.error.set('');
    this.http.post<Report>(this.endpoint+'/confirm',{package:preview.package,decisions:this.decisions})
      .pipe(takeUntilDestroyed(this.destroy),finalize(()=>this.finish())).subscribe({next:r=>{
        this.discard();
        this.message.set('Criados · '+r.created+' · Atualizados · '+r.updated+' · Ignorados · '+r.skipped+
          ' · Referências criadas · '+r.addedLinks+' · Referências ignoradas · '+r.skippedLinks);
        this.imported.emit();
      },error:e=>{
        if (e.status===409) this.discard();
        this.error.set(e.status===409 ? 'Os dados mudaram. Selecione o pacote novamente e revise as diferenças.' : apiError(e));
      }});
  }
  download(zip:boolean) {
    if (this.busy()) return;
    this.busy.set(true); this.error.set('');
    this.http.get(this.endpoint,{responseType:'blob',params:{zip,...(this.scope ? {kind:this.scope} : {})}})
      .pipe(takeUntilDestroyed(this.destroy),finalize(()=>this.finish())).subscribe({next:file=>{
        const a=document.createElement('a'); a.href=URL.createObjectURL(file); a.download='narrativa.'+(zip?'zip':'json');
        a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000);
      },error:async (e:HttpErrorResponse)=>{
        this.error.set(apiError(e));
        if (e.error instanceof Blob && e.error.type.includes('json')) {
          try { this.error.set(JSON.parse(await e.error.text()).message || apiError(e)); } catch { /* Keep the mapped error. */ }
        }
      }});
  }
}
