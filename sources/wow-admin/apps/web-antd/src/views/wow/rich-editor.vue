<script setup lang="ts">
import {onMounted,onBeforeUnmount,ref,watch} from 'vue';import {Alert} from 'ant-design-vue';import {uploadMedia} from '#/api/console';
const props=defineProps<{modelValue:string}>();const emit=defineEmits<{ 'update:modelValue':[value:string] }>();const host=ref<HTMLElement>();const toolbar=ref<HTMLElement>();const error=ref('');let editor:any;let disposed=false;
// Slate replaces its document tree on edits. The HTML serializer may add list
// wrappers later, after it has indexed the same nodes. Compare the tree instead.
let syncing=false;
let lastTree:unknown;
function changed(instance:any){
  if(disposed||syncing||!editor||instance.children===lastTree)return;
  lastTree=instance.children;
  emit('update:modelValue',instance.getHtml());
}
async function load(){if((window as any).wangEditor)return;await new Promise<void>((resolve,reject)=>{const s=document.createElement('script');s.src='/static/plugs/editor/index.js';s.onload=()=>resolve();s.onerror=()=>reject(new Error('编辑器加载失败，请刷新重试'));document.head.append(s);});}
onMounted(async()=>{try{await load();if(disposed)return;if(!document.querySelector('#wow-editor-css')){const l=document.createElement('link');l.id='wow-editor-css';l.rel='stylesheet';l.href='/static/plugs/editor/css/style.css';document.head.append(l);}
const w=(window as any).wangEditor;editor=w.createEditor({selector:host.value,html:props.modelValue||'<p><br></p>',mode:'default',config:{placeholder:'开始编写攻略…',onChange:changed,MENU_CONF:{uploadImage:{customUpload:async(file:File,insert:any)=>{insert(await uploadMedia(file),file.name);}},uploadVideo:{customUpload:async(file:File,insert:any)=>{insert(await uploadMedia(file));}}}}});lastTree=editor.children;w.createToolbar({editor,selector:toolbar.value,mode:'default'});}catch(e){error.value=String(e);}});
watch(()=>props.modelValue,value=>{
  if(!editor||editor.getHtml()===value)return;
  syncing=true;
  try{
    editor.deselect();
    editor.setHtml(value||'<p><br></p>');
    lastTree=editor.children;
  }finally{
    syncing=false;
  }
});
onBeforeUnmount(()=>{disposed=true;editor?.destroy();});
</script><template><div class="wow-editor rounded border"><Alert v-if="error" :message="error" type="error" /><div ref="toolbar" class="border-b" /><div ref="host" style="height:420px;overflow-y:auto" /></div></template>
<style>.wow-editor{--w-e-textarea-bg-color:hsl(var(--background));--w-e-textarea-color:hsl(var(--foreground));--w-e-toolbar-bg-color:hsl(var(--background));--w-e-toolbar-color:hsl(var(--foreground));--w-e-toolbar-active-bg-color:hsl(var(--muted));position:relative;z-index:1}.wow-editor h1,.wow-editor h2,.wow-editor h3{font-weight:bold}.wow-editor ul{list-style:disc}.wow-editor ol{list-style:decimal}</style>
