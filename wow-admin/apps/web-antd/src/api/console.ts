import {message} from 'ant-design-vue';import {useAccessStore} from '@vben/stores';
let csrf='';let booting:Promise<any>|undefined;
// Proxies and expired sessions can return an HTML page even on HTTP 200.
// Never display the response body, which can include server paths or login forms.
async function readEnvelope(response:Response, node:string) {
  const result=await response.json().catch(()=>null);
  if(result && typeof result==='object' && typeof result.code==='number')return result;
  const status=response.status;
  const label=(node==='console/importguide'||node==='console/batchguide')?'攻略导入失败':node==='wow/guide'?'攻略保存结果未确认':'请求失败';
  const hints:Record<number,string>={
    401:'请检查登录状态。',
    403:'服务器拒绝了请求，请检查账号权限和站点拦截记录。',
    404:'未找到接口，请检查后台部署和路由。',
    413:'请求内容超出服务器允许的大小。',
    429:'请求过于频繁，请稍后再试。',
  };
  const hint=hints[status] || (response.redirected?'请求发生跳转，请检查登录状态和后台地址。':
    status>=500?'请检查对应时间的服务器和 PHP 错误日志。':'请检查登录状态和站点请求记录。');
  const kind=/text\/html/i.test(response.headers.get('content-type')||'')?'返回了网页':'未返回有效的接口数据';
  const next=node==='wow/guide'?'请先核对攻略列表，避免重复提交。':'';
  throw new Error(label+'（HTTP '+status+'，'+node+'）'+kind+'。'+hint+next);
}
export async function bootstrapSession(){if(!booting)booting=fetch('/admin/console/bootstrap.html',{credentials:'same-origin',cache:'no-store'}).then(async r=>{const b=await readEnvelope(r,'console/bootstrap');if(b.code!==1)throw new Error(b.info||'初始化失败');csrf=b.data.csrf;return b.data;}).finally(()=>{booting=undefined;});return booting;}
export async function api<T=any>(node:string,data?:Record<string,any>|FormData,query?:Record<string,any>,options?:{silent?:boolean;signal?:AbortSignal}):Promise<T>{
 if(data&&!csrf)await bootstrapSession();const qs=new URLSearchParams();Object.entries(query||{}).forEach(([k,v])=>{if(v!=null)qs.set(k,String(v));});
 const headers:Record<string,string>={Accept:'application/json','X-Requested-With':'XMLHttpRequest'};let body:BodyInit|undefined;
 if(data){headers['X-Admin-CSRF']=csrf;if(data instanceof FormData)body=data;else{const p=new URLSearchParams();Object.entries(data).forEach(([k,v])=>{if(v!==undefined)p.set(k,typeof v==='object'?JSON.stringify(v):String(v));});body=p;}}
 try{const r=await fetch('/admin/'+node+'.html'+(qs.size?'?'+qs:''),{method:data?'POST':'GET',body,headers,signal:options?.signal,credentials:'same-origin',cache:'no-store'});const b=await readEnvelope(r,node);
 if(r.status===401||(b.code!==1&&b.url?.includes('login'))){useAccessStore().setAccessToken('');csrf='';if(!location.hash.startsWith('#/auth/login'))location.hash='/auth/login';}
 if(!r.ok||b.code!==1)throw new Error(b.info||'请求失败 ('+r.status+')');return b.data as T;
 }catch(e){if(!options?.silent)message.error(e instanceof Error?e.message:'网络请求失败');throw e;}}
export async function uploadMedia(file:File):Promise<string>{const f=new FormData();f.set('file',file);return(await api('console/media',f)).url;}
export function can(node:string){return useAccessStore().accessCodes.includes('admin/'+node);}
export async function action(node:string,data:Record<string,any>={}){await api(node,data);message.success('操作成功');}