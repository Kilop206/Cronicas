import { CommonModule } from '@angular/common';
import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { ApiService, apiError } from '../../api';
import { ParanormalCampaignRules } from '../../core/models/paranormal-campaign-rules';

@Component({
  selector: 'app-paranormal-campaign-rules', imports: [CommonModule, FormsModule], template: `
    <details class="editor-panel"><summary>Regras de Ordem Paranormal 1.3</summary>
      <form *ngIf="settings as value" #form="ngForm" (ngSubmit)="save()">
        <fieldset [disabled]="busy() || !canEdit">
          <legend>Progressão da campanha</legend>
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
          <p>Informe identificadores separados por vírgulas. Origens e trilhas em branco deixam a seleção aberta.</p>
          <label *ngFor="let field of restrictions">{{field.label}}<input [name]="field.key" [ngModel]="value[field.key].join(', ')" (change)="list(field.key,$event)"></label>
          <label>Regras e aprovações da mesa<textarea name="customRules" [(ngModel)]="value.customRules" maxlength="4000" rows="4"></textarea></label>
        </fieldset>
        <button *ngIf="canEdit" class="button button-small" [disabled]="busy() || form.invalid">Salvar regras de Ordem</button>
      </form>
      <p *ngIf="error()" role="alert" class="form-error">{{error()}}</p>
      <p *ngIf="saved()" role="status">Regras da campanha salvas.</p>
    </details>`,
  styles: [`fieldset{margin-block:12px;padding:12px;border:1px solid var(--border);min-inline-size:0}summary{cursor:pointer;font-weight:600}.limits{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px}.check{display:flex;align-items:center;gap:8px}.check input{width:auto;margin:0}`]
})
export class ParanormalCampaignRulesComponent implements OnInit {
  @Input({ required: true }) campaignId!: string;
  @Input() canEdit = false;
  private api = inject(ApiService);
  private revision = 0;
  settings?: ParanormalCampaignRules;
  busy = signal(false);
  saved = signal(false);
  error = signal('');
  readonly ranks = [
    ['recruta', 'Recruta'], ['operador', 'Operador'], ['agente-especial', 'Agente especial'],
    ['oficial-de-operacoes', 'Oficial de operações'], ['agente-de-elite', 'Agente de elite']
  ];
  readonly core = [
    ['nex-experiencia', 'NEX e Experiência'], ['combate-narrativo', 'Combate Narrativo'],
    ['municao', 'Contagem de Munição'], ['inspiracao-resoluta', 'Inspiração Resoluta'],
    ['rituais-desconhecidos', 'Conjurando Rituais Desconhecidos'], ['guia-ameacas', 'Guia de Criação de Ameaças'], ['perseguicoes', 'Perseguições'],
    ['aprendizado-lento', 'Limites da Compreensão: aprendizado lento'],
    ['aprendizado-em-campo', 'Limites da Compreensão: aprendizado em campo'],
    ['estudos-todas', 'Todos os módulos de Estudos do Outro Lado']
  ];
  readonly studies = [
    ['atributos','Atributos'],['origens','Origens'],['idiomas','Idiomas'],['rituais','Rituais'],['ferimentos','Medicina e Ferimentos'],['toxicologia','Toxicologia'],
    ['implantes','Implantes e próteses'],['psicologia','Psicologia'],['engenharia','Engenharia'],['robotica','Robótica'],
    ['drones','Drones'],['vigilancia','Vigilância'],['invasao','Invasão'],['investigacao','Investigação'],
    ['interludio','Interlúdio'],['combate','Combate'],['passos-dano','Passos de Dano'],['interacao-social','Interação social'],['anomalias','Anomalias'],
    ['mutacoes','Mutações'],['enxertos','Enxertos'],['parasitas','Parasitas'],['simbiose','Simbiose'],
    ['cerimonias','Cerimônias'],['pactos','Pactos'],['membrana','Membrana'],['relogios','Relógios narrativos'],
    ['criaturas-adaptativas','Criaturas adaptativas']
  ].map(([key, label]) => ['estudos-' + key, label]);
  readonly restrictions = [
    { key: 'allowedMaterials', label: 'Materiais permitidos' }, { key: 'allowedOrigins', label: 'Origens permitidas' },
    { key: 'allowedPaths', label: 'Trilhas permitidas' }, { key: 'approvalRequired', label: 'Conteúdo sujeito a aprovação' }
  ] as const;
  ngOnInit() {
    this.api.paranormalCampaignRules(this.campaignId).subscribe({
      next: doc => { this.revision = doc.revision; this.settings = doc.settings; },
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
  save() {
    if (this.busy() || !this.canEdit || !this.settings) return;
    this.busy.set(true); this.error.set(''); this.saved.set(false);
    this.api.saveParanormalCampaignRules(this.campaignId, this.revision, this.settings)
      .pipe(finalize(() => this.busy.set(false))).subscribe({
        next: doc => { this.revision = doc.revision; this.settings = doc.settings; this.saved.set(true); },
        error: error => this.error.set(apiError(error))
      });
  }
}
