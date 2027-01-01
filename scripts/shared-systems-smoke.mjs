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
  assert.equal(list.length,5);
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
const privateDef = await call('systems',users[0],{name:'Sistema privado',description:'',fields:[]},201);
await call('campaigns',users[1],campaign(1,privateDef.id),404);
await call('characters',users[1],input(1,privateDef.id),404);
assert.deepEqual(await call('systems/catalog',users[1]),editions[1]);
for(const s of editions[0]) {
  const system=await call('systems/'+s.id,users[1]);
  assert.equal(system.templateId,s.templateId);
  assert.ok(system.fields.length>0);
  await call('systems/'+s.id,users[0],system,404,'PUT');
  await call('systems/'+s.id,users[0],undefined,404,'DELETE');
  const sheet=await call('characters',users[1],input(10,s.id),201);
  assert.equal((await call('characters/'+sheet.id+'/system',users[1])).id,s.id);
}
assert.deepEqual(await call('systems',users[1]),[]);
console.log('Dez contas simultâneas, uma versão de Ordem, cinco edições compartilhadas e isolamento verificados.');
