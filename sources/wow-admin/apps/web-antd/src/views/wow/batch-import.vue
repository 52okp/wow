<script setup lang="ts">
import {computed, ref} from 'vue';
import {onBeforeRouteLeave} from 'vue-router';
import {Alert, Button, Checkbox, Modal, Progress, Space, Tag, message} from 'ant-design-vue';
import {api} from '#/api/console';
import {discover, type BatchRow} from './batch-files';

defineProps<{disabled:boolean}>();
const emit=defineEmits<{changed:[]}>();
const visible=ref(false), scanning=ref(false), running=ref(false), stop=ref(false);
const folder=ref<HTMLInputElement>(), files=ref<HTMLInputElement>();
const supportsFolder='webkitdirectory' in document.createElement('input');
const rows=ref<BatchRow[]>([]);
const ignored=ref(0), rootName=ref(''), scoped=ref(false), onlyProblems=ref(false);
const done=ref(0), total=ref(0), banner=ref('');
const locked=computed(()=>scanning.value||running.value);
const selectable=(r:BatchRow)=>r.status==='ready'||r.status==='failed';
const problem=(r:BatchRow)=>r.status==='failed'||r.status==='blocked'||r.status==='skipped';
const displayed=computed(()=>onlyProblems.value?rows.value.filter(problem):rows.value);
const available=computed(()=>displayed.value.filter(selectable));
const count=(status:BatchRow['status'])=>rows.value.filter(r=>r.status===status).length;
const chosen=computed(()=>available.value.filter(r=>r.selected));
const allSelected=computed(()=>available.value.length>0&&available.value.length===chosen.value.length);
const jsonCount=computed(()=>rows.value.filter(r=>r.format==='JSON').length);
const labels={ready:'待导入',blocked:'需检查',skipped:'已跳过',saving:'上传中',saved:'已完成',failed:'可重试'};
const colors={ready:'default',blocked:'orange',skipped:'orange',saving:'blue',saved:'green',failed:'red'};
function close(){
  if(locked.value)return;
  visible.value=false;
  rows.value=[];rootName.value='';banner.value='';total.value=0;
}
function all(){
  const next=!allSelected.value;
  for(const row of available.value)row.selected=next;
}
async function scan(event:Event) {
  const input=event.target as HTMLInputElement;
  const list=Array.from(input.files??[]);
  input.value='';
  if(!list.length||locked.value)return;
  scanning.value=true;
  banner.value='';total.value=0;rows.value=[];onlyProblems.value=false;
  rootName.value=list[0]?.webkitRelativePath?.split('/')[0]||'手动选择的文件';
  try {
    const result=await discover(list);
    rows.value=result.rows;scoped.value=result.scoped;ignored.value=result.ignored;
    if(!rows.value.length)banner.value='未找到攻略正文。请选择成品目录，或单独多选 HTML 和任务 JSON。';
  }catch{banner.value='文件读取失败，请重新选择可访问的文件夹。';}
  finally{scanning.value=false;}
}
function request(mode:'draft'|'publish'){
  if(locked.value||!chosen.value.length)return;
  const list=chosen.value.slice();
  const publish=mode==='publish';
  Modal.confirm({
    title:publish?'确认公开发布 '+list.length+' 篇攻略？':'导入 '+list.length+' 篇到草稿箱？',
    content:publish?'导入成功后将直接对外发布，包括任务文件中的推荐设置。请确认已核对版本、内容与推荐位。重复项将跳过。':'逐篇新建草稿，现有草稿和发布副本都不会被覆盖。可在攻略创作中逐篇预览。',
    okText:publish?'确认公开发布':'确认导入草稿',okType:publish?'danger':'primary',cancelText:'取消',
    onOk:()=>{void upload(list,mode);},
  });
}
async function upload(list:BatchRow[], mode:'draft'|'publish'){
  if(locked.value||!visible.value)return;
  running.value=true;stop.value=false;onlyProblems.value=false;banner.value='';
  total.value=list.length;done.value=0;
  let changed=false;
  try {
    for(const row of list){
      if(stop.value)break;
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),45000);
      row.status='saving';row.note='';
      try {
        const data=new FormData();
        data.set('file',row.file,row.file.name);
        data.set('mode',mode);
        if(row.format==='HTML')data.set('metadata',JSON.stringify({tags:row.tags,paths:row.paths}));
        const result=await api('console/batchguide',data,undefined,{silent:true,signal:controller.signal});
        if(result?.status==='skipped'){
          row.status='skipped';row.note=result.reason;
        }else if(result?.status===mode&&result.id){
          row.status='saved';changed=true;
          row.note=(mode==='publish'?'已发布':'已存草稿')+' '+(result.warnings||[]).join(' ');
        }else throw new Error('未确认保存结果，请检查后台版本或刷新攻略列表。');
        row.selected=false;
      }catch(error){
        row.status='failed';
        row.note=controller.signal.aborted?'等待超时，保存状态未确认。可重试，已保存的会跳过。':(error as Error).message||'请求失败';
        if(/请重新登录|没有此操作权限|HTTP (401|404)|CSRF/i.test(row.note)){
          stop.value=true;banner.value='已暂停。请检查登录、权限和后台版本后再试。';
        }
      }finally{
        clearTimeout(timer);done.value++;
      }
    }
    if(stop.value&&!banner.value&&done.value<total.value)banner.value='已停止，尚未处理的文件仍可继续导入。';
  }finally{
    running.value=false;
    if(changed)emit('changed');
    if(done.value===total.value)message.info('本轮处理结束，请核对完成和跳过的数量。');
  }
}
onBeforeRouteLeave(()=>!locked.value);
</script>
<template>
  <Button :disabled="disabled" @click="visible=true">批量导入</Button>
  <Modal :open="visible" centered title="批量导入攻略" :width="980" :closable="!locked"
    :keyboard="!locked" :mask-closable="false" @cancel="close">
    <div class="batch-start">
      <Space wrap>
        <input ref="folder" type="file" multiple webkitdirectory hidden @change="scan" />
        <input ref="files" type="file" multiple accept=".html,.htm,.json" hidden @change="scan" />
        <Button type="primary" :disabled="locked||!supportsFolder" @click="folder?.click()">选择文件夹</Button>
        <Button :disabled="locked" @click="files?.click()">多选正文文件</Button>
        <span v-if="scanning">正在本机识别…</span>
        <b v-else>{{rootName}}</b>
      </Space>
      <p>选择整批成品目录即可递归查找 HTML 和任务 JSON。有「可导入」时只读取该目录下的正文，跳过待核实稿、示例和核验记录。</p>
      <p>HTML 可从同目录的《发布信息.md》提取标签和明确列出的关联路径。确认前不上传，导入时跳过已有标题或任务网址。</p>
      <p v-if="!supportsFolder">此浏览器不支持文件夹选择，请多选正文文件或使用新版 Chrome、Edge。</p>
    </div>
    <Alert v-if="banner" type="warning" show-icon class="my-3" :message="banner" />
    <template v-if="rows.length">
      <div class="batch-bar"><b>{{scoped?'仅可导入目录 · ':''}}普通 {{rows.length-jsonCount}}　任务 {{jsonCount}}　忽略 {{ignored}} 个文件</b>
        <span>完成 {{count('saved')}}　跳过 {{count('skipped')}}　需检查 {{count('blocked')}}　失败 {{count('failed')}}</span>
      </div>
      <div v-if="total" class="batch-bar"><span>本轮 {{done}} / {{total}}</span>
        <Progress style="max-width:75%" :show-info="false" :percent="Math.round(done/total*100)" />
      </div>
      <div class="batch-bar">
        <Checkbox :checked="allSelected" :disabled="locked||!available.length" :indeterminate="!!chosen.length&&!allSelected" @change="all">全选可导入项（已选 {{chosen.length}}）</Checkbox>
        <Checkbox v-model:checked="onlyProblems" :disabled="locked">只看跳过、需检查和失败项</Checkbox>
      </div>
      <div class="batch-list">
        <div v-for="row in displayed" :key="row.path" class="batch-item">
          <Checkbox v-model:checked="row.selected" :disabled="locked||!selectable(row)" :aria-label="row.title" />
          <div class="batch-info">
            <strong>{{row.title}}</strong>
            <small :title="row.path">{{row.path.includes('/')?row.path.slice(0,row.path.lastIndexOf('/')):row.path}}</small>
            <details v-if="row.tags.length||row.paths.length||row.slug">
              <summary>{{row.format}} · {{row.tags.length}} 个标签 · {{row.paths.length}} 条关联{{row.slug?' · /quests/'+row.slug+'/':''}}</summary>
              <small>{{row.tags.join('、')}} {{row.paths.join(' ')}}</small>
            </details>
            <small v-if="row.warning" class="batch-warning">{{row.warning}}</small>
          </div>
          <div><Tag :color="colors[row.status]">{{labels[row.status]}}</Tag><small>{{row.note}}</small></div>
        </div>
        <div v-if="!displayed.length" class="batch-item">没有异常条目</div>
      </div>
    </template>
    <template #footer>
      <Space wrap>
        <Button v-if="running" :disabled="stop" @click="stop=true">{{stop?'正在完成当前篇…':'停止后续导入'}}</Button>
        <Button v-else :disabled="scanning" @click="close">关闭</Button>
        <Button :disabled="locked||!chosen.length" @click="request('publish')">导入并发布所选</Button>
        <Button type="primary" :disabled="locked||!chosen.length" @click="request('draft')">导入所选为草稿（{{chosen.length}}）</Button>
      </Space>
    </template>
  </Modal>
</template>
<style scoped>
.batch-start{padding:14px 16px;border:1px dashed hsl(var(--border));border-radius:8px;background:hsl(var(--muted)/.35)}
.batch-start p,.batch-item small{margin:5px 0 0;color:hsl(var(--muted-foreground));font-size:13px;display:block}
.batch-bar{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin:12px 0}
.batch-list{overflow:auto;max-height:min(44vh, max(150px, 100vh - 396px));border:1px solid hsl(var(--border));border-radius:8px}
.batch-item{display:grid;gap:10px;grid-template-columns:20px minmax(0,1fr) minmax(98px,21%);align-items:start;padding:12px;overflow-wrap:anywhere}
.batch-item+.batch-item{border-top:1px solid hsl(var(--border))}
.batch-item:hover{background:hsl(var(--muted)/.4)}
.batch-info>small:first-of-type{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.batch-info summary{font-size:12px;cursor:pointer;color:hsl(var(--primary));margin-top:4px}
.batch-info .batch-warning{color:#ba7614}
</style>
