<script setup lang="ts">
import {onMounted,reactive,ref} from 'vue';
import {Page} from '@vben/common-ui';
import {Alert,Button,Card,Drawer,Form,FormItem,Input,InputNumber,Popconfirm,Space,Table,Tag,message} from 'ant-design-vue';
import {api,can} from '#/api/console';
import {useTask} from './shared';
const {busy,error,run}=useTask();const rows=ref<any[]>([]);const open=ref(false);const form=reactive({id:0,name:'',sort:0});
async function load(){rows.value=(await api('console/guidecategories')).list;}
function edit(row?:any){Object.assign(form,{id:Number(row?.id??0),name:row?.name??'',sort:Number(row?.sort??0)});open.value=true;}
async function save(){await api('console/guidecategories',{...form,action:'save'});message.success('分类已保存');open.value=false;await load();}
async function remove(id:number){await api('console/guidecategories',{id,action:'delete'});message.success('分类已删除');await load();}
onMounted(()=>run(load));
const columns=[{title:'分类名称',dataIndex:'name'},{title:'排序',dataIndex:'sort',width:100},{title:'登记状态',key:'status',width:140},{title:'操作',key:'action',width:200}];
</script>
<template><Page title="分类管理" description="管理攻略分类与显示顺序"><Alert v-if="error" :message="error" type="error" show-icon class="mb-4"/><Card :bordered="false"><div class="mb-5 flex flex-wrap items-center justify-between gap-3"><p class="text-muted-foreground">排序值越大越靠前。已被草稿或发布副本使用的分类，请先调整相关攻略，再改名或删除。</p><Space><Button :loading="busy" @click="run(load)">刷新</Button><Button v-if="can('wow/guide')" type="primary" @click="edit()">新增分类</Button></Space></div><Table :columns="columns" :data-source="rows" row-key="name" :loading="busy" :pagination="{pageSize:20}" :scroll="{x:650}"><template #bodyCell="{column,record}"><template v-if="column.key==='status'"><Tag :color="record.id?'green':'default'">{{record.id?'已登记':'历史分类'}}</Tag></template><template v-if="column.key==='action'"><Space v-if="can('wow/guide')"><Button type="link" :disabled="busy" @click="edit(record)">{{record.id?'编辑':'登记分类'}}</Button><Popconfirm v-if="record.id" title="删除这个未使用的分类？" @confirm="run(()=>remove(Number(record.id)))"><Button type="link" danger :disabled="busy">删除</Button></Popconfirm></Space></template></template></Table></Card><Drawer v-model:open="open" title="分类编辑" :width="480"><Form layout="vertical"><FormItem label="分类名称" required><Input v-model:value="form.name" :maxlength="100" placeholder="例如：任务与坐骑" /></FormItem><FormItem label="排序"><InputNumber v-model:value="form.sort" :min="-99999" :max="99999" :precision="0" /></FormItem><Button type="primary" :loading="busy" @click="run(save)">保存分类</Button></Form></Drawer></Page></template>
