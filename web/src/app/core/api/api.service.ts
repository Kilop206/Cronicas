import type { AgentOptions, GuideOptions, GuideRequest, Proposal } from '../models/agent-guide';
import type { CatalogReview, CatalogItem, Accent, User, AccountSession, Campaign, Dashboard, Page, Character, CharacterInput, OverlayCharacter, CampaignInvite, CharacterRevision, CharacterSecret, Npc, NpcInput, InventoryItem, InventoryInput, CharacterAbility, AbilityInput, RpgSystem, CampaignMember, World, WorldDetail, WorldArticle, WorldArticleLink, ChatMessage, EncounterParticipant, Encounter, EncounterSummary, WorldArticleInput, InvitePreview, NarrativeKind, NarrativeEntry, NarrativeInput, DiceRoll, DamageEvent, WeaponContext, DamageResolution, SearchResults, NarrativeReference } from '../contracts/api-models';
import type { SystemMigrationInput, SystemMigrationOptions, SystemMigrationPreview } from '../contracts/api-models';
import { DOCUMENT } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, finalize, map, Observable, of, shareReplay, Subject, tap, throwError, TimeoutError } from 'rxjs';
import type { ParanormalThreatSheet, ThreatCommand } from '../models/paranormal-threat';
import type { RitualCommand, RitualDefinition } from '../models/paranormal-rituals';
import type { EngineeringCheck, PursuitSetup } from '../models/paranormal-scene-rules';
import type { HordeRecommendation, ParanormalCampaignRuleDocument, ParanormalCampaignRules, ThreatAccuracy, ThreatControlBudget, ThreatEncounterBudget, ThreatGuideRecommendation } from '../models/paranormal-campaign-rules';
import type { ParanormalClock, ParanormalClockInput } from '../models/paranormal-clock';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);
  private document = inject(DOCUMENT);
  user = signal<User | null>(null);
  sessionExpired = signal(false);
  sessionCheckError = signal('');
  private readonly characterRollEvents = new Subject<{ characterId: string; message: string }>();
  readonly characterRolled = this.characterRollEvents.asObservable();
  private loaded = false;
  private checking?: Observable<boolean>;

  ensure(): Observable<boolean> {
    if (this.loaded) return of(!!this.user());
    if (this.checking) return this.checking;
    this.checking = this.http.get<User>('/api/auth/me', { withCredentials: true }).pipe(
      tap(user => { this.setUser(user); this.loaded = true; }),
      map(() => true),
      catchError(error => {
        if (error instanceof HttpErrorResponse && error.status === 401) { this.setUser(null); this.loaded = true; return of(false); }
        this.sessionCheckError.set(apiError(error));
        return throwError(() => error);
      }),
      finalize(() => { this.checking = undefined; }),
      shareReplay({ bufferSize: 1, refCount: true })
    );
    return this.checking;
  }
  expireSession() { this.sessionExpired.set(true); this.setUser(null); this.loaded = true; }
  login(email: string, password: string) { return this.http.post<User>('/api/auth/login', { email, password }, { withCredentials: true }).pipe(tap(user => { this.setUser(user); this.loaded = true; })); }
  register(displayName: string, email: string, password: string) { return this.http.post<User>('/api/auth/register', { displayName, email, password }, { withCredentials: true }).pipe(tap(user => { this.setUser(user); this.loaded = true; })); }
  logout() { return this.http.post<void>('/api/auth/logout', {}, { withCredentials: true }).pipe(tap(() => { this.setUser(null); this.loaded = true; })); }
  sessions() { return this.http.get<AccountSession[]>('/api/auth/sessions', { withCredentials: true }); }
  revokeSession(id: string) { return this.http.delete<void>(`/api/auth/sessions/${id}`, { withCredentials: true }); }
  updateProfile(displayName: string, bio: string, avatarUrl: string) { return this.http.patch<User>('/api/profile', { displayName, bio, avatarUrl }, { withCredentials: true }).pipe(tap(user => this.setUser(user))); }
  exportProfile() { return this.http.get('/api/profile/export', { withCredentials: true, responseType: 'blob' }); }
  updatePreferences(accent: Accent) { return this.http.patch<User>('/api/profile/preferences', { accent }, { withCredentials: true }).pipe(tap(user => this.setUser(user))); }
  recoveryAddress = '';
  issueRecoveryCode(password: string) {
    return this.http.post<{code:string}>('/api/auth/password-reset/backup', {password}, {withCredentials:true});
  }
  requestPasswordReset(email: string) { return this.http.post<void>('/api/auth/password-reset/request', { email }, { withCredentials: true }); }
  completePasswordReset(email: string, code: string, password: string) { return this.http.post<void>('/api/auth/password-reset/complete', { email, code, password }, { withCredentials: true }); }
  dashboard() { return this.http.get<Dashboard>('/api/dashboard', { withCredentials: true }); }
  search(q: string) { return this.http.get<SearchResults>('/api/search', { params: { q }, withCredentials: true }); }
  campaigns(page = 1, search = '') { return this.http.get<Page<Campaign>>('/api/campaigns', { params: { page, search }, withCredentials: true }); }
  campaign(id: string) { return this.http.get<Campaign>(`/api/campaigns/${id}`, { withCredentials: true }); }
  createCampaign(data: { name: string; description: string; accentColor: string; systemId?: string | null }) { return this.http.post<Campaign>('/api/campaigns', data, { withCredentials: true }); }
  updateCampaign(id: string, data: { name: string; description: string; accentColor: string }) { return this.http.patch<Campaign>(`/api/campaigns/${id}`, data, { withCredentials: true }); }
  setCampaignStatus(id: string, status: string) { return this.http.patch<void>(`/api/campaigns/${id}/status`, { status }, { withCredentials: true }); }
  setCampaignSystem(id: string, systemId: string | null) { return this.http.patch<void>(`/api/campaigns/${id}/system`, { systemId }, { withCredentials: true }); }
  members(campaignId: string) { return this.http.get<CampaignMember[]>(`/api/campaigns/${campaignId}/members`, { withCredentials: true }); }
  changeMemberRole(campaignId: string, memberId: string, role: string) { return this.http.patch<void>(`/api/campaigns/${campaignId}/members/${memberId}`, { role }, { withCredentials: true }); }
  removeMember(campaignId: string, memberId: string) { return this.http.delete<void>(`/api/campaigns/${campaignId}/members/${memberId}`, { withCredentials: true }); }
  worlds() { return this.http.get<World[]>('/api/worlds', { withCredentials: true }); }
  world(id: string) { return this.http.get<WorldDetail>(`/api/worlds/${id}`, { withCredentials: true }); }
  createWorld(name: string, description: string) { return this.http.post<World>('/api/worlds', { name, description }, { withCredentials: true }); }
  updateWorld(id: string, name: string, description: string) { return this.http.put<World>(`/api/worlds/${id}`, { name, description }, { withCredentials: true }); }
  deleteWorld(id: string) { return this.http.delete<void>(`/api/worlds/${id}`, { withCredentials: true }); }
  setWorldEra(worldId: string, campaignId: string, era: string) { return this.http.patch<void>(`/api/worlds/${worldId}/campaign-eras/${campaignId}`, { era }, { withCredentials: true }); }
  setCampaignWorld(id: string, worldId: string | null) { return this.http.patch<void>(`/api/campaigns/${id}/world`, { worldId }, { withCredentials: true }); }
  worldArticles(worldId: string, page = 1, search = '', category = '') { return this.http.get<Page<WorldArticle>>(`/api/worlds/${worldId}/articles`, { params: { page, search, category }, withCredentials: true }); }
  worldArticle(id: string) { return this.http.get<WorldArticle>(`/api/world-articles/${id}`, { withCredentials: true }); }
  createWorldArticle(worldId: string, input: WorldArticleInput) { return this.http.post<WorldArticle>(`/api/worlds/${worldId}/articles`, input, { withCredentials: true }); }
  updateWorldArticle(id: string, input: WorldArticleInput) { return this.http.put<WorldArticle>(`/api/world-articles/${id}`, input, { withCredentials: true }); }
  deleteWorldArticle(id: string) { return this.http.delete<void>(`/api/world-articles/${id}`, { withCredentials: true }); }
  worldArticleLinks(id: string) { return this.http.get<WorldArticleLink[]>(`/api/world-articles/${id}/links`, { withCredentials: true }); }
  createWorldArticleLink(id: string, targetId: string, label: string, kind = 'related') { return this.http.post<WorldArticleLink>(`/api/world-articles/${id}/links`, { targetId, label, kind }, { withCredentials: true }); }
  deleteWorldArticleLink(id: string) { return this.http.delete<void>(`/api/world-article-links/${id}`, { withCredentials: true }); }
  messages(campaignId: string) { return this.http.get<ChatMessage[]>(`/api/campaigns/${campaignId}/messages`, { withCredentials: true }); }
  sendMessage(campaignId: string, body: string, kind: ChatMessage['kind'], clientId: string) { return this.http.post<ChatMessage>(`/api/campaigns/${campaignId}/messages`, { body, kind, clientId }, { withCredentials: true }); }
  encounters(campaignId: string) { return this.http.get<EncounterSummary[]>(`/api/campaigns/${campaignId}/encounters`, { withCredentials: true }); }
  encounter(id: string) { return this.http.get<Encounter>(`/api/encounters/${id}`, { withCredentials: true }); }
  createEncounter(campaignId: string, title: string) { return this.http.post<Encounter>(`/api/campaigns/${campaignId}/encounters`, { title }, { withCredentials: true }); }
  setEncounterStatus(id: string, status: Encounter['status']) { return this.http.patch<void>(`/api/encounters/${id}/status`, { status }, { withCredentials: true }); }
  addEncounterParticipant(id: string, characterId: string | null, npcId: string | null, initiative: number, hordeCount: number | null = null) {
    return this.http.post<EncounterParticipant>(`/api/encounters/${id}/participants`, { characterId, npcId, initiative, hordeCount }, { withCredentials: true });
  }
  updateEncounterParticipant(id: string, input: Pick<EncounterParticipant, 'initiative' | 'health' | 'maxHealth' | 'conditions'> & { expectedRevision?: number }) { return this.http.patch<EncounterParticipant>(`/api/encounter-participants/${id}`, input, { withCredentials: true }); }
  deleteEncounterParticipant(id: string) { return this.http.delete<void>(`/api/encounter-participants/${id}`, { withCredentials: true }); }
  advanceEncounter(id: string, round: number, turn: number, previous = false) { return this.http.post<Encounter>(`/api/encounters/${id}/advance`, {}, { params: { round, turn, previous }, withCredentials: true }); }
  deleteEncounter(id: string) { return this.http.delete<void>(`/api/encounters/${id}`, { withCredentials: true }); }
  ordemBase() { return this.http.post<RpgSystem>('/api/systems/ordem/base', {}, {withCredentials:true}); }
  catalogReview(id:string, digest?:string) {
    const url = '/api/systems/'+id+'/consolidation';
    return digest ? this.http.post<CatalogReview>(url,{digest},{withCredentials:true})
      : this.http.get<CatalogReview>(url,{withCredentials:true});
  }
  systemCatalog() {
    return this.http.get<CatalogItem[]>('/api/systems/catalog', {withCredentials:true});
  }
  systems() { return this.http.get<RpgSystem[]>('/api/systems', { withCredentials: true }); }
  system(id: string) { return this.http.get<RpgSystem>(`/api/systems/${id}`, { withCredentials: true }); }
  createSystem(data: Pick<RpgSystem, 'forkedFrom' | 'name' | 'description' | 'fields' | 'layout' | 'templateId' | 'templateVersion' | 'rulesetVersion' | 'rendererMode' | 'npcTemplates'> & Pick<RpgSystem, 'cthulhuOccupations' | 'customEffects'>) { return this.http.post<RpgSystem>('/api/systems', data, { withCredentials: true }); }
  updateSystem(id: string, data: Pick<RpgSystem, 'name' | 'description' | 'fields' | 'layout' | 'templateId' | 'templateVersion' | 'rulesetVersion' | 'rendererMode' | 'revision' | 'npcTemplates'> & Pick<RpgSystem, 'cthulhuOccupations' | 'customEffects'> & { fieldRenames?: Record<string, string> }) { return this.http.put<RpgSystem>(`/api/systems/${id}`, data, { withCredentials: true }); }
  restoreSystemRevision(id: string, revision: number, expectedRevision: number) { return this.http.post<RpgSystem>(`/api/systems/${id}/revisions/${revision}/restore`, { expectedRevision }, { withCredentials: true }); }
  deleteSystem(id: string) { return this.http.delete<void>(`/api/systems/${id}`, { withCredentials: true }); }
  accountClosure() { return this.http.get<import('../contracts/api-models').AccountClosure>('/api/profile/closure', { withCredentials: true }); }
  requestClosure() { return this.http.post<void>('/api/profile/closure', {}, { withCredentials: true }); }
  cancelClosure(id: string) { return this.http.delete<void>(`/api/profile/closure/${id}`, { withCredentials: true }); }
  confirmClosure(id: string, password: string, confirmation: string) { return this.http.post<void>(`/api/profile/closure/${id}/confirm`, { password, confirmation }, { withCredentials: true }); }
  homebrews(q = '', system = '', mine = false, page = 1, kind = '') { return this.http.get<{ items: import('../contracts/api-models').HomebrewRelease[]; more: boolean }>('/api/homebrews', { params: { q, system, mine, page, kind }, withCredentials: true }); }
  homebrew(id: string) { return this.http.get<import('../contracts/api-models').HomebrewDetails>(`/api/homebrews/${id}`, { withCredentials: true }); }
  publishContent(data: { kind: string; name: string; description: string; previous: string | null;
      content: import('../contracts/api-models').CommunityContent; publication: import('../contracts/api-models').HomebrewInput }) {
    return this.http.post<{ id: string }>('/api/homebrews/content', data, { withCredentials: true });
  }
  publishHomebrew(system: string, data: import('../contracts/api-models').HomebrewInput) { return this.http.post<{ id: string }>(`/api/systems/${system}/releases`, data, { withCredentials: true }); }
  homebrewVisibility(id: string, visibility: string) { return this.http.patch<void>(`/api/homebrews/${id}/visibility`, { visibility }, { withCredentials: true }); }
  copyHomebrew(id: string) { return this.http.post<{ id: string; contentKind?: string }>(`/api/homebrews/${id}/copy`, {}, { withCredentials: true }); }
  reportHomebrew(id: string, reason: string) { return this.http.post<void>(`/api/homebrews/${id}/reports`, { reason }, { withCredentials: true }); }
  homebrewReports() { return this.http.get<import('../contracts/api-models').HomebrewReport[]>('/api/homebrews/moderation', { withCredentials: true }); }
  resolveHomebrewReport(id: string, decision: 'withdraw' | 'dismiss') { return this.http.patch<void>(`/api/homebrews/moderation/${id}`, { decision }, { withCredentials: true }); }
  sheetManagement(id: string) { return this.http.get<import('../contracts/api-models').SheetManagement>(`/api/characters/${id}/management`, { withCredentials: true }); }
  changeSheetManagement(id: string, input: import('../contracts/api-models').SheetManagementInput) { return this.http.patch<void>(`/api/characters/${id}/management`, input, { withCredentials: true }); }
  sheetTransfers() { return this.http.get<import('../contracts/api-models').SheetTransfer[]>('/api/characters/transfers', { withCredentials: true }); }
  publicSheet(id: string) { return this.http.get<import('../contracts/api-models').PublicSheet>(`/api/public/sheets/${id}`); }
  sheetImages(id: string) { return this.http.get<string[]>(`/api/characters/${id}/images`, { withCredentials: true }); }
  uploadSheetImage(id: string, kind: string, data: Blob) { return this.http.put<void>(`/api/characters/${id}/images/${kind}`, data, { withCredentials: true }); }
  deleteSheetImage(id: string, kind: string) { return this.http.delete<void>(`/api/characters/${id}/images/${kind}`, { withCredentials: true }); }
  characters(campaignId: string | null) { return this.http.get<Character[]>(campaignId ? `/api/campaigns/${campaignId}/characters` : '/api/characters', { withCredentials: true }); }
  npcs(campaignId: string, page = 1, search = '') { return this.http.get<Page<Npc>>(`/api/campaigns/${campaignId}/npcs`, { params: { page, search }, withCredentials: true }); }
  npc(id: string) { return this.http.get<Npc>(`/api/npcs/${id}`, { withCredentials: true }); }
  createNpc(campaignId: string, input: NpcInput) { return this.http.post<Npc>(`/api/campaigns/${campaignId}/npcs`, input, { withCredentials: true }); }
  updateNpc(id: string, input: NpcInput) { return this.http.put<Npc>(`/api/npcs/${id}`, input, { withCredentials: true }); }
  deleteNpc(id: string, version: number) { return this.http.delete<void>(`/api/npcs/${id}`, { params: { version }, withCredentials: true }); }
  npcRevisions(id:string){return this.http.get<{version:number;savedAt:string;editedById:string;name:string}[]>(`/api/npcs/${id}/revisions`,{withCredentials:true});}
  validateNpcSheet(campaignId:string,sheet:unknown){return this.http.post<ParanormalThreatSheet>(`/api/campaigns/${campaignId}/npcs/validate-sheet`,sheet,{withCredentials:true});}
  restoreNpc(id:string,version:number,expectedVersion:number){return this.http.post<Npc>(`/api/npcs/${id}/revisions/${version}/restore`,{expectedVersion},{withCredentials:true});}
  encounterThreat(id: string) { return this.http.get<Npc>(`/api/encounter-participants/${id}/threat`, {withCredentials: true}); }
  npcRule(id:string,expectedVersion:number,command:ThreatCommand,instance=false){return this.http.post<{npc:Npc;message:string;rolls:{expression:string;rolls:number[];total:number}[];perception?:{missChance:number;perceivesOpponent:boolean;visualCheckAvailable:boolean;protectsUnseen:boolean;applied:string[];warning:string|null};damage?:{raw:number;afterSave:number;multiplier:number;reduction:number;applied:number;immune:boolean;sources:string[];criticalPrevented:boolean;fortificationRoll:number|null;sneakPrevented:boolean}}>(instance ? `/api/encounter-participants/${id}/threat/rolls` : `/api/npcs/${id}/rules`,{expectedVersion,command},{withCredentials:true});}
  restrictionContent(id: string, category: string, q: string, page: number) {
    return this.http.get<{ items: {id: string; name: string; source: string}[]; more: boolean }>(
      '/api/campaigns/' + id + '/paranormal-rules/content', { params: { category, q, page }, withCredentials: true });
  }
  approvedContent(id: string, page: number) {
    return this.http.get<{ revision:number; more:boolean; unavailable:number; items:import('../contracts/api-models').ApprovedContent[] }>(
      `/api/campaigns/${id}/paranormal-rules/approved`, {params:{page},withCredentials:true});
  }
  paranormalCampaignRules(id: string) { return this.http.get<ParanormalCampaignRuleDocument>(`/api/campaigns/${id}/paranormal-rules`, {withCredentials:true}); }
  paranormalClocks(id: string) { return this.http.get<ParanormalClock[]>(`/api/campaigns/${id}/paranormal-clocks`, {withCredentials:true}); }
  createParanormalClock(id: string, input: ParanormalClockInput) { return this.http.post<ParanormalClock>(`/api/campaigns/${id}/paranormal-clocks`, input, {withCredentials:true}); }
  moveParanormalClock(id: string, clock: string, expectedRevision: number, operation: string, amount: number) {
    return this.http.patch<ParanormalClock>(`/api/campaigns/${id}/paranormal-clocks/${clock}`, {expectedRevision, operation, amount}, {withCredentials:true});
  }
  saveParanormalCampaignRules(id: string, expectedRevision: number, settings: ParanormalCampaignRules) {
    return this.http.put<ParanormalCampaignRuleDocument>(`/api/campaigns/${id}/paranormal-rules`, {expectedRevision, settings}, {withCredentials:true});
  }
  threatGuide(id: string, vd: number, role: string, kind: string) {
    return this.http.get<ThreatGuideRecommendation>(`/api/campaigns/${id}/paranormal-rules/threat-guide`, {params: {vd, role, kind}, withCredentials:true});
  }
  threatEncounterBudget(id: string, input: { levels: number[]; difficulty: string; capacityFactor: number; insuperableFactor: number | null }) {
    return this.http.post<ThreatEncounterBudget>(`/api/campaigns/${id}/paranormal-rules/threat-guide/encounter`, input, { withCredentials: true });
  }
  threatAccuracy(id: string, input: { dice: number; bonus: number; defense: number }) {
    return this.http.get<ThreatAccuracy>(`/api/campaigns/${id}/paranormal-rules/threat-guide/accuracy`, { params: input, withCredentials: true });
  }
  threatDurability(id: string, params: { health: number; healing: number; percent: number; damagePerRound: number; category: string }) {
    return this.http.get<import('../models/paranormal-campaign-rules').ThreatDurability>(
      `/api/campaigns/${id}/paranormal-rules/threat-guide/durability`, { params, withCredentials: true });
  }
  threatControl(id: string, params: { damagePerRound: number; severity: string; area: boolean; lasting: boolean; noSave: boolean }) {
    return this.http.get<ThreatControlBudget>(`/api/campaigns/${id}/paranormal-rules/threat-guide/control`, { params, withCredentials: true });
  }
  threatHorde(id: string, params: { individualHealth: number; individualVd: number; count: number; remainingHealth: number; additionalPresence: number }) {
    return this.http.get<HordeRecommendation>(`/api/campaigns/${id}/paranormal-rules/threat-guide/horde`, {params, withCredentials:true});
  }
  character(id: string) { return this.http.get<Character>(`/api/characters/${id}`, { withCredentials: true }); }
  inventory(id: string) { return this.http.get<InventoryItem[]>(`/api/characters/${id}/inventory`, { withCredentials: true }); }
  createInventoryItem(id: string, input: InventoryInput) { return this.http.post<InventoryItem>(`/api/characters/${id}/inventory`, input, { withCredentials: true }); }
  updateInventoryItem(id: string, itemId: string, input: InventoryInput) { return this.http.put<InventoryItem>(`/api/characters/${id}/inventory/${itemId}`, input, { withCredentials: true }); }
  deleteInventoryItem(id: string, itemId: string, version: number) { return this.http.delete<void>(`/api/characters/${id}/inventory/${itemId}`, { params: { version }, withCredentials: true }); }
  abilities(id: string) { return this.http.get<CharacterAbility[]>(`/api/characters/${id}/abilities`, { withCredentials: true }); }
  createAbility(id: string, input: AbilityInput) { return this.http.post<CharacterAbility>(`/api/characters/${id}/abilities`, input, { withCredentials: true }); }
  updateAbility(id: string, abilityId: string, input: AbilityInput) { return this.http.put<CharacterAbility>(`/api/characters/${id}/abilities/${abilityId}`, input, { withCredentials: true }); }
  deleteAbility(id: string, abilityId: string, version: number) { return this.http.delete<void>(`/api/characters/${id}/abilities/${abilityId}`, { params: { version }, withCredentials: true }); }
  createCharacter(campaignId: string | null, data: CharacterInput, systemId?: string) { return this.http.post<Character>(campaignId ? `/api/campaigns/${campaignId}/characters` : '/api/characters', campaignId ? data : { character: data, systemId: systemId || undefined }, { withCredentials: true }); }
  characterRules(id: string) { return this.http.get<{ supported: boolean; rules?: unknown }>(`/api/characters/${id}/rules`, { withCredentials: true }); }
  previewAdvancement(id: string, target: number, special = '') {
    return this.http.get<import('../../features/sheets/rules/d20-rule-roll-context').Advancement>('/api/characters/' + id + '/advancement', {params:{target,...(special ? {special} : {})},withCredentials:true});
  }
  agentCatalogue(id: string) { return this.http.get<AgentOptions>('/api/characters/' + id + '/agent-catalogue', { withCredentials: true }); }
  creationMode(campaignId: string) {
    return this.http.get<{systemId: string | null; guided: boolean; free: boolean}>('/api/campaigns/' + campaignId + '/character-creation', { withCredentials: true });
  }
  guideOptions(systemId: string, campaignId: string | null, options?: string[]) {
    return this.http.get<GuideOptions>('/api/characters/ordem/options', { params: {systemId, ...(options ? {personal:options.join(',')} : {}), ...(campaignId ? {campaignId} : {})}, withCredentials: true });
  }
  previewAgent(request: GuideRequest) { return this.http.post<Proposal>('/api/characters/ordem/preview', request, { withCredentials: true }); }
  createAgent(request: GuideRequest) { return this.http.post<Character>('/api/characters/ordem', request, { withCredentials: true }); }
  ritualCatalogue(id: string) { return this.http.get<RitualDefinition[]>(`/api/characters/${id}/ritual-catalogue`, { withCredentials: true }); }
  applyCharacterRule(id: string, expectedVersion: number, command: { action: string; amount: number; option: string | null; visibility: DiceRoll['visibility']; expression?: string; damage?: DamageEvent; weapon?: WeaponContext; circumstance?: number; testAttribute?: string; rulesRevision?: number; jujutsu?:import('../contracts/api-models').FmActionContext;
    companionName?: string; initialAttributes?: Record<string, number>; exposureGain?: number; language?: { name: string; family: string; reference: boolean; related: boolean; tutor: boolean; paranormal: boolean };
    training?: { origin: string[]; class: string[]; choices: string[]; originId?: string }; narrative?: boolean; ritual?: RitualCommand;
    pursuitContext?: { obstacle: boolean; sacrifice: boolean; hindered: boolean };
    substance?: import('../models/paranormal-scene-rules').SubstanceInput;
    weaponModifications?: { weapon: string[]; ammunition: string[] }; pursuit?: PursuitSetup; engineering?: EngineeringCheck; damageSteps?: number }) {
    return this.http.post<{ character: Character; message: string; rolls: { expression: string; rolls: number[]; keptIndexes: number[]; modifier: number; total: number }[]; damage?: DamageResolution | null }>(`/api/characters/${id}/rules`, { expectedVersion, command }, { withCredentials: true }).pipe(
      tap(result => { if (result.rolls.length) this.characterRollEvents.next({ characterId: id, message: result.message }); })
    );
  }
  updateCharacter(id: string, data: CharacterInput) { return this.http.put<Character>(`/api/characters/${id}`, data, { withCredentials: true }); }
  deleteCampaign(id: string, name: string, updatedAt: string) { return this.http.delete<void>(`/api/campaigns/${id}`, { body: { name, updatedAt }, withCredentials: true }); }
  duplicateCharacter(id: string) { return this.http.post<Character>(`/api/characters/${id}/duplicate`, {}, { withCredentials: true }); }
  deleteCharacter(id: string, version: number) { return this.http.delete<void>(`/api/characters/${id}`, { params: { version }, withCredentials: true }); }
  characterRevisions(id: string) { return this.http.get<CharacterRevision[]>(`/api/characters/${id}/revisions`, { withCredentials: true }); }
  restoreCharacterRevision(id: string, revisionId: string, expectedVersion: number) { return this.http.post<Character>(`/api/characters/${id}/revisions/${revisionId}/restore`, { expectedVersion }, { withCredentials: true }); }
  characterSecret(id: string) { return this.http.get<CharacterSecret>(`/api/characters/${id}/secret`, { withCredentials: true }); }
  characterSystem(id: string) { return this.http.get<RpgSystem | null>(`/api/characters/${id}/system`, { withCredentials: true }); }
  pinCharacterSystem(id: string, expectedVersion: number, registrySystemId: string, templateRevision: number) { return this.http.post<Character>(`/api/v1/characters/${id}/system-version`, { expectedVersion, registrySystemId, templateRevision }, { withCredentials: true }); }
  systemMigrationOptions(id: string) { return this.http.get<SystemMigrationOptions>(`/api/v1/characters/${id}/system-migrations/targets`, { withCredentials: true }); }
  previewSystemMigration(id: string, input: SystemMigrationInput) { return this.http.post<SystemMigrationPreview>(`/api/v1/characters/${id}/system-migrations/preview`, input, { withCredentials: true }); }
  applySystemMigration(id: string, plan: SystemMigrationInput, previewHash: string) { return this.http.post<Character>(`/api/v1/characters/${id}/system-migrations`, { plan, previewHash }, { withCredentials: true }); }
  updateCharacterSecret(id: string, notes: string, revision: number, expectedExists?: boolean) { return this.http.put<CharacterSecret>(`/api/characters/${id}/secret`, { notes, revision, expectedExists }, { withCredentials: true }); }
  characterFavorite(id: string) { return this.http.get<{ favorite: boolean }>(`/api/characters/${id}/favorite`, { withCredentials: true }); }
  addCharacterFavorite(id: string) { return this.http.put<void>(`/api/characters/${id}/favorite`, {}, { withCredentials: true }); }
  removeCharacterFavorite(id: string) { return this.http.delete<void>(`/api/characters/${id}/favorite`, { withCredentials: true }); }
  rotateOverlayKey(id: string) { return this.http.post<{ key: string }>(`/api/characters/${id}/overlay-key`, {}, { withCredentials: true }); }
  overlay(key: string) { return this.http.get<OverlayCharacter>(`/api/overlay/${key}`); }
  createInvite(campaignId: string, role: string) { return this.http.post<{ id: string; token: string; role: string; expiresAt: string }>(`/api/campaigns/${campaignId}/invites`, { role }, { withCredentials: true }); }
  campaignInvites(campaignId: string, page = 1) { return this.http.get<Page<CampaignInvite>>(`/api/campaigns/${campaignId}/invites`, { params: { page }, withCredentials: true }); }
  revokeInvite(campaignId: string, inviteId: string) { return this.http.delete<void>(`/api/campaigns/${campaignId}/invites/${inviteId}`, { withCredentials: true }); }
  invite(token: string) { return this.http.get<InvitePreview>(`/api/invites/${token}`, { withCredentials: true }); }
  acceptInvite(token: string) { return this.http.post<{ campaignId: string }>(`/api/invites/${token}/accept`, {}, { withCredentials: true }); }
  entries(campaignId: string, kind: NarrativeKind, page = 1, search = '', filters:Record<string,string>={}) { return this.http.get<Page<NarrativeEntry>>(`/api/campaigns/${campaignId}/entries/${kind}`, { params: { page, search, ...filters }, withCredentials: true }); }
  entry(id: string) { return this.http.get<NarrativeEntry>(`/api/entries/${id}`, { withCredentials: true }); }
  createEntry(campaignId: string, kind: NarrativeKind, data: NarrativeInput) { return this.http.post<NarrativeEntry>(`/api/campaigns/${campaignId}/entries/${kind}`, data, { withCredentials: true }); }
  updateEntry(id: string, data: NarrativeInput) { return this.http.put<NarrativeEntry>(`/api/entries/${id}`, data, { withCredentials: true }); }
  deleteEntry(id: string, revision: number) { return this.http.delete<void>(`/api/entries/${id}`, { params: { revision }, withCredentials: true }); }
  revealEntry(id: string, revision: number) { return this.http.post<NarrativeEntry>(`/api/entries/${id}/reveal`, {}, { params: { revision }, withCredentials: true }); }
  entryLinks(id: string) { return this.http.get<NarrativeReference[]>(`/api/entries/${id}/links`, { withCredentials: true }); }
  entryLinkTargets(id: string, q: string) { return this.http.get<NarrativeReference[]>(`/api/entries/${id}/link-targets`, { params: { q }, withCredentials: true }); }
  linkEntries(id: string, target: string) { return this.http.put<void>(`/api/entries/${id}/links/${target}`, {}, { withCredentials: true }); }
  unlinkEntries(id: string, target: string) { return this.http.delete<void>(`/api/entries/${id}/links/${target}`, { withCredentials: true }); }
  rolls(campaignId: string | null, subject?: string) { return this.http.get<DiceRoll[]>(campaignId ? `/api/campaigns/${campaignId}/rolls` : '/api/rolls', { params: subject ? {subject} : {}, withCredentials: true }); }
  roll(campaignId: string | null, expression: string, visibility: DiceRoll['visibility'], requestId: string) { return this.http.post<DiceRoll>(campaignId ? `/api/campaigns/${campaignId}/rolls` : '/api/rolls', { expression, visibility, requestId }, { withCredentials: true }); }
  percentileRoll(campaignId: string | null, target: number, bonusDice: number, visibility: DiceRoll['visibility'], requestId: string) { return this.http.post<DiceRoll>(campaignId ? `/api/campaigns/${campaignId}/percentile-rolls` : '/api/percentile-rolls', { target, bonusDice, visibility, requestId }, { withCredentials: true }); }
  private setUser(user: User | null) {
    this.sessionCheckError.set('');
    if (user) this.sessionExpired.set(false);
    this.user.set(user);
    this.document.documentElement.dataset['accent'] = user?.accent || 'gold';
  }
}

export function apiError(error: unknown): string {
  if (error instanceof TimeoutError) return 'O servidor demorou para responder. Se você estava salvando, confira se a alteração foi concluída antes de tentar novamente.';
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return 'Não foi possível conectar ao Crônicas. Verifique sua conexão e tente novamente.';
    if ([403, 429].includes(error.status) && (error.headers.get('cf-mitigated') === 'challenge' || /text\/(?:html|plain)/i.test(error.headers.get('Content-Type') || '')))
      return 'O serviço de acesso está temporariamente indisponível na proteção do servidor. Tente novamente em instantes.';
    if (error.status >= 500) return 'O serviço está temporariamente indisponível. Tente novamente em instantes. Se estava salvando, confira o resultado antes de repetir a ação.';
    if (error.status === 401 && !error.url?.includes('/api/auth/login')) return 'Sua sessão expirou ou não é válida. Entre novamente para continuar.';
    if (typeof error.error?.message === 'string') return error.error.message;
    if (typeof error.error?.detail === 'string') return error.error.detail;
    if (error.error?.errors && typeof error.error.errors === 'object') {
      const first = Object.values(error.error.errors).flat().find(value => typeof value === 'string');
      if (typeof first === 'string') return first;
    }
    if (error.status === 401) return 'Email ou senha incorretos.';
    if (error.status === 403) return 'Você não tem permissão para realizar esta ação.';
    if (error.status === 404) return 'Este conteúdo não foi encontrado ou não está disponível para sua conta.';
    if (error.status === 429) {
      const seconds = Number(error.headers.get('Retry-After'));
      return Number.isFinite(seconds) && seconds > 0 && seconds <= 3600
        ? `Limite temporário de requisições atingido. Tente novamente em ${Math.ceil(seconds)} segundos.`
        : 'Limite temporário de requisições atingido. Aguarde um pouco e tente novamente.';
    }
  }
  return 'Não foi possível concluir a ação. Tente novamente.';
}
