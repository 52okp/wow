<script setup lang="ts">
import {onMounted,reactive,ref,computed} from 'vue';import {onBeforeRouteLeave} from 'vue-router';import {Page} from '@vben/common-ui';import {Alert,Switch,Button,Card,Drawer,Form,FormItem,Input,Space,Table,Textarea,Upload,Select,InputNumber,Popconfirm,message,Modal} from 'ant-design-vue';import {api,can,uploadMedia} from '#/api/console';import {useTask} from './shared';import RichEditor from './rich-editor.vue';import MediaPicker from './media-picker.vue';
import BatchImport from './batch-import.vue';
import GuideTable from './guide-table.vue';
import QuestEditor from './quest-editor.vue';
import QuestPreview from './quest-preview.vue';
const {busy,error,run}=useTask();const rows=ref<any[]>([]);const table=ref<InstanceType<typeof GuideTable>>();const open=ref(false);const picker=ref(false);const initial=ref('');const form=reactive<any>({});const dirty=computed(()=>open.value&&JSON.stringify(form)!==initial.value);
const publicEnabled=ref(true);const categories=ref<any[]>([]);const categoryOpen=ref(false);const categoryForm=reactive({id:0,name:'',sort:0});const importing=ref(false);const saving=ref(false);const importWarnings=ref<string[]>([]);const preview=ref(false);
const commonPaths:Record<string,string>={
  '/commerce/':'商人青睐','/ah/':'实时拍卖行','/legacy/':'传承规划','/pets/':'猎人宠物','/tools/talent-calc/':'天赋模拟器',
  '/undermine-real/':'安德麦雷亚尔','/professions/':'专业升级','/dungeons/':'地下城','/quests/':'任务','/camping/':'野外营地与帐篷',
  '/profession-mining/':'采矿','/bis/':'BiS 装备','/map/':'世界地图','/dps-sim/':'DPS 模拟器',
};
const optionsFor=(entries:Record<string,string>)=>Object.entries(entries).map(([value,label])=>({value,label:label+' '+value}));
const pathOptions=ref(optionsFor(commonPaths));
let searchId=0;
let pathTimer:ReturnType<typeof setTimeout>|undefined;
function searchPaths(q:string){
  const serial=++searchId;
  clearTimeout(pathTimer);
  if(!q.trim()){pathOptions.value=optionsFor(commonPaths);return;}
  pathTimer=setTimeout(async()=>{
    const matches=Object.fromEntries(Object.entries(commonPaths).filter(([url,name])=>(name+url).toLowerCase().includes(q.trim().toLowerCase())));
    try{
      const result=await api('console/guides',undefined,{lookup:'pages',q:q.trim()});
      for(const item of result.list)if(item.path!=='/' && Number(item.visible))matches[item.path]=item.title;
    }catch{if(serial===searchId)message.warning('页面查询暂不可用，仍可直接输入站内路径');}
    if(serial===searchId)pathOptions.value=optionsFor(matches);
  },300);
}
const categoryOptions=computed(()=>categories.value.map(c=>({label:c.name,value:c.name})));
const escaped=(v:string)=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]!));
const previewHtml=computed(()=>`<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src http: https:; style-src 'unsafe-inline';"><style>body{max-width:850px;margin:24px auto;padding:0 20px;font:16px/1.8 system-ui;color:#243047;overflow-wrap:anywhere}img{max-width:100%;height:auto}table{border-collapse:collapse;max-width:100%}td,th{border:1px solid #ddd;padding:8px}pre{white-space:pre-wrap}h1{font-size:28px}</style></head><body><h1>${escaped(form.title)}</h1>${form.content??''}</body></html>`);
async function loadCategories(){categories.value=(await api('console/guidecategories')).list;}
function resetCategory(){Object.assign(categoryForm,{id:0,name:'',sort:0});}
async function saveCategory(){await api('console/guidecategories',{...categoryForm,action:'save'});await loadCategories();resetCategory();message.success('分类已保存');}
async function deleteCategory(id:number){await api('console/guidecategories',{id,action:'delete'});await loadCategories();resetCategory();message.success('分类已删除');}
const htmlInput=ref<HTMLInputElement>();const dragDepth=ref(0);const importedName=ref('');
function selectedHtml(e:Event){const input=e.target as HTMLInputElement;const files=input.files;if(files?.length)void importHtml(files[0]!);input.value='';}
function droppedHtml(e:DragEvent){dragDepth.value=0;const files=e.dataTransfer?.files;if(!files?.length)return;if(files.length!==1){message.warning('每次请导入一个 HTML 文件');return;}void importHtml(files[0]!);}
function dragHtml(e:DragEvent){if(e.dataTransfer)e.dataTransfer.dropEffect=busy.value||importing.value?'none':'copy';}
async function importHtml(file:File){
 if(importing.value||busy.value||!open.value)return;
 if(!/\.html?$/i.test(file.name)||!file.size||file.size>1024*1024){message.warning('请选择非空且不超过 1MB 的 HTML 文件');return;}
 importing.value=true;
 try{
  const hasContent=Boolean(form.title?.trim()||form.summary?.trim()||String(form.content??'').replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').trim()||/<(?:img|video|table)\b/i.test(form.content??''));
  if(hasContent){const confirmed=await new Promise<boolean>(resolve=>Modal.confirm({title:'用 HTML 替换当前攻略内容？',content:'将替换标题、摘要和正文，分类与封面保留。导入后仍需手动保存。',okText:'替换内容',cancelText:'取消',onOk:()=>{resolve(true);},onCancel:()=>{resolve(false);}}));if(!confirmed)return;}
  await run(async()=>{const body=new FormData();body.set('file',file);const result=await api('console/importguide',body);Object.assign(form,{title:result.title||file.name.replace(/\.html?$/i,''),summary:result.summary,content:result.content});importWarnings.value=result.warnings;importedName.value=file.name;message.success('已填入标题、摘要和正文，请核对后保存');});
 }finally{importing.value=false;}
}
const jsonInput=ref<HTMLInputElement>();
const previewPhone=ref(false);
const blankQuest=()=>({slug:'',steps:[],order:0,hot:false,featured:false});
let unsavedQuest:any;
function switchTemplate(route:boolean){
 if(form.id||Boolean(form.quest)===route)return;
 if(route && (String(form.content??'').replace(/<[^>]*>/g,'').trim()||/<(?:img|table)\b/i.test(form.content??''))){
   message.warning('这篇攻略已有普通正文，请先保存草稿，再新建任务攻略。');return;
 }
 if(!route && JSON.stringify(form.quest)!==JSON.stringify(blankQuest())){
   message.warning('已有任务内容，请先导出或保存后新建普通攻略。');return;
 }
 if(route)form.quest=unsavedQuest??blankQuest();
 else{unsavedQuest=form.quest;delete form.quest;}
}
async function importQuest(event:Event){
 const input=event.target as HTMLInputElement;
 const file=input.files?.[0];input.value='';
 if(!file||busy.value||importing.value)return;
 if(!/\.json$/i.test(file.name)||!file.size||file.size>262144){message.warning('请选择不超过 256 KB 的任务 JSON');return;}
 importing.value=true;
 try{
  if(form.id||form.title||form.summary||form.tags?.length||form.paths?.length||JSON.stringify(form.quest)!==JSON.stringify(blankQuest())){
   const yes=await new Promise<boolean>(resolve=>Modal.confirm({title:'替换当前任务路线？',content:'将替换标题、摘要、标签、关联路径及任务内容，保留封面和置顶权重。导入不会发布。',onOk:()=>{resolve(true)},onCancel:()=>{resolve(false)}}));
   if(!yes)return;
  }
  await run(async()=>{
    const body=new FormData();body.set('file',file);
    const row=await api('console/importguide',body);
    if(!row.quest || !Array.isArray(row.quest.steps))throw new Error('请先更新任务攻略后台');
    if(form.id && row.quest.slug!==form.quest.slug)throw new Error('网址短名不一致。请编辑同一篇攻略或新建任务攻略。');
    Object.assign(form,{title:row.title,summary:row.summary,quest:row.quest,tags:row.tags,paths:row.paths});
    message.success('已导入 '+row.quest.steps.length+' 项步骤，请预览后保存');
  });
 }finally{importing.value=false;}
}
function exportQuest(){
 const {title,summary,tags,paths,quest}=form;
 const blob=new Blob([JSON.stringify({version:1,title,summary,tags,paths,quest},null,2)],{type:'application/json'});
 const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=(title||'任务攻略')+'.json';link.click();
 setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
async function load(){
  const result=await api('console/guides',undefined,{lookup:'manage'});
  if(!result.manage)throw new Error('请先更新攻略管理后台文件，再刷新页面。');
  rows.value=result.list;
  publicEnabled.value=Boolean(result.enabled);
}
function refresh(){return run(load);}
function afterImport(){table.value?.reset();void refresh();}
async function edit(id?:string){unsavedQuest=undefined;importedName.value='';dragDepth.value=0;importWarnings.value=[];Object.keys(form).forEach(k=>delete form[k]);Object.assign(form,{tags:[],paths:[],pin:0,autoLinks:true},id?await api('console/guide',undefined,{id}):{title:'',category:'',cover:'',summary:'',content:'<p><br></p>',revision:0});initial.value=JSON.stringify(form);open.value=true;}
function close(){if(saving.value){message.info('正在保存，请稍候');return;}if(importing.value){message.info('请等待导入完成，或取消替换');return;}if(dirty.value){Modal.confirm({title:'放弃尚未保存的修改？',okText:'放弃修改',onOk:()=>{open.value=false;}});}else open.value=false;}
async function save(publish:boolean){
  if(form.quest && !form.quest.slug?.trim()){message.warning('请填写任务网址短名，首次保存后固定');return;}
  if(form.quest && publish && !form.quest.steps.length){message.warning('请先添加任务步骤');return;}
  saving.value=true;
  try{
    const result=await api('wow/guide',{guide:JSON.stringify({...form,published:undefined,category:form.category??'',pin:form.pin??0,publish})});
    const saved=await api('console/guide',undefined,{id:result.id});
    Object.assign(form,saved);
    initial.value=JSON.stringify(form);
    message.success(publish?'攻略已发布':'草稿已保存');
  }finally{
    saving.value=false;
  }
  await load();
}
async function changePublication(record:any,action:string){await api('console/guideaction',{id:record.id,revision:record.revision,action});message.success(action==='unpublish'?'攻略已下架':'草稿已删除');await load();}
async function migrate(){const r=await api('console/migrateguides',{});message.success('已新增 '+r.added+' 篇草稿，跳过 '+r.skipped+' 篇已有攻略');await Promise.all([load(),loadCategories()]);}
function cover(file:File){run(async()=>{form.cover=await uploadMedia(file);});return false;}
onBeforeRouteLeave(()=>!saving.value&&!importing.value&&(!dirty.value||window.confirm('攻略尚未保存，确定离开？')));onMounted(()=>run(async()=>{await Promise.all([load(),loadCategories()]);}));
</script><template><Page title="攻略创作" description="维护攻略草稿、富文本和发布副本"><Alert v-if="error" :message="error" type="error" class="mb-4" show-icon /><Alert v-if="!publicEnabled" type="warning" show-icon class="mb-4" message="公开查询尚未开启。攻略发布后，请到“导入与发布”开启查询，网站才能读取。" /><Card :bordered="false">
<GuideTable ref="table" :rows="rows" :busy="busy" :refresh="load" @refresh="refresh"
            @edit="(id:string)=>run(()=>edit(id))" @action="(row:any,action:string)=>run(()=>changePublication(row,action))">
<Space v-if="can('wow/guide')" wrap><Popconfirm title="将网站原有的 13 组说明内容导入为草稿？已有攻略不会覆盖，发布后接管对应页面的说明区域。" @confirm="run(migrate)"><Button :disabled="busy">导入网站原有攻略</Button></Popconfirm><Button :disabled="busy" @click="categoryOpen=true">分类管理</Button><BatchImport :disabled="busy" @changed="afterImport" /><Button type="primary" :disabled="busy" @click="run(()=>edit())">新建攻略</Button></Space>
</GuideTable></Card><Drawer :open="open" :width="1000" :destroy-on-close="true" title="攻略编辑" @close="close"><template #extra><Space v-if="can('wow/guide')"><Button :disabled="importing" @click="preview=true">预览正文</Button><Button :loading="busy" :disabled="importing" @click="run(()=>save(false))">保存草稿</Button><Button type="primary" :loading="busy" :disabled="importing" @click="run(()=>save(true))">保存并发布</Button></Space></template>
<Space style="margin-bottom:18px" wrap>
  <b>攻略模板</b>
  <Button :disabled="!!form.id||importing||saving" :type="!form.quest?'primary':'default'" @click="switchTemplate(false)">普通攻略</Button>
  <Button :disabled="!!form.id||importing||saving" :type="form.quest?'primary':'default'" @click="switchTemplate(true)">任务攻略</Button>
  <template v-if="form.quest && can('wow/guide')">
    <input ref="jsonInput" type="file" hidden accept=".json" aria-label="任务 JSON 文件" @change="importQuest" />
    <Button :loading="importing" :disabled="saving" @click="jsonInput?.click()">导入任务 JSON</Button>
    <Button @click="exportQuest">导出 JSON</Button>
  </template>
</Space>
<div v-if="!form.quest && can('wow/guide')" class="mb-5">
<input ref="htmlInput" class="hidden" type="file" accept=".html,.htm" aria-label="选择 HTML 攻略文件" :disabled="busy||importing" @change="selectedHtml" />
<button type="button" class="html-dropzone" :class="{'is-dragging':dragDepth>0&&!busy&&!importing}" :disabled="busy||importing" @click="htmlInput?.click()" @dragenter.prevent="dragDepth++" @dragover.prevent="dragHtml" @dragleave.prevent="dragDepth=Math.max(0,dragDepth-1)" @drop.prevent="droppedHtml">
<svg class="html-upload-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4m-4 4 4-4 4 4M4 16v4h16v-4" /></svg>
<strong>{{importing?'正在处理 HTML…':dragDepth>0?'松开鼠标，导入 HTML':'拖拽 HTML 文件到这里，或点击选择'}}</strong>
<span class="text-muted-foreground">可选 · 支持 UTF-8 的 .html / .htm 文件，最大 1MB</span>
<span class="text-muted-foreground">自动填入下方标题、摘要和正文，也可以不上传，直接编写攻略</span>
</button>
<p v-if="importedName" class="mt-2 text-sm text-muted-foreground" aria-live="polite">已导入：{{importedName}} · 内容已填入下方，可继续编辑，保存后生效</p>
</div><Alert v-if="error" :message="error" type="error" class="mb-4" /><Alert v-for="warning in importWarnings" :key="warning" :message="warning" type="warning" show-icon class="mb-3" /><Form layout="vertical" :inert="importing||saving||undefined"><div class="grid gap-x-5 md:grid-cols-2"><FormItem label="标题" required><Input v-model:value="form.title" :maxlength="255" placeholder="请输入攻略标题" /></FormItem><FormItem label="分类（选填，仅供后台整理）"><Select v-model:value="form.category" :options="categoryOptions" allow-clear show-search placeholder="无需分类也可发布" /><Button v-if="can('wow/guide')" type="link" class="!px-0" @click="categoryOpen=true">管理分类</Button></FormItem></div><div class="grid gap-x-5 md:grid-cols-2">
<FormItem label="标签（选填，最多 8 个）"><Select v-model:value="form.tags" mode="tags" :token-separators="[',','，']" placeholder="输入商人青睐、拍卖行等关键词，回车确认" /></FormItem>
<FormItem label="置顶权重（0 不置顶，数值大的优先）"><InputNumber v-model:value="form.pin" :min="0" :max="999" :precision="0" /></FormItem>
</div>
<FormItem label="关联资料页与工具（选填，最多 24 个）">
<Select v-model:value="form.paths" mode="tags" :options="pathOptions" :filter-option="false" :token-separators="[',','，']" placeholder="搜索页面名称，或输入 /item/248684/ 等路径后回车" @search="searchPaths" />
<div class="mt-2 flex items-center gap-2 text-sm"><Switch v-model:checked="form.autoLinks" /> 根据标题和标签自动补充常用页面，关闭后只使用手动选择的页面。</div>
<div class="mt-1 text-sm text-muted-foreground">发布后，关联页面会展示这篇攻略。相同页面或标签的文章会互相推荐。仅保存草稿不会改变线上推荐。</div>
</FormItem>
<FormItem label="封面"><div class="flex flex-wrap gap-3"><Input v-model:value="form.cover" placeholder="封面图片地址" class="!w-96" /><Upload :before-upload="cover" :show-upload-list="false" accept="image/png,image/jpeg,image/webp,image/gif"><Button :loading="busy">上传封面</Button></Upload><Button v-if="can('file/index')" @click="picker=true">从素材库选择</Button></div><img v-if="form.cover" :src="form.cover" alt="攻略封面" class="mt-3 h-24 rounded object-cover" /></FormItem><FormItem label="摘要"><Textarea v-model:value="form.summary" :rows="3" :maxlength="1000" /></FormItem><QuestEditor v-if="form.quest" :quest="form.quest" :locked="!!form.id"/><FormItem v-else label="正文"><RichEditor v-if="open" v-model="form.content" /></FormItem></Form><p class="text-sm text-muted-foreground">保存草稿不影响已有发布副本。并发修改会提示冲突，请重新载入后核对。</p></Drawer><MediaPicker v-model:open="picker" @select="(url:string)=>{form.cover=url;picker=false;}" /><Modal v-model:open="preview" title="攻略正文预览" :width="1000" :footer="null"><template v-if="form.quest">
<Space class="mb-3"><Button @click="previewPhone=false">电脑预览</Button><Button @click="previewPhone=true">手机预览</Button></Space>
<QuestPreview :form="form" :phone="previewPhone"/>
</template><template v-else><Alert message="预览当前正文内容，发布前请核对图片、表格和排版。" type="info" show-icon class="mb-4" /><iframe title="攻略正文预览" sandbox="" referrerpolicy="no-referrer" :srcdoc="previewHtml" class="w-full rounded border bg-white" style="height:65vh" /></template></Modal>
<Modal v-model:open="categoryOpen" title="攻略分类管理" :width="760" :footer="null"><p class="mb-4 text-muted-foreground">排序值越大越靠前。已有攻略引用的分类不能直接改名或删除，以免影响草稿和发布副本。</p><Form layout="vertical"><div class="grid grid-cols-2 gap-4"><FormItem label="分类名称"><Input v-model:value="categoryForm.name" :maxlength="100" placeholder="例如：副本攻略" /></FormItem><FormItem label="排序"><InputNumber v-model:value="categoryForm.sort" :min="-99999" :max="99999" :precision="0" /></FormItem></div><Space class="mb-5"><Button type="primary" :loading="busy" @click="run(saveCategory)">{{categoryForm.id?'保存分类':'新增分类'}}</Button><Button :disabled="busy" @click="resetCategory">清空</Button></Space></Form><Table :data-source="categories" row-key="name" :pagination="false" :columns="[{title:'分类',dataIndex:'name'},{title:'排序',dataIndex:'sort'},{title:'操作',key:'action'}]"><template #bodyCell="{column,record}"><template v-if="column.key==='action'"><Space><Button type="link" :disabled="busy" @click="Object.assign(categoryForm,{id:Number(record.id),name:record.name,sort:Number(record.sort)})">{{record.id?'编辑':'登记分类'}}</Button><Popconfirm v-if="record.id" title="删除这个未使用的分类？" @confirm="run(()=>deleteCategory(Number(record.id)))"><Button type="link" danger :disabled="busy">删除</Button></Popconfirm></Space></template></template></Table></Modal></Page></template>
<style scoped>
.html-dropzone{display:flex;align-items:center;justify-content:center;flex-direction:column;gap:8px;width:100%;min-height:150px;padding:18px 16px;border:2px dashed hsl(var(--border));border-radius:10px;background:hsl(var(--muted)/.3);text-align:center;cursor:pointer;transition:background .18s,border-color .18s;}
.html-dropzone:hover:not(:disabled),.html-dropzone.is-dragging,.html-dropzone:focus-visible{border-color:hsl(var(--primary));background:hsl(var(--primary)/.06);}
.html-dropzone:focus-visible{outline:2px solid hsl(var(--primary));outline-offset:3px;}
.html-dropzone:disabled{cursor:wait;opacity:.65;}
.html-dropzone>*{pointer-events:none;}
.html-dropzone strong{font-size:15px;}
.html-dropzone span{font-size:12px;}
.html-upload-icon{width:28px;height:28px;color:hsl(var(--primary));}
</style>
