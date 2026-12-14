<script setup lang="ts">
import {onMounted,ref} from 'vue';import {onBeforeRouteLeave} from 'vue-router';import {Page} from '@vben/common-ui';import {Alert,Button,Card,Popconfirm,Progress,Space,Table,Tag,message} from 'ant-design-vue';import {api,can} from '#/api/console';import {short,stateName,useTask} from './shared';
const task=useTask();const {busy,error,alive}=task;const processing=ref(false);async function run(fn:()=>Promise<any>){try{return await task.run(fn);}finally{processing.value=false;}}const state=ref<any>({});const batches=ref<any[]>([]);const releases=ref<any[]>([]);const progress=ref(0);const activity=ref('');const paused=ref(false);const file=ref<File>();const fileInput=ref<HTMLInputElement>();
const dragDepth=ref(0);
function chooseFiles(files:FileList|null){
  if(busy.value||!files?.length)return;
  if(files.length!==1){message.warning('每次请选择一个 NDJSON 资料包');return;}
  const next=files[0]!;
  if(!/\.ndjson$/i.test(next.name)){message.warning('请选择 .ndjson 格式的资料包');return;}
  if(!next.size){message.warning('资料包不能为空');return;}
  if(next.size>150*1024*1024){message.warning('资料包不能超过 150MB');return;}
  file.value=next;progress.value=0;
}
function selected(e:Event){const input=e.target as HTMLInputElement;chooseFiles(input.files);input.value='';}
function dropFile(e:DragEvent){dragDepth.value=0;chooseFiles(e.dataTransfer?.files??null);}
function dragOver(e:DragEvent){if(e.dataTransfer)e.dataTransfer.dropEffect=busy.value?'none':'copy';}
function fileSize(size:number){return size<1024*1024?`${(size/1024).toFixed(1)} KB`:`${(size/1024/1024).toFixed(1)} MB`;}

async function load(){const r=await api('console/progress');state.value=r.state;batches.value=r.batches;releases.value=r.releases;}
async function importBatch(id:string){processing.value=true;paused.value=false;activity.value='正在导入资料';while(alive()&&!paused.value){const r=await api('wow/importstep',{id});activity.value='已处理 '+r.processed+' 条 · '+stateName(r.status);if(!['staged','importing'].includes(r.status))break;}await load();}
async function upload(){processing.value=true;if(!file.value){message.warning('请先选择 NDJSON 资料包');return;}const f=file.value;if(f.size>150*1024*1024)throw new Error('资料包不能超过 150MB');paused.value=false;const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');for(let offset=0;offset<f.size;){if(!alive()||paused.value){activity.value='上传已暂停，重新选择上传可重试';return;}const end=Math.min(offset+524288,f.size);const body=new FormData();body.set('id',id);body.set('offset',String(offset));body.set('file',f.slice(offset,end),'chunk.bin');const r=await api('wow/uploadchunk',body);offset=r.offset;progress.value=Math.floor(offset/f.size*100);activity.value='正在上传 '+progress.value+'%';}const batch=await api('wow/uploadfinish',{id,size:f.size});await importBatch(batch.id);}
async function build(id?:string){processing.value=true;paused.value=false;const key=id||(await api('wow/publish',{})).id;while(alive()&&!paused.value){const r=await api('wow/publishstep',{id:key});activity.value='构建发布：已处理 '+r.processed+' 条';if(r.status==='published'){message.success('资料发布完成');break;}}await load();}
async function mutate(node:string,data:any){await api('wow/'+node,data);message.success('操作成功');await load();}
async function prune(){processing.value=true;let r;do{r=await api('wow/prune',{retain:2});activity.value='正在清理过期快照';}while(alive()&&!r.done&&!paused.value);await load();}
const batchCols=[{title:'批次',key:'id'},{title:'状态',key:'status'},{title:'已处理',dataIndex:'processed'},{title:'新增',dataIndex:'added'},{title:'变化',dataIndex:'changed'},{title:'冲突',dataIndex:'conflicts'},{title:'操作',key:'action',width:240}];
const releaseCols=[{title:'版本',key:'id'},{title:'状态',key:'status'},{title:'条数',dataIndex:'processed'},{title:'创建时间',dataIndex:'created_at'},{title:'操作',key:'action'}];
onBeforeRouteLeave(()=>{if(processing.value)return window.confirm('离开后将暂停后续请求，已导入或构建的进度会保留。确定离开？');});
onMounted(()=>run(load));
</script><template><Page title="导入与发布" description="上传资料、检查差异，然后发布给已接入的应用"><div class="space-y-5"><Alert v-if="error" :message="error" type="error" show-icon /><Card title="公开资料" :bordered="false"><Space wrap><Tag :color="Number(state.enabled)?'green':'default'">{{Number(state.enabled)?'公开查询已开启':'公开查询已关闭'}}</Tag><span>当前版本 {{short(state.publication)}}</span><Button :disabled="busy" @click="run(load)">刷新状态</Button><Popconfirm v-if="can('wow/enable')" :title="Number(state.enabled)?'关闭公开资料查询？':'开启公开资料查询？'" @confirm="run(()=>mutate('enable',{enabled:Number(state.enabled)?0:1}))"><Button :disabled="busy">{{Number(state.enabled)?'关闭查询':'开启查询'}}</Button></Popconfirm><Popconfirm v-if="can('wow/publish')" title="根据当前批次和人工修正构建并发布新版本？" @confirm="run(()=>build())"><Button type="primary" :disabled="busy||!!state.building||!state.batch">构建并发布</Button></Popconfirm><Button v-if="state.building&&can('wow/publishstep')" :disabled="busy" @click="run(()=>build(state.building))">继续未完成发布</Button><Popconfirm v-if="state.building&&can('wow/cancel')" title="取消当前未完成的发布？" @confirm="run(()=>mutate('cancel',{}))"><Button danger :disabled="busy">取消发布</Button></Popconfirm></Space><Alert v-if="activity" :message="activity" type="info" class="mt-4" /><Button v-if="processing" class="mt-3" @click="paused=true">完成当前请求后暂停</Button></Card><Card title="导入完整资料包" :bordered="false"><p class="mb-4 text-muted-foreground">支持最大 150MB 的 NDJSON 资料包。导入仅进入暂存区，检查差异并采用后才能发布。人工修正会保留。</p><input ref="fileInput" class="hidden" type="file" accept=".ndjson" :disabled="busy" aria-label="选择 NDJSON 资料包" @change="selected" />
<button type="button" class="upload-dropzone" :class="{'is-dragging':dragDepth>0&&!busy}" :disabled="busy" @click="fileInput?.click()" @dragenter.prevent="dragDepth++" @dragover.prevent="dragOver" @dragleave.prevent="dragDepth=Math.max(0,dragDepth-1)" @drop.prevent="dropFile">
  <svg class="upload-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4m-4 4 4-4 4 4M4 16v4h16v-4" /></svg>
  <span class="upload-title">{{dragDepth>0&&!busy?'松开鼠标，选择资料包':'拖拽资料包到这里，或点击选择文件'}}</span>
  <span class="text-muted-foreground">支持 .ndjson 格式，单个文件不超过 150MB</span>
  <span class="upload-hint text-muted-foreground">选择后点击下方「上传并导入」，不会自动发布</span>
</button>
<div class="upload-actions">
  <div class="upload-selection" aria-live="polite"><template v-if="file"><span class="upload-filename" :title="file.name">{{file.name}}</span><span class="text-muted-foreground">{{fileSize(file.size)}}</span><Button type="link" size="small" :disabled="busy" @click="file=undefined;progress=0">移除</Button></template><span v-else class="text-muted-foreground">尚未选择资料包</span></div>
  <Button v-if="can('wow/uploadchunk')&&can('wow/uploadfinish')&&can('wow/importstep')" type="primary" :disabled="busy||!file" @click="run(upload)">上传并导入</Button>
</div><Progress v-if="progress" :percent="progress" class="mt-4" /><Table class="mt-5" :columns="batchCols" :data-source="batches" row-key="id" :pagination="false" :scroll="{x:900}"><template #bodyCell="{column,record}"><template v-if="column.key==='id'"><span :title="record.id">{{short(record.id)}}</span><Tag v-if="record.id===state.batch" color="blue">当前批次</Tag></template><template v-if="column.key==='status'">{{stateName(record.status)}}</template><template v-if="column.key==='action'"><Space><Button v-if="['staged','importing'].includes(record.status)&&can('wow/importstep')" size="small" :disabled="busy" @click="run(()=>importBatch(record.id))">继续导入</Button><Popconfirm v-if="can('wow/usebatch')" title="已核对差异，采用该批次作为下次发布的数据源？" @confirm="run(()=>mutate('usebatch',{id:record.id}))"><Button size="small" :disabled="busy||record.status!=='ready'||record.id===state.batch">采用批次</Button></Popconfirm></Space></template></template></Table></Card><Card title="发布历史" :bordered="false"><template #extra><Popconfirm v-if="can('wow/prune')" title="保留当前版本和最近两个发布版本，清理更旧的快照？" @confirm="run(prune)"><Button :disabled="busy">清理旧快照</Button></Popconfirm></template><Table :columns="releaseCols" :data-source="releases" row-key="id" :pagination="false" :scroll="{x:700}"><template #bodyCell="{column,record}"><template v-if="column.key==='id'">{{short(record.id)}} <Tag v-if="record.id===state.publication" color="green">当前</Tag></template><template v-if="column.key==='status'">{{stateName(record.status)}}</template><template v-if="column.key==='action'"><Popconfirm v-if="can('wow/activate')" title="切换公开查询到此资料版本？" @confirm="run(()=>mutate('activate',{id:record.id}))"><Button size="small" :disabled="busy||record.status!=='published'||record.id===state.publication">切换版本</Button></Popconfirm></template></template></Table></Card></div></Page></template>
<style scoped>
.upload-dropzone{display:flex;width:100%;min-height:180px;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:24px 16px;border:2px dashed hsl(var(--border));border-radius:10px;background:hsl(var(--muted)/.3);cursor:pointer;transition:background .18s,border-color .18s;text-align:center;}
.upload-dropzone:hover:not(:disabled),.upload-dropzone.is-dragging,.upload-dropzone:focus-visible{border-color:hsl(var(--primary));background:hsl(var(--primary)/.06);}
.upload-dropzone:focus-visible{outline:2px solid hsl(var(--primary));outline-offset:3px;}
.upload-dropzone:disabled{cursor:not-allowed;opacity:.55;}
.upload-dropzone>*{pointer-events:none;}
.upload-icon{width:36px;height:36px;color:hsl(var(--primary));}
.upload-title{font-size:16px;font-weight:600;}
.upload-hint{font-size:12px;}
.upload-actions{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-top:16px;}
.upload-selection{display:flex;align-items:center;gap:10px;min-width:0;flex-wrap:wrap;}
.upload-filename{overflow-wrap:anywhere;font-weight:500;}
</style>
