function timeoutSignal(ms) {
  if (typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(ms);
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms);
  return controller.signal;
}
// Optional published articles. Existing tools and local game data remain independent.
const element=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
const href=(params={})=>'/guides/'+(Object.keys(params).length?'?'+new URLSearchParams(params):'');
async function request(path,params={}){const signal=timeoutSignal(9000);const r=await fetch('/wow-guides.php?'+new URLSearchParams({path,...params}),{cache:'no-store',signal});if(!r.ok){const e=new Error('unavailable');e.status=r.status;throw e;}const b=await r.json();if(b.code!==1||!b.data)throw new Error('unavailable');return b.data;}
function articleUrl(row){return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.slug||'')?'/quests/'+row.slug+'/':href({id:row.id});}
function articleTarget(a){
 if(a.origin===location.origin && ((a.pathname==='/guides/' && new URLSearchParams(a.search).has('id')) || a.pathname.startsWith('/quests/'))){
  a.target='_blank';
  a.relList.add('noopener');
 }
 return a;
}
function anchor(text,url){const a=element('a','',text);a.href=url;return articleTarget(a);}
function cards(rows){const grid=element('div','guide-cards');for(const r of rows){if(!/^[a-f0-9]{32}$/.test(r.id))continue;const card=element('article','guide-card');if(r.cover){try{const u=new URL(r.cover,location.origin);if(['https:','http:'].includes(u.protocol)){const a=anchor('',articleUrl(r));const img=element('img');img.src=u.href;img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';a.append(img);card.append(a);}}catch{}}
const body=element('div');const title=element('h2');title.append(anchor(r.title,articleUrl(r)));body.append(title,element('p','',r.summary??''));card.append(body);grid.append(card);}return grid;}
async function init(){
 document.querySelectorAll('a[href*="/guides/?id="]:not([target])').forEach(articleTarget);
 const path=location.pathname.replace(/index\.html$/,'');
 const standalone=/^\/(?:tools\/talent-calc|map|legacy|dps-sim|stat-caps|raid-planner|name-generator|rage-calculator)\/$/.test(path);
 // Old static pages may have no built-in links. Never wait for the guide API to show navigation.
 const config=fetch('/data-source.json',{cache:'no-store',signal:timeoutSignal(1800)}).then(r=>r.json()).catch(()=>null);
 if(!standalone && (await config)?.guides?.enabled!==true)return;
 const shortcuts=document.querySelector('.navigation-shortcuts');
 if(shortcuts&&!shortcuts.querySelector('a[href="/guides/"]')){
  const entry=anchor('攻略中心',href());entry.className='gh-entry';shortcuts.prepend(entry);
 }
 if(shortcuts){
  const toggle=document.querySelector('.site-menu-toggle');
  if(toggle&&!document.querySelector('.gh-mobile')){const mobile=anchor('攻略中心',href());mobile.className='gh-mobile';toggle.after(mobile);}
  const menu=[...document.querySelectorAll('.navigation-group')].find(e=>e.querySelector('summary')?.textContent.trim()==='攻略');
  if(menu&&!menu.querySelector('.gh-menu')){const link=anchor('全部攻略 ›',href());link.className='gh-menu';menu.querySelector('.navigation-dropdown')?.prepend(link);}
 }
 const settings=await config;
 if(settings?.guides?.enabled!==true)return;
 const notes=document.querySelector('.native-notes')?.closest('section');
 if(notes&&settings?.native?.enabled!==true){try{const bindings=await request('guide-bindings');const binding=bindings.list.find(x=>x.path===location.pathname);if(binding){try{const data=await request('guides/'+binding.id);const body=element('div','guide-prose');const parsed=new DOMParser().parseFromString(data.content,'text/html');for(const bad of parsed.querySelectorAll('script,iframe,style,link,object,embed,form,base,meta'))bad.remove();for(const n of parsed.querySelectorAll('*'))for(const a of [...n.attributes])if(a.name.startsWith('on')||a.name==='srcdoc')n.removeAttribute(a.name);body.replaceChildren(...parsed.body.childNodes);notes.replaceChildren(body);}catch(e){if(e.status===404||e.status===403)notes.replaceChildren(element('p','guide-meta','此攻略说明已下架或暂不可用。'));}}}catch{/* Keep local explanations until this page is managed and the service is reachable. */}}
 // PHP renders native pages. Standalone tools retain their own application roots.
 const home=document.querySelector('main.talent-home');
 const dynamic=document.getElementById('wow-site-settings');
 if(!dynamic&&!document.querySelector('.gh-panel')&&(home||!['/guides/','/search/','/'].includes(path))){
  try{
   const data=await request('guides',home?{pageSize:'10'}:{relatedPath:path,pageSize:'4'});
   const rows=data.list.filter(r=>/^[a-f0-9]{32}$/.test(r.id)).slice(0,home?10:4);
   if(rows.length&&path==='/ah/'){
    const footer=document.querySelector('.site-footer');
    if(footer)footer.prepend(anchor('相关攻略 · '+rows[0].title,articleUrl(rows[0])));
   }else if(rows.length){
    const panel=element('section','gh-panel '+(home?'gh-home':'gh-related content-width'));
    const heading=element('div','gh-heading');
    const more=anchor('查看全部攻略 ›',href());
    if(home){more.target='_blank';more.rel='noopener';}
    heading.append(element('h2','',home?'最新攻略':'相关攻略'),more);
    const list=element('ul');
    for(const r of rows){const li=element('li');li.append(anchor(r.title,articleUrl(r)));list.append(li);}
    panel.append(heading,list);
    if(home)home.firstElementChild?.after(panel);
    else document.querySelector('main')?.after(panel);
   }
  }catch{/* Links are optional and never block the tool. */}
 }
 if(location.pathname==='/search/'||location.pathname==='/search'){
  const section=element('section','content-width published-guides');section.hidden=true;document.querySelector('main')?.after(section);let serial=0;
  async function search(q){const requestId=++serial;section.replaceChildren();section.hidden=!q;if(!q)return;const heading=element('div','published-guides-heading');heading.append(element('h2','','攻略搜索'),anchor('查看全部攻略结果',href({q})));section.append(heading,element('p','guide-meta','正在搜索攻略…'));
   try{const data=await request('guides',{q,pageSize:'6'});if(requestId!==serial)return;section.replaceChildren(heading);section.append(data.list.length?cards(data.list):element('p','guide-empty','没有符合条件的已发布攻略。'));}catch{if(requestId===serial)section.replaceChildren(heading,element('p','guide-meta','攻略搜索暂不可用，请稍后重试。'));}}
  void search(new URL(location.href).searchParams.get('q')??'');
  document.addEventListener('submit',e=>{if(e.target instanceof HTMLFormElement&&new URL(e.target.action,location.origin).pathname==='/search/'){const q=new FormData(e.target).get('q');void search(typeof q==='string'?q.trim():'');}},true);
  window.addEventListener('popstate',()=>void search(new URL(location.href).searchParams.get('q')??''));
 }
}
void init();
