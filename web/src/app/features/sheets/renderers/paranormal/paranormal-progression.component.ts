import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, Output, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { ApiService, Character, apiError } from '../../../../api';
import type { Advancement, ParanormalProgression } from '../../rules/d20-rule-roll-context';

@Component({
  selector: 'app-paranormal-progression',
  imports: [CommonModule, FormsModule],
  template: `
    @if (model && character.canEdit && (model.survivorStage ? isMaster && (model.survivorStage < 5 || model.specialTraining?.length) : !model.independentNex || isMaster)) {
      <details class="progression-tools">
        <summary>Prévia de evolução · {{model.survivorStage ? 'estágio ' + model.survivorStage : 'nível ' + model.level}} · NEX {{model.nex}}%</summary>
        <div class="progression-grid">
          @if (model.specialTraining?.length) {
            <label>Destino<select [(ngModel)]="special" (ngModelChange)="plan.set(null)" [ngModelOptions]="standalone">
              <option value="">Manter Sobrevivente</option>
              @for (choice of model.specialTraining; track choice.value) {
                <option [value]="choice.value">Treinamento especial · {{choice.label}}</option>
              }
            </select></label>
          }
          @if (!special) {
          <label>{{model.survivorStage ? 'Próximo estágio após a missão' : model.independentNex ? 'Novo nível' : 'Novo NEX (%)'}}
            <input type="number" [(ngModel)]="target" (ngModelChange)="plan.set(null)" [ngModelOptions]="standalone"
              min="1" [max]="model.survivorStage ? model.survivorStage + 1 : model.independentNex ? 20 : 99">
          </label>
          }
          <button type="button" [disabled]="!available() || (!special && (!target || model.survivorStage === 5))" (click)="preview()">Revisar evolução</button>
        </div>
        @if (plan(); as next) {
          <p>{{next.survivorStage ? 'Estágio ' + next.survivorStage : 'Nível ' + next.level}} · NEX {{next.nex}}%</p>
          @if (next.baseResources; as base) {
            <p>Referência após evolução · PV {{base.pv}} · PE {{base.pe}} · SAN {{base.san}}
              @if (next.determination) { · PD {{next.determination}} }
            </p>
          }
          <p>Aumentos disponíveis · {{next.attributeProgression?.availableLevels?.join(', ') || 'Nenhum'}}</p>
          <p>Vagas de classe · {{next.benefits?.slots?.join(', ') || 'Nenhuma'}} · Gratuitos {{next.benefits?.freeRemaining}}</p>
          @for (stage of next.training; track stage.level) {
            <p>Perícias · {{stage.level || 'Inicial'}} · {{stage.budget - stage.used}} disponíveis</p>
          }
          @for (skill of next.benefits?.skills; track $index) { <div>{{skill.level}} · {{skill.name}}</div> }
          @for (slot of next.rituals?.classSlots; track slot.level) {
            <div>Nível {{slot.level}} · {{slot.remaining}} ritual(is) até {{slot.maximumCircle}}º círculo</div>
          }
          <p>{{next.message}}</p>
          <p>Máximos a salvar · PV {{character.maxHealth}} → {{next.maxHealth}} · PE {{character.maxMana}} → {{next.maxMana}} · SAN {{character.maxSanity}} → {{next.maxSanity}}</p>
          <small>Os saldos atuais e máximos personalizados são mantidos. Confira as referências na edição da ficha.</small>
          <button type="button" [disabled]="!available() || next.version !== character.version" (click)="confirmAdvance(next)">Confirmar evolução</button>
        }
      </details>
    }
    @if (model?.attributeProgression; as attributes) {
      <details class="progression-tools">
        <summary>Distribuição e aumentos de atributo</summary>
        @if (!attributes.initial) {
          <p>Distribua 9 pontos, com valores de 0 a 3 e no máximo um atributo em 0.</p>
          @if (character.canEdit) {
            <div class="progression-grid">
              @for (item of attributesList; track item.key) {
                <label>{{ item.label }}<input type="number" min="0" max="3" [(ngModel)]="initial[item.key]" [ngModelOptions]="standalone"></label>
              }
            </div>
            <p role="status">{{ initialTotal() }} de 9 pontos distribuídos.</p>
            <button type="button" [disabled]="!available() || !validInitial()" (click)="run('attributes-assign')">Registrar atributos iniciais</button>
          }
        } @else {
          <dl class="progression-grid">
            @for (item of attributesList; track item.key) {
              <div><dt>{{ item.label }} inicial</dt><dd>{{ attributes.initial[item.key] }}</dd></div>
            }
          </dl>
          @if (character.canEdit && attributes.availableLevels.length && canAdvance()) {
            <div class="progression-grid">
              <label>Marco de atributo<select [(ngModel)]="milestone" [ngModelOptions]="standalone"><option [ngValue]="0">Escolher</option>
                @for (level of attributes.availableLevels; track level) { <option [ngValue]="level">{{ model?.survivorStage ? 'Estágio' : 'Nível' }} {{ level }}</option> }
              </select></label>
              <label>Atributo a aumentar<select [(ngModel)]="attribute" [ngModelOptions]="standalone">
                @for (item of attributesList; track item.key) { <option [value]="item.key">{{ item.label }}</option> }
              </select></label>
            </div>
            <button type="button" [disabled]="!available() || !attributes.availableLevels.includes(milestone)" (click)="run('attribute-increase', milestone, attribute)">Registrar aumento</button>
          }
        }
      </details>
    }
    @if (model?.training; as training) {
      <details class="progression-tools" [attr.open]="trainingExpanded ? '' : null" (toggle)="trainingExpanded = $any($event.target).open">
        <summary>Treinamento de perícias</summary>
        @if (!training.registered && character.canEdit) {
          @if (training.origins.length) {
            <label>Buscar origem<input type="search" [(ngModel)]="originQuery" [ngModelOptions]="standalone"></label>
            <label>Origem para o treinamento
              <select [(ngModel)]="originId" (ngModelChange)="originSkills = ['', '']" [ngModelOptions]="standalone">
                <option value="">{{ training.manualOrigin ? 'Perícias confirmadas pela mesa' : 'Escolher origem' }}</option>
                @for (material of originMaterials; track material.id) {
                  <optgroup [label]="material.label">
                    @for (origin of training.origins; track origin.value) {
                      @if (origin.material === material.id && matchesOrigin(origin)) {
                        <option [value]="origin.value" [disabled]="origin.masterOnly && !isMaster && !!character.campaignId">
                          {{ origin.label }}{{ origin.masterOnly && character.campaignId ? ' (confirmação do mestre)' : '' }}
                        </option>
                      }
                    }
                  </optgroup>
                }
              </select>
            </label>
          }
          @if (originDetails(); as details) {
            <p><strong>{{ details.power }}</strong> · Estudos do Outro Lado, Origens
              <span *ngIf="details.effort"> · {{ details.effort }} PE</span>
              <span *ngIf="details.limit"> · 1 por {{ details.limit }}</span>
              <span *ngIf="details.bonus"> · +{{ details.bonus }}</span>
              <br>{{ details.context }}</p>
          }
          <fieldset class="progression-grid">
            <legend>Perícias da origem</legend>
            @for (group of originGroups(); track $index; let slot = $index) {
              @if (group.length === 1) {
                <p>{{ group[0].label }}</p>
              } @else {
                <label>Perícia de origem {{ slot + 1 }}
                  <select [(ngModel)]="originSkills[slot]" [ngModelOptions]="standalone">
                    <option value="">Escolher</option>
                    @for (skill of group; track skill.value) { <option [value]="skill.value">{{ skill.label }}</option> }
                  </select>
                </label>
              }
            }
          </fieldset>
          @if (training.classSkills.length) {
            <fieldset class="progression-grid">
              <legend>Perícias da classe</legend>
              @for (group of training.classSkills; track $index; let slot = $index) {
                @if (group.length === 1) {
                  <p>{{ group[0].label }}</p>
                } @else {
                  <label>Grupo {{ slot + 1 }}
                    <select [(ngModel)]="classSkills[slot]" [ngModelOptions]="standalone">
                      <option value="">Escolher</option>
                      @for (skill of group; track skill.value) { <option [value]="skill.value">{{ skill.label }}</option> }
                    </select>
                  </label>
                }
              }
            </fieldset>
          }
          <fieldset>
            <legend>Escolhas livres</legend>
            <p role="status">{{ freeCount() }} de {{ freeBudget() }} perícias selecionadas.</p>
            <div class="progression-grid">
              @for (skill of training.skills; track skill.value) {
                <label class="check"><input type="checkbox" [checked]="freeSkills.includes(skill.value) && !fixedSkills().includes(skill.value)"
                  [disabled]="fixedSkills().includes(skill.value)"
                  (change)="setFreeSkill(skill.value, $any($event.target).checked)">{{ skill.label }}</label>
              }
            </div>
          </fieldset>
          <button type="button" [disabled]="!available() || !canRegisterTraining()" (click)="run('training-initial')">Registrar perícias iniciais</button>
        } @else if (training.registered && character.canEdit) {
          <div class="progression-grid">
            <label>Marco de treinamento
              <select [(ngModel)]="trainingLevel" [ngModelOptions]="standalone" (ngModelChange)="trainingSkill = ''">
                @for (stage of training.stages; track stage.level) {
                  <option [ngValue]="stage.level">{{ stage.level === 0 ? 'Treinamentos adicionais' : model?.independentNex ? 'Nível ' + stage.level : 'NEX ' + stage.level * 5 + '%' }} · {{ stage.budget - stage.used }} restantes</option>
                }
              </select>
            </label>
            <label>Perícia
              <select [(ngModel)]="trainingSkill" [ngModelOptions]="standalone">
                <option value="">Escolher</option>
                @for (skill of trainingStage()?.eligible ?? []; track skill.value) { <option [value]="skill.value">{{ skill.label }}</option> }
              </select>
            </label>
          </div>
          <button type="button" [disabled]="!available() || !trainingSkill || (trainingStage()?.budget ?? 0) <= (trainingStage()?.used ?? 0)"
            (click)="run('training-advance', trainingLevel, trainingSkill)">Registrar graduação</button>
        }
        @if (training.ranks.length) {
          <dl class="progression-grid">
            @for (rank of training.ranks; track rank.key) { <div><dt>{{ rank.label }}</dt><dd>+{{ rank.bonus }}</dd></div> }
          </dl>
        }
      </details>
    }
    @if (model?.mastery; as mastery) {
      @if (mastery.defenseBonus || mastery.pushSquares || mastery.extraMoveMetres || mastery.advancedAllies || mastery.intellectChoices.length || mastery.intellectSkill) {
        <details class="progression-tools">
          <summary>Atingindo 5 em um atributo</summary>
          @if (mastery.defenseBonus) { <p>Vigor concede +{{ mastery.defenseBonus }} à Defesa efetiva.</p> }
          @if (mastery.pushSquares) { <p>Força permite empurrar até {{ mastery.pushSquares }} quadrados após um acerto corpo a corpo confirmado.</p> }
          @if (mastery.extraMoveMetres) { <p>Agilidade permite uma ação de movimento adicional por rodada, até {{ mastery.extraMoveMetres }} m.</p> }
          @if (mastery.advancedAllies) { <p>Presença permite {{ mastery.advancedAllies }} Aliados Avançados escolhidos pela mesa.</p> }
          @if (mastery.intellectSkill) { <p>Perícia escolhida para Intelecto: {{ mastery.intellectSkill }}.</p> }
          @if (isMaster && character.canEdit && mastery.intellectChoices.length) {
            <label>Perícia de Intelecto
              <select [(ngModel)]="masterySkill" [ngModelOptions]="standalone">
                <option value="">Escolher</option>
                @for (skill of mastery.intellectChoices; track skill.value) { <option [value]="skill.value">{{ skill.label }}</option> }
              </select>
            </label>
            <button type="button" [disabled]="!available() || !masterySkill" (click)="run('estudos-intellect-skill', 0, masterySkill)">Confirmar perícia de Intelecto</button>
          }
        </details>
      }
    }
    @if (model?.languages; as languages) {
      <details class="progression-tools">
        <summary>Idiomas</summary>
        <p>{{ languages.budget - languages.spent }} pontos disponíveis de {{ languages.budget }}.</p>
        <dl class="progression-grid">
          @for (entry of languages.entries; track entry.nome) {
            <div><dt><button type="button" class="text-link" (click)="select(entry.nome, entry.familia)">{{ entry.nome }}</button></dt>
            <dd>{{ grades[entry.nativo ? 4 : entry.pagos + entry.estudados] }} @if (entry.sucessos) { · {{ entry.sucessos }} sucessos no estudo }</dd></div>
          }
        </dl>
        @if (character.canEdit) {
          @if (isMaster && languages.budget === 0) {
            <label>Intelecto permanente para abrir o saldo<input type="number" min="0" max="20" [(ngModel)]="intellect" [ngModelOptions]="standalone"></label>
            <button type="button" [disabled]="!available()" (click)="run('language-budget', intellect)">Abrir saldo</button>
          }
          @if (isMaster && languages.budget > 0) {
            <button type="button" class="text-link" [disabled]="!available()" (click)="run('language-permanent-intellect')">Registrar +3 pontos por aumento permanente de outra fonte</button>
          }
          <div class="progression-grid">
            <label>Idioma<input maxlength="80" [(ngModel)]="language.name" [ngModelOptions]="standalone"></label>
            <label>Família linguística<input maxlength="80" [(ngModel)]="language.family" [ngModelOptions]="standalone" placeholder="Em branco para idiomas isolados"></label>
            <label>Grau a comprar<select [(ngModel)]="grade" [ngModelOptions]="standalone">
              @for (rank of [1, 2, 3, 4]; track rank) { <option [ngValue]="rank">{{ grades[rank] }}</option> }
            </select></label>
            <label>DT do teste<select [(ngModel)]="difficulty" [ngModelOptions]="standalone">
              @for (value of [10, 15, 20, 25, 30, 35, 40]; track value) { <option [ngValue]="value">{{ value }}</option> }
            </select></label>
          </div>
          <div class="form-actions">
            @if (isMaster || !hasNative(languages.entries)) {
              <button type="button" [disabled]="!languageReady()" (click)="run('language-native')">Registrar idioma nativo</button>
            }
            <button type="button" [disabled]="!languageReady() || languages.spent >= languages.budget" (click)="run('language-buy', grade)">Comprar grau</button>
          </div>
          <label class="check"><input type="checkbox" [(ngModel)]="language.paranormal" [ngModelOptions]="standalone">Idioma paranormal</label>
          <label class="check"><input type="checkbox" [(ngModel)]="language.reference" [ngModelOptions]="standalone">Referência ou material de estudo disponível</label>
          <label class="check"><input type="checkbox" [(ngModel)]="language.related" [ngModelOptions]="standalone">A mesa confirmou o parentesco linguístico</label>
          <label class="check"><input type="checkbox" [(ngModel)]="language.tutor" [ngModelOptions]="standalone">A mesa concedeu +5 por instrução fluente ou nativa</label>
          <div class="form-actions">
            <button type="button" [disabled]="!languageReady()" (click)="run('language-test', difficulty)">Rolar teste de idioma</button>
            <button type="button" [disabled]="!languageReady() || !language.reference" (click)="run('language-study')">Rolar estudo no interlúdio</button>
            <button type="button" [disabled]="!languageReady() || !language.reference" (click)="run('language-study-success')">Confirmar sucesso de estudo</button>
          </div>
        }
      </details>
    }
    @if (message()) { <p role="status">{{ message() }}</p> }
    @if (error()) { <p role="alert" class="form-error">{{ error() }}</p> }
    @for (roll of rolls(); track $index) {
      <p><code>{{ roll.expression }} [{{ roll.rolls.join(', ') }}] = {{ roll.total }}</code></p>
    }
  `,
  styles: [`
    .progression-tools { padding: 12px; margin-block: 12px; border: 1px solid var(--border); }
    .progression-grid { display: grid; grid-template-columns: repeat(auto-fit,minmax(130px,1fr)); gap: 10px; margin-block: 10px; }
    label { display: grid; gap: 4px; } label.check { display: flex; align-items: center; margin-block: 6px; }
    label.check input { width: auto; margin: 0 8px 0 0; } dd { margin-inline-start: 0; }
    fieldset { min-inline-size: 0; margin: 0 0 10px; }
  `]
})
export class ParanormalProgressionComponent implements OnChanges {
  @Input({ required: true }) character!: Character;
  @Input() model: ParanormalProgression | null = null;
  @Input() ready = false;
  @Input() isMaster = false;
  @Input() visibility: 'campaign' | 'private' = 'campaign';
  @Output() applied = new EventEmitter<Character>();
  @Output() working = new EventEmitter<boolean>();
  private readonly api = inject(ApiService);
  readonly attributesList = [
    { key: 'agilidade', label: 'Agilidade' }, { key: 'forca', label: 'Força' }, { key: 'intelecto', label: 'Intelecto' },
    { key: 'presenca', label: 'Presença' }, { key: 'vigor', label: 'Vigor' }
  ];
  readonly grades = ['Inexperiente', 'Novato', 'Intermediário', 'Fluente', 'Nativo'];
  readonly standalone = { standalone: true };
  readonly message = signal('');
  readonly error = signal('');
  readonly busy = signal(false);
  readonly rolls = signal<{ expression: string; rolls: number[]; total: number }[]>([]);
  special = '';
  target = 0;
  readonly plan = signal<Advancement | null>(null);
  preview() {
    if (!this.available()) return;
    this.error.set(''); this.plan.set(null); this.busy.set(true);
    this.api.previewAdvancement(this.character.id,this.special ? 5 : this.target,this.special).pipe(finalize(()=>this.busy.set(false))).subscribe({
      next: plan => { if ((plan.option ?? '') === this.special && (this.special || this.target === plan.target) && plan.version === this.character.version) this.plan.set(plan); },
      error: error => this.error.set(apiError(error))
    });
  }
  confirmAdvance(plan: Advancement) {
    if (this.plan() !== plan || plan.version !== this.character.version) return;
    this.run(plan.action,plan.target,plan.option,plan.campaignRulesRevision);
  }
  initial: Record<string, number> = {};
  attribute = 'agilidade';
  milestone = 0;
  intellect = 0;
  grade = 1;
  difficulty = 15;
  language = { name: '', family: '', reference: false, related: false, tutor: false, paranormal: false };
  private initializedFor = '';
  trainingExpanded = false;
  readonly originMaterials = [
    {id: 'ordem-1.3', label: 'Livro de Regras'}, {id: 'sobrevivendo-1.3', label: 'Sobrevivendo ao Horror'},
    {id: 'estudos-outro-lado', label: 'Estudos do Outro Lado'}
  ];
  originId = '';
  originSkills = ['', ''];
  classSkills: string[] = [];
  freeSkills: string[] = [];
  trainingLevel = 0;
  trainingSkill = '';
  masterySkill = '';
  ngOnChanges() {
    if (this.plan()?.version !== this.character.version) this.plan.set(null);
    if (this.character.id === this.initializedFor) return;
    this.initializedFor = this.character.id;
    this.originId = ''; this.originSkills = ['', '']; this.classSkills = []; this.freeSkills = [];
    this.special = '';
    this.trainingLevel = 0; this.trainingSkill = ''; this.masterySkill = ''; this.trainingExpanded = false;
    for (const item of this.attributesList) {
      const value = this.character.fields[item.key];
      this.initial[item.key] = typeof value === 'number' ? value : 1;
    }
    this.intellect = this.initial['intelecto'];
  }
  initialTotal() { return Object.values(this.initial).reduce((sum, value) => sum + Number(value || 0), 0); }
  validInitial() {
    const values = Object.values(this.initial);
    return this.initialTotal() === 9 && values.every(value => Number.isInteger(value) && value >= 0 && value <= 3) &&
      values.filter(value => value === 0).length <= 1;
  }
  canAdvance() { return !!this.model?.survivorStage || ['combatente', 'especialista', 'ocultista'].some(value => value === (this.character.fields['classe_regra'] || String(this.character.fields['classe']).toLowerCase())); }
  available() { return this.character.canEdit && this.ready && !this.busy(); }
  languageReady() { return this.available() && this.language.name.trim().length >= 2 && !this.language.paranormal; }
  hasNative(entries: { nativo: boolean }[]) { return entries.some(entry => entry.nativo); }
  select(name: string, family: string) { this.language.name = name; this.language.family = family; this.language.paranormal = false; }
  classSelections() {
    return (this.model?.training?.classSkills ?? []).map((group, index) => group.length === 1 ? group[0].value : this.classSkills[index] || '');
  }
  originQuery = '';
  private readonly changeDetector = inject(ChangeDetectorRef);
  selectOrigin(id: string) {
    const origin = this.model?.training?.origins.find(item => item.value === id);
    if (!origin || this.model?.training?.registered || (origin.masterOnly && !this.isMaster && this.character.campaignId)) return;
    if (this.originId !== id) this.originSkills = ['', ''];
    this.originId = id;
    this.trainingExpanded = true;
    this.changeDetector.markForCheck();
  }
  matchesOrigin(origin: { value: string; label: string; details?: { power: string } | null }) {
    const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    return origin.value === this.originId || normalize(origin.label + ' ' + (origin.details?.power ?? '')).includes(normalize(this.originQuery.trim()));
  }
  originDetails() { return this.model?.training?.origins.find(item => item.value === this.originId)?.details; }
  originGroups() {
    const training = this.model?.training;
    const origin = training?.origins.find(item => item.value === this.originId);
    return origin?.slots ?? (training?.manualOrigin ? [training.skills, training.skills] : []);
  }
  originSelections() {
    return this.originGroups().map((group, index) => group.length === 1 ? group[0].value : this.originSkills[index] || '');
  }
  fixedSkills() { return [...this.originSelections(), ...this.classSelections()].filter(Boolean); }
  freeChoices() { return this.freeSkills.filter(skill => !this.fixedSkills().includes(skill)); }
  freeCount() { return this.freeChoices().length; }
  freeBudget() {
    const fixed = this.fixedSkills();
    return (this.model?.training?.initialChoices ?? 0) + fixed.length - new Set(fixed).size;
  }
  canRegisterTraining() {
    const origin = this.originSelections();
    return origin.every(Boolean) && new Set(origin).size === 2 &&
      this.classSelections().every(Boolean) && this.freeCount() === this.freeBudget();
  }
  setFreeSkill(skill: string, checked: boolean) {
    this.freeSkills = checked ? [...this.freeSkills, skill] : this.freeSkills.filter(value => value !== skill);
  }
  trainingStage() { return this.model?.training?.stages.find(stage => stage.level === this.trainingLevel); }
  run(action: string, amount = 0, option: string | null = null, rulesRevision?: number) {
    if (!this.available()) return;
    this.busy.set(true); this.working.emit(true); this.message.set(''); this.error.set(''); this.rolls.set([]);
    this.api.applyCharacterRule(this.character.id, this.character.version, {
      action, amount, option, rulesRevision, visibility: this.visibility,
      initialAttributes: action === 'attributes-assign' ? this.initial : undefined,
      language: action.startsWith('language-') ? this.language : undefined,
      training: action === 'training-initial' ? { origin: this.originSelections(), class: this.classSelections(), choices: this.freeChoices(), originId: this.originId || undefined } : undefined
    }).pipe(finalize(() => { this.busy.set(false); this.working.emit(false); })).subscribe({
      next: result => { this.message.set(result.message); this.rolls.set(result.rolls); this.trainingSkill = ''; this.applied.emit(result.character); },
      error: error => this.error.set(apiError(error))
    });
  }
}
