<?php
declare(strict_types=1);
namespace app\service\wow;

use PDO;

/** Public mini-program projections. Never read the editorial fields, draft or audit log. */
final class MiniGuides
{
    private static function read(Store $store,callable $callback):array|null
    {
        return $store->readSnapshot(static function()use($store,$callback){
            if(!(int)$store->state()['enabled'])throw new Fault('SERVICE_UNAVAILABLE','公开查询尚未开启',503);
            return $callback();
        });
    }

    private static function card(array $row,array $published):?array
    {
        if(!preg_match('/^[a-f0-9]{32}$/D',$row['id']) ||
            (array_key_exists('miniVisible',$published) && $published['miniVisible']!==true) ||
            !is_string($published['title']??null) || trim($published['title'])==='')return null;
        $date=$published['publishedAt']??$row['updated_at'];
        if(!is_string($date) || !preg_match('/^\d{4}-\d\d-\d\d(?:[T ]\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)?)?$/D',$date))
            return null;
        try{$stamp=new \DateTimeImmutable($date,new \DateTimeZone('UTC'));}
        catch(\Exception $e){return null;}
        return [
            'id'=>$row['id'],'kind'=>isset($published['quest'])?'quest':'article',
            'title'=>$published['title'],'summary'=>$published['summary']??'',
            'updatedAt'=>gmdate('c',$stamp->getTimestamp()),'published'=>true,
        ];
    }

    /** Scan only published copies. Bound buffered PDO batches even when old rows contain large
     * bodies and have no profile. Keep cards only; no cross-request cache to serve stale drafts.
     * The ordering key is the PUBLIC timestamp, never the mutable editor's modification time.
     */
    private static function index(Store $store,string $kind='all',string $keyword=''):array
    {
        $latest=$pins=[];
        $last='';
        do{
            $cursor=$store->sql("SELECT id,published,updated_at FROM {guide}
                WHERE published<>'{}' AND id>? ORDER BY id ASC LIMIT 16",[$last]);
            $count=0;
            while($row=$cursor->fetch(PDO::FETCH_ASSOC)){
                $last=$row['id'];
                ++$count;
                $published=Store::decode($row['published']);
                $card=self::card($row,$published);
                if(!$card || ($kind!=='all' && $kind!==$card['kind']))continue;
                if($keyword!=='' && !str_contains(Store::normalize($card['title'].' '.$card['summary'].' '.
                    implode(' ',$published['tags']??[])),$keyword))continue;
                $latest[$last]=$card;
                if(($published['miniPin']??0)>0)$pins[$last]=(int)$published['miniPin'];
            }
            $cursor->closeCursor();
        }while($count===16);
        uasort($latest,static fn($a,$b)=>strcmp($b['updatedAt'],$a['updatedAt'])?:strcmp($b['id'],$a['id']));
        return [$latest,$pins];
    }

    public static function listing(array $input,?Store $store=null):array
    {
        foreach(['page','pageSize'] as $key)if(is_int($input[$key]??null))$input[$key]=(string)$input[$key];
        $params=MiniRequest::params('guides',$input);
        $store??=Store::live();
        return self::read($store,static function()use($store,$params){
            [$cards]=self::index($store,$params['kind']??'all',Store::normalize($params['keyword']??''));
            $size=(int)($params['pageSize']??10);
            $start=((int)($params['page']??1)-1)*$size;
            return ['rows'=>array_values(array_slice($cards,$start,$size)),'hasMore'=>$start+$size<count($cards)];
        });
    }

    /** Both lists refer to one read snapshot. Manual selections precede independent mini pins. */
    public static function home(array $selectedIds,int $limit=8,?Store $store=null):array
    {
        $store??=Store::live();
        return self::read($store,static function()use($store,$selectedIds,$limit){
            [$latest,$pins]=self::index($store);
            $chosen=[];
            foreach($selectedIds as $id)if(is_string($id) && isset($latest[$id]))$chosen[$id]=$latest[$id];
            $pinned=array_intersect_key($latest,$pins);
            // Equal weights retain the same publishedAt/id ordering as latest (stable in PHP 8).
            uasort($pinned,static fn($a,$b)=>$pins[$b['id']]<=>$pins[$a['id']]);
            return [
                'recommendations'=>array_values(array_slice($chosen+$pinned,0,max(0,min(8,$limit)))),
                'latest'=>array_values(array_slice($latest,0,5)),
            ];
        });
    }

    public static function detail(string $id,?Store $store=null):?array
    {
        if(!preg_match('/^[a-f0-9]{32}$/D',$id))return null;
        $origin=$store===null ? (string)config('mini.asset_origin','') : '';
        $store??=Store::live();
        return self::read($store,static function()use($id,$store,$origin){
            $row=$store->sql("SELECT id,published,updated_at FROM {guide} WHERE id=? AND published<>'{}'",[$id])->fetch(PDO::FETCH_ASSOC);
            if(!$row)return null;
            $published=Store::decode($row['published']);
            $card=self::card($row,$published);
            if(!$card)return null;
            if($card['kind']==='quest')return $card+['quest'=>MiniGuideContent::quest($published['quest'],$origin)];
            return $card+['content'=>MiniGuideContent::article($published['content'],$origin)];
        });
    }
}
