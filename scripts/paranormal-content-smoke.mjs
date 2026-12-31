import assert from 'node:assert/strict';
import { load } from './load-sheet-module.mjs';
const base = new URL(process.env.SMOKE_BASE_URL || 'http://127.0.0.1:5660');
assert.ok(['localhost','127.0.0.1'].includes(base.hostname));

async function call(path, cookie, data, status = 200, method = data ? 'POST' : 'GET') {
  const result = await fetch(new URL('/api/' + path, base), {
    method, headers: { 'Content-Type': 'application/json', ...(cookie && {cookie}) },
    body: JSON.stringify(data), signal: AbortSignal.timeout(15000)
  });
  const raw = await result.text();
  assert.equal(result.status, status, path + ' ' + raw.slice(0,700));
  return cookie ? raw && JSON.parse(raw) : result.headers.get('set-cookie').split(';')[0];
}
const account = displayName => call('auth/register', null, {
  displayName, email: crypto.randomUUID() + '@example.test', password:'guide-test-local-123'
},201);
const owner = await account('Mestre'), player = await account('Jogador');
const t = load('system-templates.ts').SHEET_TEMPLATES.find(t => t.id === 'ordem_paranormal');
const system = await call('systems', owner, {name:t.name,description:t.summary,fields:t.fields,layout:t.layout,
  templateId:t.id,templateVersion:t.version,rulesetVersion:t.rulesetVersion,rendererMode:'specialized',npcTemplates:[]},201);
const campaign = await call('campaigns',owner,{name:'Alpha & Ômega',description:'',accentColor:'#a45460'},201);
const path = 'campaigns/' + campaign.id;
await call(path+'/system',owner,{systemId:system.id},204,'PATCH');
const root = 'homebrews/';
const entry = {kind:'regra',name:'Regra da campanha',effect:'O mestre confirma a aplicação na mesa.',requirements:'',cost:'',action:''};
const draft = {kind:entry.kind,name:entry.name,description:'Regra de mesa para a campanha.',content:{credits:'Autoria da mesa',entries:[entry]},
  publication:{version:'1.0.0',notes:'Revisão inicial',allowCopy:true,declaredRights:true,visibility:'public',dependencies:[]}};
const publish=(data,status=201,user=owner)=>call(root+'content',user,data,status);
await publish({...draft,content:{...draft.content,entries:[]}},400);
await publish({...draft,publication:{...draft.publication,declaredRights:false}},400);
const first = await publish(draft);
const details = await call(root+first.id,player);
assert.equal(details.content.entries[0].effect,entry.effect);
assert.equal(details.compatibility,'ordem_paranormal@1.3');
const copy = await call(root+first.id+'/copy',player,{},201);
const saved = await call(root+copy.id,player);
assert.equal(saved.visibility,'private');
assert.equal(saved.content.importedFrom,first.id);
assert.equal((await call(root+copy.id+'/export',player)).format,'cronicas.ordem-content');
await call(root+copy.id+'/visibility',player,{visibility:'public'},400,'PATCH');
for (const suffix of ['','/export','/copy','/reports']) await call(root+copy.id+suffix,owner,
  suffix==='/copy'?{}:suffix==='/reports'?{reason:'Verificação de acesso'}:undefined,404);
await publish({...draft,previous:first.id},409);
await publish({...draft,previous:first.id},404,player);
const rulesPath = path+'/paranormal-rules';
const {settings} = await call(rulesPath,owner);
const approve = (ids,status=200)=>call(rulesPath,owner,{expectedRevision:0,settings:{...settings,approvedReleases:ids}},status,'PUT');
await approve([copy.id],400);
await approve([first.id]);
const second = await publish({...draft,previous:first.id,publication:{...draft.publication,version:'1.0.1'},
  content:{...draft.content,entries:[{...entry,effect:'Decisão registrada pelo grupo.'}]}});
assert.deepEqual((await call(rulesPath,owner)).settings.approvedReleases,[first.id]);
assert.equal((await call(root+first.id,owner)).content.entries[0].effect,entry.effect);
const bundle = await publish({...draft,kind:'pacote',publication:{...draft.publication,visibility:'link',dependencies:[second.id]}});
assert.equal((await call(root+bundle.id,player)).dependencies[0].id,second.id);
const results = await call('homebrews?kind=regra&mine=true',owner);
assert.ok(results.items.some(c=>c.id===second.id) && results.items.every(c=>c.contentKind==='regra'));
const approved = rulesPath+'/approved?page=1';
await call(approved,player,undefined,404);
const invite = await call(path+'/invites',owner,{role:'player'},201);
await call('invites/'+invite.token+'/accept',player,{});
const pinned = await call(approved,player);
assert.equal(pinned.items.length,1);
assert.equal(pinned.items[0].id,first.id);
assert.equal(pinned.items[0].content.entries[0].effect,entry.effect);
await call(root+first.id+'/visibility',owner,{visibility:'private'},204,'PATCH');
await call(root+first.id,player,undefined,404);
const withdrawn = await call(approved,player);
assert.deepEqual(withdrawn.items,[]);
assert.equal(withdrawn.unavailable,1);
await call(rulesPath,owner,{expectedRevision:1,settings:{...settings,approvedReleases:[second.id]}},200,'PUT');
const agent = await call(path+'/characters',owner,{name:'Consulta da campanha',health:22,maxHealth:22,mana:4,maxMana:4,
  sanity:12,maxSanity:12,fields:{classe:'Combatente',classe_regra:'combatente',nex:5,forca:1,agilidade:2,intelecto:2,presenca:2,vigor:2}},201);
assert.equal((await call(root+copy.id,player)).content.entries[0].effect,entry.effect);
console.log('Conteúdo avulso, cópia privada, permissões, dependências, créditos e versão aprovada passaram.');

if (process.env.ORDEM_SMOKE_WEB_URL) {
  const url = new URL(process.env.ORDEM_SMOKE_WEB_URL);
  assert.ok(['127.0.0.1','localhost'].includes(url.hostname));
  const {chromium} = await import('../web/node_modules/playwright/index.mjs');
  const browser = await chromium.launch({headless:true,executablePath:process.env.ORDEM_CHROMIUM});
  try {
    const context = await browser.newContext({viewport:{width:390,height:844}});
    const separator = owner.indexOf('=');
    await context.addCookies([{url:url.href,name:owner.slice(0,separator),value:owner.slice(separator+1)}]);
    const page = await context.newPage();
    page.setDefaultTimeout(25000);
    const errors = [];
    page.on('pageerror', e=>errors.push(e.message));
    await page.goto(new URL('/characters/'+agent.id,url).href);
    const book = page.locator('app-paranormal-compendium');
    await book.getByText('Compêndio da ficha').click();
    await book.getByLabel('Fonte').selectOption('Homebrew');
    await book.getByLabel('Buscar no compêndio').fill('regra da campanha');
    await book.locator('.results summary').filter({hasText:entry.name}).click();
    await book.getByText('Decisão registrada pelo grupo.',{exact:true}).waitFor();
    const importing = page.waitForResponse(r=>r.url().endsWith('/homebrews/'+second.id+'/copy'));
    await book.getByRole('button',{name:'Copiar versão para minha biblioteca'}).click();
    const imported = await (await importing).json();
    assert.equal((await call(root+imported.id,owner)).content.importedFrom,second.id);
    await book.getByText('Versão salva na biblioteca particular.').waitFor();
    await page.goto(new URL('/homebrews',url).href);
    await page.getByText('Publicar uma versão',{exact:true}).click();
    const form = page.locator('details form').first();
    await form.locator('select[name=kind]').selectOption('regra');
    for (const [key,value] of Object.entries({title:entry.name,description:draft.description,credits:draft.content.credits,
      version:'1.0.0',notes:draft.publication.notes})) {
      await form.locator('[name='+key+']').fill(value);
    }
    await form.getByLabel('Regras e efeitos').fill(entry.effect);
    await form.locator('select[name=visibility]').selectOption('private');
    await form.locator('[name=rights]').check();
    const published = page.waitForResponse(r=>r.url().endsWith('/homebrews/content') && r.request().method()==='POST');
    await form.getByRole('button',{name:'Publicar versão'}).click();
    const response = await published;
    assert.equal(response.status(),201);
    await page.getByText(entry.effect,{exact:true}).waitFor();
    const {id} = await response.json();
    await call(root+id,player,undefined,404);
    await page.getByText('Preparar nova versão').click();
    await form.getByLabel('Regras e efeitos').waitFor();
    assert.equal(await form.getByLabel('Regras e efeitos').inputValue(),entry.effect);
    assert.equal(await form.locator('[name=version]').inputValue(),'');
    assert.deepEqual(errors,[]);
    console.log('Chromium · publicação particular e preparação de nova versão passaram.');
  } finally { await browser.close(); }
}
