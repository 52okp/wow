<?php
declare(strict_types=1);
require dirname(__DIR__).'/vendor/autoload.php';
use app\service\wow\{Store,GuideQuery,GuideDiscovery,Schema,GuideReads,Fault};
function ok(bool $condition,string $msg):void {if(!$condition)throw new RuntimeException($msg);}
$db=new PDO('sqlite::memory:'); Schema::install($db,'hub_');
$s=new Store($db,'hub_');$hub=new GuideDiscovery($s);$q=new GuideQuery($s);
$sample=['title'=>'商人青睐怎么交','category'=>'','content'=>'<p>步骤</p>','cover'=>'','summary'=>'交箱','publish'=>true];
$id=str_repeat('a',32);$live=Store::json($sample+['publishedAt'=>'2026-01-01T01:00:00+00:00']);
$s->sql('INSERT INTO {guide} VALUES (?,?,?,?,?,?,?,?,?,?)',[$id,'不可公开的草稿','','','','',$live,1,'test',gmdate('c')]);
ok(!$hub->sections('/')['latest'],'public switch');
$s->enable(true,'test');
ok($hub->sections('/commerce/')['related'][0]['title']===$sample['title'],'legacy automatic path before upgrade');
$a=$s->saveGuide(['title'=>'示例 1','paths'=>['/commerce','/item/25/'],'tags'=>['采集','采集'],'pin'=>20]+$sample,'test');
$b=$s->saveGuide(['title'=>'示例 2','tags'=>['采集'],'pin'=>80]+$sample,'test');
$c=$s->saveGuide(['title'=>'商人青睐的例外','autoLinks'=>false]+$sample,'test');
$s->saveGuide(['id'=>$a,'revision'=>1,'title'=>'未发布','paths'=>['/pets/'],'tags'=>['未发布'],'pin'=>0,'publish'=>false]+$sample,'test');
ok($hub->draft($a)['paths']===['/pets/'],'draft settings');
ok(!$hub->sections('/pets/')['related'],'private draft');
ok($hub->sections('/item/25/')['related'][0]['title']==='示例 1','manual published path');
ok(count($hub->sections('/commerce/')['related'])===2,'automatic association disabled');
ok($q->execute('guide-list',['relatedPath'=>'/commerce/'])['data']['total']===2,'tool association');
ok($q->execute('guide-list',['tag'=>'采集'])['data']['total']===2,'tag');
ok($q->execute('guide-list',['q'=>'采集'])['data']['total']===2,'tag keyword');
ok($q->execute('guide-list',['q'=>'未发布'])['data']['total']===0,'no private tag');
$home=$hub->sections('/','',[$id,$b,'missing'],[$a=>4,$c=>21,'missing'=>55]);
ok(array_column($home['featured'],'id')===[$b,$a,$id],'pin order, legacy picks and dedup');
ok(array_column($home['hot'],'id')===[$c,$a],'ranking');
$article=$hub->sections('/guides/',$a);
ok(array_column($article['related'],'id')===[$id,$b],'weighted related');
ok(array_column($article['latest'],'id')===[$c],'no duplicates');
foreach([['tags'=>['<tag>']],['paths'=>['/cn/pets/']],['paths'=>['https://bad.example']],['pin'=>1000]] as $bad){
    try{$s->saveGuide($bad+$sample,'test');throw new RuntimeException('invalid saved');}catch(Fault $e){ok($e->status===400,'invalid');}
}
$s->guideAction($a,2,'unpublish','test');
ok(!$hub->sections('/item/25/')['related'],'unpublished hidden');
$s->guideAction($a,3,'delete','test');
ok(!$hub->draft($a)['paths'],'delete');
$site='test-'.bin2hex(random_bytes(10));$dir=dirname(__DIR__).'/runtime';$r=new GuideReads($dir,$site);
try{
    $now=1800000000;$v=str_repeat('b',64);
    ok($r->totals($id,$v,$now)===[$id=>1],'first');
    ok($r->totals($id,$v,$now+50)===[$id=>1],'dedup');
    ok($r->totals($id,$v,$now+1800)===[$id=>2],'repeat after 30 minutes');
    ok(!$r->totals('','',$now+8*86400),'expire');
}finally{ $file=$dir.'/guide-reads-'.hash('sha256',$site).'.json';if(is_file($file))unlink($file); }
echo "PASS legacy, multiple associations, draft isolation, recommendations, tags, ranking, expiry and unpublishing\n";
