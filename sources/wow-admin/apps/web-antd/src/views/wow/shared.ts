import {ref,onBeforeUnmount} from 'vue';
export const kinds=[{value:'item',label:'物品'},{value:'spell',label:'法术'},{value:'npc',label:'NPC'},{value:'quest',label:'任务'},{value:'dungeon',label:'副本'}];
export function useTask(){const busy=ref(false);const error=ref('');let alive=true;onBeforeUnmount(()=>{alive=false;});async function run(fn:()=>Promise<any>){if(busy.value)return;busy.value=true;error.value='';try{return await fn();}catch(e){error.value=e instanceof Error?e.message:String(e);}finally{busy.value=false;}}return{busy,error,run,alive:()=>alive};}
export const short=(v:string)=>v? v.slice(0,12):'—';
export const stateName=(v:string)=>({staged:'待导入',importing:'导入中',ready:'可采用',complete:'已完成',published:'已发布',building:'构建中',cancelled:'已取消',failed:'失败',conflict:'存在冲突',queued:'排队中',running:'执行中',success:'成功',recovery_required:'需要恢复'}[v]||v);
