<script setup lang="ts">
import {computed} from 'vue';
import atlas from './quest-maps.json';
const maps:Record<string,string>=atlas;
const props=defineProps<{form:any;phone:boolean}>();
const blocks=computed(()=>{
 const rows:any[]=[];
 for(const s of props.form.quest.steps){
   if(s.side==='both'){rows.push({both:[s]});continue;}
   if(!rows.length||rows[rows.length-1].both)rows.push({});
   const group=rows[rows.length-1];
   (group[s.side]??=[]).push(s);
 }
 return rows.flatMap(row=>{
  const keys=Object.keys(row);
  const side=keys[0]!;
  return keys.length===1?row[side].map((s:any)=>({[side]:[s]})):[row];
 });
});
const zones=(s:any)=>[...new Set<number>(s.points.map((p:any)=>p.map).filter(Boolean))];
</script>
<template>
<div class="paper" :class="{phone}">
  <h1>{{form.title||'任务标题'}}</h1>
  <b>{{form.quest.level}}</b> {{form.summary}}
  <p>{{form.quest.requirements}}</p>
  <img v-if="form.cover" :src="form.cover" alt="封面"/>
  <section v-for="(group,i) in blocks" :key="i">
    <template v-for="side in ['both','alliance','horde']" :key="side">
      <div v-if="group[side]">
        <article v-for="(s,j) in group[side]" :key="j" :class="side">
          <h3>第 {{i+1}} 步 · {{side==='alliance'?'联盟':side==='horde'?'部落':'双方共用'}} · {{s.title}}</h3>
          <p v-for="(line,k) in s.actions" :key="k">{{Number(k)+1}}. {{line}}</p>
          <small v-if="s.questId">任务 #{{s.questId}}　</small><small v-if="s.npcId">NPC #{{s.npcId}}　</small><small v-if="s.itemId">物品 #{{s.itemId}}</small>
          <p v-for="(pt,k) in s.points" :key="k">{{Number(k)+1}}. {{pt.label}} · {{maps[pt.map]}} ({{pt.x}}, {{pt.y}})</p>
          <figure v-for="id in zones(s)" :key="id">
            <img :src="'https://wow.52okp.com/images/atlas/'+id+'.webp'" :alt="maps[id]" referrerpolicy="no-referrer"/>
            <template v-for="(pt,k) in s.points" :key="k"><i v-if="pt.map===id" :style="{left:pt.x+'%',top:pt.y+'%'}">{{Number(k)+1}}</i></template>
          </figure>
          <img v-if="s.image" :src="s.image" alt="路线图片"/>
          <p v-if="s.note">提示 · {{s.note}}</p>
        </article>
      </div>
    </template>
  </section>
  <h3 v-if="form.quest.reward||form.quest.rewardId">奖励 · {{form.quest.reward}} {{form.quest.rewardId?'#'+form.quest.rewardId:''}}</h3>
</div>
</template>
<style scoped>
.paper{padding:22px;color:#24384a;background:#faf1df;max-height:68vh;overflow:auto;margin:auto;overflow-wrap:anywhere;line-height:1.8}
.phone{max-width:390px}.phone section{display:block}h1{font-size:24px;font-weight:bold}h3{font-size:16px;font-weight:bold}
section{display:flex;gap:14px}section>div{flex:1;min-width:0}
article{padding:15px;background:#fffaf0;border:1px solid #d9c6a3;border-radius:9px;margin:12px 0}
.alliance{background:#e3f2f7}.horde{background:#fae5db}img{display:block;width:100%}figure{position:relative;margin:10px auto;max-width:460px}
i{position:absolute;transform:translate(-50%,-50%);background:#093b54;color:#fff;padding:0 7px;border:1px solid #ffeac0;border-radius:50%}
</style>
