<?php
declare(strict_types=1);
namespace app\service\wow;
use PDO;

/** Public article reads use published copies exclusively, independently of game snapshots. */
final class GuideQuery
{
    public function __construct(private Store $store,private array $registered=[]) {}
    private function category(string $name): array
    {
        foreach($this->registered as $r)if($r['name']===$name)return ['id'=>$r['code'],'name'=>$name,'sort'=>(int)$r['sort']];
        return ['id'=>$name===''?'uncategorized':'legacy-'.substr(hash('sha256',$name),0,24),'name'=>$name?:'未分类','sort'=>0];
    }
    public function execute(string $action,array $params=[],string $id=''): array
    {
        return $this->store->readSnapshot(function()use($action,$params,$id){
            if(!(int)$this->store->state()['enabled'])throw new Fault('SERVICE_UNAVAILABLE','公开查询尚未开启',503);
            $allowed=$action==='guide-list'?['q','category','page','pageSize','tag','relatedPath']:[];
            foreach($params as $key=>$value)if(!in_array($key,$allowed,true)||!is_string($value))throw new Fault('INVALID_ARGUMENT','查询参数无效');
            if($action==='guide-detail'){
                if(!preg_match('/^[a-f0-9]{32}$/D',$id))throw new Fault('NOT_FOUND','攻略不存在',404);
                $row=$this->store->sql("SELECT id,published,updated_at FROM {guide} WHERE id=? AND published<>'{}'",[$id])->fetch(PDO::FETCH_ASSOC);
                if(!$row)throw new Fault('NOT_FOUND','攻略未发布或已下架',404);
                $p=Store::decode($row['published']);
                if(!($p['webVisible']??true))throw new Fault('NOT_FOUND','攻略未发布或已下架',404);
                $data=['id'=>$row['id'],'title'=>$p['title'],'summary'=>$p['summary'],'cover'=>$p['cover'],'tags'=>$p['tags']??[],'category'=>$this->category($p['category']),'content'=>RichText::clean($p['content']),'publishedAt'=>$p['publishedAt']??$row['updated_at']];
                if(isset($p['quest'])){
                    $data['quest']=$p['quest'];
                    // Keep the original website V1 payload shape unchanged.
                    foreach($p['quest']['steps'] as $i=>$step)unset($data['quest']['steps'][$i]['id']);
                }
            }else{
                $page=$params['page']??'1';$size=$params['pageSize']??'12';
                if(!preg_match('/^[1-9][0-9]{0,5}$/D',$page)||!preg_match('/^[1-9][0-9]{0,2}$/D',$size)||(int)$size>100)throw new Fault('INVALID_ARGUMENT','分页参数无效');
                $q=Store::normalize($params['q']??'');$filter=$params['category']??'';
                if(mb_strlen($q)>100||($filter!==''&&!preg_match('/^[a-z0-9-]{1,64}$/D',$filter)))throw new Fault('INVALID_ARGUMENT','搜索或分类无效');
                $tag=Store::normalize($params['tag']??'');
                $relatedPath=$params['relatedPath']??'';
                if(mb_strlen($tag)>20 || ($relatedPath!==''&&!GuideDiscovery::validPath($relatedPath)))throw new Fault('INVALID_ARGUMENT','标签或关联路径无效');
                $cats=[];foreach($this->registered as $r){$c=$this->category($r['name']);$cats[$c['id']]=$c+['count'=>0];}
                $list=[];$cursor=$this->store->sql("SELECT id,published,updated_at FROM {guide} WHERE published<>'{}' ORDER BY id");
                while($row=$cursor->fetch(PDO::FETCH_ASSOC)){
                    $p=Store::decode($row['published']);
                    if(!($p['webVisible']??true))continue;
                    $c=$this->category($p['category']);
                    $cats[$c['id']]??=$c+['count'=>0];$cats[$c['id']]['count']++;
                    if($filter!==''&&$c['id']!==$filter)continue;
                    if($tag!==''&&!in_array($tag,array_map([Store::class,'normalize'],$p['tags']??[]),true))continue;
                    if($relatedPath!==''&&!in_array($relatedPath,GuideDiscovery::paths($p),true))continue;
                    if($q!==''&&!str_contains(Store::normalize($p['title'].' '.$p['summary'].' '.implode(' ',$p['tags']??[]).' '.html_entity_decode(strip_tags($p['content']),ENT_QUOTES|ENT_HTML5,'UTF-8')),$q))continue;
                    $list[]=['id'=>$row['id'],'slug'=>$p['quest']['slug']??'','title'=>$p['title'],'summary'=>$p['summary'],'cover'=>$p['cover'],'tags'=>$p['tags']??[],'category'=>$c,'publishedAt'=>$p['publishedAt']??$row['updated_at']];
                }
                if($filter!==''&&!isset($cats[$filter]))throw new Fault('NOT_FOUND','分类不存在',404);
                usort($list,fn($a,$b)=>strcmp($b['publishedAt'],$a['publishedAt'])?:strcmp($b['id'],$a['id']));
                $categories=array_values($cats);usort($categories,fn($a,$b)=>($b['sort']<=>$a['sort'])?:strcmp($a['id'],$b['id']));
                $total=count($list);
                if($action==='guide-categories')$data=['list'=>$categories];
                elseif($action==='guide-sitemap')$data=['list'=>array_map(fn($r)=>['id'=>$r['id'],'slug'=>$r['slug'],'publishedAt'=>$r['publishedAt']],$list)];
                else $data=['list'=>array_slice($list,((int)$page-1)*(int)$size,(int)$size),'categories'=>$categories,'total'=>$total,'page'=>(int)$page,'pageSize'=>(int)$size,'hasMore'=>(int)$page*(int)$size<$total];
            }
            return ['code'=>1,'msg'=>'ok','data'=>$data,'meta'=>['contractVersion'=>'WOW-GUIDES-V1','dataVersion'=>hash('sha256',Store::json($data))]];
        });
    }
}
