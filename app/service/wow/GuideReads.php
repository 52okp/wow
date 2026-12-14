<?php
declare(strict_types=1);
namespace app\service\wow;

/** Per-site reader counts in runtime. Only short-lived opaque fingerprints, never client addresses. */
final class GuideReads
{
    private string $file;
    public function __construct(string $dir,string $site)
    {
        $this->file=rtrim($dir,'/\\').'/guide-reads-'.hash('sha256',$site).'.json';
    }
    public function totals(string $id='',string $visitor='',?int $now=null): array
    {
        $now??=time();
        $today=intdiv($now+28800,86400);
        $write=preg_match('/^[a-f0-9]{32}$/D',$id)&&preg_match('/^[a-f0-9]{64}$/D',$visitor);
        if(!$write&&!is_file($this->file))return [];
        $fp=@fopen($this->file,'c+');
        if(!$fp)return [];
        try{
            if(!flock($fp,$write?LOCK_EX:LOCK_SH))return [];
            $data=json_decode(stream_get_contents($fp),true)?:[];
            $days=array_filter($data['days']??[],fn($k)=>$k>$today-7&&$k<=$today,ARRAY_FILTER_USE_KEY);
            if($write){
                $key=substr(hash('sha256',$id.$visitor),0,24);
                $seen=$data['seen']??[];
                if(!isset($seen[$key])||$seen[$key]<=$now-1800){
                    $days[$today][$id]=($days[$today][$id]??0)+1;
                    $seen[$key]=$now;
                    $seen=array_slice(array_filter($seen,fn($at)=>$at>$now-1800),-8192,null,true);
                    $json=Store::json(['days'=>$days,'seen'=>$seen]);
                    rewind($fp);ftruncate($fp,0);fwrite($fp,$json);fflush($fp);
                }
            }
            $totals=[];
            foreach($days as $counts)foreach($counts as $key=>$count)$totals[$key]=($totals[$key]??0)+$count;
            return $totals;
        }finally{fclose($fp);}
    }
}
