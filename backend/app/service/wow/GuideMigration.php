<?php
declare(strict_types=1);
namespace app\service\wow;
use think\facade\Db;
final class GuideMigration
{
    public static function catalog(): array
    {
        $file=dirname(__DIR__,3).'/database/native-guides.json';
        if(!is_file($file))throw new Fault('NOT_FOUND','尚未安装原站说明数据包',404);
        $data=json_decode((string)file_get_contents($file),true,512,JSON_THROW_ON_ERROR);
        if(($data['format']??'')!=='wow-native-guides-v1')throw new Fault('INVALID_ARGUMENT','内置攻略数据格式无效');
        return $data['list'];
    }
    public static function import(string $actor): array
    {
        $store=Store::live();$added=0;$skipped=0;
        foreach(self::catalog() as $row){
            if($store->sql('SELECT id FROM {guide} WHERE id=?',[$row['id']])->fetchColumn()){$skipped++;continue;}
            $store->saveGuide($row+['revision'=>0,'publish'=>false],$actor);$added++;
        }
        return ['added'=>$added,'skipped'=>$skipped];
    }
    public static function bindPublished(string $id): void
    {
        // A clean installation may not include the optional legacy mapping export.
        if(!is_file(dirname(__DIR__,3).'/database/native-guides.json'))return;
        foreach(self::catalog() as $row)if($row['id']===$id){
            $q=Db::name('system_config')->where('type','wow_guide_bindings')->where('name',$id);
            $value=Store::json(['id'=>$id,'path'=>$row['path']]);
            if($q->find())$q->update(['value'=>$value]);else Db::name('system_config')->insert(['type'=>'wow_guide_bindings','name'=>$id,'value'=>$value]);
            return;
        }
    }
    public static function bindings(): array
    {
        $rows=array_map(fn($v)=>Store::decode($v),Db::name('system_config')->where('type','wow_guide_bindings')->column('value'));
        if(!$rows)return [];
        // The permanent binding survives unpublishing. Never return it for a hidden article.
        $ids=array_column($rows,'id');
        if(!$ids)return [];
        $marks=implode(',',array_fill(0,count($ids),'?'));
        $active=[];
        $query=Store::live()->sql("SELECT id,published FROM {guide} WHERE id IN ($marks) AND published<>'{}'",$ids);
        while($row=$query->fetch(\PDO::FETCH_ASSOC)){
            if(Store::decode($row['published'])['webVisible']??true)$active[$row['id']]=true;
        }
        return array_values(array_filter($rows,static fn(array $row)=>isset($active[$row['id']])));
    }
}
