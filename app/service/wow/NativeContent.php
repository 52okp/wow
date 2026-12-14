<?php
declare(strict_types=1);
namespace app\service\wow;
use PDO;

/** Published native website content, independent of imported game snapshots. */
final class NativeContent
{
    public const TOOLS=['/tools/talent-calc/'=>'天赋模拟器','/map/'=>'世界地图','/ah/'=>'拍卖行','/dps-sim/'=>'DPS 模拟器','/stat-caps/'=>'属性阈值','/raid-planner/'=>'团队配置规划器','/name-generator/'=>'双名制起名器','/rage-calculator/'=>'怒气计算器','/legacy/'=>'传承规划'];
    private NativeRecords $records;
    public function __construct(private Store $store) { $this->records=new NativeRecords($store); }
    public static function pack(array $value): string {return base64_encode(gzencode(Store::json($value),6));}
    public static function unpack(string $value): array {return Store::decode(gzdecode(base64_decode($value,true)));}
    private static function label(string $path,string $fallback): string
    {
        static $labels=null;if($labels===null){$file=dirname(__DIR__,3).'/config/native_labels.php';$labels=is_file($file)?require $file:[];}return $labels[pathinfo($path,PATHINFO_FILENAME)]??$fallback;
    }
    public function install(bool $upgrade=true): void
    {
        $suffix=$this->store->driver()==='mysql'?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin':'';
        $this->store->sql('CREATE TABLE IF NOT EXISTS {native} (id VARCHAR(64) PRIMARY KEY, kind VARCHAR(16) NOT NULL, path VARCHAR(191) NOT NULL, title VARCHAR(255) NOT NULL, base LONGTEXT NOT NULL, draft LONGTEXT NOT NULL, published LONGTEXT NOT NULL, revision INTEGER NOT NULL, updated_at VARCHAR(32) NOT NULL)'.$suffix);
        $this->store->sql('CREATE TABLE IF NOT EXISTS {nativestate} (id INTEGER PRIMARY KEY, enabled INTEGER NOT NULL, version INTEGER NOT NULL)'.$suffix);
        $this->store->sql('CREATE TABLE IF NOT EXISTS {nativeindex} (id VARCHAR(64) PRIMARY KEY, path VARCHAR(191) NOT NULL, title VARCHAR(255) NOT NULL, summary TEXT NOT NULL, visible INTEGER NOT NULL)'.$suffix);
        if(!$this->store->sql('SELECT id FROM {nativestate} WHERE id=1')->fetchColumn())$this->store->sql('INSERT INTO {nativestate} (id,enabled,version) VALUES (1,0,0)');
        $this->records->install();
        if ($upgrade && (int)$this->state()['enabled']) $this->records->rebuild();
    }
    public function state(): array {return $this->store->sql('SELECT * FROM {nativestate} WHERE id=1')->fetch(PDO::FETCH_ASSOC)?:['enabled'=>0,'version'=>0];}
    public function enable(bool $enabled): void
    {
        if($enabled&&!$this->store->sql('SELECT id FROM {native} LIMIT 1')->fetchColumn())throw new Fault('INVALID_ARGUMENT','请先完整导入网站资料包');
        $manifest=dirname(__DIR__,3).'/database/native-manifest.json';
        if($enabled&&is_file($manifest)&&(int)$this->store->sql('SELECT COUNT(*) FROM {native}')->fetchColumn()<(Store::decode(file_get_contents($manifest))['count']??PHP_INT_MAX))throw new Fault('INVALID_ARGUMENT','完整资料尚未全部导入，请继续导入任务');
        if ($enabled) $this->records->rebuild();
        $this->store->sql('UPDATE {nativestate} SET enabled=?,version=version+1 WHERE id=1',[$enabled?1:0]);
        $this->store->sql('UPDATE {state} SET enabled=? WHERE id=1',[$enabled?1:0]);
    }
    public function seed(array $doc): bool
    {
        $path=$doc['path']??'';$kind=$doc['kind']??'';
        if(!is_string($path)||strlen($path)>191||!str_starts_with($path,'/')||!in_array($kind,['page','data','settings'],true)||NativePage::protected($path))throw new Fault('INVALID_ARGUMENT','资料包内容无效');
        $id=hash('sha256',$path);if($existing=$this->store->sql('SELECT kind,published FROM {native} WHERE id=?',[$id])->fetch(PDO::FETCH_ASSOC)){if($existing['kind']==='page'&&!$this->store->sql('SELECT id FROM {nativeindex} WHERE id=?',[$id])->fetchColumn())$this->indexPage($id,$path,$existing['published']);return false;}
        $value=$doc['value'];$base=$kind==='page'?self::pack($value):'';$draft=$kind==='page'?['title'=>$value['title'],'description'=>$value['description']??'','fields'=>[]]:$value;
        $title=$doc['title']??$path;if($kind==='data')$title=self::label($path,$title);
        $this->store->sql('INSERT INTO {native} (id,kind,path,title,base,draft,published,revision,updated_at) VALUES (?,?,?,?,?,?,?,?,?)',[$id,$kind,$path,mb_substr($title,0,255),$base,self::pack($draft),self::pack($draft),1,gmdate('c')]);if($kind==='page')$this->indexPage($id,$path,self::pack($draft));
        if ($kind==='data' && preg_match('~^/data/library/(items|spells|npcs|quests)\.json$~D',$path,$match)) {
            $this->records->replace($match[1],$value);
        }
        return true;
    }
    public function importDocs(array $docs): array
    {
        return $this->store->writeTransaction(function()use($docs){$added=0;foreach($docs as $doc)if($this->seed($doc))$added++;return ['added'=>$added,'skipped'=>count($docs)-$added];});
    }
    public function listing(array $params): array
    {
        $kind=in_array($params['kind']??'',['page','data','settings'],true)?$params['kind']:'page';$page=max(1,min(100000,(int)($params['page']??1)));$args=[$kind];$where='kind=?';
        if(($q=trim((string)($params['q']??'')))!==''){$where.=" AND (title LIKE ? ESCAPE '!' OR path LIKE ? ESCAPE '!')";$q='%'.strtr($q,['!'=>'!!','%'=>'!%','_'=>'!_']).'%';array_push($args,$q,$q);}
        return ['state'=>$this->state(),'total'=>(int)$this->store->sql('SELECT COUNT(*) FROM {native} WHERE '.$where,$args)->fetchColumn(),'list'=>$this->store->sql("SELECT id,kind,path,title,revision,updated_at,CASE WHEN published='' THEN 0 ELSE 1 END AS visible FROM {native} WHERE ".$where.' ORDER BY path LIMIT 30 OFFSET '.(($page-1)*30),$args)->fetchAll(PDO::FETCH_ASSOC)];
    }
    public function row(string $id): array {return $this->store->sql('SELECT * FROM {native} WHERE id=?',[$id])->fetch(PDO::FETCH_ASSOC)?:throw new Fault('NOT_FOUND','内容不存在',404);}
    public function detail(string $id): array
    {
        $r=$this->row($id);$draft=self::unpack($r['draft']);$result=['id'=>$id,'path'=>$r['path'],'kind'=>$r['kind'],'title'=>$r['title'],'revision'=>(int)$r['revision'],'visible'=>$r['published']!=='','draft'=>$draft];
        if($r['kind']==='page'){$base=self::unpack($r['base']);$result['fields']=NativePage::fields($base['main']);foreach($result['fields'] as &$f)if(array_key_exists($f['key'],$draft['fields']))$f['value']=$draft['fields'][$f['key']];$result['repeats']=NativePage::repeats($base['main']);foreach($result['repeats'] as &$group)if(isset($draft['repeats'][$group['key']]))$group['items']=$draft['repeats'][$group['key']];}
        if($r['kind']==='page'){$result['draft']['fields']=(object)$draft['fields'];$result['draft']['repeats']=(object)($draft['repeats']??[]);$result['titleLocked']=(bool)preg_match('~^/(item|spell|npc|quest)/[0-9]+/$~D',$r['path']);if($result['titleLocked'])$result['fields']=array_values(array_filter($result['fields'],fn($field)=>!$field['bound']));}
        return $result;
    }
    public function save(string $id,int $revision,array $draft,string $action,string $actor): array
    {
        return $this->store->writeTransaction(fn()=>$this->saveLocked($id,$revision,$draft,$action,$actor));
    }
    private function saveLocked(string $id,int $revision,array $draft,string $action,string $actor): array
    {
        if(!in_array($action,['draft','publish','unpublish'],true))throw new Fault('INVALID_ARGUMENT','保存操作无效');
        $r=$this->row($id);if($revision!==(int)$r['revision'])throw new Fault('CONFLICT','内容已被其他管理员修改，请刷新后重试',409);
        if($r['kind']==='page'){
            if(!is_string($draft['title']??null)||trim($draft['title'])===''||mb_strlen($draft['title'])>255||!is_string($draft['description']??null)||mb_strlen($draft['description'])>1000||!is_array($draft['fields']??null))throw new Fault('INVALID_ARGUMENT','页面标题、摘要或字段无效');
            if(preg_match('~^/(item|spell|npc|quest)/[0-9]+/$~D',$r['path'])&&$draft['title']!==self::unpack($r['draft'])['title'])throw new Fault('INVALID_ARGUMENT','资料名称请在魔兽资料库的对应数据表中修改');
            NativePage::render(self::unpack($r['base'])['main'],$draft['fields'],$draft['repeats']??[]);
        }else {
            $this->validateData($draft);
            $original=self::unpack($r['draft']);
            foreach(['rows','columns','filters'] as $key)if(isset($original[$key])&&!is_array($draft[$key]??null))throw new Fault('INVALID_ARGUMENT','不能移除资料结构：'.$key);
            if(isset($draft['rows'])){$ids=[];foreach($draft['rows'] as $row){if(!is_array($row)||!isset($row['id'])||!is_scalar($row['id'])||isset($ids[(string)$row['id']]))throw new Fault('INVALID_ARGUMENT','资料 ID 不能为空或重复');$ids[(string)$row['id']]=true;}}
        }
        $packed=self::pack($draft);if(strlen($packed)>8000000)throw new Fault('INVALID_ARGUMENT','内容过大');
        $live=$action==='publish'?$packed:($action==='unpublish'?'':$r['published']);
        $changed=$this->store->sql('UPDATE {native} SET draft=?,published=?,title=?,revision=revision+1,updated_at=? WHERE id=? AND revision=?',[$packed,$live,$r['kind']==='page'?$draft['title']:$r['title'],gmdate('c'),$id,$revision])->rowCount();
        if(!$changed)throw new Fault('CONFLICT','内容已被修改，请刷新后重试',409);
        if($r['kind']==='page')$this->indexPage($id,$r['path'],$live);
        if ($action!=='draft' && preg_match('~^/data/library/(items|spells|npcs|quests)\.json$~D',$r['path'],$match)) {
            if ($action==='publish') $this->syncRecords($match[1],$draft);
            $this->records->replace($match[1],$action==='publish'?$draft:[]);
        }
        $this->store->sql('UPDATE {nativestate} SET version=version+1 WHERE id=1');
        $this->store->sql('INSERT INTO {audit} (id,action,actor,payload,created_at) VALUES (?,?,?,?,?)',[bin2hex(random_bytes(16)),'native-'.$action,$actor,Store::json(['path'=>$r['path'],'revision'=>$revision+1]),gmdate('c')]);
        return ['revision'=>$revision+1,'visible'=>$live!==''];
    }
    private function validateData(array $data,int $depth=0): void
    {
        if($depth>30)throw new Fault('INVALID_ARGUMENT','资料嵌套层级过深');
        foreach($data as $key=>$value){if(is_array($value))$this->validateData($value,$depth+1);elseif(is_string($value)){
            // Existing renderers escape text; URL values must not introduce executable links.
            if(preg_match('/(?:url|href|src|image|icon)$/i',(string)$key)&&$value!==''&&!NativePage::safeUrl($value))throw new Fault('INVALID_ARGUMENT','图片或链接地址无效：'.$key);
            if(str_contains(strtolower($value),'</script'))throw new Fault('INVALID_ARGUMENT','资料不能包含脚本标签');
        }elseif(!is_numeric($value)&&!is_bool($value)&&$value!==null)throw new Fault('INVALID_ARGUMENT','资料字段类型无效');}
    }
    public function public(string $path): array
    {
        if(!(int)$this->state()['enabled'])throw new Fault('SERVICE_UNAVAILABLE','网站内容服务尚未开启',503);
        $r=$this->row(hash('sha256',$path));if($r['published']==='')throw new Fault('NOT_FOUND','此内容已下架',404);
        $value=self::unpack($r['published']);
        if($r['kind']==='data'&&preg_match('~^/data/library/(items|spells|npcs|quests)\.json$~D',$path,$m)){
            $kind=['items'=>'item','spells'=>'spell','npcs'=>'npc','quests'=>'quest'][$m[1]];$visible=[];$cursor=$this->store->sql('SELECT path FROM {nativeindex} WHERE visible=1 AND path LIKE ?',['/'.$kind.'/%']);while($entry=$cursor->fetch(PDO::FETCH_ASSOC))$visible[basename(rtrim($entry['path'],'/'))]=true;
            $value['rows']=array_values(array_filter($value['rows'],fn($row)=>isset($visible[(string)$row['id']])));
        }
        if($r['kind']==='page'){$base=self::unpack($r['base']);$value['main']=NativePage::render($base['main'],$value['fields'],$value['repeats']??[]);unset($value['fields'],$value['repeats']);
            if(preg_match('~^/(item|spell|npc|quest)/([0-9]+)/$~D',$path,$m)){
                [$record,$columns]=$this->record($m[1],$m[2]);$value['title']=$record['name'];
                $value['main']=preg_replace_callback('~(<h1\b[^>]*>)([\s\S]*?)(</h1>)~i',function($m)use($record){$icon='';if(preg_match('~<img\b[^>]*>~',$m[2],$im))$icon=$im[0];return $m[1].$icon.self::escape($record['name']).$m[3];},$value['main'],1);
                if($m[1]!=='quest'){
                    $facts=$this->facts($record,$columns);
                    $value['main']=preg_replace_callback('~<dl class="record-facts"[^>]*>[\s\S]*?</dl>~',fn()=>'<dl class="record-facts">'.$facts.'</dl>',$value['main'],1);
                    $value['main']=preg_replace_callback('~<p class="record-detail"[^>]*>[\s\S]*?</p>~',fn()=>'<p class="record-detail">'.self::escape($record['detail']??'').'</p>',$value['main'],1);
                }
            }
        }
        return ['path'=>$path,'kind'=>$r['kind'],'revision'=>(int)$r['revision'],'value'=>$value];
    }
    private static function escape(mixed $value): string{return htmlspecialchars(is_scalar($value)?(string)$value:Store::json($value),ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');}
    private function facts(array $record,array $columns): string
    {
        $html='';foreach($columns as $column){$key=$column['key']??'';if(in_array($key,['name','id'],true)||!array_key_exists($key,$record))continue;$html.='<div><dt>'.self::escape($column['label']??$key).'</dt><dd>'.self::escape($record[$key]).'</dd></div>';}return $html;
    }
    private function record(string $kind,string $id): array
    {
        if(!$this->store->sql('SELECT id FROM {nativeindex} WHERE id=? AND visible=1',[hash('sha256','/'.$kind.'/'.$id.'/')])->fetchColumn())throw new Fault('NOT_FOUND','此资料已下架',404);
        return $this->records->lookup($kind,$id);
    }
    public function tooltip(string $path): array
    {
        if(!(int)$this->state()['enabled'])throw new Fault('SERVICE_UNAVAILABLE','网站内容服务尚未开启',503);
        if(!preg_match('~^/data/tooltip/(item|spell|npc|quest)/([0-9]+)\.json$~D',$path,$m))throw new Fault('NOT_FOUND','提示不存在',404);
        [$row,$columns]=$this->record($m[1],$m[2]);$facts=[];foreach($columns as $column){$key=$column['key']??'';if($key!=='name'&&isset($row[$key])&&is_scalar($row[$key]))$facts[]=($column['label']??$key).' '.$row[$key];}
        return ['path'=>$path,'kind'=>'data','value'=>['name'=>$row['name'],'id'=>$row['id'],'quality'=>$row['quality']??'','facts'=>$facts,'detail'=>$row['detail']??'']];
    }
    private function syncRecords(string $section,array $after): void
    {
        $kind=NativeRecords::TYPES[$section];
        // Compare with actual pages, even when the parent was unpublished or a row was removed.
        $pages=$this->store->sql('SELECT id,title FROM {native} WHERE path LIKE ?',["/$kind/%"])->fetchAll(PDO::FETCH_KEY_PAIR);
        foreach ($after['rows'] as $r) {
            $key=(string)$r['id'];
            Store::identity($kind,$key);
            if (!is_string($r['name']??null) || trim($r['name'])==='' || mb_strlen($r['name'])>255) {
                throw new Fault('INVALID_ARGUMENT','资料需要有效的名称');
            }
            $path="/$kind/$key/";
            $id=hash('sha256',$path);
            if (!isset($pages[$id])) {
                $main='<main id="main-content" class="content-width resource-page record-page"><nav class="record-breadcrumb"><a href="/'.$section.'/">返回列表</a></nav><header class="resource-heading"><h1>'.self::escape($r['name']).'</h1></header><section class="resource-section record-section"><h2>条目资料</h2><dl class="record-facts">'.$this->facts($r,$after['columns']??[]).'</dl><p class="record-detail">'.self::escape($r['detail']??'').'</p></section></main>';
                $this->seed(['kind'=>'page','path'=>$path,'title'=>$r['name'],'value'=>['main'=>$main,'title'=>$r['name'],'description'=>$r['detail']??'']]);
            }elseif($pages[$id]!==$r['name']){
                $page=$this->store->sql('SELECT id,draft,published FROM {native} WHERE id=?',[hash('sha256',$path)])->fetch(PDO::FETCH_ASSOC);
                if($page){$draft=self::unpack($page['draft']);$draft['title']=$r['name'];$published='';if($page['published']!==''){$v=self::unpack($page['published']);$v['title']=$r['name'];$published=self::pack($v);}$this->store->sql('UPDATE {native} SET title=?,draft=?,published=?,revision=revision+1 WHERE id=?',[$r['name'],self::pack($draft),$published,$page['id']]);$this->indexPage($page['id'],$path,$published);}
            }
        }
    }
    public function indexPage(string $id,string $path,string $published): void
    {
        $value=$published!==''?self::unpack($published):[];$visible=$published!==''?1:0;
        if ($visible && preg_match('~^/(item|spell|npc|quest)/~',$path,$m)) {
            $visible=(int)$this->records->contains($m[1],$id);
        }
        $args=[$path,$value['title']??'',$value['description']??'',$visible,$id];
        if($this->store->sql('SELECT id FROM {nativeindex} WHERE id=?',[$id])->fetchColumn())$this->store->sql('UPDATE {nativeindex} SET path=?,title=?,summary=?,visible=? WHERE id=?',$args);
        else $this->store->sql('INSERT INTO {nativeindex} (path,title,summary,visible,id) VALUES (?,?,?,?,?)',$args);
    }
    public function search(string $query,int $page=1): array
    {
        if(!(int)$this->state()['enabled'])throw new Fault('SERVICE_UNAVAILABLE','网站内容服务尚未开启',503);
        $query=mb_substr(trim($query),0,100);$args=[];$where='visible=1';$page=max(1,$page);$offset=($page-1)*30;
        if(ctype_digit($query)){$where.=' AND id IN (?,?,?,?,?,?)';foreach(['item','spell','npc','quest','dungeons','sets'] as $kind)$args[]=hash('sha256','/'.$kind.'/'.$query.'/');}
        elseif($query!==''){$where.=" AND (LOWER(title) LIKE ? ESCAPE '!' OR LOWER(summary) LIKE ? ESCAPE '!' OR LOWER(path) LIKE ? ESCAPE '!')";$q='%'.strtr(mb_strtolower($query),['!'=>'!!','%'=>'!%','_'=>'!_']).'%';$args=[$q,$q,$q];}
        $total=(int)$this->store->sql('SELECT COUNT(*) FROM {nativeindex} WHERE '.$where,$args)->fetchColumn();
        $out=$this->store->sql('SELECT path,title,summary AS description FROM {nativeindex} WHERE '.$where.' ORDER BY path LIMIT 30 OFFSET '.$offset,$args)->fetchAll(PDO::FETCH_ASSOC);
        foreach(self::TOOLS as $path=>$title)if($query===''||mb_stripos($title.' '.$path,$query)!==false){if($total++<$offset)continue;if(count($out)<30)$out[]=['path'=>$path,'title'=>$title,'description'=>'独立工具'];}
        return ['list'=>$out,'total'=>$total,'page'=>$page];
    }
    public function sitemap(int $page): array
    {
        if(!(int)$this->state()['enabled'])throw new Fault('SERVICE_UNAVAILABLE','网站内容服务尚未开启',503);
        return ['total'=>(int)$this->store->sql('SELECT COUNT(*) FROM {nativeindex} WHERE visible=1')->fetchColumn(),'pageSize'=>5000,'tools'=>array_keys(self::TOOLS),'list'=>$this->store->sql('SELECT path FROM {nativeindex} WHERE visible=1 ORDER BY path LIMIT 5000 OFFSET '.((max(1,$page)-1)*5000))->fetchAll(PDO::FETCH_ASSOC)];
    }
}
