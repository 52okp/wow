<?php
declare(strict_types=1);
require dirname(__DIR__).'/vendor/autoload.php';
use app\service\wow\{Fault,GuideDiscovery,GuidePublication,GuideQuery,Schema,Store};

function verifyPub(bool $value,string $message):void{
    if(!$value)throw new RuntimeException($message);
}
$pdo=new PDO('sqlite::memory:');
Schema::install($pdo);
$store=new Store($pdo);
$editor=new GuidePublication($store);
verifyPub(!$editor->listing(),'empty list');
$article=['title'=>'普通稿','category'=>'升级','summary'=>'摘要','cover'=>'','content'=>'<p>正文</p>','tags'=>['测试'],'paths'=>['/pets/']];
$id=$store->saveGuide($article,'test');
$task=array_replace($article,['title'=>'任务稿','quest'=>['slug'=>'sample-quest','steps'=>[['title'=>'测试','actions'=>['起点']]]]]);
$qid=$store->saveGuide($task,'test');
$bad=$task;
$bad['quest']=['slug'=>'incomplete','steps'=>[]];
$invalid=$store->saveGuide($bad,'test');
$list=array_column($editor->listing(),null,'id');
verifyPub($list[$id]['kind']==='article' && $list[$qid]['kind']==='quest' && !isset($list[$qid]['content']),'lightweight list');
$a=['id'=>$id,'revision'=>1]; $q=['id'=>$qid,'revision'=>1];
foreach([['delete',[$a]],['publish',[]],['publish',[$a,$a]],['publish',[$q,['id'=>$id,'revision'=>0]]]] as [$action,$items]){
    try{$editor->apply($action,$items,'test');throw new RuntimeException('invalid input accepted');}
    catch(Fault $e){verifyPub($e->key==='INVALID_ARGUMENT','invalid request');}
}
$store->saveGuide($article+$a,'editor');
$res=$editor->apply('publish',[$a,['id'=>$invalid,'revision'=>1],$q],'test');
verifyPub(array_column($res,'ok')===[false,false,true],'conflict, bad route and valid task');
$a['revision']=2;
verifyPub($editor->apply('publish',[$a],'test')[0]['ok'],'publish current');
$store->enable(true,'test');
$api=new GuideQuery($store,[]);
$pub=$api->execute('guide-detail',[],$id)['data'];
verifyPub($pub['title']==='普通稿'&&$pub['tags']===['测试']&&$pub['content']==='<p>正文</p>','publish metadata');
verifyPub($api->execute('guide-detail',[],$qid)['data']['quest']['slug']==='sample-quest','route');
$a['revision']=3;
$store->saveGuide(array_replace($article+$a,['title'=>'未审核修改']),'editor');
$a['revision']=4;
verifyPub(!$editor->apply('publish',[$a],'test')[0]['ok'],'protect live snapshot');
verifyPub($api->execute('guide-detail',[],$id)['data']['title']==='普通稿','no live overwrite');
verifyPub($editor->apply('unpublish',[$a],'test')[0]['ok'],'unpublish');
$a['revision']=5;
verifyPub(!$editor->apply('unpublish',[$a],'test')[0]['ok'],'draft remains');
$headers=array_column($editor->listing(),null,'id');
verifyPub($headers[$id]['title']==='未审核修改' && (int)$headers[$id]['revision']===5 && (int)$headers[$id]['is_published']===0,'preserved draft');
echo "PASS filtered publication headers, validation, conflicts, task, live copy protection, unpublish\n";
