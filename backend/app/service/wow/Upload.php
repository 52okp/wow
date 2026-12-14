<?php
declare(strict_types=1);
namespace app\service\wow;

/** Sequential small HTTP uploads; never accepts a client filesystem path. */
final class Upload
{
    public function __construct(private string $directory, private string $actor) {}
    private function path(string $id): string
    {
        if (!preg_match('/^[a-f0-9]{32}$/D', $id)) throw new Fault('INVALID_ARGUMENT', '上传编号无效');
        if (!is_dir($this->directory) && !mkdir($this->directory,0700,true) && !is_dir($this->directory)) throw new Fault('SERVICE_UNAVAILABLE','无法建立上传目录',503);
        return $this->directory.'/'.hash('sha256',$this->actor).'-'.$id.'.part';
    }
    public function append(string $id, int $offset, string $content): int
    {
        if ($offset<0 || strlen($content)>524288 || strlen($content)===0 || $offset+strlen($content)>150*1024*1024) throw new Fault('INVALID_ARGUMENT','上传分片大小无效');
        $file=$this->path($id);$fp=fopen($file,'c+b');if(!$fp)throw new Fault('SERVICE_UNAVAILABLE','无法写入上传文件',503);
        try {
            flock($fp,LOCK_EX);$size=fstat($fp)['size'];
            if ($size===$offset+strlen($content)) { fseek($fp,$offset);if(fread($fp,strlen($content))===$content)return $size; }
            if ($size!==$offset) throw new Fault('CONFLICT','上传进度不一致，请重新上传',409);
            fseek($fp,$offset);if(fwrite($fp,$content)!==strlen($content))throw new Fault('SERVICE_UNAVAILABLE','上传文件写入失败',503);
            fflush($fp);chmod($file,0600);return $offset+strlen($content);
        } finally {flock($fp,LOCK_UN);fclose($fp);}
    }
    public function finish(string $id, int $size, Store $store): array
    {
        $file=$this->path($id);if(!is_file($file)||filesize($file)!==$size)throw new Fault('INVALID_ARGUMENT','上传不完整');
        $target=substr($file,0,-5).'.ndjson';
        if(!rename($file,$target))throw new Fault('SERVICE_UNAVAILABLE','无法保存上传资料',503);
        try{$batch=$store->stage($target,$this->actor);if($batch['path']!==$target)unlink($target);unset($batch['path']);return $batch;}
        catch(\Throwable $e){unlink($target);throw $e;}
    }
    public function finishNative(string $id,int $size,NativeImport $import): array
    {
        $path=$this->path($id);if(!is_file($path)||filesize($path)!==$size)throw new Fault('INVALID_ARGUMENT','上传尚未完成');
        $result=$import->stage($path);unlink($path);return $result;
    }
}
