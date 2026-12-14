<?php
declare(strict_types=1);
namespace app\service\wow;

use PDO;
use Throwable;

final class Store
{
    public const KINDS = ['item','spell','npc','quest','dungeon'];
    public const NAMES = ['item'=>'物品','spell'=>'法术','npc'=>'NPC','quest'=>'任务','dungeon'=>'副本'];
    public const RELATIONS = ['item'=>[], 'spell'=>[], 'npc'=>[], 'quest'=>['previous','next','rewards','rewardChoices'], 'dungeon'=>['bosses','loot','quests']];
    public const TITLES = ['previous'=>'前置任务','next'=>'后续任务','rewards'=>'固定奖励','rewardChoices'=>'可选奖励','bosses'=>'首领','loot'=>'掉落','quests'=>'关联任务'];

    public function __construct(private PDO $db, private string $prefix = '')
    {
        if (!preg_match('/^[a-zA-Z0-9_]*$/', $prefix)) throw new \RuntimeException('Invalid prefix');
        $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    }
    public static function live(): self
    {
        $connection = \think\facade\Db::connect();
        $connection->query('SELECT 1');
        $connection->free();
        return new self($connection->getPdo(), (string)$connection->getConfig('prefix'));
    }
    private function table(string $name): string { return '`'.$this->prefix.'wow_'.$name.'`'; }
    public function driver(): string {return (string)$this->db->getAttribute(PDO::ATTR_DRIVER_NAME);}
    public function sql(string $sql, array $args = []): \PDOStatement
    {
        $sql = preg_replace_callback('/\{([a-z]+)\}/', fn($m)=>$this->table($m[1]), $sql);
        $q=$this->db->prepare($sql); $q->execute($args); return $q;
    }
    public static function json(mixed $v): string { return json_encode($v, JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR); }
    public static function decode(string $v): array { return json_decode($v,true,512,JSON_THROW_ON_ERROR); }
    public static function normalize(string $v): string { return mb_strtolower(\Normalizer::normalize(trim($v), \Normalizer::FORM_KC), 'UTF-8'); }
    public static function identity(string $kind, string $id): void
    {
        if (!in_array($kind,self::KINDS,true) || !preg_match('/^[1-9][0-9]{0,14}$/D',$id)) throw new Fault('INVALID_ARGUMENT','资料类型或 ID 不合法');
    }
    private function transaction(callable $fn): mixed
    {
        $this->db->beginTransaction();
        try {
            $lock=$this->db->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?' FOR UPDATE':'';
            $this->sql('SELECT id FROM {state} WHERE id=1'.$lock)->fetch();
            $result=$fn();$this->db->commit();return $result;
        } catch(Throwable $e) { if($this->db->inTransaction())$this->db->rollBack();throw $e; }
    }
    /** Pin a consistent read while publication activation or cleanup runs. */
    public function writeTransaction(callable $fn): mixed {return $this->transaction($fn);}
    public function readSnapshot(callable $fn): mixed
    {
        if($this->db->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql')$this->db->exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
        $this->db->beginTransaction();
        try{$result=$fn();$this->db->commit();return $result;}
        catch(Throwable $e){if($this->db->inTransaction())$this->db->rollBack();throw $e;}
    }
    public function state(): array { return $this->sql('SELECT * FROM {state} WHERE id=1')->fetch(PDO::FETCH_ASSOC) ?: throw new Fault('SERVICE_UNAVAILABLE','资料库未安装',503); }
    private function editable(): void { if($this->state()['building']!=='')throw new Fault('BUSY','正在构建发布版本，请完成或取消后再编辑',409); }
    private function audit(string $action,string $actor,array $data): void { $this->sql('INSERT INTO {audit} (id,action,actor,payload,created_at) VALUES (?,?,?,?,?)',[bin2hex(random_bytes(16)),$action,$actor,self::json($data),gmdate('c')]); }

    /** Input is an NDJSON stream: manifest first, then one complete record per line. */
    public function stage(string $path,string $actor): array
    {
        if(!is_file($path)||filesize($path)>150*1024*1024)throw new Fault('INVALID_ARGUMENT','资料包不存在或超过 150MB');
        $fp=fopen($path,'rb');if(!$fp)throw new Fault('INVALID_ARGUMENT','无法读取资料包');
        try {
            $head=fgets($fp,1048577);$manifest=self::decode($head?:'{}');
            if(($manifest['format']??'')!=='wow-data-v1'||($manifest['complete']??false)!==true||!preg_match('/^[a-f0-9]{64}$/D',$manifest['sha256']??''))throw new Fault('INVALID_ARGUMENT','资料包清单无效');
            $hash=hash_init('sha256');$count=0;
            while(($line=fgets($fp,1048577))!==false){if(!str_ends_with($line,"\n"))throw new Fault('INVALID_ARGUMENT','资料行过长或不完整');hash_update($hash,$line);$count++;}
        } finally { fclose($fp); }
        if($count!==($manifest['count']??null)||!hash_equals($manifest['sha256'],hash_final($hash)))throw new Fault('INVALID_ARGUMENT','资料包数量或校验值不匹配');
        return $this->transaction(function()use($manifest,$path,$head,$actor){
            $this->editable();$id=$manifest['sha256'];$manifest['comparisonBatch']=$this->state()['batch'];
            if($r=$this->sql('SELECT * FROM {batch} WHERE id=?',[$id])->fetch(PDO::FETCH_ASSOC))return $r;
            $this->sql('INSERT INTO {batch} (id,manifest,path,offset_bytes,status,created_at) VALUES (?,?,?,?,?,?)',[$id,self::json($manifest),$path,strlen($head),'staged',gmdate('c')]);
            $this->audit('import-stage',$actor,['batch'=>$id]);return $this->batch($id);
        });
    }
    public function batch(string $id): array { return $this->sql('SELECT * FROM {batch} WHERE id=?',[$id])->fetch(PDO::FETCH_ASSOC) ?: throw new Fault('NOT_FOUND','导入批次不存在',404); }
    public static function validateRecord(array $r): void
    {
        self::identity($r['kind']??'',(string)($r['id']??''));
        if(!is_string($r['name']??null)||trim($r['name'])===''||mb_strlen($r['name'])>255)throw new Fault('INVALID_ARGUMENT','资料名称不合法');
        foreach(['facts','sections','images','sources','notices','badges','relations'] as $field)if(!is_array($r[$field]??null))throw new Fault('INVALID_ARGUMENT','缺少资料字段 '.$field);
        if(!is_string($r['summary']??null)||!array_key_exists('iconUrl',$r))throw new Fault('INVALID_ARGUMENT','资料摘要或图标字段缺失');
        foreach(['badges','notices'] as $field)foreach($r[$field] as $value)if(!is_string($value))throw new Fault('INVALID_ARGUMENT','资料文本类型不合法');
        foreach(['facts'=>['key','label','value'],'sections'=>['key','title','text'],'images'=>['url','caption'],'sources'=>['name']] as $field=>$keys)foreach($r[$field] as $entry){if(!is_array($entry))throw new Fault('INVALID_ARGUMENT','资料分组不合法');foreach($keys as $key)if(!is_string($entry[$key]??null))throw new Fault('INVALID_ARGUMENT','资料分组字段缺失');}
        foreach($r['relations'] as $rows){$seen=[];foreach($rows as $target){$key=($target['kind']??'').':'.($target['id']??'');if(isset($seen[$key])||!is_string($target['name']??null))throw new Fault('INVALID_ARGUMENT','关联资料重复或缺少名称');$seen[$key]=true;}}
        foreach($r['relations'] as $group=>$rows){if(!in_array($group,self::RELATIONS[$r['kind']],true)||!is_array($rows))throw new Fault('INVALID_ARGUMENT','关联类型不合法');foreach($rows as $row)self::identity($row['kind']??'',(string)($row['id']??''));}
        foreach(array_merge([$r['websiteUrl']??null,$r['iconUrl']??null],array_column($r['images'],'url')) as $url)if($url!==null&&(!is_string($url)||!filter_var($url,FILTER_VALIDATE_URL)||parse_url($url,PHP_URL_SCHEME)!=='https'))throw new Fault('INVALID_ARGUMENT','资料图片或网站地址不合法');
    }
    public function importStep(string $id): array
    {
        return $this->transaction(function()use($id){
            $this->editable();$batch=$this->batch($id);if($batch['status']==='ready')return $batch;
            $fp=fopen($batch['path'],'rb');if(!$fp)throw new Fault('SERVICE_UNAVAILABLE','暂存资料包丢失',503);fseek($fp,(int)$batch['offset_bytes']);
            try {
                $current=self::decode($batch['manifest'])['comparisonBatch']??'';$added=0;$changed=0;$conflicts=0;$processed=0;
                while($processed<250&&($line=fgets($fp,1048577))!==false){
                    $r=self::decode($line);self::validateRecord($r);$r['id']=(string)$r['id'];$r['key']=$r['kind'].':'.$r['id'];$payload=self::json($r);$digest=hash('sha256',$payload);
                    if($this->sql('SELECT 1 FROM {source} WHERE batch=? AND kind=? AND game_id=?',[$id,$r['kind'],$r['id']])->fetchColumn())throw new Fault('INVALID_ARGUMENT','资料包有重复 ID：'.$r['key']);
                    $old=$this->sql('SELECT digest FROM {source} WHERE batch=? AND kind=? AND game_id=?',[$current,$r['kind'],$r['id']])->fetchColumn();
                    $added+=(int)($old===false);$changed+=(int)($old!==false&&$old!==$digest);
                    $conflicts+=(int)($old!==false&&$old!==$digest&&(bool)$this->sql('SELECT 1 FROM {override} WHERE kind=? AND game_id=?',[$r['kind'],$r['id']])->fetchColumn());
                    $this->sql('INSERT INTO {source} (batch,kind,game_id,name,name_key,search_name,payload,digest) VALUES (?,?,?,?,?,?,?,?)',[$id,$r['kind'],$r['id'],$r['name'],self::normalize($r['name']),self::normalize($r['name'].' '.($r['nameEn']??'')),$payload,$digest]);$processed++;
                }
                $done=feof($fp);$offset=ftell($fp);
                $this->sql('UPDATE {batch} SET offset_bytes=?,processed=processed+?,added=added+?,changed=changed+?,conflicts=conflicts+?,status=? WHERE id=?',[$offset,$processed,$added,$changed,$conflicts,$done?'ready':'importing',$id]);
                if($done&&(int)$this->batch($id)['processed']!==self::decode($batch['manifest'])['count'])throw new Fault('INVALID_ARGUMENT','导入总数不一致');
                return $this->batch($id);
            }finally{fclose($fp);}
        });
    }
    public function useBatch(string $id,string $actor): void
    {
        $this->transaction(function()use($id,$actor){$this->editable();if($this->batch($id)['status']!=='ready')throw new Fault('INVALID_ARGUMENT','导入未完成');$this->sql('UPDATE {state} SET batch=? WHERE id=1',[$id]);$this->audit('use-batch',$actor,['batch'=>$id]);});
    }
    public function edit(string $kind,string $id,array $patch,int $revision,string $actor): void
    {
        self::identity($kind,$id);
        foreach($patch as $k=>$v)if(!in_array($k,['name','summary','hidden'],true)||($k==='hidden'?!is_bool($v):(!is_string($v)||mb_strlen($v)>($k==='name'?255:1000))))throw new Fault('INVALID_ARGUMENT','人工修正字段不合法');
        if(isset($patch['name'])&&trim($patch['name'])==='')throw new Fault('INVALID_ARGUMENT','名称不能为空');
        $this->transaction(function()use($kind,$id,$patch,$revision,$actor){
            $this->editable();if(!$this->sql('SELECT 1 FROM {source} WHERE batch=? AND kind=? AND game_id=?',[$this->state()['batch'],$kind,$id])->fetchColumn())throw new Fault('NOT_FOUND','资料不存在',404);
            $old=$this->sql('SELECT * FROM {override} WHERE kind=? AND game_id=?',[$kind,$id])->fetch(PDO::FETCH_ASSOC);
            if((int)($old['revision']??0)!==$revision)throw new Fault('CONFLICT','资料已被修改，请重新读取',409);
            $this->sql('DELETE FROM {override} WHERE kind=? AND game_id=?',[$kind,$id]);
            $this->sql('INSERT INTO {override} (kind,game_id,revision,payload,actor,updated_at) VALUES (?,?,?,?,?,?)',[$kind,$id,$revision+1,self::json($patch),$actor,gmdate('c')]);
            $this->audit('edit',$actor,['key'=>$kind.':'.$id,'before'=>$old,'after'=>$patch]);
        });
    }
    public function beginPublish(string $actor): string
    {
        return $this->transaction(function()use($actor){$this->editable();$batch=$this->batch($this->state()['batch']);if($batch['status']!=='ready')throw new Fault('INVALID_ARGUMENT','请选择完整批次');$id=bin2hex(random_bytes(16));
            $this->sql('INSERT INTO {release} (id,batch,status,manifest,created_at) VALUES (?,?,?,?,?)',[$id,$batch['id'],'building',$batch['manifest'],gmdate('c')]);$this->sql('UPDATE {state} SET building=? WHERE id=1',[$id]);$this->audit('publish-start',$actor,['version'=>$id]);return $id;});
    }
    public function publishStep(string $id): array
    {
        return $this->transaction(function()use($id){
            $release=$this->release($id);if($release['status']==='published')return $release;
            if($this->state()['building']!==$id)throw new Fault('CONFLICT','版本不处于构建状态',409);
            $offset=(int)$release['processed'];$rows=$this->sql('SELECT * FROM {source} WHERE batch=? ORDER BY kind,game_id LIMIT 250 OFFSET '.$offset,[$release['batch']])->fetchAll(PDO::FETCH_ASSOC);
            foreach($rows as $row){$r=self::decode($row['payload']);$patch=$this->sql('SELECT payload FROM {override} WHERE kind=? AND game_id=?',[$r['kind'],$r['id']])->fetchColumn();if($patch)$r=array_replace($r,self::decode($patch));if($r['hidden']??false)continue;unset($r['hidden']);
                $this->sql('INSERT INTO {snapshot} (publication,kind,game_id,name,name_key,search_name,payload) VALUES (?,?,?,?,?,?,?)',[$id,$r['kind'],$r['id'],$r['name'],self::normalize($r['name']),self::normalize($r['name'].' '.($r['nameEn']??'')),self::json($r)]);
            }
            $this->sql('UPDATE {release} SET processed=processed+? WHERE id=?',[count($rows),$id]);
            if(count($rows)<250){$this->sql('UPDATE {release} SET status=?,created_at=? WHERE id=?',['published',gmdate('c'),$id]);$this->sql("UPDATE {state} SET publication=?,building='' WHERE id=1",[$id]);$this->audit('publish-complete','system',['version'=>$id]);}
            return $this->release($id);
        });
    }
    public function cancelPublish(string $actor): void {$this->transaction(function()use($actor){$id=$this->state()['building'];if($id==='')return;$this->sql('UPDATE {release} SET status=? WHERE id=?',['cancelled',$id]);$this->sql("UPDATE {state} SET building='' WHERE id=1");$this->audit('publish-cancel',$actor,['version'=>$id]);});}
    public function activate(string $id,string $actor): void {$this->transaction(function()use($id,$actor){$this->editable();if($this->release($id)['status']!=='published')throw new Fault('INVALID_ARGUMENT','版本未发布');$this->sql('UPDATE {state} SET publication=? WHERE id=1',[$id]);$this->audit('rollback',$actor,['version'=>$id]);});}
    public function enable(bool $enabled,string $actor): void {$this->transaction(function()use($enabled,$actor){if($enabled&&$this->state()['publication']===''&&!(int)$this->sql("SELECT COUNT(*) FROM {guide} WHERE published<>'{}'")->fetchColumn())throw new Fault('INVALID_ARGUMENT','请先发布资料或攻略');$this->sql('UPDATE {state} SET enabled=? WHERE id=1',[(int)$enabled]);$this->audit('enable',$actor,['enabled'=>$enabled]);});}
    public function release(string $id): array {return $this->sql('SELECT * FROM {release} WHERE id=?',[$id])->fetch(PDO::FETCH_ASSOC)?:throw new Fault('DATA_VERSION_EXPIRED','资料版本已不可用，请重新加载',409);}
    public function pruneStep(int $retain,string $actor): array
    {
        return $this->transaction(function()use($retain,$actor){
            $this->editable();$retain=max(2,min(20,$retain));$current=$this->state()['publication'];
            $keep=$this->sql("SELECT id FROM {release} WHERE status='published' ORDER BY created_at DESC,id DESC LIMIT ".$retain)->fetchAll(PDO::FETCH_COLUMN);$keep[]=$current;
            $rows=$this->sql("SELECT id,status FROM {release} WHERE status IN ('published','cancelled','expiring') ORDER BY created_at,id")->fetchAll(PDO::FETCH_ASSOC);
            foreach($rows as $row){if(in_array($row['id'],$keep,true))continue;$id=$row['id'];
                if($row['status']!=='expiring'){$this->sql("UPDATE {release} SET status='expiring' WHERE id=?",[$id]);$this->audit('prune-start',$actor,['version'=>$id]);}
                $keys=$this->sql('SELECT kind,game_id FROM {snapshot} WHERE publication=? LIMIT 250',[$id])->fetchAll(PDO::FETCH_ASSOC);
                foreach($keys as $key)$this->sql('DELETE FROM {snapshot} WHERE publication=? AND kind=? AND game_id=?',[$id,$key['kind'],$key['game_id']]);
                if(count($keys)<250)$this->sql("UPDATE {release} SET status='expired' WHERE id=?",[$id]);
                return ['done'=>false,'version'=>$id,'removed'=>count($keys)];
            }
            return ['done'=>true];
        });
    }
    public function saveGuide(array $g,string $actor,bool $createOnly=false): string
    {
        if(isset($g['quest'])){
            $g['quest']=QuestRoute::normalize($g['quest'],(bool)($g['publish']??false));
            $key=QuestRoute::id($g['quest']['slug']);
            if(isset($g['id']) && $g['id']!==$key)throw new Fault('INVALID_ARGUMENT','已保存的攻略不能修改模板或网址短名');
            $g['id']=$key;
            $g['content']=QuestRoute::body($g['quest']);
        }
        $id=$g['id']??bin2hex(random_bytes(16));if(!preg_match('/^[a-f0-9]{32}$/D',$id))throw new Fault('INVALID_ARGUMENT','攻略 ID 不合法');
        $g['category']??='';
        foreach(['title'=>255,'category'=>100,'cover'=>1000,'summary'=>1000,'content'=>500000] as $k=>$max)if(!is_string($g[$k]??null)||mb_strlen($g[$k])>$max)throw new Fault('INVALID_ARGUMENT','攻略字段不合法：'.$k);
        if(trim($g['title'])===''||($g['cover']!==''&&!RichText::safeUrl($g['cover'])))throw new Fault('INVALID_ARGUMENT','标题或封面无效');
        $g['content']=RichText::clean($g['content']);
        $profile=new GuideDiscovery($this);
        $profile->install();
        return $this->transaction(function()use($id,$g,$actor,$profile,$createOnly){
            $old=$this->sql('SELECT * FROM {guide} WHERE id=?',[$id])->fetch(PDO::FETCH_ASSOC);
            if($createOnly){
                if($old)throw new Fault('DUPLICATE_GUIDE','该任务网址已被使用');
                GuideBatch::checkNew($this,$g['title']);
            }
            if($old && isset($g['quest']) && !($g['revision']??0))throw new Fault('CONFLICT','此任务网址已经使用，请更换短名或编辑原攻略',409);
            if((int)($old['revision']??0)!==(int)($g['revision']??0))throw new Fault('CONFLICT','攻略已被修改',409);
            if($old && isset($profile->draft($id)['quest'])!==isset($g['quest']))
                throw new Fault('INVALID_ARGUMENT','已保存的攻略不能修改模板，请刷新编辑器');
            $published=$old['published']??'{}';
            $g['publishedAt']=gmdate('c');
            $publish=(bool)($g['publish']??false);
            $extra=$profile->save($id,$g,$publish);
            if($publish)$published=self::json(array_intersect_key($g,array_flip(['title','category','cover','summary','content','publishedAt']))+$extra);
            $this->sql('DELETE FROM {guide} WHERE id=?',[$id]);
            $this->sql('INSERT INTO {guide} (id,title,category,cover,summary,content,published,revision,actor,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)',[$id,$g['title'],$g['category'],$g['cover'],$g['summary'],$g['content'],$published,(int)($old['revision']??0)+1,$actor,gmdate('c')]);
            $this->audit('guide-save',$actor,['before'=>$old,'after'=>$g]);
            return $id;
        });
    }
    public function guideAction(string $id,int $revision,string $action,string $actor): void
    {
        if(!preg_match('/^[a-f0-9]{32}$/D',$id)||!in_array($action,['unpublish','delete'],true))throw new Fault('INVALID_ARGUMENT','攻略操作无效');
        if($action==='delete')(new GuideDiscovery($this))->install();
        $this->transaction(function()use($id,$revision,$action,$actor){
            $old=$this->sql('SELECT * FROM {guide} WHERE id=?',[$id])->fetch(PDO::FETCH_ASSOC);
            if(!$old)throw new Fault('NOT_FOUND','攻略不存在',404);
            if((int)$old['revision']!==$revision)throw new Fault('CONFLICT','攻略已被修改，请刷新列表',409);
            if($action==='delete'){
                if($old['published']!=='{}')throw new Fault('CONFLICT','请先下架攻略，再删除草稿',409);
                $this->sql('DELETE FROM {guideprofile} WHERE id=?',[$id]);
                $this->sql('DELETE FROM {guide} WHERE id=?',[$id]);
            }else $this->sql("UPDATE {guide} SET published='{}',revision=revision+1,updated_at=? WHERE id=?",[gmdate('c'),$id]);
            $this->audit('guide-'.$action,$actor,['before'=>$old]);
        });
    }

}
