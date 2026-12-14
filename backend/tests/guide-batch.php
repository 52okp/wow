<?php
declare(strict_types=1);
require dirname(__DIR__).'/vendor/autoload.php';
use app\service\wow\{Fault,GuideBatch,GuideDiscovery,Schema,Store};

function expectBatch(bool $ok, string $reason): void {
    if(!$ok) throw new RuntimeException($reason);
}
function rejectedBatch(callable $fn,string $key):void {
    try{$fn();}catch(Fault $e){expectBatch($e->key===$key,$e->getMessage());return;}
    throw new RuntimeException('Unexpected success: '.$key);
}
$pdo=new PDO('sqlite::memory:');
Schema::install($pdo);
$store=new Store($pdo);
$profile=new GuideDiscovery($store);
$raw='<title>测试标题 A</title><article><p>正文</p><script>danger</script></article>';
$fields=Store::json(['paths'=>['/pets/'],'tags'=>['猎人'],'publish'=>true,'id'=>str_repeat('a',32)]);
$draft=GuideBatch::parse('html',$raw,$fields)+['cover'=>'','publish'=>false];
expectBatch(!isset($draft['id'])&&!$draft['publish']&&!str_contains($draft['content'],'danger'),'untrusted metadata or markup');
$id=$store->saveGuide($draft,'test',true);
expectBatch($profile->draft($id)['tags']===['猎人'] && $profile->draft($id)['paths']===['/pets/'],'profile');
expectBatch($store->sql('SELECT published FROM {guide} WHERE id=?',[$id])->fetchColumn()==='{}','draft exposed');
$other=array_replace($draft,['title'=>'测试标题 Ａ','publish'=>true]);
rejectedBatch(fn()=>$store->saveGuide($other,'test',true),'DUPLICATE_GUIDE');
$edit=$draft+['id'=>$id,'revision'=>1];
$edit['publish']=true;
$store->saveGuide($edit,'test');
$edit['revision']=2;$edit['publish']=false;$edit['title']='重命名的草稿';
$store->saveGuide($edit,'test');
rejectedBatch(fn()=>$store->saveGuide($draft,'test',true),'DUPLICATE_GUIDE');
rejectedBatch(fn()=>$store->saveGuide($edit,'test',true),'DUPLICATE_GUIDE');
$task=['version'=>1,'title'=>'任务 A','quest'=>['slug'=>'sample-task-a','steps'=>[['title'=>'先出发','actions'=>['抵达营地']]]]];
$route=GuideBatch::parse('json',Store::json($task),'{}')+['cover'=>'','publish'=>true];
$key=$store->saveGuide($route,'test',true);
$route['title']='任务 B';
rejectedBatch(fn()=>$store->saveGuide($route,'test',true),'DUPLICATE_GUIDE');
expectBatch($store->sql('SELECT revision FROM {guide} WHERE id=?',[$key])->fetchColumn()==1,'overwrote route');
rejectedBatch(fn()=>GuideBatch::parse('json','{}','{}'),'INVALID_ARGUMENT');
rejectedBatch(fn()=>GuideBatch::parse('html',$raw,'bad'),'INVALID_ARGUMENT');
rejectedBatch(fn()=>GuideBatch::parse('htm','<article>无标题</article>','{}'),'INVALID_ARGUMENT');
$invalid=array_replace($draft,['title'=>'无效关联','paths'=>['/cn/']]);
rejectedBatch(fn()=>$store->saveGuide($invalid,'test',true),'INVALID_ARGUMENT');
expectBatch((int)$store->sql('SELECT count(*) FROM {guide}')->fetchColumn()===2,'failed row was not rolled back');
echo "PASS guide batch: metadata, HTML, drafts, published title, duplicates, rollback, single edit\n";
