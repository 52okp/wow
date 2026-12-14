<?php
declare(strict_types=1);
require dirname(__DIR__).'/vendor/autoload.php';
use app\service\wow\{Store,Schema,GuideDiscovery,GuideQuery,QuestRoute,Fault};
function expectRoute(bool $ok,string $reason): void {if(!$ok)throw new RuntimeException($reason);}
function invalidRoute(callable $fn):void{try{$fn();}catch(Fault $e){return;}throw new RuntimeException('expected invalid input');}
$example=glob(dirname(__DIR__,2).'/任务攻略发布系统/wow-quest-guide/assets/*.json')[0];
$g=QuestRoute::import(file_get_contents($example))+['cover'=>'','publish'=>false];
$db=new PDO('sqlite::memory:');Schema::install($db);
$s=new Store($db);
require dirname(__DIR__,2).'/wow.52okp.com/public/_wow/QuestView.php';
$groups=new ReflectionMethod(QuestView::class,'groups');
$cases=[
    ['both both',[['both'],['both']]],
    ['alliance alliance',[['alliance'],['alliance']]],
    ['horde horde',[['horde'],['horde']]],
    ['alliance horde both alliance horde',[['alliance','horde'],['both'],['alliance','horde']]],
    ['alliance alliance horde',[['alliance','horde']]],
];
foreach($cases as [$sides,$expected]){
    $steps=array_map(fn($side)=>['side'=>$side],explode(' ',$sides));
    $sections=$groups->invoke(null,$steps);
    expectRoute(array_map('array_keys',$sections)===$expected,'wrong route grouping');
    expectRoute(array_sum(array_map(fn($group)=>array_sum(array_map('count',$group)),$sections))===count($steps),'lost step');
}
$hub=new GuideDiscovery($s);$query=new GuideQuery($s);
$g['quest']['featured']=true;
foreach(['sleeping-bag','first-mount','paladin-warhorse','page','../example','hi?abc','Foo'] as $bad)
    invalidRoute(fn()=>QuestRoute::id($bad));
foreach([['x'=>101],['map'=>1],['y'=>null]] as $point){
    $copy=$g;$copy['quest']['steps'][0]['points'][0]=$point+$copy['quest']['steps'][0]['points'][0];
    invalidRoute(fn()=>$s->saveGuide($copy,'test'));
}
$copy=$g;$copy['quest']['steps'][0]['image']='data:test';invalidRoute(fn()=>$s->saveGuide($copy,'test'));
$id=$s->saveGuide($g,'test');
expectRoute(!$hub->sections('/')['routes'],'draft exposed');
invalidRoute(fn()=>$query->execute('guide-detail',[],$id));
invalidRoute(fn()=>$s->saveGuide($g,'test'));
$g['id']=$id;$g['publish']=true;$g['revision']=1;
$s->saveGuide($g,'test');
$s->enable(true,'test');
expectRoute(count($hub->sections('/quest/79008/')['related'])===1,'linked task');
expectRoute(count($hub->sections('/item/211527/')['related'])===1,'linked item');
expectRoute(count($hub->sections('/')['routes'])===1,'missing card');
expectRoute(count($query->execute('guide-list',['q'=>'阿历克斯顿'])['data']['list'])===1,'search');
$g['revision']=2;
$copy=$g;$copy['quest']['slug']='wrong-slug';invalidRoute(fn()=>$s->saveGuide($copy,'test'));
$copy=$g;unset($copy['quest']);$copy['content']='plain';invalidRoute(fn()=>$s->saveGuide($copy,'test'));
$g['quest']['featured']=false;
$g['quest']['steps'][0]['title']='草稿标题';$g['publish']=false;
$s->saveGuide($g,'test');
expectRoute($hub->draft($id)['quest']['steps'][0]['title']==='草稿标题','lost draft');
expectRoute($query->execute('guide-detail',[],$id)['data']['quest']['steps'][0]['title']!=='草稿标题','draft leaked');
expectRoute(count($hub->sections('/')['routes'])===1,'lost live card');
$g['revision']=3;$g['publish']=true;$s->saveGuide($g,'test');
expectRoute(!$hub->sections('/')['routes'] && count($hub->sections('/quests/')['routes'])===1,'toggle');
$s->guideAction($id,4,'unpublish','test');
expectRoute(!$hub->sections('/quests/')['routes'] && !$query->execute('guide-sitemap',[])['data']['list'],'still published');
$s->guideAction($id,5,'delete','test');
expectRoute(!isset($hub->draft($id)['quest']),'delete');
echo "PASS quest validation, routes, publication, search, draft isolation, card toggle, sitemap, deletion\n";
