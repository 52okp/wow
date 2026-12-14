<?php
declare(strict_types=1);
require dirname(__DIR__).'/vendor/autoload.php';
use app\service\wow\{Schema,Store,Query,Fault};
function expect(bool $b,string $m):void{if(!$b)throw new RuntimeException($m);}
$dsn=getenv('WOW_TEST_MYSQL_DSN');$db=$dsn?new PDO($dsn,'root',''):new PDO('sqlite::memory:');$prefix=$dsn?'fixture_':'';Schema::install($db,$prefix);Schema::install($db,$prefix);$s=new Store($db,$prefix);$q=new Query($s);
$sample=['kind'=>'item','id'=>'25','name'=>'破损的短剑','nameEn'=>'Test Sword','iconUrl'=>null,'summary'=>'测试资料','badges'=>[],'websiteUrl'=>'https://wow.52okp.com/cn/item/25/','facts'=>[],'sections'=>[],'images'=>[],'sources'=>[],'notices'=>[],'relations'=>[]];
$rows=[$sample,array_replace($sample,['kind'=>'quest','relations'=>['rewards'=>[['kind'=>'item','id'=>'25','name'=>'短剑'],['kind'=>'item','id'=>'999','name'=>'缺失物品']]]])];
$path=tempnam(sys_get_temp_dir(),'wow-test-');
try{
 $body=implode('',array_map(fn($r)=>Store::json($r)."\n",$rows));file_put_contents($path,Store::json(['format'=>'wow-data-v1','complete'=>true,'count'=>2,'sha256'=>hash('sha256',$body),'gameBuild'=>null])."\n".$body);
 try{$q->execute('home');throw new RuntimeException('public default open');}catch(Fault $e){expect($e->status===503,'disabled');}
 $b=$s->stage($path,'test');expect($s->stage($path,'test')['id']===$b['id'],'idempotent batch');$b=$s->importStep($b['id']);expect($b['status']==='ready','import');$s->useBatch($b['id'],'test');
 $s->edit('item','25',['name'=>'修正短剑'],0,'test');try{$s->edit('item','25',[],0,'other');throw new RuntimeException('lost update');}catch(Fault $e){expect($e->status===409,'optimistic lock');}
 $v=$s->beginPublish('test');try{$s->edit('item','25',[],1,'test');throw new RuntimeException('edit during publication');}catch(Fault $e){}$s->publishStep($v);$s->enable(true,'test');
 $list=$q->execute('records',['kind'=>'all','q'=>'25']);expect($list['data']['total']===2,'cross-kind identities');expect($list['data']['list'][0]['name']==='修正短剑','override');
 $rel=$q->execute('relations',[]+['relation'=>'rewards'],'quest','25');expect($rel['data']['list'][0]['available']===true&&$rel['data']['list'][1]['available']===false,'missing references');
 expect($q->execute('records',['kind'=>'item','q'=>'%'])['data']['total']===0,'wildcards escaped');
 foreach([['kind'=>'all'],['kind'=>'item','pageSize'=>'51'],['kind'=>'item','extra'=>'x']] as $p){try{$q->execute('records',$p);throw new RuntimeException('invalid accepted');}catch(Fault $e){expect($e->status===400,'invalid');}}
 $v2=$s->beginPublish('test');$s->publishStep($v2);$s->activate($v,'test');expect($s->state()['publication']===$v,'rollback');expect($q->execute('home')['meta']['dataVersion']===$v,'version');expect($q->execute('categories',['dataVersion'=>$v2])['meta']['dataVersion']===$v2,'retained version');
 $g=['title'=>'攻略','category'=>'副本','cover'=>'','summary'=>'说明','content'=>'纯文本 <script> 不执行','revision'=>0,'publish'=>true];$id=$s->saveGuide($g,'test');expect((int)$s->sql('SELECT revision FROM {guide} WHERE id=?',[$id])->fetchColumn()===1,'guide');
 $s->sql('UPDATE {release} SET created_at=? WHERE id=?',['2026-01-01T00:00:00Z',$v]);$s->sql('UPDATE {release} SET created_at=? WHERE id=?',['2026-01-02T00:00:00Z',$v2]);
 $v3=$s->beginPublish('test');$s->publishStep($v3);$s->sql('UPDATE {release} SET created_at=? WHERE id=?',['2026-01-03T00:00:00Z',$v3]);
 do{$r=$s->pruneStep(2,'test');}while(!$r['done']);expect($s->state()['publication']===$v3,'prune current');
 try{$q->execute('categories',['dataVersion'=>$v]);throw new RuntimeException('pruned version readable');}catch(Fault $e){expect($e->status===409,'expired snapshot');}
 expect($q->execute('categories',['dataVersion'=>$v2])['meta']['dataVersion']===$v2,'previous retained');
 echo "wow-data: import, corrections, publication, identity, pagination, relations, rollback and guides passed\n";
}finally{unlink($path);}
