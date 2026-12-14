import {sourceClient,kinds,recordHref,canFallback,SourceError} from './data-source.js';

const node=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!=null)el.textContent=String(text);return el;};
const link=(text,href)=>{const el=node('a','',text);el.href=href;return el;};
export function routeFor(path,query='') {
  const params=new URLSearchParams(query);
  if(path==='/record/'||path==='/record')return recordHref(params.get('kind'),params.get('id'))?{type:'detail',kind:params.get('kind'),id:params.get('id'),shell:true}:{type:'invalid',shell:true};
  if(path==='/search/')return {type:'list',kind:'all',q:params.get('q')??'',search:true,page:1};
  const detail=/^\/(item|spell|npc|quest|dungeons)\/([1-9]\d{0,14})\/?$/.exec(path);
  if(detail)return {type:'detail',kind:detail[1]==='dungeons'?'dungeon':detail[1],id:detail[2]};
  const listing=/^\/(items|spells|npcs|quests|dungeons)(?:\/page\/([1-9]\d*))?\/?$/.exec(path);
  if(listing)return {type:'list',kind:Object.keys(kinds).find(k=>kinds[k][1]===listing[1]),q:params.get('q')??'',page:Math.min(10000,Number(listing[2]??params.get('page')??1)||1)};
  return null;
}
function safeImage(url) {try{const u=new URL(url,location.origin);return u.protocol==='https:'||u.origin===location.origin?u.href:null;}catch{return null;}}
function nameLink(row) {
  const href=recordHref(row.kind,row.id);if(!href)throw new SourceError(502);
  const a=link(row.name,href);a.className='item-icon-label';
  if(['item','spell'].includes(row.kind))a.dataset.tooltip=row.kind+':'+row.id;
  if(row.iconUrl&&safeImage(row.iconUrl)){const img=node('img','item-icon');img.src=safeImage(row.iconUrl);img.alt='';img.width=28;img.height=28;img.loading='lazy';img.referrerPolicy='no-referrer';a.prepend(img);}
  return a;
}
function pageRoot(title) {
  const main=node('main','content-width resource-page record-page backend-view');main.id='main-content';main.dataset.backendView='';
  const heading=node('header','resource-heading');heading.append(node('h1','',title));main.append(heading);return main;
}
function errorBox(main,error,retry) {
  const box=node('section','resource-section backend-error');box.setAttribute('role','status');
  box.append(node('p','',error.status===404?'该资料未发布或已下架。':error.status===403?'资料服务暂不可用，请稍后再试。':'资料加载失败，请稍后重试。'));
  if(retry){const button=node('button','button','重试');button.type='button';button.onclick=retry;box.append(button);}main.append(box);
}
function validateList(body) {if(!Array.isArray(body.data.list)||!Number.isInteger(body.data.total)||body.data.total<0)throw new SourceError(502);return body;}
function listParams(route) {return {kind:route.kind,...(route.q?{q:route.q}:{}),page:String(route.page),pageSize:'30'};}
async function mountList(route,first) {
  const main=pageRoot(route.search?'站内搜索':kinds[route.kind][0]);
  const form=node('form','library-controls backend-controls');const label=node('label','library-query','搜索 ');const input=node('input','resource-input');input.type='search';input.placeholder='名称或编号';input.value=route.q;input.maxLength=100;label.append(input);
  const submit=node('button','button button-primary','搜索');submit.type='submit';form.append(label,submit);main.append(form);
  const status=node('p','resource-status');status.setAttribute('role','status');main.append(status);
  const scroll=node('div','library-scroll');const table=node('table','library-table');const head=node('thead');const tr=node('tr');for(const text of ['名称','类型','说明'])tr.append(node('th','',text));head.append(tr);const body=node('tbody');table.append(head,body);scroll.append(table);main.append(scroll);
  const pager=node('nav','library-pager');pager.setAttribute('aria-label','分页');const prev=node('button','button','上一页'),next=node('button','button','下一页'),count=node('span');prev.type=next.type='button';pager.append(prev,count,next);main.append(pager);
  let serial=0,loading=false,current=route.page;
  function render(result) {
    validateList(result);const rows=result.data.list.map(row=>{const tr=node('tr');const th=node('th');th.scope='row';th.append(nameLink(row));tr.append(th,node('td','',kinds[row.kind]?.[0]??''),node('td','',row.summary??''));return tr;});
    body.replaceChildren(...rows);status.textContent=result.data.total?'共 '+result.data.total.toLocaleString('zh-CN')+' 条资料':'没有符合条件的资料。';scroll.hidden=!rows.length;
    const pages=Math.max(1,Math.ceil(result.data.total/30));count.textContent='第 '+current+' / '+pages+' 页';pager.hidden=pages<=1;prev.disabled=current<=1;next.disabled=!result.data.hasMore;
  }
  async function refresh(page) {
    const version=++serial;loading=true;prev.disabled=next.disabled=true;submit.disabled=true;status.textContent='正在读取资料…';body.replaceChildren();main.querySelector('.backend-error')?.remove();
    try {
      route.q=input.value.trim();route.page=page;current=page;
      if(route.search&&!route.q){status.textContent='输入名称或编号搜索本站资料。';pager.hidden=true;scroll.hidden=true;return;}
      const data=await sourceClient.request('records',listParams(route));if(version!==serial)return;render(data);
      const url=new URL(location.href);url.searchParams.set('page',String(page));if(route.q)url.searchParams.set('q',route.q);else url.searchParams.delete('q');history.replaceState(history.state,'',url);
    }catch(error){if(version===serial){status.textContent='';pager.hidden=true;errorBox(main,error,()=>refresh(page));}}
    finally{if(version===serial){loading=false;submit.disabled=false;}}
  }
  form.onsubmit=e=>{e.preventDefault();if(!loading)refresh(1);};prev.onclick=()=>{if(!loading)refresh(current-1);};next.onclick=()=>{if(!loading)refresh(current+1);};
  if(first)render(first);else{status.textContent='输入名称或编号搜索本站资料。';scroll.hidden=pager.hidden=true;}
  return main;
}
async function mountDetail(route,result) {
  const r=result.data;if(typeof r.name!=='string'||!Array.isArray(r.facts)||!Array.isArray(r.sections)||!Array.isArray(r.relationGroups))throw new SourceError(502);
  const main=pageRoot(r.name);const breadcrumb=node('nav','record-breadcrumb');breadcrumb.append(link('首页','/'),node('span','','/'),link(kinds[route.kind][0],'/'+kinds[route.kind][1]+'/'));main.prepend(breadcrumb);
  if(r.iconUrl&&safeImage(r.iconUrl)){const img=node('img','item-icon');img.src=safeImage(r.iconUrl);img.alt='';img.width=42;img.height=42;img.referrerPolicy='no-referrer';const title=main.querySelector('h1');title.classList.add('item-record-title');title.prepend(img);}
  const section=node('section','resource-section record-section');section.append(node('h2','','条目资料'));const facts=node('dl','record-facts');for(const f of r.facts){const div=node('div');div.append(node('dt','',f.label),node('dd','',f.value));facts.append(div);}section.append(facts);if(r.summary)section.append(node('p','record-detail',r.summary));main.append(section);
  for(const s of r.sections){const section=node('section','resource-section record-section');section.append(node('h2','',s.title),node('p','record-detail backend-text',s.text));main.append(section);}
  for(const image of r.images??[]){const url=safeImage(image.url);if(!url)continue;const figure=node('figure','record-section');const img=node('img','backend-image');img.src=url;img.alt=image.caption??'';img.loading='lazy';img.referrerPolicy='no-referrer';figure.append(img,node('figcaption','',image.caption));main.append(figure);}
  for(const group of r.relationGroups){
    const section=node('section','resource-section record-section');section.append(node('h2','',group.title));const list=node('ul','resource-cards');section.append(list);const button=node('button','button','展开 '+group.count+' 条');button.type='button';section.append(button);let page=1;
    button.onclick=async()=>{button.disabled=true;section.querySelector('.backend-error')?.remove();try {
      const response=validateList(await sourceClient.request('records/'+route.kind+'/'+route.id+'/relations',{relation:group.relation,page:String(page),pageSize:'30',dataVersion:result.meta.dataVersion}));
      const entries=response.data.list.map(row=>{const li=node('li');if(row.available)li.append(nameLink(row));else li.append(node('span','',row.name+'（暂未收录）'));if(row.note)li.append(node('small','',row.note));return li;});list.append(...entries);page++;button.hidden=!response.data.hasMore;button.textContent='加载更多';
    }catch(error){errorBox(section,error);button.textContent='重试';}finally{button.disabled=false;}};
    main.append(section);
  }
  if(r.notices?.length){const section=node('section','record-section');for(const notice of r.notices)section.append(node('p','resource-description',notice));main.append(section);}
  if(r.sources?.length){const section=node('section','record-section');section.append(node('h2','','资料来源'));const list=node('ul');for(const source of r.sources){const li=node('li','',source.name);if(typeof source.url==='string'&&/^https:\/\//i.test(source.url)&&safeImage(source.url)){const a=link(source.name,safeImage(source.url));a.target='_blank';a.rel='noopener noreferrer';li.replaceChildren(a);}list.append(li);}section.append(list);main.append(section);}
  document.title=r.name+' · '+kinds[route.kind][0]+' · 魔兽世界无限';
  document.querySelector('meta[name="description"]')?.setAttribute('content',r.summary??r.name);
  // Static structured data must not describe a different, newly-published record.
  document.querySelectorAll('script[type="application/ld+json"]').forEach(el=>el.remove());
  return main;
}
let activation;
export function activateRemotePage() {
  return activation??=(async()=>{
    const route=routeFor(location.pathname,location.search);if(!route)return false;
    const config=await sourceClient.config();if(config.mode!=='backend')return false;
    let original=document.querySelector('#main-content')??document.querySelector('main');if(!original)return false;
    try {
      // Astro/Vue must finish hydrating its static slot before replacing that slot's DOM.
      // Otherwise a fast local API response can be overwritten by late hydration.
      const island=original.closest('astro-island');
      if(island?.hasAttribute('ssr'))await new Promise((resolve,reject)=>{
        const done=()=>{clearTimeout(timer);resolve();};
        const timer=setTimeout(()=>{island.removeEventListener('astro:hydrate',done);reject(new SourceError());},10000);
        island.addEventListener('astro:hydrate',done,{once:true});
      });
      // Vue's HTML slot can replace the SSR node during hydration; reselect the live node.
      original=document.querySelector('#main-content')??document.querySelector('main');if(!original)return false;
      if(route.type==='invalid')throw new SourceError(404);
      let main;
      if(route.type==='detail')main=await mountDetail(route,await sourceClient.request('records/'+route.kind+'/'+route.id));
      else main=await mountList(route,route.search&&!route.q?null:validateList(await sourceClient.request('records',listParams(route))));
      original.replaceWith(main);document.body.dataset.source='backend';return true;
    } catch(error) {
      if(!route.shell&&canFallback(error,config)){
        const notice=node('p','content-width resource-description','资料服务暂不可用，当前显示此前保存的资料。');notice.setAttribute('role','status');original.prepend(notice);document.body.dataset.source='fallback';return false;
      }
      const main=pageRoot('资料查询');errorBox(main,error,()=>location.reload());original.replaceWith(main);document.body.dataset.source='backend-error';return true;
    }
  })();
}
