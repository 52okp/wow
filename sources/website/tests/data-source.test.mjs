import test from 'node:test';import assert from 'node:assert/strict';
import {createSourceClient,canFallback,SourceError,recordHref} from '../src/runtime/data-source.js';
import {routeFor} from '../src/runtime/backend-view.js';
test('default local performs no PHP/backend request',async()=>{
 const calls=[];const client=createSourceClient(async url=>{calls.push(url);return {ok:true,json:async()=>({mode:'local'})};});
 assert.equal((await client.config()).mode,'local');await assert.rejects(client.request('home'));assert.deepEqual(calls,['/data-source.json']);
});
test('missing configuration keeps original static site available',async()=>{
 const client=createSourceClient(async()=>{throw Error('offline');});assert.equal((await client.config()).mode,'local');
});
test('backend uses same-origin proxy without browser credentials or backend secrets',async()=>{
 const calls=[];const client=createSourceClient(async(url,options)=>{calls.push({url,options});return {ok:true,json:async()=>url==='/data-source.json'?{mode:'backend',fallbackOnError:true}:{code:1,data:{list:[],total:0},meta:{dataVersion:'test'}}};});
 await client.request('records',{kind:'item',q:'星辉 & 矿石',page:'2'});assert.equal(calls.length,2);assert.ok(calls[1].url.startsWith('/wow-api.php?'));assert.equal(new URLSearchParams(calls[1].url.split('?')[1]).get('q'),'星辉 & 矿石');assert.equal(calls[1].options.credentials,'omit');assert.equal(calls[1].options.headers.Authorization,undefined);
});
test('explicit denial, hidden records and invalid versions never fall back',()=>{
 for(const status of [400,401,403,404,409])assert.equal(canFallback(new SourceError(status),{fallbackOnError:true}),false);
 for(const status of [429,500,502,503])assert.equal(canFallback(new SourceError(status),{fallbackOnError:true}),true);
 assert.equal(canFallback(new SourceError(503),{fallbackOnError:false}),false);
});
test('new IDs have a static-shell detail entry and specialized tools remain local',()=>{
 assert.equal(recordHref('item','990000001'),'/record/?kind=item&id=990000001');assert.equal(recordHref('item','../1'),null);
 assert.deepEqual(routeFor('/item/25/'),{type:'detail',kind:'item',id:'25'});
 assert.equal(routeFor('/record/','?kind=dungeon&id=990000401').kind,'dungeon');
 assert.equal(routeFor('/items/page/2/').page,2);
 for(const path of ['/tools/talent-calc/','/quests/sleeping-bag/','/class-food/paladin/','/','/ah/'])assert.equal(routeFor(path),null);
});
test('online rendering waits for Astro hydration and treats record text as text',async()=>{
 const {Window}=await import('happy-dom');const win=new Window({url:'https://front.example/spells/'});
 const saved={document:globalThis.document,location:globalThis.location,history:globalThis.history,fetch:globalThis.fetch};
 Object.assign(globalThis,{document:win.document,location:win.location,history:win.history});
 win.document.body.innerHTML='<astro-island ssr><main id="main-content">Static slot</main></astro-island>';
 const calls=[];globalThis.fetch=async url=>{calls.push(url);return {ok:true,json:async()=>url==='/data-source.json'?{mode:'backend',fallbackOnError:false}:{code:1,data:{list:[{kind:'spell',id:'123',name:'<img src=x onerror=evil()>',summary:'<script>evil()</script>'}],total:1,hasMore:false},meta:{dataVersion:'test'}}};};
 try{
  const {activateRemotePage}=await import('../src/runtime/backend-view.js');const result=activateRemotePage();
  await new Promise(resolve=>setTimeout(resolve,5));assert.deepEqual(calls,['/data-source.json']);
  const island=win.document.querySelector('astro-island');island.innerHTML='<main id="main-content">Hydrated replacement slot</main>';island.removeAttribute('ssr');island.dispatchEvent(new win.CustomEvent('astro:hydrate'));
  assert.equal(await result,true);assert.equal(win.document.body.dataset.source,'backend');assert.equal(win.document.querySelectorAll('main img, main script').length,0);assert.match(win.document.querySelector('main').textContent,/<img src=x/);
 }finally{Object.assign(globalThis,saved);await win.happyDOM.close();}
});
