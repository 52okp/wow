<?php
declare(strict_types=1);
namespace app\admin\controller;

use app\service\AdminPassword;
use app\service\AdminSecurity;
use app\service\wow\Store;
use think\admin\Controller;
use think\admin\service\AdminService;
use think\admin\service\NodeService;
use think\admin\Storage;
use think\facade\Db;

/** JSON adapter for the Vben console. Every operation checks its original RBAC node. */
class Console extends Controller
{
    /** @login true */
    public function nativecontent()
    {
        $this->need('wow/status');$content=new \app\service\wow\NativeContent(Store::live());
        try{
            $content->install();
            if($this->request->isPost()){
                $this->need('wow/guide');$action=(string)$this->request->post('action');
                $import=new \app\service\wow\NativeImport(app()->getRuntimePath().'wow-native-import',$content);
                if($action==='finish')$data=(new \app\service\wow\Upload(app()->getRuntimePath().'wow-imports',(string)AdminService::getUserId()))->finishNative((string)$this->request->post('id'),(int)$this->request->post('size'),$import);
                elseif($action==='step')$data=$import->step((string)$this->request->post('id'));
                elseif($action==='enable'){$content->enable($this->request->post('enabled')==='1');$data=$content->state();}
                else $data=$content->save((string)$this->request->post('id'),(int)$this->request->post('revision'),Store::decode((string)$this->request->post('draft','{}')),$action,(string)AdminService::getUserId());
            }else {$data=$this->request->get('id')?$content->detail((string)$this->request->get('id')):$content->listing($this->request->get());$data['jobs']=(new \app\service\wow\NativeImport(app()->getRuntimePath().'wow-native-import',$content))->jobs();}
        }catch(\app\service\wow\Fault $e){$this->error($e->getMessage());return;}
        $this->success('操作成功',$data);
    }
    /** Serve the SPA entry through PHP so HTML cannot retain stale asset references. */
    public function index()
    {
        $file=$this->app->getRootPath().'public/static/console/index.html';
        if(!is_file($file))return response('管理界面尚未构建',503);
        return response(file_get_contents($file),200)->contentType('text/html')->header(['Cache-Control'=>'no-store']);
    }
    private const TABLES = ['user'=>'system_user','auth'=>'system_auth','menu'=>'system_menu','base'=>'system_base','file'=>'system_file','oplog'=>'system_oplog','queue'=>'system_queue'];
    private const FIELDS = [
        'user'=>['username','nickname','authorize','status','contact_mail','contact_phone','describe','headimg'],
        'auth'=>['title','desc','status','sort'],
        'menu'=>['pid','title','url','node','params','icon','sort','status'],
        'base'=>['type','code','name','content','status','sort'],
        'file'=>['name'],
    ];
    public const SYSTEM_KEYS = ['site_name','login_name','app_name','site_copy','miitbeian','beian','site_icon','login_image'];
    public const STORAGE_KEYS = ['type','name_type','link_type','allow_exts','local_http_protocol','local_http_domain','alist_http_protocol','alist_http_domain','alist_savepath','alist_username','alist_password','qiniu_http_protocol','qiniu_region','qiniu_bucket','qiniu_http_domain','qiniu_access_key','qiniu_secret_key','alioss_http_protocol','alioss_point','alioss_bucket','alioss_http_domain','alioss_access_key','alioss_secret_key','txcos_http_protocol','txcos_point','txcos_bucket','txcos_http_domain','txcos_access_key','txcos_secret_key','img2_token','img2_strategy_id'];

    private function need(string $node): void
    {
        if (!AdminService::isLogin()) throw new \think\exception\HttpResponseException(json(['code'=>0,'info'=>'请重新登录'],401));
        if (!AdminService::check('admin/'.$node)) throw new \think\exception\HttpResponseException(json(['code'=>0,'info'=>'没有此操作权限'],403));
    }
    private function post(): void { if (!$this->request->isPost()) throw new \think\exception\HttpResponseException(json(['code'=>0,'info'=>'只允许 POST'],405)); }
    private function scope(): string { $s=(string)$this->request->param('scope'); if(!isset(self::TABLES[$s]))$this->error('未知管理范围'); return $s; }
    private function clean(array $data,array $keys): array { return array_intersect_key($data,array_flip($keys)); }

    /** Public session/CSRF bootstrap; never returns credentials. */
    public function bootstrap()
    {
        $this->success('初始化',['csrf'=>AdminSecurity::csrf(),'authenticated'=>AdminService::isLogin(),'title'=>sysconf('site_name')?:'魔兽世界无限']);
    }
    /** @login true */
    public function session()
    {
        $this->need('index/index');
        $u=$this->app->session->get('user',[]);$nodes=[];
        // Refresh discovered nodes after code updates, even when the previous release cached its list.
        foreach(NodeService::getMethods(true) as $node=>$meta) if(!empty($meta['isauth'])&&AdminService::check($node)&&(!str_starts_with($node,'admin/sites/')||AdminService::isSuper()))$nodes[]=$node;
        $this->success('当前管理员',['userId'=>(string)$u['id'],'username'=>$u['username'],'realName'=>$u['nickname']?:$u['username'],'avatar'=>(empty($u['headimg'])||str_contains((string)$u['headimg'],'thinkadmin.top/'))?'/static/console/logo.svg':$u['headimg'],'roles'=>$nodes,'codes'=>$nodes,'super'=>AdminService::isSuper(),'homePath'=>'/overview','csrf'=>AdminSecurity::csrf()]);
    }
    /** @login true */
    public function navigation()
    {
        $this->need('index/index');
        $rows=Db::name('system_menu')->field('id,pid,title,url,node,status,sort')->select()->toArray();
        $byId=[];foreach($rows as $row)$byId[$row['id']]=$row;
        foreach($rows as &$row){$seen=[];$parent=(int)$row['pid'];while($parent&&isset($byId[$parent])){if(isset($seen[$parent])){$row['status']=0;break;}$seen[$parent]=true;if(!(int)$byId[$parent]['status'])$row['status']=0;$parent=(int)$byId[$parent]['pid'];}}
        unset($row);$this->success('导航配置',$rows);
    }
    /** @login true */
    public function overview()
    {
        $this->need('wow/status');$s=Store::live();$state=$s->state();
        $counts=$s->sql('SELECT kind,COUNT(*) AS total FROM {source} WHERE batch=? GROUP BY kind',[$state['batch']])->fetchAll(\PDO::FETCH_ASSOC);
        $native=new \app\service\wow\NativeContent($s);$native->install();$nativeState=$native->state();
        foreach(['item'=>'items','spell'=>'spells','npc'=>'npcs','quest'=>'quests','dungeon'=>'dungeons'] as $kind=>$section){$row=$s->sql('SELECT draft FROM {native} WHERE id=?',[hash('sha256','/data/library/'.$section.'.json')])->fetch(\PDO::FETCH_ASSOC);if($row){$value=\app\service\wow\NativeContent::unpack($row['draft']);$counts=array_values(array_filter($counts,fn($r)=>$r['kind']!==$kind));$counts[]=['kind'=>$kind,'total'=>count($value['rows']??[])];}}
        $state['native']=$nativeState;$state['nativePages']=(int)$s->sql("SELECT COUNT(*) FROM {native} WHERE kind='page'")->fetchColumn();
        $this->success('概览',['state'=>$state,'counts'=>$counts,'guides'=>(int)$s->sql('SELECT COUNT(*) FROM {guide}')->fetchColumn(),'version'=>(string)env('APP_VERSION','1.0.0')]);
    }
    /** Lightweight task status without transferring rich-text guide bodies.
     * @login true
     */
    public function progress()
    {
        $this->need('wow/status');$s=Store::live();
        $this->success('任务状态',['state'=>$s->state(),'batches'=>$s->sql('SELECT id,status,processed,added,changed,conflicts,created_at FROM {batch} ORDER BY created_at DESC LIMIT 30')->fetchAll(\PDO::FETCH_ASSOC),'releases'=>$s->sql('SELECT id,batch,status,processed,created_at FROM {release} ORDER BY created_at DESC LIMIT 30')->fetchAll(\PDO::FETCH_ASSOC)]);
    }
    /** @login true */
    public function listing()
    {
        $s=$this->scope();$this->need($s.'/index');$q=Db::name(self::TABLES[$s]);
        if($s==='user')$q->where('is_deleted',0)->withoutField('password');
        if($s==='base')$q->where('deleted',0);
        if($s==='file'){$q->where('status',2)->where('issafe',0);if(!AdminService::isSuper())$q->where('uuid',AdminService::getUserId());}
        $text=trim((string)$this->request->get('q',''));
        $search=['user'=>'username|nickname','auth'=>'title','menu'=>'title','base'=>'name|code|type','file'=>'name','oplog'=>'username|action|content','queue'=>'title|code'];
        if($text!=='')$q->whereLike($search[$s],'%'.$text.'%');
        $page=max(1,(int)$this->request->get('page',1));$size=max(1,min(100,(int)$this->request->get('size',20)));
        $total=(clone $q)->count();$rows=$q->order('id desc')->page($page,$size)->select()->toArray();
        $this->success('列表',['list'=>$rows,'total'=>$total,'page'=>$page]);
    }
    /** @login true */
    public function detail()
    {
        $s=$this->scope();$this->need($s.'/edit');$q=Db::name(self::TABLES[$s])->where('id',(int)$this->request->get('id'));
        if($s==='user')$q->withoutField('password')->where('is_deleted',0);
        if($s==='file'&&!AdminService::isSuper())$q->where('uuid',AdminService::getUserId())->where('issafe',0);
        $row=$q->find();if(!$row)$this->error('记录不存在');
        if($s==='auth')$row['nodes']=Db::name('system_auth_node')->where('auth',$row['id'])->column('node');
        $this->success('详情',$row);
    }
    /** @login true */
    public function options()
    {
        $s=$this->scope();$this->need($s.'/index');$result=[];
        if($s==='user')$result['roles']=Db::name('system_auth')->where('status',1)->field('id,title')->select()->toArray();
        if($s==='auth'){$result['nodes']=[];foreach(NodeService::getMethods() as $node=>$meta)if(!empty($meta['isauth']))$result['nodes'][]=['value'=>$node,'label'=>$meta['title'].' · '.$node];}
        if($s==='menu')$result['parents']=Db::name('system_menu')->field('id,pid,title')->select()->toArray();
        $this->success('选项',$result);
    }
    /** @login true */
    public function save()
    {
        $this->post();$s=$this->scope();if(!isset(self::FIELDS[$s]))$this->error('此记录不可编辑');
        $id=(int)$this->request->post('id',0);$this->need($s.'/'.($id?'edit':'add'));
        $input=$this->request->post();$data=$this->clean($input,self::FIELDS[$s]);
        foreach($data as $k=>$v)if(!is_scalar($v))$this->error('字段格式不正确');
        $old=$id?Db::name(self::TABLES[$s])->where('id',$id)->find():null;
        if($id&&!$old)$this->error('记录不存在');
        if($s==='file'&&(!AdminService::isSuper()&&((int)$old['uuid']!==AdminService::getUserId()||(int)$old['issafe']!==0)))$this->error('无权编辑此文件');
        if(isset($data['status'])&&!in_array((string)$data['status'],['0','1'],true))$this->error('状态错误');
        if($s==='user'){
            if($old&&($old['username']===AdminService::getSuperName()||(int)$old['id']===10000)){
                if(!AdminService::isSuper())$this->error('无权编辑超级管理员');
                unset($data['authorize'],$data['status']);
            }
            if($id)unset($data['username']);
            else {
                if(!preg_match('/^[a-zA-Z0-9_]{4,64}$/D',(string)($data['username']??'')))$this->error('账号须为 4 至 64 位字母、数字或下划线');
                if(Db::name('system_user')->where('username',$data['username'])->where('is_deleted',0)->count())$this->error('账号已存在');
                $password=(string)($input['password']??'');if(!AdminPassword::validateNew($password))$this->error('密码须为 12 至 72 字节');
                $data['password']=AdminPassword::make($password);
            }
            if(isset($data['authorize'])){
                $ids=array_values(array_filter(explode(',',(string)$data['authorize']),fn($v)=>ctype_digit($v)));
                $data['authorize']=implode(',',Db::name('system_auth')->whereIn('id',$ids)->where('status',1)->column('id'));
                if($data['authorize']===''&&(!$old||$old['username']!==AdminService::getSuperName()))$this->error('请选择有效角色');
            }
        }
        if($s==='auth'&&trim((string)($data['title']??''))==='')$this->error('请输入角色名称');
        if($s==='menu'){
            if(trim((string)($data['title']??''))==='')$this->error('请输入菜单名称');
            $pid=(int)($data['pid']??0);$seen=[$id];$cursor=$pid;
            while($cursor){if(in_array($cursor,$seen,true))$this->error('菜单层级不能循环');$seen[]=$cursor;$parent=Db::name('system_menu')->where('id',$cursor)->find();if(!$parent)$this->error('上级菜单不存在');$cursor=(int)$parent['pid'];}
            $url=(string)($data['url']??'#');if($url!=='#'&&!preg_match('~^admin/[a-z_]+/[a-z_]+$~D',$url))$this->error('请输入有效的后台菜单节点');
        }
        if($s==='base'){
            foreach(['type','code','name'] as $key)if(trim((string)($data[$key]??''))==='')$this->error('字典类型、编码和名称不能为空');
            if(Db::name('system_base')->where('type',$data['type'])->where('code',$data['code'])->where('deleted',0)->where('id','<>',$id)->count())$this->error('同类型下编码已存在');
        }
        $nodes=[];if($s==='auth'){
            $nodes=json_decode((string)($input['nodes']??'[]'),true);if(!is_array($nodes))$this->error('权限格式错误');
            $allowed=[];foreach(NodeService::getMethods() as $node=>$meta)if(!empty($meta['isauth']))$allowed[]=$node;
            foreach($nodes as $node)if(!is_string($node)||!in_array($node,$allowed,true))$this->error('包含未知权限');
        }
        Db::transaction(function()use($s,$id,$data,$nodes){
            $key=$id;if($id)Db::name(self::TABLES[$s])->where('id',$id)->update($data);else $key=Db::name(self::TABLES[$s])->insertGetId($data+['create_at'=>date('Y-m-d H:i:s')]);
            if($s==='auth'){Db::name('system_auth_node')->where('auth',$key)->delete();foreach(array_unique($nodes) as $node)Db::name('system_auth_node')->insert(['auth'=>$key,'node'=>$node]);}
        });
        AdminService::clear();sysoplog('管理资料保存',"{$s} #{$id}");$this->success('保存成功');
    }
    /** @login true */
    public function password()
    {
        $this->post();$id=(int)$this->request->post('id',AdminService::getUserId());$own=$id===AdminService::getUserId();
        $this->need($own?'index/pass':'user/pass');$u=Db::name('system_user')->where('id',$id)->where('is_deleted',0)->find();if(!$u)$this->error('管理员不存在');
        if(!$own&&($id===10000||$u['username']===AdminService::getSuperName()))$this->error('只能由超级管理员本人修改其密码');
        if($own&&!AdminPassword::verify((string)$this->request->post('oldpassword'),$u['password']))$this->error('当前密码不正确');
        $password=(string)$this->request->post('password');if(!AdminPassword::validateNew($password))$this->error('密码须为 12 至 72 字节');
        Db::name('system_user')->where('id',$id)->update(['password'=>AdminPassword::make($password)]);sysoplog('修改管理员密码',"管理员 #{$id}");
        if($own)$this->app->session->destroy();$this->success('密码已修改');
    }
    /** @login true */
    public function profile()
    {
        $this->need('index/info');$keys=['nickname','headimg','contact_mail','contact_phone','contact_qq','describe'];
        if($this->request->isPost()){
            $data=$this->clean($this->request->post(),$keys);
            foreach($data as $value)if(!is_string($value)||mb_strlen($value)>500)$this->error('个人资料格式错误');
            if(!empty($data['headimg'])&&!\app\service\wow\RichText::safeUrl($data['headimg']))$this->error('头像地址无效');
            Db::name('system_user')->where('id',AdminService::getUserId())->update($data);
            AdminService::apply();sysoplog('修改个人资料','管理员更新本人资料');
        }
        $this->success('个人资料',$this->clean($this->app->session->get('user',[]),$keys));
    }
    /** @login true */
    public function settings()
    {
        $scope=(string)$this->request->get('scope','system');$storage=$scope==='storage';$this->need('config/'.($storage?'storage':'system'));
        $values=[];$configured=[];foreach($storage?self::STORAGE_KEYS:self::SYSTEM_KEYS as $key){
            $value=(string)sysconf(($storage?'storage.':'').$key.'|raw');
            if(preg_match('/password|secret_key|access_key|token/',$key)){$configured[$key]=$value!=='';$value='';}
            $values[$key]=$value;
        }
        $this->success('配置',['values'=>$values,'configured'=>$configured,'engines'=>Storage::types(),'regions'=>['qiniu'=>\think\admin\storage\QiniuStorage::region(),'alioss'=>\think\admin\storage\AliossStorage::region(),'txcos'=>\think\admin\storage\TxcosStorage::region()]]);
    }
    /** @login true */
    public function guides()
    {
        $this->need('wow/status');$s=Store::live();$page=max(1,(int)$this->request->get('page',1));$q='%'.strtr((string)$this->request->get('q',''),['!'=>'!!','%'=>'!%','_'=>'!_']).'%';
        if($this->request->get('lookup')==='manage'){
            $list=(new \app\service\wow\GuidePublication($s))->listing();
            $this->success('攻略管理',['list'=>$list,'total'=>count($list),'enabled'=>(bool)$s->state()['enabled'],'manage'=>true]);
            return;
        }
        if($this->request->get('lookup')==='pages'){
            $data=(new \app\service\wow\NativeContent($s))->listing(['kind'=>'page','q'=>mb_substr((string)$this->request->get('q',''),0,100)]);
            $this->success('关联页面',['list'=>$data['list']]);
        }
        $total=(int)$s->sql("SELECT COUNT(*) FROM {guide} WHERE title LIKE ? ESCAPE '!'",[$q])->fetchColumn();
        $rows=$s->sql("SELECT id,title,category,cover,summary,revision,updated_at,CASE WHEN published='{}' THEN 0 ELSE 1 END AS is_published FROM {guide} WHERE title LIKE ? ESCAPE '!' ORDER BY updated_at DESC LIMIT 20 OFFSET ".(($page-1)*20),[$q])->fetchAll(\PDO::FETCH_ASSOC);
        $this->success('攻略列表',['list'=>$rows,'total'=>$total,'enabled'=>(bool)$s->state()['enabled']]);
    }
    /** @login true */
    public function guidechannels()
    {
        $this->post();
        $this->need('wow/guide');
        // A stale RBAC node cache must not silently turn this into a login-only write.
        if(!AdminService::isSuper() && empty(NodeService::getMethods()['admin/wow/guide']['isauth']))
            throw new \think\exception\HttpResponseException(json(['code'=>0,'info'=>'没有此操作权限'],403));
        $data=$this->request->post();
        foreach(['id','revision','webVisible','miniVisible','miniPin'] as $key){
            if(!is_string($data[$key]??null))$this->error('请提供完整的攻略渠道参数');
        }
        if(!preg_match('/^[1-9][0-9]{0,9}$/D',$data['revision']) ||
            !preg_match('/^(?:0|[1-9][0-9]{0,2})$/D',$data['miniPin']) ||
            !in_array($data['webVisible'],['0','1'],true) || !in_array($data['miniVisible'],['0','1'],true))
            $this->error('攻略渠道参数无效');
        try{
            (new \app\service\wow\GuidePublication(Store::live()))->channels(
                $data['id'],(int)$data['revision'],$data['webVisible']==='1',$data['miniVisible']==='1',
                (int)$data['miniPin'],(string)AdminService::getUserId());
        }catch(\app\service\wow\Fault $e){$this->error($e->getMessage());return;}
        $this->success('攻略渠道已更新',['id'=>$data['id'],'revision'=>(int)$data['revision']+1]);
    }
    /** @login true */
    public function guidepublications()
    {
        $this->post();
        $this->need('wow/guide');
        try{
            $items=json_decode((string)$this->request->post('items',''),true,8,JSON_THROW_ON_ERROR);
            if(!is_array($items))throw new \JsonException();
            $service=new \app\service\wow\GuidePublication(Store::live());
            $results=$service->apply((string)$this->request->post('action',''),$items,(string)AdminService::getUserId());
        }catch(\JsonException $e){$this->error('所选攻略格式错误');return;}
        catch(\app\service\wow\Fault $e){$this->error($e->getMessage());return;}
        $this->success('处理完成',['results'=>$results]);
    }

    /** @login true */
    public function guideaction()
    {
        $this->post();$this->need('wow/guide');
        try{Store::live()->guideAction((string)$this->request->post('id'),(int)$this->request->post('revision'),(string)$this->request->post('action'),(string)AdminService::getUserId());}
        catch(\app\service\wow\Fault $e){$this->error($e->getMessage());return;}
        $this->success('操作成功');
    }
    /** @login true */
    public function migrateguides()
    {
        $this->post();$this->need('wow/guide');
        $data=\app\service\wow\GuideMigration::import((string)AdminService::getUserId());
        sysoplog('导入网站原有攻略',Store::json($data));$this->success('已导入为草稿，已有内容未覆盖',$data);
    }
    /** One explicit file per request, never a client-supplied server path.
     * @login true
     */
    public function batchguide()
    {
        $this->post();
        $this->need('wow/guide');
        $file=$this->request->file('file');
        $mode=$this->request->post('mode');
        if(!in_array($mode,['draft','publish'],true)||!$file||is_array($file)){
            $this->error('请选择一份有效的攻略正文及导入方式');return;
        }
        $ext=strtolower($file->getOriginalExtension());
        if(!in_array($ext,['html','htm','json'],true)||!$file->getSize()||$file->getSize()>($ext==='json'?262144:1048576)){
            $this->error('正文格式或大小不符合要求，HTML 最大 1 MB，任务 JSON 最大 256 KB');return;
        }
        try {
            $g=\app\service\wow\GuideBatch::parse($ext,(string)file_get_contents($file->getPathname()),
                (string)$this->request->post('metadata','{}'));
            $warnings=array_slice($g['warnings']??[],1);
            unset($g['warnings']);
            if ($warnings && $mode==='publish') throw new \app\service\wow\Fault('INVALID_ARGUMENT','请先补齐图片或改存草稿');
            $g['cover']='';
            $g['publish']=$mode==='publish';
            $id=Store::live()->saveGuide($g,(string)AdminService::getUserId(),true);
            $data=['id'=>$id,'status'=>$mode,'warnings'=>$warnings];
        } catch (\app\service\wow\Fault $e) {
            if($e->key!=='DUPLICATE_GUIDE'){$this->error($e->getMessage());return;}
            $data=['status'=>'skipped','reason'=>$e->getMessage()];
        }
        $this->success('处理完成',$data);
    }

    /** Parse HTML into an unsaved draft using the existing guide permission.
     * @login true
     */
    public function importguide()
    {
        $this->post();$this->need('wow/guide');$file=$this->request->file('file');
        if($file && strtolower($file->getOriginalExtension())==='json'){
            if($file->getSize()>262144)$this->error('任务 JSON 文件请控制在 256 KB 内');
            try{$data=\app\service\wow\QuestRoute::import((string)file_get_contents($file->getPathname()));}
            catch(\app\service\wow\Fault $e){$this->error($e->getMessage());return;}
            $this->success('已导入任务路线，请核实后保存',$data);
            return;
        }
        if(!$file||!in_array(strtolower($file->getOriginalExtension()),['html','htm'],true)||$file->getSize()>1024*1024)$this->error('请选择不超过 1MB 的 HTML 文件');
        try{$data=\app\service\wow\GuideHtml::parse((string)file_get_contents($file->getPathname()));}
        catch(\app\service\wow\Fault $e){$this->error($e->getMessage());return;}
        $this->success('已解析，请核对后保存草稿',$data);
    }
    /** Dedicated guide categories reuse the existing dictionary table; no migration.
     * @login true
     */
    public function guidecategories()
    {
        $this->need('wow/status');
        $type='wow_guide_category';
        if($this->request->isPost()){
            $this->need('wow/guide');
            $action=(string)$this->request->post('action','save');
            $id=(int)$this->request->post('id',0);
            $name=trim((string)$this->request->post('name',''));
            $sort=(int)$this->request->post('sort',0);
            if(!in_array($action,['save','delete'],true)||($action==='save'&&($name===''||mb_strlen($name)>100||abs($sort)>99999)))$this->error('分类名称须为 1 至 100 个字符，排序须在 -99999 至 99999 之间');
            try{Db::transaction(function()use($type,$action,$id,$name,$sort){
                // Serialize with guide saves so a referenced category cannot be removed.
                Db::name('wow_state')->where('id',1)->lock(true)->find();
                $old=$id?Db::name('system_base')->where('type',$type)->where('deleted',0)->where('id',$id)->find():null;
                if($id&&!$old)throw new \app\service\wow\Fault('INVALID_ARGUMENT','分类不存在');
                if($action==='delete'&&!$old)throw new \app\service\wow\Fault('INVALID_ARGUMENT','请选择分类');
                if($old&&($action==='delete'||$old['name']!==$name)){
                    foreach(Store::live()->sql('SELECT category,published FROM {guide}')->fetchAll(\PDO::FETCH_ASSOC) as $g){
                        $published=Store::decode($g['published']);
                        if($g['category']===$old['name']||($published['category']??'')===$old['name'])throw new \app\service\wow\Fault('CONFLICT','该分类仍被草稿或发布副本使用，请先调整攻略分类并重新发布');
                    }
                }
                if($action==='delete'){Db::name('system_base')->where('id',$id)->update(['deleted'=>1]);return;}
                if(Db::name('system_base')->where('type',$type)->where('deleted',0)->where('name',$name)->where('id','<>',$id)->count())throw new \app\service\wow\Fault('CONFLICT','分类名称已存在');
                if($id)Db::name('system_base')->where('id',$id)->update(['name'=>$name,'sort'=>$sort]);
                else Db::name('system_base')->insert(['type'=>$type,'code'=>bin2hex(random_bytes(12)),'name'=>$name,'content'=>'','sort'=>$sort,'status'=>1,'deleted'=>0,'create_at'=>date('Y-m-d H:i:s')]);
            });}catch(\app\service\wow\Fault $e){$this->error($e->getMessage());return;}
            sysoplog('攻略分类管理',$action.' #'.$id);
        }
        $rows=Db::name('system_base')->where('type',$type)->where('deleted',0)->order('sort desc,id asc')->field('id,code,name,sort')->select()->toArray();
        $names=array_column($rows,'name');
        foreach(Store::live()->sql("SELECT DISTINCT category FROM {guide} WHERE category<>'' ORDER BY category")->fetchAll(\PDO::FETCH_COLUMN) as $name){
            if(!in_array($name,$names,true)){$rows[]=['id'=>0,'code'=>'','name'=>$name,'sort'=>0];$names[]=$name;}
        }
        $this->success('攻略分类',['list'=>$rows]);
    }
    /** Upload through the original storage adapter, recording library metadata.
     * @login true
     */
    public function media()
    {
        $this->post();$this->need('index/index');$file=$this->request->file('file');
        if(!$file||$file->getSize()>50*1024*1024)$this->error('请选择不超过 50MB 的文件');
        $ext=strtolower($file->getOriginalExtension());
        // Public rich text assets must never be executable documents.
        if(!in_array($ext,['jpg','jpeg','png','gif','webp','bmp','mp4','webm','mp3','pdf'],true))$this->error('不支持此文件类型');
        if(in_array($ext,['jpg','jpeg','png','gif','webp','bmp'],true)&&!@getimagesize($file->getPathname()))$this->error('图片内容无效');
        $hash=md5_file($file->getPathname());
        $key=sysconf('storage.name_type|raw')==='date'?'console/'.date('Ymd').'/'.bin2hex(random_bytes(16)).'.'.$ext:'console/'.substr($hash,0,2).'/'.$hash.'.'.$ext;
        $type=(string)sysconf('storage.type|raw');if(!array_key_exists($type,Storage::types()))$type='local';
        if($type==='img2'&&!in_array($ext,['jpg','jpeg','png','gif','webp','bmp'],true))$type='local';
        $id=Db::name('system_file')->insertGetId(['uuid'=>AdminService::getUserId(),'unid'=>0,'name'=>$file->getOriginalName(),'hash'=>$hash,'xkey'=>$key,'xext'=>$ext,'type'=>$type,'size'=>$file->getSize(),'mime'=>Storage::mime($ext),'status'=>1,'issafe'=>0,'create_at'=>date('Y-m-d H:i:s')]);
        $this->request->withPost(array_merge($this->request->post(),['id'=>$id,'hash'=>$hash,'key'=>$key,'xext'=>$ext,'uptype'=>$type,'safe'=>'0']));
        try{(new \app\admin\controller\api\Upload($this->app))->file();}
        catch(\think\exception\HttpResponseException $e){$r=$e->getResponse()->getData();if(($r['code']??0)===1)Db::name('system_file')->where('id',$id)->update(['status'=>2,'xurl'=>$r['data']['url']]);else Db::name('system_file')->where('id',$id)->delete();throw $e;}
    }
    /** @login true */
    public function guide()
    {
        $this->need('wow/status');$row=Store::live()->sql('SELECT * FROM {guide} WHERE id=?',[(string)$this->request->get('id')])->fetch(\PDO::FETCH_ASSOC);if(!$row)$this->error('攻略不存在');$row+=(new \app\service\wow\GuideDiscovery(Store::live()))->draft($row['id']);$this->success('攻略',$row);
    }
}
