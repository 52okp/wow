export const kinds = {item:['物品','items'],spell:['法术','spells'],npc:['NPC','npcs'],quest:['任务','quests'],dungeon:['地下城','dungeons']};
export function recordHref(kind,id) {
  if (!Object.prototype.hasOwnProperty.call(kinds,kind) || !/^[1-9]\d{0,14}$/.test(String(id))) return null;
  return '/record/?kind='+kind+'&id='+encodeURIComponent(String(id));
}
export class SourceError extends Error {
  constructor(status=503,key='UNAVAILABLE') {super('资料暂时无法读取');this.status=status;this.key=key;}
}
export function createSourceClient(fetcher=(...args)=>fetch(...args)) {
  let configuration;
  async function json(url,timeout) {
    const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),timeout);
    try {
      const response=await fetcher(url,{signal:controller.signal,cache:'no-store',credentials:'omit',headers:{Accept:'application/json'}});
      if (!response.ok) throw new SourceError(response.status);
      return await response.json();
    } catch(error) {if(error instanceof SourceError)throw error;throw new SourceError();}
    finally {clearTimeout(timer);}
  }
  function config() {
    return configuration??=(async()=>{
      try {const c=await json('/data-source.json',1500);return {mode:c?.mode==='backend'?'backend':'local',fallbackOnError:c?.fallbackOnError===true};}
      catch {return {mode:'local',fallbackOnError:false};}
    })();
  }
  async function request(path,query={}) {
    if((await config()).mode!=='backend')throw new SourceError(503,'LOCAL_MODE');
    const params=new URLSearchParams({path,...query});
    const body=await json('/wow-api.php?'+params,6000);
    if(body?.code!==1||!body.data||!body.meta?.dataVersion)throw new SourceError(502,'INVALID_RESPONSE');
    return body;
  }
  return {config,request};
}
export const sourceClient=createSourceClient();
export function canFallback(error,config) {
  // An explicit denial, missing/hidden record or expired snapshot must never resurrect static content.
  return config.fallbackOnError && (error.status>=500 || error.status===429);
}
