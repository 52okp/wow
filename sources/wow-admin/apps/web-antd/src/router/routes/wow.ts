import type {RouteRecordRaw} from 'vue-router';
const system=(scope:string,title:string,icon:string):RouteRecordRaw=>({path:'/system/'+scope,name:'System_'+scope,component:()=>import('#/views/wow/system.vue'),props:{scope},meta:{title,icon,authority:['admin/'+scope+'/index'],serverNode:'admin/'+scope+'/index'}});
const routes:RouteRecordRaw[]=[
{path:'/website-content',name:'WebsiteContent',component:()=>import('#/views/wow/native-content.vue'),meta:{title:'网站内容',icon:'lucide:panels-top-left',authority:['admin/wow/status']}},
{path:'/overview',name:'Overview',component:()=>import('#/views/wow/overview.vue'),meta:{title:'工作台',order:-10000,icon:'lucide:layout-dashboard',affixTab:true}},
{path:'/records',name:'Records',component:()=>import('#/views/wow/native-content.vue'),props:{initialKind:'data'},meta:{title:'魔兽资料库',icon:'lucide:database',authority:['admin/wow/records'],serverNode:'admin/wow/index'}},
{path:'/guides',name:'Guides',component:()=>import('#/views/wow/guides.vue'),meta:{title:'攻略创作',icon:'lucide:notebook-pen',authority:['admin/wow/status']}},
{path:'/guide-categories',name:'GuideCategories',component:()=>import('#/views/wow/guide-categories.vue'),meta:{title:'分类管理',icon:'lucide:list-tree',authority:['admin/wow/status']}},
{path:'/publish',name:'Publish',component:()=>import('#/views/wow/native-content.vue'),meta:{title:'导入与发布',icon:'lucide:cloud-upload',authority:['admin/wow/status']}},
{path:'/media',name:'Media',component:()=>import('#/views/wow/media.vue'),meta:{title:'素材库',icon:'lucide:images',authority:['admin/file/index'],serverNode:'admin/file/index'}},
{path:'/settings/storage',name:'Storage',component:()=>import('#/views/wow/settings.vue'),props:{scope:'storage'},meta:{title:'存储引擎',icon:'lucide:hard-drive',authority:['admin/config/storage']}},
{path:'/system',name:'System',meta:{title:'系统管理',icon:'lucide:settings'},children:[
{path:'/settings/system',name:'Settings',component:()=>import('#/views/wow/settings.vue'),props:{scope:'system'},meta:{title:'基础设置',icon:'lucide:sliders-horizontal',authority:['admin/config/system'],serverNode:'admin/config/index'}},
system('user','管理员','lucide:users'),system('auth','角色权限','lucide:shield-check'),system('menu','菜单管理','lucide:list-tree'),system('base','数据字典','lucide:book-open'),system('oplog','操作日志','lucide:scroll-text'),system('queue','系统任务','lucide:timer'),
{path:'/update',name:'Update',component:()=>import('#/views/wow/update.vue'),meta:{title:'系统更新',icon:'lucide:refresh-cw',authority:['admin/update/index'],serverNode:'admin/update/index'}}]},
{path:'/sites',name:'Sites',component:()=>import('#/views/wow/sites.vue'),meta:{title:'域名授权',icon:'lucide:shield-check',order:1000,authority:['admin/sites/index']}},
{path:'/profile',name:'Profile',component:()=>import('#/views/wow/profile.vue'),meta:{title:'账号与密码',hideInMenu:true}}];export default routes;
