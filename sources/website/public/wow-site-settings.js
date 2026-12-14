const node=document.getElementById('wow-site-settings');
if(node){
 const settings=JSON.parse(node.textContent);const links=[...document.querySelectorAll('.site-navigation a')];
 for(const entry of settings.navigation||[]){
  if(typeof entry.href!=='string')continue;let desired;try{desired=new URL(entry.href,location.origin);if(!['http:','https:'].includes(desired.protocol)||desired.username||desired.password)continue;}catch{continue;}
  let found=false;
  for(const a of links){const actual=new URL(a.href);if(actual.origin!==desired.origin||actual.pathname!==desired.pathname)continue;found=true;if(entry.enabled===false){(a.closest('li')||a).remove();continue;}if(typeof entry.label==='string')a.textContent=entry.label;a.dataset.cmsSort=String(Number(entry.sort)||0);const section=[...document.querySelectorAll('.navigation-dropdown section')].find(s=>s.querySelector('h2')?.textContent===entry.group);if(section&&a.closest('li'))section.querySelector('ul').append(a.closest('li'));}
  if(!found&&entry.enabled!==false){const section=[...document.querySelectorAll('.navigation-dropdown section')].find(s=>s.querySelector('h2')?.textContent===entry.group)||document.querySelector('.navigation-dropdown section');const prototype=section?.querySelector('li');if(prototype){const li=prototype.cloneNode(true);const a=li.querySelector('a');a.textContent=entry.label||entry.href;a.href=entry.href;a.removeAttribute('aria-current');a.removeAttribute('data-nav-page');a.dataset.cmsSort=String(Number(entry.sort)||0);section.querySelector('ul').append(li);}}
 }
 for(const list of document.querySelectorAll('.navigation-dropdown ul,.navigation-shortcuts')){const children=[...list.children];children.sort((a,b)=>Number(b.classList.contains('gh-entry'))-Number(a.classList.contains('gh-entry'))||Number((b.querySelector('a')||b).dataset.cmsSort||0)-Number((a.querySelector('a')||a).dataset.cmsSort||0));list.append(...children);}
}
