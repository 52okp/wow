<?php
declare(strict_types=1);
namespace app\service\wow;

/** Independently gated HTTP boundary. It is not a proxy to the website API. */
final class MiniRequest
{
    private const ROUTES = [
        'home'=>'home','guides'=>'guides','guide-detail'=>'guides/detail',
        'records'=>'records','record-detail'=>'records/detail','version'=>'version','talents'=>'talents',
    ];
    private const KEYS = [
        'home'=>[], 'guides'=>['kind','keyword','page','pageSize'], 'guide-detail'=>['id'],
        'records'=>['type','keyword','page','pageSize','dataVersion'], 'record-detail'=>['type','id'],
        'version'=>[], 'talents'=>['classId','build','revision'],
    ];

    public static function action(string $path): string
    {
        $path=trim($path,'/');
        foreach (self::ROUTES as $action=>$suffix) {
            if ($path==='v1/'.$suffix || $path==='api/v1/'.$suffix) return $action;
        }
        throw new Fault('NOT_FOUND','接口不存在',404);
    }

    public static function params(string $action, array $query): array
    {
        $invalid=static function():void { throw new Fault('INVALID_ARGUMENT','查询参数无效',400); };
        if (!isset(self::KEYS[$action])) $invalid();
        foreach ($query as $key=>$value) {
            if (!in_array($key,self::KEYS[$action],true) || !is_string($value) || strlen($value)>320 ||
                preg_match('/[\x00-\x1f\x7f]/',$value) || !preg_match('//u',$value)) $invalid();
            if ($key==='keyword' && mb_strlen($value,'UTF-8')>80) $invalid();
        }
        foreach (['page'=>10000,'pageSize'=>50] as $key=>$limit) {
            if (isset($query[$key]) && (!preg_match('/^[1-9][0-9]{0,4}$/D',$query[$key]) || (int)$query[$key]>$limit)) $invalid();
        }
        if ($action==='guide-detail' && !preg_match('/^[A-Za-z0-9_-]{1,64}$/D',$query['id']??'')) $invalid();
        if ($action==='guides' && isset($query['kind']) && !in_array($query['kind'],['article','quest','all'],true)) $invalid();
        if ($action==='records' || $action==='record-detail') {
            $types=['item','quest','npc','spell'];
            if ($action==='records') $types[]='all';
            if (!in_array($query['type']??($action==='records'?'all':''),$types,true)) $invalid();
            if ($action==='record-detail' && !preg_match('/^[1-9][0-9]{0,11}$/D',$query['id']??'')) $invalid();
            if (isset($query['dataVersion']) && !preg_match('/^[A-Za-z0-9_.-]{1,64}$/D',$query['dataVersion'])) $invalid();
        }
        if ($action==='talents') {
            if (!in_array($query['classId']??'',['warrior','paladin','hunter','rogue','priest','shaman','mage','warlock','druid'],true)) $invalid();
            if (!preg_match('/^[0-9]{1,4}(\.[0-9]{1,9}){1,5}$/D',$query['build']??'') ||
                !preg_match('/^[A-Za-z0-9_.-]{1,64}$/D',$query['revision']??'')) $invalid();
        }
        return $query;
    }

    /** Use a bounded number of files; do not persist IPs, search terms or headers. */
    public static function limit(string $directory,string $peer,int $quota,?int $now=null):void
    {
        $now=$now??time();
        $minute=intdiv($now,60);
        if (!is_dir($directory) && !@mkdir($directory,0700,true) && !is_dir($directory)) throw new Fault('SERVICE_UNAVAILABLE','接口暂不可用',503);
        $ip=@inet_pton($peer);
        $bucket=substr(hash('sha256',(string)$minute.':'.($ip===false?'unknown':$ip)),0,3);
        $fp=@fopen(rtrim($directory,'/').'/'.$bucket,'c+');
        if (!$fp) throw new Fault('SERVICE_UNAVAILABLE','接口暂不可用',503);
        try {
            if (!flock($fp,LOCK_EX)) throw new Fault('SERVICE_UNAVAILABLE','接口暂不可用',503);
            $raw=stream_get_contents($fp,120);
            $previous=explode(':',is_string($raw)?$raw:'',2);
            $count=($previous[0]??'')===(string)$minute?(int)($previous[1]??0):0;
            if ($count>=$quota) throw new Fault('RATE_LIMITED','请求过于频繁，请稍后重试',429);
            $value=$minute.':'.($count+1);
            if (!rewind($fp) || !ftruncate($fp,0) || fwrite($fp,$value)!==strlen($value) || !fflush($fp)) {
                throw new Fault('SERVICE_UNAVAILABLE','接口暂不可用',503);
            }
        } finally {
            flock($fp,LOCK_UN);
            fclose($fp);
        }
    }
}
