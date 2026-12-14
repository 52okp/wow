<?php
declare(strict_types=1);
namespace app\admin\controller;
use app\service\wow\{Store,Fault};
use think\admin\{Controller};
use think\admin\service\AdminService;
use PDO;

class Wow extends Controller
{
    /** 魔兽世界无限
     * @auth true
     * @menu true
     */
    public function index()
    {
        $this->title='魔兽世界无限';$this->csrf=\app\service\AdminSecurity::csrf();
        $this->fetch();
    }
    private function actor(): string {return (string)AdminService::getUserId();}
    private function respond(callable $fn)
    {
        try{$data=$fn();}catch(\Throwable $e){$this->error($e instanceof Fault?$e->getMessage():'操作失败，请检查任务状态和服务端日志');return;}
        $this->success('操作成功',$data);
    }
    private function write(callable $fn)
    {
        if(!$this->request->isPost())$this->error('只允许 POST');
        return $this->respond($fn);
    }
    /** 查看资料与任务
     * @auth true
     */
    public function status()
    {
        return $this->respond(function(){ $s=Store::live();$b=$s->sql('SELECT id,status,processed,added,changed,conflicts,created_at FROM {batch} ORDER BY created_at DESC LIMIT 30')->fetchAll(PDO::FETCH_ASSOC);return ['state'=>$s->state(),'batches'=>$b,'releases'=>$s->sql('SELECT id,batch,status,processed,created_at FROM {release} ORDER BY created_at DESC LIMIT 30')->fetchAll(PDO::FETCH_ASSOC),'guides'=>$s->sql('SELECT * FROM {guide} ORDER BY updated_at DESC LIMIT 100')->fetchAll(PDO::FETCH_ASSOC)];});
    }
    /** 查看导入差异
     * @auth true
     */
    public function records()
    {
        return $this->respond(function(){ $s=Store::live();$batch=(string)$this->request->get('batch',$s->state()['batch']);$kind=(string)$this->request->get('kind','item');Store::identity($kind,'1');$q=Store::normalize((string)$this->request->get('q',''));$page=max(1,min(10000,(int)$this->request->get('page',1)));$params=[$batch,$kind];$where='batch=? AND kind=?';if($q!==''){$where.=" AND search_name LIKE ? ESCAPE '!'";$params[]='%'.strtr($q,['!'=>'!!','%'=>'!%','_'=>'!_']).'%';}
            $total=(int)$s->sql('SELECT COUNT(*) FROM {source} WHERE '.$where,$params)->fetchColumn();$rows=$s->sql('SELECT * FROM {source} WHERE '.$where.' ORDER BY game_id LIMIT 20 OFFSET '.(($page-1)*20),$params)->fetchAll(PDO::FETCH_ASSOC);
            foreach($rows as &$r){$r['record']=Store::decode($r['payload']);$r['missingRelations']=[];foreach($r['record']['relations'] as $group=>$targets)foreach($targets as $target)if(!$s->sql('SELECT 1 FROM {source} WHERE batch=? AND kind=? AND game_id=?',[$batch,$target['kind'],$target['id']])->fetchColumn())$r['missingRelations'][]=$target;unset($r['payload']);$r['override']=$s->sql('SELECT * FROM {override} WHERE kind=? AND game_id=?',[$kind,$r['game_id']])->fetch(PDO::FETCH_ASSOC)?:null;$old=$s->sql('SELECT payload,digest FROM {source} WHERE batch=? AND kind=? AND game_id=?',[$s->state()['batch'],$kind,$r['game_id']])->fetch(PDO::FETCH_ASSOC);$r['change']=$old?($old['digest']===$r['digest']?'unchanged':'changed'):'added';$r['previous']=$old?Store::decode($old['payload']):null;}
            $compare="a.batch=? AND a.kind=? AND NOT EXISTS (SELECT 1 FROM {source} b WHERE b.batch=? AND b.kind=a.kind AND b.game_id=a.game_id)";$compareArgs=[$s->state()['batch'],$kind,$batch];$removedTotal=(int)$s->sql('SELECT COUNT(*) FROM {source} a WHERE '.$compare,$compareArgs)->fetchColumn();$removed=$s->sql('SELECT a.kind,a.game_id,a.name FROM {source} a WHERE '.$compare.' ORDER BY a.game_id LIMIT 20 OFFSET '.(($page-1)*20),$compareArgs)->fetchAll(PDO::FETCH_ASSOC);return ['list'=>$rows,'total'=>$total,'page'=>$page,'removedTotal'=>$removedTotal,'removed'=>$removed]; });
    }
    /** 上传资料包
     * @auth true
     */
    public function upload()
    {
        return $this->write(function(){ $file=$this->request->file('file');if(!$file||$file->getSize()>150*1024*1024)throw new Fault('INVALID_ARGUMENT','请选择不超过 150MB 的资料包');$dir=app()->getRuntimePath().'wow-imports/';if(!is_dir($dir))mkdir($dir,0700,true);$path=$dir.bin2hex(random_bytes(16)).'.ndjson';if(!copy($file->getRealPath(),$path))throw new Fault('INVALID_ARGUMENT','无法保存资料包');chmod($path,0600);try{$result=Store::live()->stage($path,$this->actor());if($result['path']!==$path)unlink($path);unset($result['path']);return $result;}catch(\Throwable $e){unlink($path);throw $e;} });
    }
    /** 分片上传资料包
     * @auth true
     */
    public function uploadchunk()
    {
        return $this->write(function(){
            $file=$this->request->file('file');if(!$file||$file->getSize()>524288)throw new Fault('INVALID_ARGUMENT','请选择有效分片');
            $upload=new \app\service\wow\Upload(app()->getRuntimePath().'wow-imports',$this->actor());
            return ['offset'=>$upload->append((string)$this->request->post('id'),(int)$this->request->post('offset'),file_get_contents($file->getRealPath()))];
        });
    }
    /** 完成资料包上传
     * @auth true
     */
    public function uploadfinish()
    {
        return $this->write(fn()=>(new \app\service\wow\Upload(app()->getRuntimePath().'wow-imports',$this->actor()))->finish((string)$this->request->post('id'),(int)$this->request->post('size'),Store::live()));
    }
    /** 继续批次导入
     * @auth true
     */
    public function importstep(){return $this->write(function(){$r=Store::live()->importStep((string)$this->request->post('id'));unset($r['path']);return $r;});}
    /** 采用完整批次
     * @auth true
     */
    public function usebatch(){return $this->write(fn()=>Store::live()->useBatch((string)$this->request->post('id'),$this->actor()));}
    /** 修改资料
     * @auth true
     */
    public function edit(){return $this->write(fn()=>Store::live()->edit((string)$this->request->post('kind'),(string)$this->request->post('id'),Store::decode((string)$this->request->post('patch','{}')),(int)$this->request->post('revision'),$this->actor()));}
    /** 创建发布
     * @auth true
     */
    public function publish(){return $this->write(fn()=>['id'=>Store::live()->beginPublish($this->actor())]);}
    /** 继续构建发布
     * @auth true
     */
    public function publishstep(){return $this->write(fn()=>Store::live()->publishStep((string)$this->request->post('id')));}
    /** 取消未完成发布
     * @auth true
     */
    public function cancel(){return $this->write(fn()=>Store::live()->cancelPublish($this->actor()));}
    /** 切换资料版本
     * @auth true
     */
    public function activate(){return $this->write(fn()=>Store::live()->activate((string)$this->request->post('id'),$this->actor()));}
    /** 清理过期快照
     * @auth true
     */
    public function prune(){return $this->write(fn()=>Store::live()->pruneStep((int)$this->request->post('retain',2),$this->actor()));}
    /** 开关公开查询
     * @auth true
     */
    public function enable(){return $this->write(fn()=>Store::live()->enable($this->request->post('enabled')==='1',$this->actor()));}
    /** 保存攻略
     * @auth true
     */
    public function guide(){return $this->write(function(){
        $g=Store::decode((string)$this->request->post('guide','{}'));$id=Store::live()->saveGuide($g,$this->actor());
        if($g['publish']??false)\app\service\wow\GuideMigration::bindPublished($id);
        return ['id'=>$id];
    });}
}
