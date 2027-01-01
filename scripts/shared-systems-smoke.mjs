import assert from 'node:assert/strict';
const base = new URL(process.env.SMOKE_BASE_URL || 'http://127.0.0.1:5660');
assert.ok(['localhost','127.0.0.1'].includes(base.hostname));

async function call(path, cookie, data, status = 200, method = data ? 'POST' : 'GET') {
  const result = await fetch(new URL('/api/' + path, base), {
    method, headers: { 'Content-Type': 'application/json', ...(cookie && {cookie}) },
    body: JSON.stringify(data), signal: AbortSignal.timeout(60000)
  });
  const raw = await result.text();
  assert.equal(result.status, status, path + ' ' + raw.slice(0,700));
  return cookie ? raw && JSON.parse(raw) : result.headers.get('set-cookie').split(';')[0];
}
const account = displayName => call('auth/register', null, {
  displayName, email: crypto.randomUUID() + '@example.test', password:'guide-test-local-123'
},201);

const users = await Promise.all(Array.from({length:10}, (_,i)=>account('Mesa '+i)));
const editions = await Promise.all(users.map(user=>call('systems/catalog',user)));
const order = editions[0].find(s=>s.templateId==='ordem_paranormal');
assert.ok(order && order.ownerId===null && order.managedEdition);
for (const list of editions) {
  assert.equal(list.filter(s=>!s.projectId).length,5);
  assert.ok(list.every(s=>s.ownerId===null && s.managedEdition && !('fields' in s) && !('layout' in s)));
  assert.deepEqual(list,editions[0]);
}
const input = (i,systemId=order.id)=>({systemId,character:{name:'Investigadora '+i,health:8,maxHealth:10,
  sanity:10,maxSanity:10,mana:10,maxMana:10,fields:{},version:1}});
const campaign = (i,systemId=order.id)=>({systemId,name:'Campanha '+i,description:'',accentColor:'#b9828d'});
const records = await Promise.all(users.map((user,i)=>Promise.all([
  call('characters',user,input(i),201),
  call('campaigns',user,campaign(i),201)
])));
assert.equal(new Set(records.map(([s])=>s.id)).size,10);
assert.equal(new Set(records.map(([,c])=>c.id)).size,10);
assert.equal(new Set(records.map(([s])=>s.systemVersionId)).size,1);
assert.ok(records[0][0].systemVersionId);
await Promise.all(records.map(async ([s,c],i)=>{
  assert.equal(c.systemId,order.id);
  assert.equal((await call('characters/'+s.id+'/system',users[i])).id,order.id);
  assert.deepEqual(await call('systems',users[i]),[]);
  await call('characters/'+s.id,users[(i+1)%10],undefined,404);
  await call('campaigns/'+c.id,users[(i+1)%10],undefined,404);
}));
// Campaign settings are independent even when the system and edition are the same.
const path = i=>'campaigns/'+records[i][1].id+'/paranormal-rules';
const a = await call(path(0),users[0]);
const b = await call(path(1),users[1]);
const baseSettings = {...b.settings,allowedMaterials:['ordem-1.3'],options:[]};
await call(path(1),users[1],{expectedRevision:b.revision,settings:baseSettings},200,'PUT');
const baseline = await call(path(1),users[1]);
const studies = {...a.settings,allowedMaterials:['ordem-1.3','sobrevivendo-1.3','estudos-outro-lado'],
  options:['estudos-todas','nex-experiencia','combate-narrativo','municao','guia-ameacas']};
await call(path(0),users[0],{expectedRevision:a.revision,settings:studies},200,'PUT');
assert.ok((await call(path(0),users[0])).settings.options.includes('estudos-todas'));
assert.deepEqual((await call(path(1),users[1])).settings,baseline.settings);
assert.deepEqual(baseline.settings.options,[]);
assert.deepEqual(await call('systems',users[0]),[]);
assert.deepEqual(await call('systems',users[1]),[]);
const privateDef = await call('systems',users[0],{name:'Sistema privado',description:'',fields:[]},201);
await call('compendium?systemId='+privateDef.id,users[1],undefined,404);
await call('campaigns',users[1],campaign(1,privateDef.id),404);
await call('characters',users[1],input(1,privateDef.id),404);
assert.deepEqual(await call('systems/catalog',users[1]),editions[1]);
for(const s of editions[0].filter(x=>!x.projectId)) {
  const system=await call('systems/'+s.id,users[1]);
  assert.equal(system.templateId,s.templateId);
  assert.ok(system.fields.length>0);
  const references=await call('compendium?systemId='+s.id,users[1]);
  assert.ok(references.total>0 && references.items.length<=24);
  if(s.id!==order.id) {
    const key=references.items[0].id;
    assert.ok(key.startsWith(s.id.replaceAll('-','')+'/'));
    assert.equal((await call('compendium?systemId='+s.id+'&keys='+encodeURIComponent(key),users[1])).total,1);
  }
  await call('systems/'+s.id,users[0],system,404,'PUT');
  await call('systems/'+s.id,users[0],undefined,404,'DELETE');
  const sheet=await call('characters',users[1],input(10,s.id),201);
  assert.equal((await call('characters/'+sheet.id+'/system',users[1])).id,s.id);
}
assert.deepEqual(await call('systems',users[1]),[]);
const fork = await call('systems',users[2],{name:'Variante particular',description:'',fields:[],templateId:order.templateId,
  forkedFrom:order.id},201);
assert.equal(fork.forkedFrom,order.id);
await call('systems',users[2],{name:'Origem inválida',description:'',fields:[],forkedFrom:privateDef.id},400);
const release = {version:'1.0.0',notes:'Primeira edição',visibility:'public',declaredRights:true,allowCopy:true,compatibility:'ficcao@1',dependencies:[]};
const publish = 'systems/'+privateDef.id+'/releases';
await call('systems/'+order.id+'/releases',users[0],release,404);
await call(publish,users[1],release,404);
const pub = await call(publish,users[0],release,201);
const listCommunity = async i=>(await call('systems/catalog',users[i])).filter(s=>s.projectId===privateDef.id);
assert.deepEqual((await listCommunity(1)).map(s=>s.id),[pub.id]);
assert.equal((await listCommunity(1))[0].author,'Mesa 0');
const sharedSheets=await Promise.all([1,2].map(i=>call('characters',users[i],input(i,pub.id),201)));
assert.equal(sharedSheets[0].systemVersionId,sharedSheets[1].systemVersionId);
const table=await call('campaigns',users[1],campaign(1,pub.id),201);
assert.equal(table.systemId,pub.id);
assert.deepEqual(await call('systems',users[1]),[]);
await call('systems/'+pub.id,users[0],privateDef,404,'PUT');
await call('systems/'+privateDef.id,users[0],{...privateDef,name:'Segunda edição privada'},200,'PUT');
const next = await call(publish,users[0],{...release,version:'2.0.0'},201);
assert.equal((await listCommunity(2)).length,2);
assert.equal((await call('systems/'+next.id,users[2])).name,'Segunda edição privada');
const prior='characters/'+sharedSheets[0].id+'/system';
assert.equal((await call(prior,users[1])).name,privateDef.name);
const revoke=async id=>call('homebrews/'+id+'/visibility',users[0],{visibility:'withdrawn'},204,'PATCH');
await call('compendium?systemId='+pub.id,users[3]);
assert.ok((await call('search?q=privado',users[3])).systems.some(s=>s.id===pub.id));
await revoke(pub.id);
assert.ok(!(await call('search?q=privado',users[3])).systems.some(s=>s.id===pub.id));
await call('compendium?systemId='+pub.id,users[3],undefined,404);
await call('systems/'+pub.id,users[3],undefined,404);
await call('homebrews/'+pub.id+'/export',users[3],undefined,404);
await call('characters',users[1],input(1,pub.id),404);
await call('campaigns',users[1],campaign(1,pub.id),404);
assert.deepEqual((await listCommunity(1)).map(s=>s.id),[next.id]);
assert.equal((await call('campaigns/'+table.id,users[1])).systemId,pub.id);
assert.equal((await call(prior,users[1])).name,privateDef.name);
await revoke(next.id);
assert.deepEqual(await listCommunity(1),[]);
console.log('Perfis isolados, origem da variante, duas publicações, retirada e continuidade dos vínculos verificados.');
console.log('Dez contas simultâneas, uma versão de Ordem, cinco edições compartilhadas e isolamento verificados.');
