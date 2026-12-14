<?php
declare(strict_types=1);
require dirname(__DIR__).'/vendor/autoload.php';
use app\service\wow\{Schema,Store,NativeContent,NativeRecords,Fault};
function expect(bool $ok,string $message): void {if (!$ok) throw new RuntimeException($message);}

$db=new PDO('sqlite::memory:');
Schema::install($db,'fixture_');
$s=new Store($db,'fixture_');
$c=new NativeContent($s);
$c->install();
$s->sql('UPDATE {nativestate} SET enabled=1');
foreach (NativeRecords::TYPES as $section=>$kind) {
    $path="/data/library/$section.json";
    $id=hash('sha256',$path);
    $page="/$kind/25/";
    $pid=hash('sha256',$page);
    $empty=['columns'=>[['key'=>'name','label'=>'名称']],'rows'=>[]];
    $c->seed(['path'=>$path,'kind'=>'data','value'=>$empty]);
    $data=$empty;
    $data['rows'][]=['id'=>25,'name'=>$kind.'测试编号'];
    $save=fn($body,$action='publish')=>$c->save($id,(int)$c->row($id)['revision'],$body,$action,'test');
    $pageSave=function($action)use($pid,$c){
        $row=$c->row($pid);
        $c->save($pid,(int)$row['revision'],NativeContent::unpack($row['draft']),$action,'test');
    };
    $verify=function(bool $show,string $name)use($kind,$page,$c,$path) {
        expect((bool)$c->public($path)['value']['rows']===$show,"list $kind");
        expect((bool)$c->search($name)['total']===$show,"search $kind");
        expect(in_array($page,array_column($c->sitemap(1)['list'],'path'),true)===$show,"map $kind");
        foreach (['page','tooltip'] as $method) {
            try {
                $actual=$method==='page'?$c->public($page)['value']['title']:$c->tooltip("/data/tooltip/$kind/25.json")['value']['name'];
                expect($show && $name===$actual,"$method visible $kind");
            } catch (Fault $e) {expect(!$show && $e->status===404,"$method 404 $kind");}
        }
    };
    $name=$data['rows'][0]['name'];
    $save($data); $verify(true,$name);
    $save($empty,'draft'); $verify(true,$name);
    $save($empty); $verify(false,$name);
    $pageSave('publish'); $verify(false,$name);
    $save($data); $verify(true,$name);
    $save($data,'unpublish'); $save($empty); $verify(false,$name);
    $data['rows'][0]['name']=$kind.'更新';
    $save($data); $verify(true,$kind.'更新');
    expect($c->search($name)['total']===0,'stale title');
    $pageSave('unpublish'); $save($empty); $save($data); $verify(false,$kind.'更新');
    $save($data,'unpublish'); $save($data); $verify(false,$kind.'更新');
    $pageSave('publish'); $verify(true,$kind.'更新');
    $broken=$data; $broken['rows'][]=['id'=>'0','name'=>'bad'];
    try {$save($broken);throw new RuntimeException('invalid id accepted');}catch(Fault $e){}
    $verify(true,$kind.'更新');
    $s->sql('DROP TABLE {nativerecord}');
    $verify(true,$kind.'更新'); // pre-upgrade read fallback
    $s->sql('UPDATE {nativeindex} SET visible=0 WHERE id=?',[$pid]);
    $records=new NativeRecords($s);
    expect($records->inspect()[$section]['visibleMismatch']===1,'check');
    $c->install(); $c->install(); $verify(true,$kind.'更新');
    echo "PASS $kind membership, manual hold, draft, rollback, index rebuild and 5 public views\n";
}
