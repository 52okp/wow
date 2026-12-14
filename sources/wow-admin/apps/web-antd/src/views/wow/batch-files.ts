// Local discovery only. Never upload a directory, a path, or a Markdown file.
export type BatchRow = {
  file: File;
  path: string;
  title: string;
  slug: string;
  tags: string[];
  paths: string[];
  selected: boolean;
  status: 'ready' | 'blocked' | 'skipped' | 'saving' | 'saved' | 'failed';
  note: string;
  format: 'HTML' | 'JSON';
  warning: string;
};

async function utf8(file: File) {
  return new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
}

function publicationFields(text: string) {
  const lines=text.replace(/\*\*/g,'').split(/\r?\n/);
  function field(label: string) {
    const single=new RegExp('^\\s*(?:[-*]\\s*)?'+label+'\\s*[:：]\\s*(.+)$');
    for (let i=0;i<lines.length;i++) {
      const match=lines[i]!.match(single);
      if (match) return match[1]!;
      if (new RegExp('^#{1,5}\\s*'+label+'(?:[（(].*)?\\s*$').test(lines[i]!)) {
        const section=[];
        for (const line of lines.slice(i+1)) {
          if (/^#/.test(line)) break;
          if (line.trim()) section.push(line.trim());
        }
        return section.join('\n');
      }
    }
    return '';
  }
  const tags=field('(?:标签建议|建议标签|标签)').split('\n')[0]!
    .replace(/（最多.*$/,'').replace(/。$/,'').split(/[、,，;；]/).map(v=>v.trim())
    .filter(v=>!!v && !/[<>#]/.test(v) && [...v].length<=20 && !/^(无|留空|暂无)$/.test(v));
  const list=field('(?:后台建议关联路径|建议关联路径|关联路径)');
  const paths=Array.from(list.matchAll(/(?:^|[\s\x60、,，;；])(?:https:\/\/wow\.52okp\.com)?((?:\/[a-zA-Z0-9_-]+)+\/)(?=$|[\s\x60、,，;；。()（）])/g),m=>m[1]!)
    .filter(v=>v.length<=191 && !/^\/(?:cn|guides|data|_wow|search)\//i.test(v));
  return {tags:[...new Set(tags)].slice(0,8), paths:[...new Set(paths)].slice(0,24)};
}

const key=(v:string)=>v.trim().normalize('NFKC').toLowerCase();
const pathOf=(file:File)=>file.webkitRelativePath||file.name;
const excluded=/(?:^|\/)(?:\.[^/]*|待核实[^/]*|待校验[^/]*|草稿|样例|示例|模板|备份|历史稿件|已废弃|history|skills|records|node_modules|__MACOSX)(?:\/|$)/i;
const deliverable=/(?:^|\/)可导入\//;
export async function discover(files:File[]) {
  const paths=files.map(pathOf);
  const scoped=paths.some(path=>deliverable.test(path)&&!excluded.test(path));
  const byPath=new Map(files.map(f=>[pathOf(f),f]));
  const rows:BatchRow[]=[];
  const seenTitles=new Set<string>();
  const seenSlugs=new Set<string>();
  const candidates=files.filter(f=>{
    const path=pathOf(f);
    return (!scoped||deliverable.test(path))&&!excluded.test(path)&&
      /\.(html?|json)$/i.test(f.name)&&!/(?:禁止发布|仅供演示|待核实|\.index\.json$|^guide-template\.html$)/i.test(f.name);
  }).sort((a,b)=>pathOf(a).localeCompare(pathOf(b),'zh-CN',{numeric:true}));
  for (const file of candidates) {
    const path=pathOf(file);
    const json=/\.json$/i.test(file.name);
    const row:BatchRow={file,path,title:file.name,slug:'',tags:[],paths:[],selected:false,
      status:'blocked',note:'',warning:'',format:json?'JSON':'HTML'};
    try {
      if (!file.size) throw new Error('文件为空');
      if (file.size>(json?262144:1048576)) throw new Error(json?'超过 256 KB':'超过 1 MB');
      const text=await utf8(file);
      if (json) {
        const doc=JSON.parse(text);
        if (!doc?.quest && !(doc?.version===1 && doc?.title)) continue;
        if (doc?.version!==1||typeof doc.title!=='string'||typeof doc.quest?.slug!=='string'||
            !doc.quest.slug||!Array.isArray(doc.quest.steps)||!doc.quest.steps.length)
          throw new Error('任务版本、标题、网址短名或步骤不完整');
        row.title=doc.title.trim();
        row.slug=doc.quest.slug;
        if (Array.isArray(doc.tags)) row.tags=doc.tags.filter((v:unknown)=>typeof v==='string');
        if (Array.isArray(doc.paths)) row.paths=doc.paths.filter((v:unknown)=>typeof v==='string');
      } else {
        // Inert template: no resource loads or execution of scripts from local files.
        const template=document.createElement('template');
        template.innerHTML=text;
        const dom=template.content;
        const body=dom.querySelector('article')||dom.querySelector('main');
        if (!body) throw new Error('缺少 article 或 main，建议用单篇导入');
        row.title=dom.querySelector('title')?.textContent?.trim()||body.querySelector('h1')?.textContent?.trim()||'';
        const info=file.webkitRelativePath?byPath.get(path.slice(0,path.lastIndexOf('/')+1)+'发布信息.md'):null;
        if (info) {
          try {
            if (info.size>131072) throw new Error();
            const meta=await utf8(info);
            const label=meta.replace(/\*\*/g,'').match(/^(?:[-*]\s*)?(?:完整标题|标题)\s*[:：]\s*(.+)$/m)?.[1];
            if (label && key(label)!==key(row.title)) throw new Error();
            if (!label && candidates.some(other=>other!==file && pathOf(other).slice(0,pathOf(other).lastIndexOf('/'))===path.slice(0,path.lastIndexOf('/')))) throw new Error();
            Object.assign(row,publicationFields(meta));
          } catch { row.warning='未能匹配发布信息，仅使用正文文件'; }
        }
      }
      if (!row.title||[...row.title].length>255||/禁止发布|仅供演示|待核实|\{\{/.test(row.title))
        throw new Error('请核对标题，样例或待核实稿不可批量导入');
      if (seenTitles.has(key(row.title)) || (row.slug && seenSlugs.has(key(row.slug)))) {
        row.status='skipped';row.note='本批标题或任务网址重复';
      } else {
        seenTitles.add(key(row.title));
        if (row.slug) seenSlugs.add(key(row.slug));
        row.selected=true;row.status='ready';
      }
    } catch (e) {
      row.note=e instanceof SyntaxError?'JSON 格式错误':e instanceof TypeError?'请使用 UTF-8 文件':(e as Error).message;
    }
    rows.push(row);
  }
  return {rows,scoped,ignored:files.length-rows.length};
}
