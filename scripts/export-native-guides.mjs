import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../../',import.meta.url)));
import {nativeGuides} from '../../wow.52okp.com/site/native-content.mjs';
import {pages} from '../../wow.52okp.com/site/catalog.mjs';
import {existsSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const esc=v=>String(v).replace(/[&<>\"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c]));
const list=Object.entries(nativeGuides).filter(([key])=>pages[key]&&!existsSync('wow.52okp.com/src/pages/'+key+'/index.astro')).map(([key,g])=>({id:createHash('sha256').update('wow-native-guide:'+key).digest('hex').slice(0,32),path:'/'+key+'/',title:g.title,category:key.startsWith('profession-')?'专业升级':['attunements','raid-consumables'].includes(key)?'副本与团本':'特色玩法',cover:'',summary:g.description??pages[key].description,content:'<h2>'+esc(g.title)+'</h2>'+g.facts.map(([h,p])=>'<h3>'+esc(h)+'</h3><p>'+esc(p)+'</p>').join('')+(g.source?'<p>参考资料：<a href="'+esc(g.source)+'">查看来源</a></p>':'')}));
writeFileSync('wow-backend/database/native-guides.json',JSON.stringify({format:'wow-native-guides-v1',list},null,2));console.log(list.map(x=>x.path).join('\n'));
