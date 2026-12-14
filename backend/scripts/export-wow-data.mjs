// Local build tool only; the PHP server does not require Node.js.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const [sourceArg,outputArg]=process.argv.slice(2);
if(!sourceArg||!outputArg)throw new Error('Usage: node export-wow-data.mjs SITE_SOURCE OUTPUT.ndjson');
const root=resolve(sourceArg),output=resolve(outputArg);
const read=async p=>JSON.parse(await readFile(resolve(root,p),'utf8'));
const kinds={item:'items',spell:'spells',npc:'npcs',quest:'quests',dungeon:'dungeons'};
const data=Object.fromEntries(await Promise.all(Object.entries(kinds).map(async([k,n])=>[k,await read('public/data/library/'+n+'.json')])));
const guides=await read('src/data/quest-guides.json'),dungeons=await read('src/data/dungeon-details.json'),icons=await read('public/data/item-icons.json');
const {ragefireDetails}=await import(pathToFileURL(resolve(root,'src/data/ragefire.mjs')));
const indexes=Object.fromEntries(Object.entries(data).map(([k,d])=>[k,new Map(d.rows.map(r=>[r.id,r]))]));
const site='https://wow.52okp.com';
const image=p=>p?new URL(p,site).href:null;
const icon=id=>id?`https://render.worldofwarcraft.com/us/icons/56/${id}.jpg`:null;
function relations(kind,ids,note=''){
 const map=new Map();for(const x of ids||[]){const id=typeof x==='object'?x.id:x;if(!Number.isSafeInteger(Number(id))||Number(id)<=0)continue;const r=indexes[kind].get(Number(id));const name=r?.name||x.name||data.quest.rewardCatalog?.[id]?.name||String(id);const key=kind+':'+id;const text=typeof note==='function'?note(x):note;
  const old=map.get(key);if(old){if(text&&!old.note.includes(text))old.note+="；"+text;continue;}
  map.set(key,{key,kind,id:String(id),name,iconUrl:null,note:text,available:!!r});
 }return [...map.values()];
}
const builds=Object.fromEntries(Object.entries(data).map(([k,d])=>[k,d.build]));const unique=[...new Set(Object.values(builds))];
const lines=[],counts={};
for(const [kind,d] of Object.entries(data)){
 const seen=new Set();counts[kind]=0;
 for(const row of d.rows){if(!Number.isSafeInteger(row.id)||row.id<=0)continue;if(seen.has(row.id))throw new Error('Duplicate '+kind+':'+row.id);seen.add(row.id);
  const r={key:kind+':'+row.id,kind,id:String(row.id),name:row.name,nameEn:row.nameEn||'',iconUrl:kind==='item'?icon(icons[row.id]):null,summary:String(row.detail||'').slice(0,160),badges:[row.quality,row.area,row.faction].filter(Boolean),websiteUrl:site+(kind==='dungeon'?'/cn/dungeons/':'/cn/'+kind+'/')+row.id+'/',facts:d.columns.filter(c=>c.key!=='name'&&row[c.key]!=null&&row[c.key]!=='').map(c=>({key:c.key,label:c.label,value:Array.isArray(row[c.key])?row[c.key].join('、'):String(row[c.key])})),sections:row.detail?[{key:'description',title:'说明',text:String(row.detail)}]:[],images:row.image?[{url:image(row.image),caption:row.name}]:[],sources:(d.sources||[]).map(s=>({name:s.name,url:s.href||s.url||null})),notices:[d.note,unique.length>1?`此类资料来源构建号：${d.build}；不同资料类别版本可能不同。`:null].filter(x=>typeof x==='string'&&x),relations:{}};
  if(kind==='quest'){const g=guides[row.id]||{};for(const [key,title] of [['goal','任务目标'],['story','任务说明'],['goalEn','原文目标'],['storyEn','原文说明']])if(g[key])r.sections.push({key,title,text:g[key]});r.relations={previous:relations('quest',g.previous),next:relations('quest',g.next),rewards:relations('item',row.rewardItems),rewardChoices:relations('item',row.rewardChoices)};}
  if(kind==='dungeon'&&dungeons[row.id]){let d=dungeons[row.id];if(row.id===389)d=ragefireDetails({...d,quests:(d.quests||[]).map(id=>indexes.quest.get(id)).filter(Boolean)});r.relations={bosses:relations('npc',(d.bosses||[]).map(b=>({id:b.npc,name:b.name}))),loot:relations('item',d.loot,x=>(x.sources||[]).map(s=>s.name).filter(Boolean).join('、')),quests:relations('quest',d.quests)};}
  lines.push(JSON.stringify(r)+'\n');counts[kind]++;
 }
}
const body=lines.join('');const manifest={format:'wow-data-v1',complete:true,count:lines.length,counts,sourceBuilds:builds,gameBuild:unique.length===1?unique[0]:null,sha256:createHash('sha256').update(body).digest('hex')};
await mkdir(dirname(output),{recursive:true});await writeFile(output,JSON.stringify(manifest)+'\n'+body,{flag:'wx'});
console.log(JSON.stringify({output,...manifest},null,2));
