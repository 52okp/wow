<script setup lang="ts">
import {computed, ref, watch} from 'vue';
import {onBeforeRouteLeave} from 'vue-router';
import {Alert, Button, Input, Modal, Popconfirm, Progress, Select, Space, Table, Tag} from 'ant-design-vue';
import {api,can} from '#/api/console';

type Guide={id:string;revision:number;title:string;category:string;is_published:number|string;kind:'quest'|'article';updated_at:string};
type Action='publish'|'unpublish';
const props=defineProps<{rows:Guide[];busy:boolean;refresh:()=>Promise<void>}>();
const emit=defineEmits<{refresh:[];edit:[id:string];action:[row:Guide,action:'unpublish'|'delete']}>();
const writable=computed(()=>can('wow/guide'));
const title=ref(''),status=ref('all'),kind=ref('all'),category=ref('*'),day=ref('');
const page=ref(1),size=ref(20);
const keys=ref<string[]>([]);
const live=(row:Guide)=>Number(row.is_published)===1;
const localTime=(value:string)=>new Date(value).toLocaleString('sv-SE',{timeZone:'Asia/Shanghai',hour12:false});
const dateOf=(row:Guide)=>localTime(row.updated_at).slice(0,10);
const draftTotal=computed(()=>props.rows.filter(row=>!live(row)).length);
const states=computed(()=>[
  {value:'all',name:'全部',count:props.rows.length},
  {value:'draft',name:'草稿',count:draftTotal.value},
  {value:'live',name:'已发布',count:props.rows.length-draftTotal.value},
]);
const typeOptions=[{value:'all',label:'全部类型'},{value:'article',label:'普通攻略'},{value:'quest',label:'任务攻略'}];
const categories=computed(()=>[
  {value:'*',label:'全部分类'},{value:'-',label:'未分类'},
  ...[...new Set(props.rows.map(r=>r.category).filter(Boolean))].sort().map(label=>({value:'c'+label,label})),
]);
const dates=computed(()=>[{value:'',label:'全部日期'},...[...new Set(props.rows.map(dateOf))].sort().reverse().map(value=>({value,label:value}))]);
const filtered=computed(()=>{
  const q=title.value.trim().toLowerCase();
  return props.rows.filter(r=>
    (!q||r.title.toLowerCase().includes(q))&&
    (status.value==='all'||(status.value==='live')===live(r))&&
    (kind.value==='all'||r.kind===kind.value)&&
    (category.value==='*'||(r.category?'c'+r.category:'-')===category.value)&&
    (!day.value||dateOf(r)===day.value)
  );
});
function reset(){
  title.value='';status.value='all';kind.value='all';category.value='*';day.value='';page.value=1;keys.value=[];
}
defineExpose({reset});
watch([title,status,kind,category,day],()=>{page.value=1;keys.value=[];},{flush:'sync'});
watch(()=>props.rows,()=>{
  keys.value=[];
  if(!categories.value.some(c=>c.value===category.value))category.value='*';
  if(!dates.value.some(d=>d.value===day.value))day.value='';
  page.value=Math.max(1,Math.min(page.value,Math.ceil(filtered.value.length/size.value)));
});
const selected=computed(()=>{
  const ids=new Set(keys.value);
  return filtered.value.filter(r=>ids.has(r.id));
});
const drafts=computed(()=>selected.value.filter(row=>!live(row)));
const published=computed(()=>selected.value.filter(live));
const rowSelection=computed(()=>writable.value?{
  selectedRowKeys:keys.value,preserveSelectedRowKeys:true,columnWidth:44,
  onChange:(values:string[])=>{keys.value=values;},
}:undefined);
const columns=[
  {title:'标题',dataIndex:'title'},{title:'类型',key:'kind',width:108},{title:'分类',key:'category',width:106},
  {title:'状态',key:'status',width:106},{title:'更新时间（北京时间）',key:'time',width:190},{title:'操作',key:'action',width:172},
];
function paginate(p:{current:number;pageSize:number}){page.value=p.current;size.value=p.pageSize;}

const modal=ref(false),running=ref(false),finished=ref(false),stop=ref(false);
const action=ref<Action>('publish');
const targets=ref<Guide[]>([]),skipped=ref(0),success=ref(0),processed=ref(0);
const issues=ref<string[]>([]),failure=ref('');
const verb=computed(()=>action.value==='publish'?'发布':'下架');
function prepare(value:Action){
  if(running.value||props.busy)return;
  const chosen=value==='publish'?drafts.value:published.value;
  if(!chosen.length)return;
  targets.value=chosen.slice();
  skipped.value=selected.value.length-chosen.length;
  action.value=value;finished.value=false;stop.value=false;issues.value=[];failure.value='';
  success.value=0;processed.value=0;modal.value=true;
}
async function execute(){
  if(running.value||finished.value||!modal.value)return;
  running.value=true;
  try{
    for(let i=0;i<targets.value.length&&!stop.value;i+=10){
      const group=targets.value.slice(i,i+10);
      const items=group.map(row=>({id:row.id,revision:Number(row.revision)}));
      const controller=new AbortController();
      const timeout=setTimeout(()=>controller.abort(),60000);
      try{
        const response=await api('console/guidepublications',{action:action.value,items},undefined,{silent:true,signal:controller.signal});
        const results=response?.results;
        if(!Array.isArray(results)||results.length!==group.length||
           !group.every((row,j)=>results[j]?.id===row.id&&typeof results[j]?.ok==='boolean'))
          throw new Error('返回结果不完整');
        group.forEach((row,j)=>{
          const result=results[j];
          if(result.ok)success.value++;
          if(!result.ok||result.message)issues.value.push(row.title+' · '+(result.message||'未完成'));
        });
        processed.value+=group.length;
      }catch(error){
        failure.value=(controller.signal.aborted?'请求超时':(error as Error).message)+'。本组结果未确认，已停止后续操作，请核对刷新后的状态。';
        break;
      }finally{clearTimeout(timeout);}
    }
    keys.value=[];
    try{await props.refresh();}catch{failure.value+=' 列表刷新失败，请刷新网页后再操作。';}
  }finally{running.value=false;finished.value=true;}
}
onBeforeRouteLeave(()=>!running.value);
</script>

<template>
  <div class="guide-line">
    <Space wrap>
      <Input v-model:value="title" allow-clear placeholder="搜索攻略标题" style="width:202px" />
      <Button :loading="busy" @click="emit('refresh')">查询</Button>
    </Space>
    <slot/>
  </div>
  <div class="guide-line filters">
    <div class="states">
      <button v-for="tab in states" :key="tab.value" type="button" :aria-pressed="status===tab.value"
              @click="status=tab.value">{{tab.name}} <span>{{tab.count}}</span></button>
    </div>
    <Space wrap>
      <Select v-model:value="kind" :options="typeOptions" aria-label="攻略类型" style="width:118px"/>
      <Select v-model:value="category" :options="categories" aria-label="攻略分类" style="width:130px"/>
      <Select v-model:value="day" :options="dates" aria-label="更新日期（北京时间）" style="width:138px"/>
      <Button type="link" @click="reset">重置筛选</Button>
    </Space>
  </div>
  <div class="guide-line actions">
    <Space wrap>
      <span>筛选结果 <strong>{{filtered.length}}</strong> 篇</span>
      <template v-if="writable">
        <span>已选 <strong>{{selected.length}}</strong> 篇</span>
        <Button type="link" :disabled="busy||!filtered.length||selected.length===filtered.length"
                @click="keys=filtered.map(r=>r.id)">全选筛选结果（{{filtered.length}}）</Button>
        <Button v-if="selected.length" type="link" @click="keys=[]">取消选择</Button>
      </template>
    </Space>
    <Space v-if="writable" wrap>
      <Button type="primary" :disabled="busy||!drafts.length" @click="prepare('publish')">批量发布（{{drafts.length}}）</Button>
      <Button :disabled="busy||!published.length" @click="prepare('unpublish')">批量下架（{{published.length}}）</Button>
    </Space>
  </div>
  <Table :columns="columns" :data-source="filtered" row-key="id" :row-selection="rowSelection" :loading="busy" :scroll="{x:970}"
         :pagination="{current:page,total:filtered.length,pageSize:size,showSizeChanger:true,pageSizeOptions:['20','50','100']}" @change="paginate">
    <template #bodyCell="{column,record}">
      <template v-if="column.key==='kind'">{{record.kind==='quest'?'任务攻略':'普通攻略'}}</template>
      <template v-if="column.key==='category'">{{record.category||'—'}}</template>
      <template v-if="column.key==='time'">{{localTime(record.updated_at)}}</template>
      <template v-if="column.key==='status'">
        <Tag :color="live(record)?'green':'default'" :title="live(record)?'有线上副本，最新编辑可能尚未发布':'尚无线上副本'">{{live(record)?'已发布':'草稿'}}</Tag>
      </template>
      <template v-if="column.key==='action'">
        <Button type="link" size="small" :disabled="busy" @click="emit('edit',record.id)">编辑</Button>
        <Popconfirm v-if="writable" :title="live(record)?'下架后网站将无法读取此攻略，草稿保留。确定下架？':'确定删除这个未发布的草稿？'"
          @confirm="emit('action',record,live(record)?'unpublish':'delete')">
          <Button type="link" size="small" danger :disabled="busy">{{live(record)?'下架':'删除草稿'}}</Button>
        </Popconfirm>
      </template>
    </template>
  </Table>
  <Modal v-model:open="modal" :title="'批量'+verb" :closable="!running" :mask-closable="false" :keyboard="!running">
    <template v-if="!running&&!finished">
      <p>确认{{verb}} <strong>{{targets.length}}</strong> 篇{{action==='publish'?'草稿':'已发布攻略'}}？</p>
      <p v-if="skipped">已排除 {{skipped}} 篇{{action==='publish'?'有发布副本的文章':'未发布草稿'}}。</p>
      <Alert class="my-3" show-icon :type="action==='publish'?'info':'warning'"
         :message="action==='publish'?'将公开以下草稿，包括已设置的首页推荐。':'下架后访客将无法查看以下文章，后台保留草稿。'"/>
      <ol class="guide-review"><li v-for="row in targets" :key="row.id">{{row.title}}</li></ol>
    </template>
    <template v-else>
      <p aria-live="polite">已确认处理 {{processed}} / {{targets.length}} 篇，{{verb}}成功 {{success}} 篇，未成功 {{processed-success}} 篇。</p>
      <Progress :percent="Math.floor(processed*100/targets.length)" :status="issues.length||failure?'exception':undefined"/>
      <Alert v-if="failure" type="warning" :message="failure" show-icon/>
      <p v-else-if="finished&&processed<targets.length">已停止，余下 {{targets.length-processed}} 篇未处理。</p>
      <ol v-if="issues.length" class="guide-review"><li v-for="issue in issues" :key="issue">{{issue}}</li></ol>
    </template>
    <template #footer>
      <Button v-if="running" :disabled="stop" @click="stop=true">{{stop?'正在完成当前组…':'停止后续操作'}}</Button>
      <Button v-else-if="finished" type="primary" @click="modal=false">完成</Button>
      <template v-else>
        <Button @click="modal=false">取消</Button>
        <Button type="primary" :danger="action==='unpublish'" @click="execute">确认{{verb}} {{targets.length}} 篇</Button>
      </template>
    </template>
  </Modal>
</template>
<style scoped>
.guide-line{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.filters{padding:16px 0 12px}
.states{display:flex;gap:4px;flex-wrap:wrap;background:hsl(var(--muted)/.55);border-radius:7px;padding:3px}
.states button{border:0;background:transparent;cursor:pointer;padding:5px 12px;color:hsl(var(--muted-foreground));border-radius:5px}
.states button span{font-size:12px;margin-left:3px}
.states button[aria-pressed=true]{background:hsl(var(--background));color:hsl(var(--primary));box-shadow:0 1px 4px #1018281a;font-weight:600}
.actions{border-top:1px solid hsl(var(--border));padding:10px 0}
.actions strong{color:hsl(var(--primary))}
.actions :deep(.ant-btn-link){padding-inline:5px}
.guide-review{max-height:36vh;overflow:auto;list-style:decimal inside;padding:4px 0;line-height:1.8;overflow-wrap:anywhere}
</style>
