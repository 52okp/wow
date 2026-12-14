<script setup lang="ts">
import {ref} from 'vue';
import {Button,Input,InputNumber,Select,Switch,Popconfirm,Space} from 'ant-design-vue';
import MediaPicker from './media-picker.vue';
import maps from './quest-maps.json';
import {can} from '#/api/console';

const props=defineProps<{quest:any; locked:boolean}>();
const sides=[{value:'both',label:'双方共用'},{value:'alliance',label:'联盟'},{value:'horde',label:'部落'}];
const zones=Object.entries(maps).map(([value,label])=>({value:Number(value),label:label+' · '+value}));
const picker=ref(false);
let pick:(url:string)=>void;
function select(target:any,key:string){
  pick=url=>{target[key]=url;picker.value=false;};
  picker.value=true;
}
function add(side='both'){
  props.quest.steps.push({title:'',side,actions:[],note:'',image:'',points:[]});
}
function move(i:number,offset:number){
  const list=props.quest.steps;
  list.splice(i+offset,0,...list.splice(i,1));
}
</script>
<template>
<div class="route-editor">
  <h3>任务专题</h3>
  <div class="fields">
    <label>网址短名 · 首次保存后固定<Input v-model:value="quest.slug" :disabled="locked" :maxlength="64" placeholder="例如 18-slot-bag" /></label>
    <label>等级与适用范围<Input v-model:value="quest.level" :maxlength="80" placeholder="等级、职业或阵营限制" /></label>
    <label>奖励说明<Input v-model:value="quest.reward" :maxlength="150" /></label>
    <label>奖励物品 ID<InputNumber v-model:value="quest.rewardId" :min="0" :precision="0" placeholder="可选" /></label>
  </div>
  <div class="hint">/quests/{{quest.slug || '短名'}}/　仅限小写英文、数字和短横线。物品、任务、NPC 编号请使用本站已核对的 ID，可留空或填 0。</div>
  <label>前置条件与准备<Input.TextArea v-model:value="quest.requirements" :rows="2" :maxlength="500" /></label>
  <div class="recommend">
    <Space wrap><Switch v-model:checked="quest.featured" /> 首页任务特别推荐
    <Switch v-model:checked="quest.hot" /> Hot 标记　排序权重 <InputNumber v-model:value="quest.order" :min="0" :max="999" :precision="0" /></Space>
    <div class="fields">
      <label>卡片标题<Input v-model:value="quest.shortTitle" :maxlength="32" placeholder="默认使用攻略标题" /></label>
      <label>卡片副标题<Input v-model:value="quest.subtitle" :maxlength="48" placeholder="默认使用等级说明" /></label>
    </div>
    <Space wrap><Input v-model:value="quest.icon" placeholder="卡片图标地址，可留空" style="width:260px"/>
      <Button v-if="can('file/index')" @click="select(quest,'icon')">选择图标</Button>
    </Space>
  </div>
  <h3>路线步骤</h3>
  <p class="hint">连续的阵营步骤自动分成左右两列，各列按录入顺序显示。插入“双方共用”后两条路线合并。坐标按区域地图百分比填写。</p>
  <div v-for="(s,i) in quest.steps" :key="i" class="step" :data-side="s.side">
    <Space wrap><b>第 {{Number(i)+1}} 项</b>
      <Select v-model:value="s.side" :options="sides" style="width:120px"/>
      <Button :disabled="!i" @click="move(Number(i),-1)">上移</Button>
      <Button :disabled="Number(i)+1===quest.steps.length" @click="move(Number(i),1)">下移</Button>
      <Popconfirm title="删除这一步及对应坐标？" @confirm="quest.steps.splice(i,1)"><Button danger>删除步骤</Button></Popconfirm>
    </Space>
    <Input v-model:value="s.title" placeholder="步骤标题" :maxlength="100"/>
    <Input.TextArea :value="s.actions.join('\n')" @update:value="(v:string)=>s.actions=v.split('\n')" :rows="3" placeholder="操作说明，每行一条，发布时自动编号"/>
    <Space wrap>
      <label>任务 ID<InputNumber v-model:value="s.questId" placeholder="任务 ID" :min="0" :precision="0" /></label>
      <label>NPC ID<InputNumber v-model:value="s.npcId" placeholder="NPC ID" :min="0" :precision="0" /></label>
      <label>物品 ID<InputNumber v-model:value="s.itemId" placeholder="物品 ID" :min="0" :precision="0" /></label>
    </Space>
    <div v-for="(pt,j) in s.points" :key="j" class="coords">
      <Select v-model:value="pt.map" :options="zones" show-search option-filter-prop="label" placeholder="选择区域地图" style="width:200px"/>
      <label>坐标 X<InputNumber v-model:value="pt.x" :min="0" :max="100" :precision="2" placeholder="X"/></label>
      <label>坐标 Y<InputNumber v-model:value="pt.y" :min="0" :max="100" :precision="2" placeholder="Y"/></label>
      <Input v-model:value="pt.label" :maxlength="80" placeholder="坐标说明" style="width:190px"/>
      <Button danger type="link" @click="s.points.splice(j,1)">移除</Button>
    </div>
    <Space wrap>
      <Button :disabled="s.points.length>=12" @click="s.points.push({label:''})">＋ 添加坐标</Button>
      <Input v-model:value="s.image" placeholder="补充路线图片地址" style="width:250px"/>
      <Button v-if="can('file/index')" @click="select(s,'image')">选择路线图</Button>
    </Space>
    <Input v-model:value="s.note" :maxlength="800" placeholder="注意事项（可选）"/>
  </div>
  <Space wrap><Button v-for="side in sides" :key="side.value" :disabled="quest.steps.length>=60" @click="add(side.value)">＋ {{side.label}}步骤</Button></Space>
  <MediaPicker v-model:open="picker" @select="(url:string)=>pick(url)" />
</div>
</template>
<style scoped>
.route-editor,.step,.recommend{display:grid;gap:14px}
.route-editor{padding-bottom:28px}
h3{font-size:17px;font-weight:650}
.fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:12px}
label{display:grid;gap:5px}
.hint{opacity:.76;line-height:1.6}
.step,.recommend{border:1px solid #8999ab55;border-radius:10px;padding:16px}
.step[data-side=alliance]{border-left:4px solid #3180a3}
.step[data-side=horde]{border-left:4px solid #ba5632}
.coords{display:flex;align-items:end;flex-wrap:wrap;gap:8px}
.route-editor :deep(.ant-input-number){width:125px}
</style>
