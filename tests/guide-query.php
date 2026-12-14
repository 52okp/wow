<?php
declare(strict_types=1);
require dirname(__DIR__).'/vendor/autoload.php';
use app\service\wow\{Schema,Store,GuideQuery,Fault};
function check(bool $v,string $m):void{if(!$v)throw new RuntimeException($m);}
$db=new PDO('sqlite::memory:');Schema::install($db);$s=new Store($db);$q=new GuideQuery($s,[['code'=>'tasks','name'=>'任务攻略','sort'=>10],['code'=>'new','name'=>'新手','sort'=>20]]);
$g=['title'=>'公开标题','category'=>'任务攻略','cover'=>'','summary'=>'摘要','content'=>'<p>奖励说明</p><script>alert(1)</script>','revision'=>0,'publish'=>false];$id=$s->saveGuide($g,'test');
try{$q->execute('guide-list');throw new RuntimeException('closed accepted');}catch(Fault $e){check($e->status===503,'closed');}
try{$s->enable(true,'test');throw new RuntimeException('draft enabled');}catch(Fault $e){}
$g+=['id'=>$id];$g['revision']=1;$g['publish']=true;$s->saveGuide($g,'test');$s->enable(true,'test');
$r=$q->execute('guide-detail',[],$id)['data'];check($r['title']==='公开标题'&&!str_contains($r['content'],'script'),'published sanitized');$publishedAt=$r['publishedAt'];
$g['revision']=2;$g['publish']=false;$g['title']='未公开的新标题';$g['category']='新手';$s->saveGuide($g,'test');
$list=$q->execute('guide-list',['category'=>'tasks','q'=>'奖励','pageSize'=>'1'])['data'];check($list['total']===1&&$list['list'][0]['title']==='公开标题','published search');check($list['categories'][0]['id']==='new','category sorting');
check($q->execute('guide-list',['q'=>'未公开'])['data']['total']===0,'draft excluded');check($q->execute('guide-detail',[],$id)['data']['publishedAt']===$publishedAt,'published timestamp isolated');check(count($q->execute('guide-sitemap')['data']['list'])===1,'sitemap');
try{$s->guideAction($id,2,'unpublish','test');throw new RuntimeException('stale accepted');}catch(Fault $e){check($e->status===409,'revision');}
$s->guideAction($id,3,'unpublish','test');check($q->execute('guide-list')['data']['total']===0,'unpublished excluded');check($q->execute('guide-sitemap')['data']['list']===[],'sitemap removal');
try{$q->execute('guide-detail',[],$id);throw new RuntimeException('unpublished exposed');}catch(Fault $e){check($e->status===404,'not found');}
$s->guideAction($id,4,'delete','test');check((int)$s->sql('SELECT COUNT(*) FROM {guide}')->fetchColumn()===0,'draft deletion');
foreach([['page'=>'0'],['pageSize'=>'101'],['q'=>['bad']],['unexpected'=>'x']] as $p){try{$q->execute('guide-list',$p);throw new RuntimeException('invalid accepted');}catch(Fault $e){check($e->status===400,'invalid');}}
echo "PASS: guides independent of snapshots, publish/draft isolation, search/categories/paging, sitemap, revision, unpublish/delete, validation\n";
