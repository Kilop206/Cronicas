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
const system = (await request('/api/systems', 'POST', master, {
  name: 'Ordem com idiomas', description: '', templateId: 'ordem_paranormal', templateVersion: 8, rulesetVersion: '1.3',
  fields: [number('nex'), ...attributes.map(key => number(key, `{${key}}d20kh1`)), number('defesa'),
    number('per_ocultismo', '{intelecto}d20kh1+{per_ocultismo}'),
    { key: 'classe_regra', label: 'Classe', section: 'Identidade', type: 'select', options: ['combatente','especialista','ocultista'] },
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
  settings: { ...settings, initialLevel: 10, options: ['nex-experiencia','estudos-idiomas','guia-ameacas'] } });
await request(`${rulesPath}/threat-guide/encounter`, 'POST', player, encounterInput, 403);
assert.equal((await request(`${rulesPath}/threat-guide/encounter`, 'POST', master, encounterInput)).body.recommendedVd, 525);
await request(`${rulesPath}/threat-guide/encounter`, 'POST', master, { ...encounterInput, difficulty: 'insuperavel' }, 400);
const accuracy = (await request(`${rulesPath}/threat-guide/accuracy?dice=4&bonus=20&defense=38`, 'GET', master)).body;
assert.equal(accuracy.narrativeInitiative, 32);
assert.ok(Math.abs(accuracy.hitProbability - 0.47799375) < 1e-6);
let character = (await request(`${path}/characters`, 'POST', player, {
  name:'Investigadora dos registros', health: 6, maxHealth: 10, mana: 4, maxMana: 10, sanity: 8, maxSanity: 10,
  fields: { nex: 34, classe_regra: 'especialista', per_ocultismo: 0, pericias_detalhes: [{ chave:'per_ocultismo', treino:5, outros:0 }] }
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
const web = process.env.ORDEM_SMOKE_WEB_URL;
if (web) {
  const url = new URL(web);
  assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname));
  const { chromium } = await import('../web/node_modules/playwright/index.mjs');
  const browser = await chromium.launch({ headless: true, executablePath: process.env.ORDEM_CHROMIUM });
  try {
    const context = await browser.newContext();
    const equal = player.indexOf('=');
    await context.addCookies([{ url: url.href, name: player.slice(0, equal), value: player.slice(equal + 1) }]);
    const page = await context.newPage();
    await page.goto(new URL(`/characters/${character.id}`, url).href);
    await page.getByRole('button', { name: 'Progressão', exact: true }).click();
    await page.getByText('Distribuição e aumentos de atributo', { exact: true }).click();
    await page.getByText('Agilidade inicial', { exact: true }).waitFor();
    await page.getByText('Idiomas', { exact: true }).click();
    await page.getByRole('button', { name: 'Latim', exact: true }).click();
    const rolled = page.waitForResponse(response => response.url().endsWith('/rules') && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Rolar teste de idioma', exact: true }).click();
    assert.equal((await rolled).status(), 200);
    await page.getByText(/Latim: \d+, DT 15/).waitFor();

    const gmContext = await browser.newContext();
    const gmEqual = master.indexOf('=');
    await gmContext.addCookies([{ url: url.href, name: master.slice(0, gmEqual), value: master.slice(gmEqual + 1) }]);
    const gmPage = await gmContext.newPage();
    await gmPage.goto(new URL(`/campaigns/${campaign.id}/npcs`, url).href);
    await gmPage.getByRole('button', { name: 'Novo inimigo', exact: true }).click();
    await gmPage.getByText('Assistente do Guia de Criação de Ameaças', { exact: true }).click();
    await gmPage.getByText('Orçamento de VD e probabilidade de acerto', { exact: true }).click();
    await gmPage.getByLabel('Níveis dos personagens').fill('14, 14, 14, 14, 14');
    await gmPage.getByRole('button', { name: 'Calcular orçamento de VD', exact: true }).click();
    await gmPage.getByText(/VD de referência 350/).waitFor();
  } finally { await browser.close(); }
}
const revisions = (await request(`${sheet}/revisions`, 'GET', player)).body;
const beforeStudy = revisions.find(item => item.version === previousVersion);
assert.ok(beforeStudy);
const restored = (await request(`${sheet}/revisions/${beforeStudy.id}/restore`, 'POST', player, { expectedVersion: character.version })).body;
assert.equal(restored.fields.idiomas_regras.some(item => item.nome === 'Latim'), false);
console.log('Progressão e atributos, exposição, idiomas, orçamento de VD, histórico e permissões verificados.');
