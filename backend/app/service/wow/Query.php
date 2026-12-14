<?php
declare(strict_types=1);
namespace app\service\wow;
use PDO;

final class Query
{
    public function __construct(private Store $store) {}
    private function page(array $p): array
    {
        $out=[];foreach(['page'=>[1,10000],'pageSize'=>[20,50]] as $k=>[$default,$max]){$v=(string)($p[$k]??$default);if(!preg_match('/^[1-9][0-9]*$/D',$v)||(int)$v>$max)throw new Fault('INVALID_ARGUMENT','分页参数不合法');$out[$k]=(int)$v;}return $out;
    }
    private function summary(array $r): array { return array_intersect_key($r,array_flip(['key','kind','id','name','iconUrl','summary','badges','websiteUrl'])); }
    public function execute(string $action,array $p=[],string $kind='',string $id=''): array
    {
        return $this->store->readSnapshot(fn()=>$this->query($action,$p,$kind,$id));
    }
    private function query(string $action,array $p,string $kind,string $id): array
    {
        $allowed=match($action){'home'=>[], 'categories'=>['dataVersion'],'records'=>['kind','q','page','pageSize','dataVersion'],'detail'=>['dataVersion'],'relations'=>['relation','page','pageSize','dataVersion'],default=>throw new Fault('NOT_FOUND','接口不存在',404)};
        foreach($p as $key=>$value)if(!in_array($key,$allowed,true)||!is_scalar($value))throw new Fault('INVALID_ARGUMENT','查询参数不合法');
        $state=$this->store->state();if(!(int)$state['enabled']||$state['publication']==='')throw new Fault('SERVICE_UNAVAILABLE','魔兽资料尚未开放',503);
        $version=$p['dataVersion']??$state['publication'];if(!preg_match('/^[a-f0-9]{32}$/D',$version))throw new Fault('DATA_VERSION_EXPIRED','资料版本不可用',409);
        $release=$this->store->release($version);if($release['status']!=='published')throw new Fault('DATA_VERSION_EXPIRED','资料版本不可用',409);
        $manifest=Store::decode($release['manifest']);
        $meta=['contractVersion'=>'WOW-MINI-V1-DRAFT-1','dataVersion'=>$version,'gameBuild'=>$manifest['gameBuild']??null,'publishedAt'=>$release['created_at']];
        if(in_array($action,['home','categories'],true)){
            $categories=[];foreach(Store::KINDS as $k)$categories[]=['kind'=>$k,'name'=>Store::NAMES[$k],'count'=>(int)$this->store->sql('SELECT COUNT(*) FROM {snapshot} WHERE publication=? AND kind=?',[$version,$k])->fetchColumn(),'iconUrl'=>null];
            $data=['categories'=>$categories];if($action==='home')$data+=['title'=>'魔兽世界无限资料站','description'=>'查询物品、法术、NPC、任务与副本资料','featured'=>[]];
        }elseif($action==='records'){
            $k=$p['kind']??'';$q=Store::normalize((string)($p['q']??''));if(!in_array($k,[...Store::KINDS,'all'],true)||mb_strlen($q)>100||($k==='all'&&$q===''))throw new Fault('INVALID_ARGUMENT','类型或关键词不合法');
            $paging=$this->page($p);$where='publication=?';$args=[$version];if($k!=='all'){$where.=' AND kind=?';$args[]=$k;}
            if($q!==''){if(preg_match('/^[0-9]+$/D',$q)){$where.=' AND game_id=?';$args[]=strlen($q)>15?-1:(int)$q;}else{$where.=" AND search_name LIKE ? ESCAPE '!'";$args[]='%'.strtr($q,['!'=>'!!','%'=>'!%','_'=>'!_']).'%';}}
            $total=(int)$this->store->sql('SELECT COUNT(*) FROM {snapshot} WHERE '.$where,$args)->fetchColumn();
            $order="CASE kind WHEN 'item' THEN 0 WHEN 'spell' THEN 1 WHEN 'npc' THEN 2 WHEN 'quest' THEN 3 ELSE 4 END,game_id";
            // Names are normalized in PHP for exact-priority matching, with a portable stored lookup.
            if($q!==''){$order='CASE WHEN name_key=? THEN 0 ELSE 1 END,'.$order;$args[]=$q;}
            $rows=$this->store->sql('SELECT payload FROM {snapshot} WHERE '.$where.' ORDER BY '.$order.' LIMIT '.$paging['pageSize'].' OFFSET '.(($paging['page']-1)*$paging['pageSize']),$args)->fetchAll(PDO::FETCH_COLUMN);
            $data=['list'=>array_map(fn($v)=>$this->summary(Store::decode($v)),$rows),'total'=>$total]+$paging+['hasMore'=>$paging['page']*$paging['pageSize']<$total];
        }else{
            Store::identity($kind,$id);$payload=$this->store->sql('SELECT payload FROM {snapshot} WHERE publication=? AND kind=? AND game_id=?',[$version,$kind,$id])->fetchColumn();if(!$payload)throw new Fault('NOT_FOUND','资料不存在或已移除',404);$r=Store::decode($payload);
            if($action==='detail'){
                $groups=[];foreach($r['relations'] as $rel=>$rows)if($rows)$groups[]=['relation'=>$rel,'title'=>Store::TITLES[$rel],'count'=>count($rows)];
                $data=$this->summary($r)+array_intersect_key($r,array_flip(['facts','sections','images','sources','notices']))+['relationGroups'=>$groups];
            }else{
                $rel=$p['relation']??'';if(!in_array($rel,Store::RELATIONS[$kind],true))throw new Fault('INVALID_ARGUMENT','不支持的关联类型');$paging=$this->page($p);$all=$r['relations'][$rel]??[];$total=count($all);$list=array_slice($all,($paging['page']-1)*$paging['pageSize'],$paging['pageSize']);
                foreach($list as &$row){$found=$this->store->sql('SELECT name,payload FROM {snapshot} WHERE publication=? AND kind=? AND game_id=?',[$version,$row['kind'],$row['id']])->fetch(PDO::FETCH_ASSOC);$row['available']=(bool)$found;$row['key']=$row['kind'].':'.$row['id'];$row['id']=(string)$row['id'];if($found){$row['name']=$found['name'];$row['iconUrl']=Store::decode($found['payload'])['iconUrl'];}else{$row['iconUrl']=$row['iconUrl']??null;}$row['note']=$row['note']??'';}
                unset($row);$data=['list'=>$list,'total'=>$total]+$paging+['hasMore'=>$paging['page']*$paging['pageSize']<$total];
            }
        }
        return ['code'=>1,'msg'=>'ok','data'=>$data,'meta'=>$meta];
    }
}
