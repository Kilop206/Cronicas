import { CommonModule } from '@angular/common';
import { Component, DestroyRef, Input, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { finalize, Subscription, switchMap, timer } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiService, apiError } from '../../api';
import { ParanormalCampaignRules } from '../../core/models/paranormal-campaign-rules';

@Component({
  selector: 'app-paranormal-campaign-rules', imports: [CommonModule, FormsModule, RouterLink], template: `
    <details class="editor-panel"><summary>Regras de Ordem Paranormal 1.3</summary>
      <form *ngIf="document() as value" #form="ngForm" (ngSubmit)="save()">
        <fieldset [disabled]="busy() || !canEdit">
          <legend>Progressão da campanha</legend>
          <button type="button" *ngIf="canEdit" (click)="alpha(value)">Preencher Alpha &amp; Ômega</button>
          <label class="check"><input type="checkbox" name="free" [(ngModel)]="value.allowFreeCreation">Permitir criação livre</label>
          <label class="check"><input type="checkbox" name="quota" [(ngModel)]="value.requireRequisitionApproval">Somente o mestre pode registrar requisições acima da cota da patente</label>
          <label class="check"><input type="checkbox" name="load" [(ngModel)]="value.allowMasterOverload">Permitir ao mestre registrar carga acima do máximo</label>
          <div class="limits">
            <label>Nível inicial<input name="initialLevel" type="number" [(ngModel)]="value.initialLevel" min="1" [max]="value.maximumLevel" required></label>
            <label>Nível máximo<input name="maximumLevel" type="number" [(ngModel)]="value.maximumLevel" [min]="value.initialLevel" max="20" required></label>
            <label>NEX inicial (%)<input name="initialNex" type="number" [(ngModel)]="value.initialNex" min="0" [max]="value.creationNexLimit" required></label>
            <label>NEX máximo (%)<input name="maximumNex" type="number" [(ngModel)]="value.maximumNex" [min]="value.creationNexLimit" max="99" required></label>
            <label>Limite de NEX na criação (%)<input name="creationNexLimit" type="number" [(ngModel)]="value.creationNexLimit" [min]="value.initialNex" [max]="value.maximumNex" required></label>
            <label>Patente inicial<select name="initialRank" [(ngModel)]="value.initialRank"><option *ngFor="let rank of ranks" [value]="rank[0]">{{rank[1]}}</option></select></label>
            <label>Poderes paranormais adicionais<input name="extraPowers" type="number" [(ngModel)]="value.extraParanormalPowers" min="0" max="20" required></label>
          </div>
        </fieldset>
        <fieldset [disabled]="busy() || !canEdit">
          <legend>Regras selecionáveis</legend>
          <label class="check" *ngFor="let pair of core"><input type="checkbox" [checked]="value.options.includes(pair[0])" (change)="toggle(pair[0],$event)">{{pair[1]}}</label>
          <details><summary>Módulos de Estudos do Outro Lado</summary>
            <label class="check" *ngFor="let pair of studies"><input type="checkbox" [checked]="value.options.includes(pair[0]) || value.options.includes('estudos-todas')" [disabled]="value.options.includes('estudos-todas')" (change)="toggle(pair[0],$event)">{{pair[1]}}</label>
          </details>
        </fieldset>
        <fieldset [disabled]="busy() || !canEdit">
          <legend>Conteúdo da campanha</legend>
          <label class="check" *ngFor="let pair of materials"><input type="checkbox" [checked]="!value.allowedMaterials.length || value.allowedMaterials.includes(pair[0])" (change)="material(value,pair[0],$event)">{{pair[1]}}</label>
          <p>Uma lista vazia permite todas as fontes. Ative também os módulos desejados.</p>
          <details #picker (toggle)="picker.open && canEdit && search()" *ngIf="canEdit">
            <summary>Selecionar conteúdo e aprovações</summary>
            <div class="limits">
              <label>Lista de conteúdo<select name="restriction" [(ngModel)]="category" (ngModelChange)="search()">
                <option *ngFor="let item of groups" [value]="item.key">{{item.label}}</option>
              </select></label>
              <label>Pesquisar por nome ou fonte<input type="search" name="filterContent" maxlength="90" [(ngModel)]="term" (ngModelChange)="search()"></label>
            </div>
            <p>{{category === 'approvalRequired' ? 'As escolhas marcadas exigem aprovação do mestre.' : 'Marque para limitar a lista. Sem marcações, todos os itens das fontes e módulos ativos ficam disponíveis.'}}</p>
            <div class="selection"><button type="button" *ngFor="let id of value[category]" (click)="choose(id)" [attr.aria-label]="'Remover ' + id">{{ id }} ×</button></div>
            <p role="status" *ngIf="searching() || !matches().length">{{searching() ? 'Buscando…' : 'Nenhum resultado.'}}</p>
            <div class="options">
              <label *ngFor="let entry of matches()" class="check">
                <input type="checkbox" [checked]="value[category].includes(entry.id)" (change)="choose(entry.id)">
                <span>{{entry.name}} <small>{{entry.source}} · {{entry.id}}</small></span>
              </label>
            </div>
            <div class="selection"><button type="button" [disabled]="page === 1 || searching()" (click)="search(page-1)">Anterior</button>
              <span>Página {{page}}</span><button type="button" [disabled]="!more() || searching()" (click)="search(page+1)">Próxima</button>
            </div>
          </details>
          <details [open]="!canEdit"><summary>Listas por identificador</summary>
          <p>Separe identificadores por vírgula. Listas de permissões vazias deixam a seleção aberta.</p>
          <label *ngFor="let field of restrictions">{{field.label}}<input [name]="field.key" [ngModel]="value[field.key].join(', ')" (change)="list(field.key,$event)"></label>
          </details>
          <details *ngIf="canEdit">
            <summary>Aprovar versões de homebrews</summary>
            <p>Consulte o <a routerLink="/homebrews" target="_blank" rel="noopener">catálogo</a> e cole o identificador da versão pública de Ordem 1.3. A aprovação libera a consulta na campanha. Registre abaixo as decisões da mesa sobre conflitos de regras.</p>
            <label>Identificador da versão<input #release maxlength="36"></label>
            <button type="button" class="button secondary" (click)="approve(release)">Incluir na lista</button>
            <div class="selection" *ngFor="let id of value.approvedReleases">
              <span style="overflow-wrap:anywhere">{{id}}</span>
              <button type="button" (click)="removeApproval(id)">Remover</button>
            </div>
          </details>
          <label>Regras e aprovações da mesa<textarea name="customRules" [(ngModel)]="value.customRules" maxlength="4000" rows="4"></textarea></label>
        </fieldset>
        <button *ngIf="canEdit" class="button button-small" [disabled]="busy() || form.invalid">Salvar regras de Ordem</button>
      </form>
      @if (settings?.approvedReleases?.length) {
        <h3>Homebrews aprovados</h3>
        <ul>@for (id of settings?.approvedReleases; track id) {
          <li><a style="overflow-wrap:anywhere" [routerLink]="['/homebrews',id]">{{id}}</a></li>
        }</ul>
      }
      <p *ngIf="error()" role="alert" class="form-error">{{error()}}</p>
      <p *ngIf="saved()" role="status">Regras da campanha salvas.</p>
    </details>`,
  styles: [`.options{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(215px,100%),1fr));gap:6px}.options span,.selection button{overflow-wrap:anywhere;min-width:0}.options small{display:block}.selection{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-block:8px}.limits select{max-width:100%}fieldset{margin-block:12px;padding:12px;border:1px solid var(--border);min-inline-size:0}summary{cursor:pointer;font-weight:600}.limits{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px}.check{display:flex;align-items:center;gap:8px}.check input{width:auto;margin:0}`]
})
export class ParanormalCampaignRulesComponent implements OnInit {
  @Input({ required: true }) campaignId!: string;
  @Input() canEdit = false;
  private api = inject(ApiService);
  private revision = 0;
  readonly document = signal<ParanormalCampaignRules | undefined>(undefined);
  get settings() { return this.document(); }
  busy = signal(false);
  saved = signal(false);
  error = signal('');
  readonly ranks = [
    ['recruta', 'Recruta'], ['operador', 'Operador'], ['agente-especial', 'Agente especial'],
    ['oficial-de-operacoes', 'Oficial de operações'], ['agente-de-elite', 'Agente de elite']
  ];
  readonly core = [
    ['atributos-negativos', 'Atributos negativos (Sobrevivendo ao Horror)'], ['determinacao', 'Jogando sem Sanidade (controle manual de PD)'], ['transcender-separado', 'Transcender fora das escolhas de classe'], ['nex-experiencia', 'NEX e Experiência'], ['combate-narrativo', 'Combate Narrativo'],
    ['municao', 'Contagem de Munição'], ['lesoes', 'Lesões'], ['inspiracao-resoluta', 'Inspiração Resoluta'],
    ['rituais-desconhecidos', 'Conjurando Rituais Desconhecidos'], ['guia-ameacas', 'Guia de Criação de Ameaças'], ['perseguicoes', 'Perseguições'],
    ['aprendizado-lento', 'Limites da Compreensão: aprendizado lento'],
    ['aprendizado-em-campo', 'Limites da Compreensão: aprendizado em campo'],
    ['estudos-todas', 'Todos os módulos de Estudos do Outro Lado']
  ];
  readonly studies = [
    ['trilhas','Trilhas'],['poderes','Poderes'],['atributos','Atributos'],['origens','Origens'],['idiomas','Idiomas'],['rituais','Rituais'],['ferimentos','Medicina e Ferimentos'],['toxicologia','Toxicologia'],
    ['implantes','Implantes e próteses'],['psicologia','Psicologia'],['engenharia','Engenharia'],['veiculos','Veículos'],['submerso','Equipamentos subaquáticos'],['maldicoes','Maldições e itens amaldiçoados'],['robotica','Robótica'],
    ['drones','Drones'],['vigilancia','Vigilância'],['invasao','Invasão'],['investigacao','Investigação'],
    ['interludio','Interlúdio'],['combate','Combate'],['passos-dano','Passos de Dano'],['interacao-social','Interação social'],['anomalias','Anomalias'],
    ['mutacoes','Mutações'],['enxertos','Enxertos'],['parasitas','Parasitas'],['simbiose','Simbiose'],
    ['cerimonias','Cerimônias'],['pactos','Pactos'],['membrana','Membrana'],['relogios','Relógios narrativos'],
    ['criaturas-adaptativas','Criaturas adaptativas']
  ].map(([key, label]) => ['estudos-' + key, label]);
  readonly materials = [['ordem-1.3','Livro de Regras'],['sobrevivendo-1.3','Sobrevivendo ao Horror'],['estudos-outro-lado','Estudos do Outro Lado']];
  material(value: ParanormalCampaignRules, id: string, event: Event) {
    const active = value.allowedMaterials.length ? value.allowedMaterials : this.materials.map(pair => pair[0]);
    const next = (event.target as HTMLInputElement).checked ? [...active, id] : active.filter(item => item !== id);
    if (next.length) value.allowedMaterials = next;
    else (event.target as HTMLInputElement).checked = true;
  }
  alpha(value: ParanormalCampaignRules) {
    Object.assign(value, { initialLevel: 14, maximumLevel: 20, initialNex: Math.min(65, value.initialNex), creationNexLimit: 65,
      maximumNex: 99, initialRank: 'oficial-de-operacoes', extraParanormalPowers: 2,
      allowedMaterials: [...new Set([...value.allowedMaterials, ...this.materials.map(pair => pair[0])])],
      options: [...new Set([...value.options, 'nex-experiencia', 'combate-narrativo', 'municao', 'inspiracao-resoluta',
        'rituais-desconhecidos', 'estudos-todas', 'transcender-separado'])] });
    this.saved.set(false);
  }
  readonly restrictions = [
    { key: 'allowedClasses', label: 'Classes (combatente, especialista, ocultista, sobrevivente)' }, { key: 'allowedEquipment', label: 'Equipamentos permitidos' },
    { key: 'allowedMaterials', label: 'Materiais permitidos' }, { key: 'allowedOrigins', label: 'Origens permitidas' },
    { key: 'allowedPaths', label: 'Trilhas permitidas' }, { key: 'approvalRequired', label: 'Conteúdo sujeito a aprovação' }
  ] as const;
  readonly groups = this.restrictions.filter(item => item.key !== 'allowedMaterials');
  category: typeof this.groups[number]['key'] = 'allowedOrigins';
  term = '';
  page = 1;
  searching = signal(false);
  matches = signal<{id: string; name: string; source: string}[]>([]);
  more = signal(false);
  private pending?: Subscription;
  private destroyRef = inject(DestroyRef);
  search(page = 1) {
    this.pending?.unsubscribe();
    this.page = page;
    this.searching.set(true);
    this.matches.set([]);
    this.more.set(false);
    this.pending = timer(180).pipe(
      switchMap(() => this.api.restrictionContent(this.campaignId, this.category, this.term, page)),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.searching.set(false))
    ).subscribe({
      next: data => { this.matches.set(data.items); this.more.set(data.more); },
      error: error => this.error.set(apiError(error))
    });
  }
  choose(id: string) {
    if (!this.settings || !this.canEdit) return;
    const list = this.settings[this.category];
    this.settings[this.category] = list.includes(id) ? list.filter(key => key !== id) : [...list, id];
    this.saved.set(false);
  }
  ngOnInit() {
    this.api.paranormalCampaignRules(this.campaignId).subscribe({
      next: doc => { this.revision = doc.revision; this.document.set(doc.settings); },
      error: error => this.error.set(apiError(error))
    });
  }
  toggle(key: string, event: Event) {
    if (!this.settings || !this.canEdit) return;
    const checked = (event.target as HTMLInputElement).checked;
    const counterpart = key === 'aprendizado-lento' ? 'aprendizado-em-campo' : key === 'aprendizado-em-campo' ? 'aprendizado-lento' : null;
    const options = this.settings.options.filter(option => option !== key && (!checked || option !== counterpart));
    this.settings.options = checked ? [...options, key] : options;
  }
  list(key: typeof this.restrictions[number]['key'], event: Event) {
    if (!this.settings || !this.canEdit) return;
    this.settings[key] = [...new Set((event.target as HTMLInputElement).value.split(',').map(item => item.trim()).filter(Boolean))];
  }
  approve(input: HTMLInputElement) {
    if (!this.canEdit || !this.settings) return;
    const id = input.value.trim().toLowerCase();
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)) {
      this.error.set('Informe um identificador de versão válido.'); return;
    }
    this.settings.approvedReleases = [...new Set([...this.settings.approvedReleases, id])];
    input.value = ''; this.saved.set(false); this.error.set('');
  }
  removeApproval(id: string) {
    if (!this.canEdit || !this.settings) return;
    this.settings.approvedReleases = this.settings.approvedReleases.filter(key=>key !== id);
    this.saved.set(false);
  }
  save() {
    if (this.busy() || !this.canEdit || !this.settings) return;
    this.busy.set(true); this.error.set(''); this.saved.set(false);
    this.api.saveParanormalCampaignRules(this.campaignId, this.revision, this.settings)
      .pipe(finalize(() => this.busy.set(false))).subscribe({
        next: doc => { this.revision = doc.revision; this.document.set(doc.settings); this.saved.set(true); },
        error: error => this.error.set(apiError(error))
      });
  }
}
