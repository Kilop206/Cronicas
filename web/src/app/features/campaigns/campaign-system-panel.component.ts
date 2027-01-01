import { CatalogItem, systemLabels } from '../rpg-systems/system-comparison';
import { CommonModule } from '@angular/common';
import { Component, Input, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService, apiError } from '../../api';
import { ParanormalCampaignRulesComponent } from './paranormal-campaign-rules.component';

@Component({ selector: 'app-campaign-system-panel', standalone: true, imports: [CommonModule, FormsModule, RouterLink, ParanormalCampaignRulesComponent], template: `
  <section class="editor-panel campaign-system-panel"><div class="panel-heading"><span>REGRAS DA CAMPANHA</span><h2>Sistema de fichas</h2></div>
    <p class="room-note">Sem sistema, cada ficha aceita campos livres. Um sistema seu pode definir campos, seções e layout. Dados existentes são preservados ao trocar a definição.</p>
    <label *ngIf="role === 'owner'">Sistema<select [(ngModel)]="selectedSystemId" name="system"><option value="">Ficha livre, sem sistema</option><optgroup label="Sistemas do Crônicas">
          @for (item of catalog(); track item.id) {
            @if (item.ownerId === null && !item.projectId) { <option [attr.data-template]="item.templateId" [value]="item.id">{{systemLabels().get(item.id)}}</option> }
          }
        </optgroup>
        <optgroup label="Sistemas da comunidade">
          @for (item of catalog(); track item.id) {
            @if (item.projectId) { <option [value]="item.id">{{systemLabels().get(item.id)}}</option> }
          }
        </optgroup>
        <optgroup label="Meus sistemas">
          @for (item of catalog(); track item.id) {
            @if (item.ownerId !== null) { <option [value]="item.id">{{systemLabels().get(item.id)}}</option> }
          }
        </optgroup></select></label>
    <button type="button" *ngIf="role === 'owner'" class="text-link" [disabled]="busy()" (click)="selectBase()">Selecionar base Crônicas · Ordem 1.3 v8</button>
    <p *ngIf="role === 'owner' && current()" class="room-note">Em uso: {{ current()?.name }}. A troca só ocorre ao aplicar. Revise as diferenças entre as edições antes de trocar.</p>
    <p *ngIf="role !== 'owner'">{{ current()?.name || 'Ficha livre' }}</p>
    <div class="form-actions"><button *ngIf="role === 'owner'" type="button" class="button button-small" [disabled]="busy() || selectedSystemId === (systemId || '')" (click)="save()">{{ busy() ? 'Salvando...' : 'Aplicar sistema' }}</button><a routerLink="/systems" class="text-link">Criar ou editar sistemas</a></div>
    <p *ngIf="error()" class="form-error" role="alert">{{ error() }}</p><p *ngIf="saved()" class="form-success" role="status">Sistema da campanha atualizado.</p>
  </section>
  <app-paranormal-campaign-rules *ngIf="current()?.templateId === 'ordem_paranormal' && current()?.rulesetVersion === '1.3'"
    [campaignId]="campaignId" [canEdit]="['owner','gm','co-gm'].includes(role)" />` })
export class CampaignSystemPanelComponent implements OnInit {
  @Input({ required: true }) campaignId = ''; @Input() systemId: string | null = null; @Input() role = 'player';
  private api = inject(ApiService); catalog = signal<CatalogItem[]>([]); current = signal<CatalogItem | null>(null); selectedSystemId = ''; busy = signal(false); saved = signal(false); error = signal('');
  readonly systemLabels = computed(() => systemLabels(this.catalog()));
  ngOnInit() {
    this.selectedSystemId = this.systemId || '';
    if (this.selectedSystemId) this.api.system(this.selectedSystemId).subscribe({ next: item => this.current.set(item), error: e => this.error.set(apiError(e)) });
    if (this.role === 'owner') this.api.systemCatalog().subscribe({ next: items => this.catalog.set(items), error: e => this.error.set(apiError(e)) });
  }
  selectBase() {
    if (this.busy() || this.role !== 'owner') return;
    const edition = this.catalog().find(item => !item.ownerId && !item.projectId && item.templateId === 'ordem_paranormal');
    if (edition) { this.selectedSystemId = edition.id; this.saved.set(false); }
    else this.error.set('Aguarde o carregamento do catálogo ou recarregue a página.');
  }
  save() { this.busy.set(true); this.error.set(''); this.saved.set(false); this.api.setCampaignSystem(this.campaignId, this.selectedSystemId || null).subscribe({ next: () => { this.systemId = this.selectedSystemId || null; this.current.set(this.catalog().find(x => x.id === this.systemId) || null); this.saved.set(true); this.busy.set(false); }, error: e => { this.error.set(apiError(e)); this.busy.set(false); } }); }
}
