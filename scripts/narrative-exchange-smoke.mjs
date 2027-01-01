import assert from 'node:assert/strict';
import { chromium } from '../web/node_modules/playwright/index.mjs';
import { mkdir } from 'node:fs/promises';

const root = new URL(process.env.ORDEM_SMOKE_WEB_URL);
assert.ok(['127.0.0.1','localhost'].includes(root.hostname));
const browser = await chromium.launch();
const account = async displayName => {
  const ctx = await browser.newContext({baseURL:root.origin,viewport:{width:390,height:850}});
  const result = await ctx.request.post('/api/auth/register',{data:{
    email:crypto.randomUUID()+'@example.test',displayName,password:'local-Test-Cronicas-7524'
  }});
  assert.equal(result.status(),201);
  return ctx;
};
const request = async (actor,path,data,status=200) => {
  const result = await actor.request.fetch('/api/'+path,{data,method:data===undefined?'GET':'POST'});
  assert.equal(result.status(),status,path+' '+(await result.text()).slice(0,180));
  return status===200 || status===201 ? result.json() : undefined;
};
const campaign = async (actor,name) => 'campaigns/'+(await request(actor,'campaigns',
  {name, description:'',accentColor:'#789bbb'},201)).id;
const pack = {format:'cronicas.narrativa/1',entries:[
  {key:'destino',title:'Farol de pedra',kind:'wiki',category:'local',body:'Farol'},
  {key:'carta',title:'Uma carta',kind:'documents',category:'pista',body:'\n  **Sinal**\n<script>throw 1</script>\n'},
  {key:'reuniao',title:'A chegada',kind:'sessions',body:'Plano',eventAt:'2027-01-01T12:00:00Z'}
],links:[{from:'destino',to:'carta'}]};
function confirmPlan(plan) {
  return {package:plan.package,decisions:plan.reviews.map(({key,status,revision})=>
    ({key,revision,action:status==='new'?'create':status==='same'?'skip':'update'}))};
}
try {
  const gm = await account('Mestre do farol'), player = await account('Jogador da vila');
  const path = await campaign(gm,'Arquivos da costa');
  const invitation = await request(gm,path+'/invites',{role:'player'},201);
  await request(player,'invites/'+invitation.token+'/accept',{});
  const exchange = path+'/interchange', preview = exchange+'/preview', commit = exchange+'/confirm';
  await request(player,exchange,undefined,404);
  await request(player,preview,pack,404);
  await request(gm,preview,{...pack,format:'cronicas.narrativa/2'},400);
  await request(gm,preview,{...pack,links:[{from:'destino',to:'ausente'}]},400);
  await request(gm,preview,{...pack,entries:[...pack.entries,pack.entries[0]]},400);
  const plan = await request(gm,preview,pack);
  const decision = confirmPlan(plan);
  await request(player,commit,decision,404);
  const bad = structuredClone(decision);
  bad.decisions.at(-1).revision++;
  await request(gm,commit,bad,409);
  assert.equal((await request(gm,path+'/entries/documents')).total,0);
  const p=await gm.newPage();
  p.setDefaultTimeout(15000);
  const errors = [];
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto('/'+path+'/documents');
  const ui=p.locator('app-narrative-exchange');
  await ui.getByText('Importar e exportar narrativa').click();
  const file = ui.getByLabel('Selecionar arquivos');
  await file.setInputFiles({name:'carta.md',mimeType:'text/markdown',buffer:Buffer.from('# Carta')});
  await ui.getByText('Revisão da importação').waitFor();
  await ui.getByText('Cancelar importação').click();
  await file.setInputFiles({name:'pacote.csv',mimeType:'text/csv',buffer:Buffer.from('key,kind,title,category,body\r\nfarol,wiki,Farol,local,"Um, dois\ntrês"')});
  await ui.getByText('Farol · Enciclopédia').click();
  await ui.getByText(/Um, dois/).waitFor();
  await ui.getByText('Cancelar importação').click();
  await file.setInputFiles({name:'pacote.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(pack))});
  await ui.getByText('Uma carta · Documentos e pistas').click();
  await ui.getByText(/<script>/).waitFor();
  for (const width of [320,360,390,768,1024,1280,1440,1920,2560]) {
    await p.setViewportSize({width,height:950});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width);
    if ([390,1440].includes(width) && process.env.ORDEM_SMOKE_CAPTURES) {
      await mkdir(process.env.ORDEM_SMOKE_CAPTURES,{recursive:true});
      await ui.screenshot({path:process.env.ORDEM_SMOKE_CAPTURES+'/importacao-'+width+'.png'});
    }
  }
  p.once('dialog',d=>d.accept());
  await ui.getByRole('button',{name:'Confirmar importação'}).click();
  await ui.getByText(/Criados · 3/).waitFor();
  await request(gm,commit,decision,409);
  const again = await request(gm,preview,pack);
  assert.ok(again.reviews.every(x=>x.status==='same'));
  assert.equal((await request(gm,commit,confirmPlan(again))).skipped,3);
  assert.equal((await request(player,path+'/entries/documents')).total,0);
  const before = await request(gm,exchange);
  assert.equal(before.entries.length,3);
  assert.equal(before.links.length,1);
  assert.equal(before.entries.find(x=>x.kind==='documents').body,pack.entries[1].body);
  const zip = await (await gm.request.get('/api/'+exchange+'?zip=true')).body();
  const destination = await campaign(gm,'Acervo independente')+'/interchange';
  const postZip = body => gm.request.post('/api/'+destination+'/preview',{data:body,headers:{'Content-Type':'application/zip'}});
  const invalid = Buffer.from(zip);
  for(let offset=invalid.indexOf('manifest.json'); offset>=0; offset=invalid.indexOf('manifest.json')) invalid.write('../carta.json',offset);
  assert.equal((await postZip(invalid)).status(),400);
  const parsed = await postZip(zip);
  assert.equal(parsed.status(),200);
  await request(gm,destination+'/confirm',confirmPlan(await parsed.json()));
  const after = await request(gm,destination);
  const contents = data => data.entries.map(({key,...fields})=>fields).sort((a,b)=>a.kind.localeCompare(b.kind));
  assert.deepEqual(contents(before),contents(after));
  assert.equal(after.links.length,1);
  const updated = structuredClone(pack);
  updated.entries[1].body='Nova versão';
  const update = confirmPlan(await request(gm,preview,updated));
  const concurrent = await Promise.all([1,2].map(()=>gm.request.post('/api/'+commit,{data:update})));
  assert.deepEqual(concurrent.map(r=>r.status()).sort(),[200,409]);
  assert.equal((await request(gm,exchange)).entries.find(x=>x.kind==='documents').body,'Nova versão');
  const large = {format:pack.format,links:[],entries:Array.from({length:500},(_,n)=>({
    key:'lote-'+n,title:'Registro '+n,kind:'documents',body:'Descrição de teste '+n
  }))};
  const batch = confirmPlan(await request(gm,preview,large));
  assert.equal((await request(gm,commit,batch)).created,500);
  assert.equal((await request(player,path+'/entries/documents')).total,0);
  assert.deepEqual(errors,[]);
  console.log('Intercâmbio validado com dois usuários, CSV, Markdown, JSON, ZIP, 500 registros, privacidade e concorrência.');
} finally { await browser.close(); }
