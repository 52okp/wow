<script setup lang="ts">
import {computed,ref,watch} from 'vue';
import {Button,Input,InputNumber,Pagination,Popconfirm,Switch} from 'ant-design-vue';
defineOptions({name:'NativeValue'});
const model=defineModel<any>({required:true});const props=withDefaults(defineProps<{label?:string;depth?:number;itemTemplate?:any}>(),{label:'内容',depth:0});
const expanded=ref(props.depth<1);const page=ref(1);const filter=ref('');
const labels:Record<string,string>={name:'名称',title:'标题',description:'说明',detail:'详细说明',summary:'摘要',id:'游戏 ID',level:'等级',required:'需求等级',requiredLevel:'需求等级',category:'分类',quality:'品质',slot:'部位',school:'学派',rank:'等级',rows:'资料条目',columns:'列定义',filters:'筛选项',source:'来源',sources:'来源说明',materials:'材料',items:'物品',quests:'任务',bosses:'首领',loot:'掉落',rewards:'奖励',rewardItems:'固定奖励',rewardChoices:'可选奖励',pieces:'套装部件',bonuses:'套装效果',classes:'职业',x:'横坐标',y:'纵坐标',map:'地图',steps:'步骤',recipes:'配方',stages:'技能阶段',value:'值',label:'显示名称',href:'链接',url:'链接',image:'图片',icon:'图标',enabled:'启用',sort:'排序',navigation:'导航入口',featured:'首页推荐攻略 ID',note:'备注',output:'产出',min:'最小值',max:'最大值',skill:'技能',requiredSkill:'技能要求',effect:'效果',facility:'制作设施',profession:'专业'};
const entries=computed(()=>{const v=model.value;if(!v||typeof v!=='object')return [];return Object.entries(v).filter(([k,value])=>!filter.value||`${k} ${JSON.stringify(value)}`.toLowerCase().includes(filter.value.toLowerCase()));});
const visible=computed(()=>entries.value.slice((page.value-1)*12,page.value*12));watch(filter,()=>page.value=1);
function clone(value:any){return JSON.parse(JSON.stringify(value));}
function add(){if(Array.isArray(model.value)){model.value.push(model.value.length?clone(model.value[model.value.length-1]):props.itemTemplate?clone(props.itemTemplate):props.label==='rows'?{id:0,name:''}:props.label==='navigation'?{label:'新入口',href:'/',group:'',enabled:true,sort:0}:'');page.value=Math.ceil(entries.value.length/12);}}
function remove(key:string){if(Array.isArray(model.value))model.value.splice(Number(key),1);else delete model.value[key];page.value=Math.min(page.value,Math.max(1,Math.ceil(entries.value.length/12)));}
</script>
<template><div class="native-value">
  <template v-if="model!==null&&typeof model==='object'">
    <div class="flex flex-wrap items-center gap-2"><Button size="small" @click="expanded=!expanded">{{expanded?'收起':'展开'}}</Button><strong>{{labels[label]||label}}</strong><span class="text-muted-foreground">{{Array.isArray(model)?`${model.length} 项`:`${Object.keys(model).length} 个字段`}}</span><Button v-if="Array.isArray(model)" size="small" @click="add">新增一项</Button></div>
    <div v-if="expanded" class="mt-3 space-y-3 border-l pl-3"><Input v-if="entries.length>12||filter" v-model:value="filter" placeholder="查找名称、ID 或字段" allow-clear/><div v-for="[key,value] in visible" :key="key" class="rounded border p-3"><div v-if="Array.isArray(model)" class="mb-2 flex items-center justify-between"><span>{{Number(key)+1}} · {{value&&typeof value==='object'?((value as any).name||(value as any).title||(value as any).id||'条目'):''}}</span><Popconfirm title="删除这一项？保存并发布后生效。" @confirm="remove(key)"><Button size="small" danger>删除</Button></Popconfirm></div><NativeValue v-model="model[key]" :label="Array.isArray(model)?'条目':key" :depth="depth+1"/></div><Pagination v-if="entries.length>12" v-model:current="page" :page-size="12" :total="entries.length" :show-size-changer="false" size="small"/></div>
  </template>
  <label v-else class="block"><span class="mb-2 block text-muted-foreground">{{labels[label]||label}} <small v-if="labels[label]">{{label}}</small></span><Switch v-if="typeof model==='boolean'" v-model:checked="model"/><InputNumber v-else-if="typeof model==='number'" v-model:value="model" style="width:100%"/><Input.TextArea v-else v-model:value="model" :auto-size="{minRows:1,maxRows:8}" :placeholder="model===null?'未设置':''"/></label>
</div></template>
