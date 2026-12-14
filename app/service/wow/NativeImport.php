<?php
declare(strict_types=1);
namespace app\service\wow;

final class NativeImport
{
    public function __construct(private string $directory,private NativeContent $content) {}
    private function file(string $id): string
    {
        if(!preg_match('/^[a-f0-9]{64}$/D',$id))throw new Fault('INVALID_ARGUMENT','导入编号无效');
        return $this->directory.'/'.$id;
    }
    public function jobs(): array
    {
        $files=glob($this->directory.'/*.json')?:[];usort($files,fn($a,$b)=>filemtime($b)<=>filemtime($a));$out=[];foreach(array_slice($files,0,10) as $file){$value=json_decode((string)file_get_contents($file),true);if(is_array($value))$out[]=$value;}return $out;
    }
    public function stage(string $path): array
    {
        $manifest=Store::decode((string)file_get_contents(dirname(__DIR__,3).'/database/native-manifest.json'));
        $id=hash_file('sha256',$path);if(!hash_equals($manifest['sha256'],$id))throw new Fault('INVALID_ARGUMENT','资料包校验失败，请选择与此后台配套的完整 .wowpack 文件');
        if(!is_dir($this->directory))mkdir($this->directory,0700,true);
        $base=$this->file($id);if(is_file($base.'.json'))return Store::decode(file_get_contents($base.'.json'));
        if(!copy($path,$base.'.wowpack'))throw new Fault('SERVICE_UNAVAILABLE','无法保存资料包',503);
        $state=['id'=>$id,'cursor'=>0,'processed'=>0,'added'=>0,'skipped'=>0,'total'=>$manifest['count'],'shards'=>$manifest['shards'],'done'=>false];
        file_put_contents($base.'.json',Store::json($state),LOCK_EX);return $state;
    }
    public function step(string $id): array
    {
        $base=$this->file($id);$fp=@fopen($base.'.json','r+');if(!$fp)throw new Fault('NOT_FOUND','导入任务不存在',404);
        try{
            flock($fp,LOCK_EX);$state=Store::decode(stream_get_contents($fp));if($state['done'])return $state;
            $zip=new \ZipArchive();if($zip->open($base.'.wowpack')!==true)throw new Fault('INVALID_ARGUMENT','资料包损坏');
            try{$raw=$zip->getFromName(sprintf('chunks/%05d.json',$state['cursor']));if($raw===false||strlen($raw)>32000000)throw new Fault('INVALID_ARGUMENT','资料分片损坏');$docs=Store::decode($raw);}finally{$zip->close();}
            $result=$this->content->importDocs($docs);$state['added']+=$result['added'];$state['skipped']+=$result['skipped'];$state['processed']+=count($docs);
            $state['cursor']++;$state['done']=$state['cursor']===$state['shards'];
            if($state['done']&&$state['processed']!==$state['total'])throw new Fault('INVALID_ARGUMENT','资料数量核对失败');
            rewind($fp);ftruncate($fp,0);fwrite($fp,Store::json($state));fflush($fp);return $state;
        }finally{flock($fp,LOCK_UN);fclose($fp);}
    }
}
