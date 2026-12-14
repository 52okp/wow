import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';

test('terminal interactions preserve filters, selection, history and market isolation', async () => {
  const window = new Window({url:'http://localhost/ah/?m=pvp-horde&item=1',width:390,settings:{disableJavaScriptFileLoading:true}});
  const nativeInterval=globalThis.setInterval, nativeFetch=globalThis.fetch;
  const requests=[];
  const savedGlobals=new Map();
  for (const key of ['window','document','location','history','localStorage','Option','ResizeObserver','matchMedia','getComputedStyle']) {
    savedGlobals.set(key,globalThis[key]);
    globalThis[key] = key==='window' ? window : ['matchMedia','getComputedStyle'].includes(key) ? window[key].bind(window) : window[key];
  }
  globalThis.setInterval=()=>0;
  // Happy DOM omits the browser's Option(text, value) constructor.
  globalThis.Option = function(text, value) { const option=window.document.createElement('option'); option.textContent=text; option.value=value; return option; };
  window.HTMLCanvasElement.prototype.getContext=()=>null;
  const catalog={items:[[1,'亚麻布','商品','普通',10,0,'',0,'布料'],[2,'长剑','武器','优秀',20,10,'主手',0,'单手剑'],[3,'法杖','武器','精良',30,20,'双手',0,'法杖']],icons:{}};
  globalThis.fetch=async (url,options) => {
    requests.push(String(url));
    if(options?.signal.aborted) throw new DOMException('Aborted','AbortError');
    if(String(url)==='/ah/catalog.json')return Response.json(catalog);
    if(String(url).includes('pricetable/')) {
      const market=String(url).split('pricetable/')[1];
      const value=market.includes('alliance')?100:20;
      return new Response(`AHL1|${market}|1800000000|3\n1:30:${value}:100:40:40:10:90\n2:200:150:20:170:170:90:200\n3:500:450:10:500:500:400:600`);
    }
    const alliance=String(url).includes('alliance'), id=Number(String(url).split('/').at(-1).split('?')[0]);
    return Response.json({market:'fixture',item:{id},latest:{observedAt:'2027-01-15T12:00:00Z',minBuyout:alliance?100:20,median:30,quantity:100},series:[{t:'2027-01-14T12:00:00Z',min:10,median:20,quantity:80},{t:'2027-01-15T12:00:00Z',min:alliance?100:20,median:30,quantity:100}]});
  };
  const $=id=>window.document.getElementById(id);
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  const change=(id,value)=>{ $(id).value=value; $(id).dispatchEvent(new window.Event('change',{bubbles:true})); };
  const search=value=>{$('search').value=value;$('search').dispatchEvent(new window.Event('input',{bubbles:true}));};
  try {
    window.document.write((await readFile(new URL('../../src/pages/ah/index.astro',import.meta.url),'utf8')).replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').replace(/<script[^>]*><\/script>/g,''));
    await import('../../public/ah/app.js?test=integration');
    await tick(); await tick();
    assert.equal($('item-name').textContent,'亚麻布');
    assert(!$('list-count').textContent.includes('资料暂不可用'));
    assert.equal($('item-change').textContent,'+100%');
    assert.equal(window.document.body.dataset.screen,'item');
    $('back-to-list').click();
    assert.equal(window.document.body.dataset.screen,'list');
    search('亚麻布;2');
    assert.equal($('price-rows').children.length,2);
    assert.equal(new URL(window.location.href).searchParams.get('q'),'亚麻布;2');
    $('clear-search').click();
    window.document.querySelector('[data-category="武器"][data-subclass="单手剑"]').click();
    assert.equal($('price-rows').children.length,1);
    assert.match($('price-rows').textContent,/长剑/);
    $('reset-filters').click();
    assert.equal($('price-rows').children.length,3);
    window.document.querySelector('[data-item-id="2"]').click(); await tick();
    assert.equal($('item-name').textContent,'长剑');
    $('favorite').click(); $('favorites-only').click();
    assert.equal($('price-rows').children.length,1);
    change('market','pvp-alliance'); await tick(); await tick();
    assert.equal($('price-rows').children.length,0);
    assert.equal($('favorite').getAttribute('aria-pressed'),'false');
    change('market','pvp-horde'); await tick(); await tick();
    assert.equal($('price-rows').children.length,1);
    assert.equal($('favorite').getAttribute('aria-pressed'),'true');
    $('group-name').value='材料组'; $('group-create').click();
    assert.equal($('price-rows').children.length,0);
    $('group-item').click();
    assert.equal($('price-rows').children.length,1);
    assert.equal(JSON.parse(localStorage.getItem('52okp-auction-groups-v1'))['pvp-horde'][0].name,'材料组');
    $('group-name').value='武器组'; $('group-rename').click();
    assert.match($('watch-group').textContent,/武器组/);
    $('group-delete').click();
    assert.equal($('favorite').getAttribute('aria-pressed'),'true','removing group keeps starred watchlist');
    const count=requests.length;
    window.document.querySelector('[data-range="24h"]').click();
    window.document.querySelector('[data-period="4h"]').click();
    assert.equal(requests.length,count,'chart controls reuse loaded samples');
    assert.equal(new URL(window.location.href).searchParams.get('period'),'4h');
    history.replaceState({},'', '/ah/?m=pvp-horde&item=1&q=亚麻布&range=7d');
    window.dispatchEvent(new window.PopStateEvent('popstate')); await tick();
    assert.equal($('search').value,'亚麻布');
    assert.equal($('item-name').textContent,'亚麻布');
    assert.equal($('price-rows').children.length,1);
    assert.equal(window.document.querySelectorAll('#depth-min').length,1);
    assert.equal($('depth-min').textContent,'20铜');
  } finally {
    globalThis.setInterval=nativeInterval; globalThis.fetch=nativeFetch;
    for (const [key,value] of savedGlobals) { if(value===undefined) delete globalThis[key]; else globalThis[key]=value; }
    await window.happyDOM.close();
  }
});
