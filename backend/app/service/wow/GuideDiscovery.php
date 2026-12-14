<?php
declare(strict_types=1);
namespace app\service\wow;

use PDO;
use PDOException;

/** Separate editorial drafts from the lightweight published index. */
final class GuideDiscovery
{
    private const TOPICS = [
        '/commerce/'=>['商人青睐','遭劫的板条箱'], '/pets/'=>['猎人宠物','猎人宝宝'],
        '/legacy/'=>['传承系统','传承加点','传承点数'], '/undermine-real/'=>['安德麦雷亚尔'],
        '/ah/'=>['拍卖行'], '/tools/talent-calc/'=>['天赋加点','天赋模拟器','练级天赋'],
        '/camping/'=>['帐篷','野外营地'], '/dungeons/'=>['地下城','五人副本'],
        '/bis/'=>['毕业装备','BiS'], '/attunements/'=>['门任务'], '/professions/'=>['专业升级','专业搭配'],
        '/profession-mining/'=>['采矿'], '/profession-herbalism/'=>['草药学'], '/profession-skinning/'=>['剥皮'],
        '/guide-alchemy/'=>['炼金术'], '/guide-cooking/'=>['烹饪'], '/guide-tailoring/'=>['裁缝'],
        '/guide-engineering/'=>['工程学'], '/guide-blacksmithing/'=>['锻造'], '/guide-leatherworking/'=>['制皮'],
        '/guide-enchanting/'=>['附魔升级'], '/raid-consumables/'=>['团本消耗品'],
    ];
    public function __construct(private Store $store) {}

    /** DDL must run before, never within, the save transaction on MySQL. */
    public function install(): void
    {
        try{
            $this->store->sql('SELECT id,draft,live FROM {guideprofile} WHERE 1=0');
            return;
        }catch(PDOException $e){
            if(!self::missing($e))throw $e;
        }
        $suffix=$this->store->driver()==='mysql'?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin':'';
        $this->store->sql('CREATE TABLE IF NOT EXISTS {guideprofile} (id VARCHAR(64) PRIMARY KEY, draft TEXT NOT NULL, live TEXT NOT NULL)'.$suffix);
    }

    private static function missing(PDOException $e): bool
    {
        return $e->getCode()==='42S02' || str_contains($e->getMessage(),'no such table:');
    }

    public function draft(string $id): array
    {
        try {
            $raw=$this->store->sql('SELECT draft FROM {guideprofile} WHERE id=?',[$id])->fetchColumn();
        } catch(PDOException $e) {
            if(!self::missing($e))throw $e;
            $raw=false;
        }
        $draft=$raw ? Store::decode($raw) : ['tags'=>[],'paths'=>[],'pin'=>0,'autoLinks'=>true];
        if(isset($draft['quest']['steps']))$draft['quest']['steps']=QuestRoute::identify($draft['quest']['steps']);
        return $draft;
    }

    /** Missing flags on pre-mini publications mean visible on both channels. */
    public static function channels(array $data): array
    {
        $defaults=['webVisible'=>true,'miniVisible'=>true,'miniPin'=>0];
        $result=array_intersect_key($data,$defaults)+$defaults;
        if(!is_bool($result['webVisible']) || !is_bool($result['miniVisible'])
            || !is_int($result['miniPin']) || $result['miniPin']<0 || $result['miniPin']>999)
            throw new Fault('INVALID_ARGUMENT','攻略渠道开关或小程序推荐权重无效');
        return $result;
    }

    public static function validPath(string $path): bool
    {
        return strlen($path)<=191 && (bool)preg_match('~^/(?:[a-zA-Z0-9_-]+/)+$~D',$path)
            && !preg_match('~^/(?:cn|guides|data|_wow|search)/~i',$path);
    }

    public function save(string $id,array $g,bool $publish): array
    {
        $data=array_intersect_key($g,array_flip(['tags','paths','pin','autoLinks']))+$this->draft($id);
        // A draft edit never changes the live profile. Older clients omit channel keys.
        $channels=self::channels($g+$data);
        $data=$channels+$data;
        foreach(['tags'=>8,'paths'=>24] as $field=>$max){
            if(!is_array($data[$field]) || count($data[$field])>$max)throw new Fault('INVALID_ARGUMENT',$field==='tags'?'最多 8 个标签':'最多关联 24 个页面');
            $clean=[];
            foreach($data[$field] as $value){
                if(!is_string($value))throw new Fault('INVALID_ARGUMENT','标签或路径格式不正确');
                $v=trim($value);
                if($v==='')continue;
                if($field==='paths'){
                    $v=rtrim($v,'/').'/';
                    if(!self::validPath($v))throw new Fault('INVALID_ARGUMENT','请使用站内路径，例如 /commerce/ 或 /item/248684/');
                }elseif(mb_strlen($v)>20||preg_match('/[<>\x00-\x1f,，#]/u',$v))throw new Fault('INVALID_ARGUMENT','标签限 20 字，请分开填写');
                $clean[Store::normalize($v)]=$v;
            }
            $data[$field]=array_values($clean);
        }
        if(!is_int($data['pin'])||$data['pin']<0||$data['pin']>999||!is_bool($data['autoLinks']))throw new Fault('INVALID_ARGUMENT','置顶权重或自动关联设置无效');
        if(isset($g['quest']))$data['quest']=$g['quest'];
        // Do not shrink the pre-existing 64 KB editor quota: at most 60 × 23 extra bytes
        // for step IDs plus channel flags, below the MySQL TEXT ceiling of 65,535 bytes.
        $legacy=array_diff_key($data,$channels);
        foreach($legacy['quest']['steps']??[] as $i=>$step)unset($legacy['quest']['steps'][$i]['id']);
        if(strlen(Store::json($legacy))>64000 || strlen(Store::json($data))>65535)throw new Fault('INVALID_ARGUMENT','路线内容过长，请精简到 64 KB 内');
        $index=$data;
        if(isset($index['quest']))$index['quest']=QuestRoute::index($index['quest']);
        $live=$publish?Store::json($index+['title'=>$g['title'],'publishedAt'=>$g['publishedAt']]):
            (string)$this->store->sql('SELECT live FROM {guideprofile} WHERE id=?',[$id])->fetchColumn();
        $this->store->sql('DELETE FROM {guideprofile} WHERE id=?',[$id]);
        $this->store->sql('INSERT INTO {guideprofile} (id,draft,live) VALUES (?,?,?)',[$id,Store::json($data),$live]);
        return $data;
    }

    public static function paths(array $p): array
    {
        $paths=$p['paths']??[];
        if(isset($p['quest']))$paths=array_merge($paths,$p['quest']['links']??QuestRoute::index($p['quest'])['links']);
        if($p['autoLinks']??true){
            $text=$p['title'].' '.implode(' ',$p['tags']??[]);
            foreach(self::TOPICS as $path=>$words)foreach($words as $word){
                if(mb_stripos($text,$word)!==false){$paths[]=$path;break;}
            }
        }
        return array_values(array_unique($paths));
    }

    private function index(): array
    {
        if(!(int)$this->store->state()['enabled'])return [];
        // Legacy publications without a profile continue working before the first edit.
        try {
            $cursor=$this->store->sql("SELECT g.id,g.updated_at,COALESCE(NULLIF(p.live,''),g.published) AS entry FROM {guide} g LEFT JOIN {guideprofile} p ON p.id=g.id WHERE g.published<>'{}'");
        }catch(PDOException $e){
            if(!self::missing($e))throw $e;
            $cursor=$this->store->sql("SELECT id,updated_at,published AS entry FROM {guide} WHERE published<>'{}'");
        }
        $rows=[];
        while($row=$cursor->fetch(PDO::FETCH_ASSOC)){
            $p=Store::decode($row['entry']);
            if(!($p['webVisible']??true))continue;
            $rows[$row['id']]=['id'=>$row['id'],'title'=>$p['title'],'publishedAt'=>$p['publishedAt']??$row['updated_at'],
                'quest'=>$p['quest']??null,'slug'=>$p['quest']['slug']??'','tags'=>$p['tags']??[],'paths'=>self::paths($p),'pin'=>$p['pin']??0];
        }
        uasort($rows,fn($a,$b)=>strcmp($b['publishedAt'],$a['publishedAt'])?:strcmp($b['id'],$a['id']));
        return $rows;
    }

    public function sections(string $path,string $id='',array $featured=[],array $reads=[]): array
    {
        $all=$this->index();
        $take=static function(array $rows,int $n):array{
            return array_values(array_map(static fn($row)=>array_intersect_key($row,array_flip(['id','title','publishedAt','pin','reads','slug'])),array_slice($rows,0,$n,true)));
        };
        if($path==='/' || $path==='/quests/'){
            $routes=array_values(array_filter($all,fn($r)=>$path==='/' ? !empty($r['quest']['featured']) : !empty($r['slug'])));
            usort($routes,fn($a,$b)=>$b['quest']['order']<=>$a['quest']['order']);
            $cards=array_map(static fn($r)=>['title'=>$r['title']]+array_diff_key($r['quest'],['links'=>true]),$routes);
            if($path==='/quests/')return ['routes'=>$cards,'related'=>$take(array_filter($all,fn($r)=>!$r['slug'] && in_array($path,$r['paths'],true)),4)];
        }
        if($path!=='/' && $path!=='/guides/'){
            return ['related'=>$take(array_filter($all,fn($r)=>in_array($path,$r['paths'],true)),4)];
        }
        if($id!==''){
            $self=$all[$id]??null;
            unset($all[$id]);
            $related=[];
            if($self)foreach($all as $key=>$r){
                $score=3*count(array_intersect($self['paths'],$r['paths']))+
                    count(array_intersect(array_map([Store::class,'normalize'],$self['tags']),array_map([Store::class,'normalize'],$r['tags'])));
                if($score)$related[$key]=$r+['score'=>$score];
            }
            uasort($related,fn($a,$b)=>$b['score']<=>$a['score']);
            $related=array_slice($related,0,4,true);
            return ['related'=>$take($related,4),'latest'=>$take(array_diff_key($all,$related),5)];
        }
        $picks=array_filter($all,fn($r)=>$r['pin']>0);
        uasort($picks,fn($a,$b)=>$b['pin']<=>$a['pin']);
        foreach($featured as $key)if(is_string($key)&&isset($all[$key]))$picks[$key]=$all[$key];
        $picks=array_slice($picks,0,6,true);
        $hot=[];$tags=[];
        foreach($all as $key=>$r){
            if(($reads[$key]??0)>0)$hot[$key]=$r+['reads'=>(int)$reads[$key]];
            foreach($r['tags'] as $tag)$tags[$tag]=($tags[$tag]??0)+1;
        }
        uasort($hot,fn($a,$b)=>$b['reads']<=>$a['reads']);
        arsort($tags);
        return ['routes'=>$cards??[],'latest'=>$take($all,$path==='/' ? 10 : 8),'featured'=>$take($picks,6),'hot'=>$take($hot,5),'tags'=>array_map('strval',array_slice(array_keys($tags),0,16))];
    }
}
