import { Component, EventEmitter, Input, OnDestroy, OnInit, Output, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subscription, finalize, switchMap, timer } from 'rxjs';
import { ApiService, apiError } from '../../api';
import { Draft, GuideOptions, PickAt, Proposal, matchesClass, requirement, searchKey } from '../../core/models/agent-guide';

@Component({
  selector: 'app-agent-guide', imports: [FormsModule], templateUrl: './agent-guide.component.html',
  styles: [`
    :host { display:block; min-width:0 }
    .panel-heading { margin:0; padding-block:0 .5rem }
    .flow.draft-status { margin-block:0; justify-content:space-between }
    .steps { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,8.5rem),1fr)); gap:.25rem }
    .steps button { border:1px solid var(--border); min-width:0; display:flex; align-items:center; gap:.375rem; text-align:left;
      padding:.4rem; border-radius:.4rem; color:var(--muted); background:var(--surface); }
    .steps button[aria-current] { color:var(--text); box-shadow:inset 0 0 0 2px var(--accent) }
    .steps strong { font-size:.875rem; display:block; color:inherit }
    .steps small { display:block; font-size:.75rem }
    .steps b { font-variant-numeric:tabular-nums; font-size:.875rem }
    .preview { background:var(--surface); padding:.5rem; border-radius:.4rem; margin-block:.5rem }
    .preview summary { cursor:pointer; font-weight:600 }
    @media(max-width:480px) {
      .steps { grid-template-columns:repeat(2,minmax(0,1fr)) }
      .steps button { min-height:44px; padding:.25rem }
    }
    .flow { display:flex; flex-wrap:wrap; gap:.5rem; align-items:center; margin-block:.8rem }
    .grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,9rem),1fr)); gap:.65rem }
    fieldset { min-width:0; border:0; padding:0; margin:1rem 0 }
    legend { font-size:1.15rem; font-weight:650; margin-block:.5rem }
    .stats { padding:.6rem; border-block:1px solid var(--border); font-variant-numeric:tabular-nums }
    .results { max-height:22rem; overflow:auto; margin-block:.6rem }
    .results button { display:flex; justify-content:space-between; flex-wrap:wrap; gap:.3rem; padding:.65rem .35rem;
      text-align:left; width:100%; border-bottom:1px solid var(--border); overflow-wrap:anywhere }
    button:hover, [aria-pressed=true] { color:var(--accent); background:color-mix(in srgb,var(--accent) 10%,transparent) }
    input,select { max-width:100%; min-width:0 }
    small { color:var(--muted) }
    button { min-height:2.5rem }
    section { overflow-wrap:anywhere }
  `]
})
export class AgentGuideComponent implements OnInit, OnDestroy {
  @Input({required:true}) systemId!: string;
  @Input() campaignId: string | null = null;
  @Input() initialName = '';
  @Output() back = new EventEmitter<void>();
  private api = inject(ApiService);
  private router = inject(Router);
  private pending?: Subscription;
  readonly steps = ['Identidade', 'Atributos', 'Origem', 'Perícias', 'Trilha', 'Poderes', 'Rituais', 'Equipamentos', 'Paranormal', 'Revisão'];
  readonly attributes = ['agilidade','forca','intelecto','presenca','vigor'];
  readonly labels = ['Agilidade','Força','Intelecto','Presença','Vigor'];
  readonly options = signal<GuideOptions | null>(null);
  readonly preview = signal<Proposal | null>(null);
  readonly error = signal('');
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly requirement = requirement;
  draft: Draft = { name:'', portraitUrl:'', appearance:'', classId:'', nex:5,
    attributes:{ agilidade:1, forca:1, intelecto:1, presenca:1, vigor:1 }, increases:[], studies:[],
    training:{originId:'', origin:[], class:[], choices:[]}, path:'', powers:[], rituals:[], equipment:[], equipWeapons:true, affinity:'' };
  step = 0;
  query = '';
  source = '';
  stage = 0;
  status = '';
  private get key() { return ['agent.v1',this.api.user()?.id,this.campaignId,this.systemId].join('.'); }
  private catalogue?: Subscription;
  refreshing = signal(false);
  ngOnInit() {
    this.draft.name = this.initialName;
    try {
      const saved = localStorage.getItem(this.key);
      if (saved) {
        const previous: Draft = JSON.parse(saved);
        if (previous?.attributes && previous.training && Array.isArray(previous.equipment)) {
          this.draft = previous;
          this.draft.studies ??= [];
          this.status = 'Rascunho recuperado neste navegador.';
        }
      }
    } catch { this.status = 'Não foi possível ler o rascunho.'; }
    if (this.campaignId) delete this.draft.personal;
    else if (!Array.isArray(this.draft.personal?.options)) this.draft.personal = {options:[],level:1,rank:'recruta'};
    this.reloadOptions();
  }
  reloadOptions() {
    this.catalogue?.unsubscribe();
    this.pending?.unsubscribe();
    this.preview.set(null); this.error.set(''); this.refreshing.set(true);
    this.catalogue = this.api.guideOptions(this.systemId,this.campaignId,this.draft.personal?.options)
      .pipe(finalize(()=>this.refreshing.set(false))).subscribe({
        next: options => {
          this.options.set(options);
          if (!this.draft.classId) {
            this.draft.classId = options.classes[0]?.value ?? '';
            this.draft.nex = this.survivor() ? 0 : options.initialNex;
          }
          if (this.points() === this.initialPoints()) this.update();
        }, error: e => this.error.set(apiError(e))
      });
  }
  option(key: string, checked: boolean) {
    const profile = this.draft.personal;
    if (!profile) return;
    const horror = 'sobrevivendo-1.3';
    const dependent = ['nex-experiencia','determinacao','atributos-negativos','rituais-desconhecidos','combate-narrativo','perseguicoes'];
    const keys = new Set(profile.options);
    if (checked) {
      keys.add(key);
      if (dependent.includes(key)) keys.add(horror);
    } else {
      keys.delete(key);
      if (key === horror) for (const choice of dependent) keys.delete(choice);
    }
    profile.options = [...keys];
    if (!keys.has('nex-experiencia')) profile.level = 1;
    this.source = '';
    this.persistDraft();
    this.reloadOptions();
  }
  rankLabel() { return this.options()?.ranks.find(r=>r.value===this.draft.personal?.rank)?.label ?? this.options()?.rank; }
  ngOnDestroy() { this.pending?.unsubscribe(); this.catalogue?.unsubscribe(); }
  discard() {
    if (!confirm('Descartar o rascunho deste personagem neste navegador?')) return;
    try { localStorage.removeItem(this.key); this.back.emit(); }
    catch { this.error.set('Não foi possível apagar o rascunho local.'); }
  }
  readonly visitedSteps = new Set<number>();
  classLabel() { return this.options()?.classes.find(item => item.value === this.draft.classId)?.label; }
  stepState(index: number) {
    if (index === this.step) return 'Atual';
    if (index === 0 && (!this.availableClass() || this.draft.name.trim().length < 2)) return 'Pendente';
    if (index === 1 && this.points() !== this.initialPoints()) return 'Ajustar pontos';
    if (index === 2 && !this.draft.training.originId && !this.survivor()) return 'Pendente';
    if (index === 9 && this.preview()?.conflicts.length) return 'Revisar escolhas';
    return this.visitedSteps.has(index) ? 'Visitada' : 'A revisar';
  }
  go(step: number) {
    this.visitedSteps.add(this.step);
    this.step = step;
    this.query = this.source = '';
    this.stage = 0;
    this.update();
  }
  milestones() {
    const available = this.preview()?.progression.attributeProgression?.availableLevels ?? [];
    return [...(this.preview()?.milestones ?? available)];
  }
  availableClass() { return this.options()?.classes.some(c => c.value === this.draft.classId); }
  survivor() { return this.draft.classId === 'sobrevivente'; }
  initialPoints() { return this.survivor() ? 8 : 9; }
  changeClass() {
    if (this.survivor()) this.draft.nex = 0;
    else if (this.draft.nex === 0) this.draft.nex = this.options()?.initialNex || 5;
    this.update();
  }
  points() { return Object.values(this.draft.attributes).reduce((n,v) => n + (v || 0), 0); }
  matches(name: string, material: string) { return (!this.source || this.source === material) && searchKey(name).includes(searchKey(this.query)); }
  paths() { return this.options()!.choices.paths.filter(p => p.classId === this.draft.classId && this.matches(p.name,p.material)); }
  powers() { return this.options()!.choices.powers.filter(p => p.id !== 'op-transcender' && (this.stage === 0 ? p.paranormal : !p.paranormal || this.preview()?.progression.benefits?.canTranscend) && matchesClass(p,this.draft.classId) &&
    !this.draft.powers.some(x => x.id === p.id) && this.matches(p.name + ' ' + p.group,p.material)); }
  rituals() {
    const slot = this.preview()?.progression.rituals?.classSlots.find(s => s.level === this.stage);
    return this.options()!.rituals.filter(r => slot && r.circle <= slot.maximumCircle &&
      !this.draft.rituals.some(item => item.id === r.id) && this.matches(r.name + ' ' + r.element, r.material));
  }
  pick(list: PickAt[], id: string) { list.push({id,stage:this.stage}); this.stage = 0; this.update(); }
  studies() {
    return this.options()!.choices.studies.filter(entry =>
      this.matches(entry.name + ' ' + entry.kind, 'estudos-outro-lado') && !this.draft.studies.includes(entry.id));
  }
  label(id: string) {
    const o = this.options()!;
    return o.choices.powers.find(p => p.id === id)?.name ?? o.rituals.find(p => p.id === id)?.name ??
      o.equipment.find(e => e.id === id)?.label ?? o.choices.paths.find(p => p.id === id)?.name ?? o.choices.studies.find(s => s.id === id)?.name ?? id;
  }
  origin() { return this.preview()?.training.origins.find(o => o.value === this.draft.training.originId); }
  changeOrigin(id: string) {
    this.draft.training.originId = id;
    this.draft.training.origin = this.origin()?.slots.map(s => s.length === 1 ? s[0].value : '') ?? [];
    this.update();
  }
  fixed() { return [...this.draft.training.origin,...this.draft.training.class].filter(Boolean); }
  budget() { return (this.preview()?.training.initialChoices ?? 0) + this.fixed().length - new Set(this.fixed()).size; }
  toggleSkill(id: string) {
    const skills = this.draft.training.choices;
    this.draft.training.choices = skills.includes(id) ? skills.filter(k => k !== id) : [...skills,id];
    this.update();
  }
  private request() {
    const {revision,rulesRevision} = this.options()!;
    return {systemId:this.systemId, campaignId:this.campaignId, revision, rulesRevision, draft:this.draft};
  }
  private persistDraft() {
    try { localStorage.setItem(this.key, JSON.stringify(this.draft)); this.status = 'Rascunho salvo neste navegador.'; }
    catch { this.status = 'Armazenamento local indisponível.'; }
  }
  update() {
    this.pending?.unsubscribe();
    this.error.set('');
    this.persistDraft();
    if (this.points() !== this.initialPoints() || !Number.isInteger(this.draft.nex)) {
      this.preview.set(null);
      if (this.step >= 1) this.error.set('Informe o NEX e distribua os ' + this.initialPoints() + ' pontos de atributo.');
      return;
    }
    this.loading.set(true);
    this.pending = timer(180).pipe(switchMap(() => this.api.previewAgent(this.request())),finalize(() => this.loading.set(false))).subscribe({
      next: result => {
        this.preview.set(result);
        const t = this.draft.training;
        const selected = result.training.classSkills.map((group,i) => group.length === 1 ? group[0].value :
          group.find(s => s.value === t.class[i])?.value ?? '');
        if (selected.join('|') !== t.class.join('|') || selected.length !== t.class.length) {
          t.class = selected;
          this.update();
        }
      }, error: e => { this.preview.set(null); this.error.set(apiError(e)); }
    });
  }
  finish() {
    if (this.loading() || this.saving() || this.preview()?.conflicts.length !== 0 || this.step !== this.steps.length - 1) return;
    this.saving.set(true);
    this.api.createAgent(this.request()).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: c => { try { localStorage.removeItem(this.key); } catch { this.status = ''; } void this.router.navigate(['/characters', c.id]); },
      error: e => this.error.set(apiError(e))
    });
  }
}
