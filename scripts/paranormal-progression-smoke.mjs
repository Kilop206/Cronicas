import assert from 'node:assert/strict';

const base = new URL(process.env.SMOKE_BASE_URL || 'http://127.0.0.1:5680');
assert.ok(['127.0.0.1', 'localhost'].includes(base.hostname));
async function request(path, method = 'GET', cookie, data, expected = 200) {
  const result = await fetch(new URL(path, base), { method,
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...(data ? { 'Content-Type': 'application/json' } : {}) },
    body: data ? JSON.stringify(data) : undefined, signal: AbortSignal.timeout(15000) });
  const text = await result.text();
  assert.equal(result.status, expected, `${method} ${path} ${text}`);
  return { body: text ? JSON.parse(text) : null, cookie: result.headers.get('set-cookie')?.split(';')[0] };
}
async function account(name) {
  return (await request('/api/auth/register', 'POST', undefined, {
    displayName: name, email: `op-progresso-${crypto.randomUUID()}@example.test`, password: 'progression-local-only-123'
  }, 201)).cookie;
}
const master = await account('Mestre'), player = await account('Jogador');
const campaign = (await request('/api/campaigns', 'POST', master, { name: 'Progressão da Ordem', description: '', accentColor: '#a45460' }, 201)).body;
const path = `/api/campaigns/${campaign.id}`;
const invite = (await request(`${path}/invites`, 'POST', master, { role: 'player' }, 201)).body;
await request(`/api/invites/${invite.token}/accept`, 'POST', player, {});
const number = (key, rollExpression = null) => ({ key, type: 'number', label: key, section: 'Atributos', rollExpression });
const table = (key, columns) => ({ key, type: 'table', label: key, section: 'Progressão',
  columns: columns.map(([key, type]) => ({ key, label: key, type })) });
const attributes = ['agilidade', 'forca', 'intelecto', 'presenca', 'vigor'];
const trainedChoices = ['per_ocultismo', 'per_luta', 'per_pontaria', 'per_fortitude', 'per_reflexos', 'per_iniciativa',
  'per_tecnologia', 'per_medicina', 'per_intuicao', 'per_enganacao'];
const system = (await request('/api/systems', 'POST', master, {
  name: 'Ordem com idiomas', description: '', templateId: 'ordem_paranormal', templateVersion: 8, rulesetVersion: '1.3',
  fields: [number('nex'), ...attributes.map(key => number(key, `{${key}}d20kh1`)), number('defesa'),
    number('per_ocultismo', '{intelecto}d20kh1+{per_ocultismo}'),
    ...[...trainedChoices.slice(1), 'per_ciencias', 'per_investigacao', 'per_pilotagem', 'per_vontade'].map(key => number(key, `{agilidade}d20kh1+{${key}}`)),
    { key: 'origem', label: 'Origem', section: 'Identidade', type: 'text' },
    { key: 'classe_regra', label: 'Classe', section: 'Identidade', type: 'select', options: ['combatente','especialista','ocultista'] },
    table('ataques_regras', [['nome','text'],['base','text'],['dano','text'],['dano_extra','text'],['multiplicador','number']]),
    table('pericias_detalhes', [['chave','text'],['treino','number'],['outros','number']]),
    table('estado_regras', [['chave','text'],['valor','number']]),
    table('idiomas_regras', [['nome','text'],['familia','text'],['pagos','number'],['estudados','number'],['nativo','boolean'],['sucessos','number']])]
}, 201)).body;
await request(`${path}/system`, 'PATCH', master, { systemId: system.id }, 204);
const rulesPath = `${path}/paranormal-rules`;
const { settings } = (await request(rulesPath, 'GET', master)).body;
const encounterInput = { levels: [14,14,14,14,14], difficulty: 'desafiadora', capacityFactor: 1.2 };
await request(`${rulesPath}/threat-guide/encounter`, 'POST', master, encounterInput, 404);
await request(rulesPath, 'PUT', master, { expectedRevision: 0,
  settings: { ...settings, initialLevel: 10, allowedMaterials: ['ordem-1.3','estudos-outro-lado'],
    options: ['nex-experiencia','estudos-idiomas','estudos-origens','estudos-atributos','guia-ameacas','combate-narrativo'] } });
await request(`${rulesPath}/threat-guide/encounter`, 'POST', player, encounterInput, 403);
assert.equal((await request(`${rulesPath}/threat-guide/encounter`, 'POST', master, encounterInput)).body.recommendedVd, 525);
await request(`${rulesPath}/threat-guide/encounter`, 'POST', master, { ...encounterInput, difficulty: 'insuperavel' }, 400);
const accuracy = (await request(`${rulesPath}/threat-guide/accuracy?dice=4&bonus=20&defense=38`, 'GET', master)).body;
assert.equal(accuracy.narrativeInitiative, 32);
assert.ok(Math.abs(accuracy.hitProbability - 0.47799375) < 1e-6);
const controlUrl = `${rulesPath}/threat-guide/control?damagePerRound=105&severity=severa&area=true&lasting=false&noSave=false`;
await request(controlUrl, 'GET', player, undefined, 403);
const control = (await request(controlUrl, 'GET', master)).body;
assert.deepEqual(control, { percent: { minimum: 30, maximum: 50 }, minimumCost: 31.5, maximumCost: 52.5,
  remainingAtMinimum: 73.5, remainingAtMaximum: 52.5, needsAdjustment: true });
let character = (await request(`${path}/characters`, 'POST', player, {
  name:'Investigadora dos registros', health: 6, maxHealth: 10, mana: 4, maxMana: 10, sanity: 8, maxSanity: 10,
  fields: { nex: 34, classe_regra: 'especialista', per_ocultismo: 0, per_iniciativa: 0,
    per_pilotagem: 0, per_investigacao: 0, pericias_detalhes: [{ chave:'per_ocultismo', treino:5, outros:0 }],
    ataques_regras: [{ nome: 'Arma de teste', base: 'per_luta', dano: '1d6+1', dano_extra: '1d4', multiplicador: 2 }] }
}, 201)).body;
const sheet = `/api/characters/${character.id}`;
async function action(command, actor = player, expected = 200) {
  const result = (await request(`${sheet}/rules`, 'POST', actor, { expectedVersion: character.version, command }, expected)).body;
  if (expected === 200) character = result.character;
  return result;
}
await action({ action:'attributes-assign', initialAttributes:{ agilidade:3, forca:0, intelecto:3, presenca:3, vigor:0 } }, player, 400);
await action({ action:'attributes-assign', initialAttributes:{ agilidade:2, forca:0, intelecto:3, presenca:2, vigor:2 } });
assert.equal(character.fields.forca, 0);
await action({ action:'attribute-increase', option:'intelecto', amount:4 });
await action({ action:'attribute-increase', option:'intelecto', amount:4 }, player, 400);
await action({ action:'nex-exposure', option:'profunda', exposureGain:1 }, player, 403);
await action({ action:'nex-exposure', option:'profunda', exposureGain:3 }, master, 400);
await action({ action:'nex-exposure', option:'profunda', exposureGain:1 }, master);
assert.equal(character.fields.nex, 35);
await action({ action:'nex-effort', option:'agilidade' });
await action({ action:'nex-effort', option:'vigor' }, player, 400);
let progression = (await request(`${sheet}/rules`, 'GET', player)).body.rules.progression;
assert.deepEqual([progression.level, progression.nex, progression.exposureEffort], [10, 35, 2]);
assert.equal(progression.languages.budget, 14);
assert.equal((await action({ action:'test', option:'per_ocultismo' })).rolls[0].modifier, 7);

await action({ action:'language-native', language:{name:'Português',family:'Românica'} });
await action({ action:'language-native', language:{name:'Inglês',family:'Germânica'} }, player, 403);
await action({ action:'language-buy', amount:2, language:{name:'Italiano',family:'Românica'} });
const previousVersion = character.version;
const read = await action({ action:'language-test', amount:20, language:{name:'Italiano',related:true} });
assert.equal(read.rolls[0].expression, '5d20kh1+10');
assert.equal(character.version, previousVersion);
await action({ action:'language-test', amount:20, language:{name:'Idioma desconhecido'} }, player, 400);
await action({ action:'language-buy', amount:1, language:{name:'Sigilos',paranormal:true} }, player, 400);
await action({ action:'language-study', language:{name:'Latim',family:'Românica',reference:true,tutor:true} });
assert.equal(character.version, previousVersion);
await action({ action:'language-study-success', language:{name:'Latim',family:'Românica',reference:true} });
await action({ action:'language-study-success', language:{name:'Latim',family:'Românica',reference:true} });
progression = (await request(`${sheet}/rules`, 'GET', player)).body.rules.progression;
assert.equal(progression.languages.spent, 2);
assert.equal(progression.languages.entries.find(item => item.nome === 'Latim').estudados, 1);
assert.deepEqual([character.health,character.mana,character.sanity], [6,4,8]);
await request(sheet, 'PUT', player, { ...character, fields: { ...character.fields, idiomas_regras: [] } }, 400);

const setup = { action: 'training-initial', training: { originId: 'academico',
  origin: ['per_ciencias', 'per_investigacao'], class: [], choices: trainedChoices } };
await action({ ...setup, training: { ...setup.training, originId: 'amnesico' } }, player, 403);
await action({ ...setup, training: { ...setup.training, choices: trainedChoices.slice(1) } }, player, 400);
await action(setup);
assert.equal(character.fields.origem, 'Acadêmico');
await action({ action: 'test', option: 'per_pilotagem' }, player, 400);
await action({ action: 'training-advance', amount: 0, option: 'per_pilotagem' });
assert.equal((await action({ action: 'test', option: 'per_pilotagem' })).rolls[0].modifier, 5);
await action({ action: 'training-advance', amount: 7, option: 'per_ocultismo' });
await action({ action: 'training-advance', amount: 7, option: 'per_ocultismo' }, player, 400);
await action({ action: 'training-advance', amount: 14, option: 'per_ocultismo' }, player, 400);
await action({ action: 'attribute-increase', option: 'intelecto', amount: 10 });
await action({ action: 'estudos-intellect-skill', option: 'per_investigacao' }, player, 403);
await action({ action: 'estudos-intellect-skill', option: 'per_luta' }, master, 400);
await action({ action: 'estudos-intellect-skill', option: 'per_investigacao' }, master);
assert.equal((await action({ action: 'test', option: 'per_investigacao' })).rolls[0].modifier, 10);
const confirmedVersion = character.version;
const narrative = await action({ action: 'attack-critical', option: '0', narrative: true });
assert.match(narrative.message, /dano crítico narrativo 9/);
assert.deepEqual(narrative.rolls, []);
assert.match((await action({ action: 'initiative-narrative' })).message, /Iniciativa narrativa: 11/);
assert.equal(character.version, confirmedVersion);
assert.deepEqual([character.health,character.mana,character.sanity], [6,4,8]);
const forged = character.fields.estado_regras.map(row => row.chave === 'op_pericia_0_per_luta' ? { ...row, valor: 3 } : row);
await request(sheet, 'PUT', player, { ...character, fields: { ...character.fields, estado_regras: forged } }, 400);

// A mesma origem exigirá confirmação mesmo que a API seja acessada sem o seletor.
const shared = (await request(`${path}/characters`, 'POST', player, {
  name: 'Agente de duas consciências', health: 9, maxHealth: 9, mana: 4, maxMana: 4, sanity: 8, maxSanity: 8,
  fields: { nex: 34, classe_regra: 'combatente' }
}, 201)).body;
const sharedPath = `/api/characters/${shared.id}`;
const register = async (user, expectedVersion, command, status = 200) =>
  (await request(sharedPath + '/rules', 'POST', user, { expectedVersion, command }, status)).body;
const assigned = await register(player, shared.version, { action: 'attributes-assign',
  initialAttributes: { agilidade: 2, forca: 1, intelecto: 2, presenca: 2, vigor: 2 } });
const doubleOrigin = { action: 'training-initial', training: { originId: 'amalgamado',
  origin: ['per_intuicao','per_vontade'], class: ['per_luta','per_reflexos'],
  choices: ['per_iniciativa','per_tecnologia','per_ciencias'] } };
await register(player, assigned.character.version, doubleOrigin, 403);
const approved = await register(master, assigned.character.version, doubleOrigin);
assert.equal(approved.character.fields.origem, 'Amalgamado');
const usage = { action: 'origin-use', amount: 1 };
const markedOrigin = await register(player, approved.character.version, usage);
assert.equal(markedOrigin.character.mana, 4);
await register(player, approved.character.version, usage, 409);
await register(player, markedOrigin.character.version, usage, 400);
const changedUsage = markedOrigin.character.fields.estado_regras.filter(row => row.chave !== 'op_origem_usada');
await request(sharedPath, 'PUT', player, { ...markedOrigin.character, fields: { ...markedOrigin.character.fields, estado_regras: changedUsage } }, 400);
const released = await register(player, markedOrigin.character.version, { action: 'origin-use', amount: 0 });
assert.equal((await request(sharedPath + '/rules', 'GET', player)).body.rules.progression.training.originUsed, false);
const bind = { action:'consciousness-create', option:'ocultista', amount:1, companionName:'Luz',
  training:{ origin:[], class:['per_ocultismo','per_vontade'],
    choices:['per_medicina','per_ciencias','per_enganacao','per_tecnologia','per_pilotagem'] } };
await register(player, released.character.version, bind, 403);
const linked = (await register(master, released.character.version, bind)).character;
await register(master, linked.version, bind, 400);
const change = { action:'consciousness-switch', option:'combat' };
await register(player, linked.version, {action:'consciousness-mission'}, 403);
await register(player, linked.version, {action:'origin-use',amount:1}, 400);
const forgedLink = structuredClone(linked);
delete forgedLink.fields.__ordem_dupla_v1;
await request(sharedPath, 'PUT', player, forgedLink, 400);
const second = (await register(player, linked.version, change)).character;
await register(player, linked.version, change, 409);
await register(player, second.version, change, 400);
assert.equal(second.name,'Luz');
assert.equal(second.mana,2);
assert.equal(second.fields.intelecto,1);
assert.equal(second.fields.presenca,3);
assert.equal(second.fields.classe_regra,'ocultista');
for(const key of ['health','sanity','maxHealth','maxMana','maxSanity','id','campaignId'])assert.equal(second[key],linked[key]);
for(const key of ['agilidade','forca','vigor','nex'])assert.equal(second.fields[key],linked.fields[key]);
const beforeRoll = (await request(sharedPath,'GET',player)).body;
const tested = await register(player, second.version, { action:'test',option:'per_medicina' });
assert.deepEqual((await request(sharedPath,'GET',player)).body,beforeRoll);
assert.equal(tested.rolls.length,1);
const scene = (await register(player, second.version, { action:'scene' })).character;
const back = (await register(player, scene.version, { ...change,option:'outside' })).character;
assert.equal(back.name,shared.name);
assert.equal(back.mana,0);
assert.equal(back.fields.intelecto,2);
assert.equal(back.fields.classe_regra,'combatente');
const mission = (await register(master, back.version, {action:'consciousness-mission'})).character;
assert.equal(mission.name,'Luz');
assert.equal(mission.mana,0);
await register(player, mission.version, change, 400);
await register(player, mission.version, { action:'effort-set',amount:4 });

const web = process.env.ORDEM_SMOKE_WEB_URL;
if (web) {
  const url = new URL(web);
  assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname));
  const { chromium } = await import('../web/node_modules/playwright/index.mjs');
  const browser = await chromium.launch({ headless: true, executablePath: process.env.ORDEM_CHROMIUM });
  try {
    const additional = (await request(`${path}/characters`, 'POST', player, {
      name: 'Outro agente', health: 9, maxHealth: 9, mana: 4, maxMana: 4, sanity: 8, maxSanity: 8,
      fields: { nex: 34, classe_regra: 'combatente' }
    }, 201)).body;
    const anotherPath = `/api/characters/${additional.id}/rules`;
    const initial = (await request(anotherPath, 'POST', player, { expectedVersion: additional.version, command: {
      action: 'attributes-assign', initialAttributes: { agilidade: 2, forca: 1, intelecto: 2, presenca: 2, vigor: 2 }
    } })).body;
    await request(anotherPath, 'POST', master, { expectedVersion: initial.character.version, command: doubleOrigin });
    const gm = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const split = master.indexOf('=');
    await gm.addCookies([{ url: url.href, name: master.slice(0, split), value: master.slice(split+1) }]);
    const editor = await gm.newPage();
    await editor.goto(new URL('/characters/' + additional.id, url).href);
    const creation = editor.locator('app-paranormal-consciousness:visible');
    await creation.locator('summary').click();
    await creation.getByLabel('Nome da outra consciência').fill('Aurora');
    await creation.getByLabel('Classe e atributos mentais iniciais').selectOption({ label: 'ocultista · INT 1 · PRE 3' });
    for (const key of bind.training.choices) await creation.getByRole('checkbox', {name: key, exact:true}).check();
    const saved = editor.waitForResponse(r => r.url().endsWith(anotherPath) && r.request().method() === 'POST');
    await creation.getByRole('button', { name: 'Confirmar vínculo e máximos' }).click();
    const response = await saved;
    assert.equal(response.status(), 200, await response.text());
    await creation.getByRole('button', { name: /Trocar para Aurora/ }).waitFor();
    assert.equal((await request(anotherPath, 'GET', player)).body.rules.progression.consciousness.otherName, 'Aurora');
    await gm.close();
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const equal = player.indexOf('=');
    await context.addCookies([{ url: url.href, name: player.slice(0, equal), value: player.slice(equal + 1) }]);
    const page = await context.newPage();
    await page.goto(new URL('/characters/'+shared.id,url).href);
    const dual = page.locator('app-paranormal-consciousness:visible');
    await dual.locator('summary').click();
    await dual.getByRole('button',{ name:/Trocar para Agente de duas consciências/ }).click();
    await dual.getByText(/Troca usada nesta cena/).waitFor();
    assert.equal((await request(sharedPath,'GET',player)).body.mana,2);
    await page.reload();
    await dual.locator('summary').click();
    await dual.getByText(/Troca usada nesta cena/).waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1));
    await page.goto(new URL(`/characters/${character.id}`, url).href);
    await page.getByRole('tab', { name: 'Progressão', exact: true }).click();
    await page.getByText('Distribuição e aumentos de atributo', { exact: true }).click();
    await page.getByText('Agilidade inicial', { exact: true }).waitFor();
    await page.getByText('Treinamento de perícias', { exact: true }).click();
    await page.getByLabel('Marco de treinamento').selectOption({ label: 'Nível 7 · 9 restantes' });
    await page.getByText('Atingindo 5 em um atributo', { exact: true }).click();
    await page.getByText(/Perícia escolhida para Intelecto/).waitFor();
    await page.getByText('Idiomas', { exact: true }).click();
    await page.getByRole('button', { name: 'Latim', exact: true }).click();
    const rolled = page.waitForResponse(response => response.url().endsWith('/rules') && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Rolar teste de idioma', exact: true }).click();
    assert.equal((await rolled).status(), 200);
    await page.getByRole('tabpanel', { name: 'Progressão' }).getByText(/Latim: \d+, DT 15/).waitFor();
    await page.getByRole('tab', { name: 'Combate', exact: true }).click();
    await page.getByLabel('Combate Narrativo nesta cena', { exact: true }).check();
    await page.getByRole('button', { name: 'Calcular crítico narrativo', exact: true }).click();
    await page.getByText(/Arma de teste: dano crítico narrativo 9/).waitFor();

    const recruit = (await request(`${path}/characters`, 'POST', player, {
      name: 'Recruta do treinamento', health: 9, maxHealth: 9, mana: 4, maxMana: 4, sanity: 8, maxSanity: 8,
      fields: { nex: 34, classe_regra: 'combatente' }
    }, 201)).body;
    await request(`/api/characters/${recruit.id}/rules`, 'POST', player, { expectedVersion: recruit.version, command: {
      action: 'attributes-assign', initialAttributes: { agilidade: 2, forca: 1, intelecto: 2, presenca: 2, vigor: 2 }
    } });
    await page.goto(new URL(`/characters/${recruit.id}`, url).href);
    const book = page.locator('app-paranormal-compendium:visible');
    await book.getByText('Compêndio da ficha').click();
    await book.getByLabel('Categoria').selectOption('Origem');
    await book.getByLabel('Buscar no compêndio').fill('triagem');
    await book.locator('.results summary').filter({ hasText: 'Paramédico' }).click();
    await book.getByRole('button', { name: 'Escolher para treinamento' }).click();
    await page.getByRole('tab', { name: 'Progressão', selected: true }).waitFor();
    await page.getByText('Triagem Rápida', {exact:true}).waitFor();
    assert.equal(await page.getByLabel('Origem para o treinamento').inputValue(), 'paramedico');
    await page.getByLabel('Grupo 1').selectOption('per_luta');
    await page.getByLabel('Grupo 2').selectOption('per_fortitude');
    for (const key of ['per_iniciativa', 'per_tecnologia', 'per_ciencias']) {
      await page.getByRole('checkbox', { name: key, exact: true }).check();
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await page.getByRole('button', { name: 'Registrar perícias iniciais', exact: true }).click();
    await page.getByText('Treinamento inicial registrado.', { exact: true }).waitFor();
    const recruitRules = (await request(`/api/characters/${recruit.id}/rules`, 'GET', player)).body.rules;
    assert.equal(recruitRules.progression.training.ranks.length, 7);
    assert.equal(recruitRules.progression.training.origin.id, 'paramedico');
    await page.getByRole('tab', { name: 'Habilidades', exact: true }).click();
    const skillsPanel = page.getByRole('tabpanel', { name: 'Habilidades' });
    await skillsPanel.getByText(/Origem · Triagem Rápida/).click();
    const originRoll = page.waitForResponse(response => response.url().endsWith('/rules') && response.request().method() === 'POST');
    await skillsPanel.getByRole('button', { name: /Rolar Triagem Rápida/ }).click();
    const originResponse = await originRoll;
    assert.equal(originResponse.status(), 200, await originResponse.text());
    const originResult = await originResponse.json();
    assert.equal(originResult.rolls[0].modifier, 10);
    assert.equal(originResult.character.mana, 4);
    await skillsPanel.getByRole('button', { name: 'Marcar uso', exact: true }).click();
    await skillsPanel.getByRole('button', { name: 'Liberar novo uso', exact: true }).waitFor();
    await skillsPanel.getByRole('button', { name: 'Fixar na Geral', exact: true }).click();
    await page.getByRole('tab', { name: 'Geral', exact: true }).click();
    await page.getByRole('region', { name: 'Favoritos da sessão' }).getByText(/Origem · Triagem Rápida.*Usado/).waitFor();
    const marked = (await request(`/api/characters/${recruit.id}/rules`, 'GET', player)).body.rules;
    assert.equal(marked.progression.training.originUsed, true);

    const gmContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const gmEqual = master.indexOf('=');
    await gmContext.addCookies([{ url: url.href, name: master.slice(0, gmEqual), value: master.slice(gmEqual + 1) }]);
    const gmPage = await gmContext.newPage();
    await gmPage.goto(new URL(`/campaigns/${campaign.id}/npcs`, url).href);
    await gmPage.getByRole('button', { name: 'Novo inimigo', exact: true }).click();
    await gmPage.getByText('Assistente do Guia de Criação de Ameaças', { exact: true }).click();
    await gmPage.getByText('PV efetivos e duração do encontro', { exact:true }).click();
    await gmPage.getByLabel('PV de referência',{exact:true}).fill('400');
    await gmPage.getByLabel('Dano que atravessa as proteções (%)').fill('70');
    await gmPage.getByLabel('Dano bruto do grupo por rodada').fill('100');
    await gmPage.getByLabel('Porte do encontro').selectOption('boss');
    await gmPage.getByRole('button',{name:'Estimar duração'}).click();
    await gmPage.getByText(/571.*PV efetivos.*dentro da referência/).waitFor();
    await gmPage.getByText('Orçamento de VD e probabilidade de acerto', { exact: true }).click();
    await gmPage.getByLabel('Níveis dos personagens').fill('14, 14, 14, 14, 14');
    await gmPage.getByRole('button', { name: 'Calcular orçamento de VD', exact: true }).click();
    await gmPage.getByText(/VD de referência 350/).waitFor();
    await gmPage.getByText('Custo de controle no dano por rodada', { exact: true }).click();
    await gmPage.getByLabel('Orçamento de dano por rodada').fill('105');
    await gmPage.getByLabel('Gravidade da condição').selectOption('severa');
    await gmPage.getByLabel('Em área', { exact: true }).check();
    await gmPage.getByRole('button', { name: 'Calcular custo de controle', exact: true }).click();
    await gmPage.getByText(/aumentar a reserva/).waitFor();
  } finally { await browser.close(); }
}
const revisions = (await request(`${sheet}/revisions`, 'GET', player)).body;
const beforeStudy = revisions.find(item => item.version === previousVersion);
assert.ok(beforeStudy);
const restored = (await request(`${sheet}/revisions/${beforeStudy.id}/restore`, 'POST', player, { expectedVersion: character.version })).body;
assert.equal(restored.fields.idiomas_regras.some(item => item.nome === 'Latim'), false);
console.log('Progressão, origens e perícias, exposição, idiomas, Combate Narrativo, orçamento de VD e controle, histórico e permissões verificados.');
