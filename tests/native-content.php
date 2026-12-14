<?php
declare(strict_types=1);
require dirname(__DIR__).'/vendor/autoload.php';
use app\service\wow\{Schema,Store,NativeContent,NativePage,Fault};
function check(bool $condition,string $message): void {if(!$condition)throw new RuntimeException($message);}
$db=new PDO('sqlite::memory:');Schema::install($db);$s=new Store($db);$c=new NativeContent($s);$c->install();$c->install();
$html='<main><h1>原标题</h1><p>正文 &amp; 图片</p><img src="/images/test.png"><script type="module">window.original=1;</script><button class="pin" style="left: 20%; top: 30%;" data-quest-pin="1">点位</button></main>';
$seed=['kind'=>'page','path'=>'/about/','title'=>'原标题','value'=>['title'=>'原标题','description'=>'说明','main'=>$html]];
check($c->seed($seed),'seed');check(!$c->seed($seed),'idempotent');$id=hash('sha256','/about/');$d=$c->detail($id);$f=array_values(array_filter($d['fields'],fn($f)=>$f['value']==='原标题'))[0];
$draft=json_decode(json_encode($d['draft']),true);$draft['title']='发布标题';$draft['fields'][$f['key']]='安全 <script> & 文本';
$c->save($id,1,$draft,'draft','test');$s->sql('UPDATE {nativestate} SET enabled=1');
check($c->public('/about/')['value']['title']==='原标题','draft isolated');check($c->search('发布标题')['total']===0,'draft absent from index');$c->save($id,2,$draft,'publish','test');$body=$c->public('/about/')['value']['main'];
check(str_contains($body,'&lt;script&gt;'),'text escaped');check(str_contains($body,'window.original=1;'),'script preserved');
try{$c->save($id,2,$draft,'publish','test');throw new RuntimeException('stale');}catch(Fault $e){check($e->status===409,'revision');}
$fields=NativePage::fields($html);$url=array_values(array_filter($fields,fn($f)=>$f['type']==='url'))[0];
foreach(['javascript:alert(1)','//evil.test/x',"/\\evil.test"] as $value){try{NativePage::render($html,[$url['key']=>$value]);throw new RuntimeException('url');}catch(Fault $e){}}
$c->save($id,3,$draft,'unpublish','test');try{$c->public('/about/');throw new RuntimeException('hidden');}catch(Fault $e){check($e->status===404,'hidden404');}
check($c->search('发布')['total']===0,'hidden search');
$data=['columns'=>[['key'=>'name','label'=>'名称'],['key'=>'level','label'=>'等级']],'rows'=>[['id'=>25,'name'=>'短剑','level'=>2,'detail'=>'说明']]];
$c->seed(['kind'=>'data','path'=>'/data/library/items.json','title'=>'物品','value'=>$data]);$data['rows'][]=['id'=>999999,'name'=>'新增物品','level'=>60,'detail'=>'新说明'];$did=hash('sha256','/data/library/items.json');$c->save($did,1,$data,'publish','test');
check(str_contains($c->public('/item/999999/')['value']['main'],'新增物品'),'new stable detail');check($c->tooltip('/data/tooltip/item/999999.json')['value']['name']==='新增物品','dynamic tooltip');
$newPage=$c->detail(hash('sha256','/item/999999/'));$newDraft=json_decode(json_encode($newPage['draft']),true);$c->save($newPage['id'],1,$newDraft,'unpublish','test');check(!in_array(999999,array_column($c->public('/data/library/items.json')['value']['rows'],'id'),true),'hidden page removed from data list');try{$c->tooltip('/data/tooltip/item/999999.json');throw new RuntimeException('hidden tooltip');}catch(Fault $e){check($e->status===404,'hidden tooltip404');}$c->save($newPage['id'],2,$newDraft,'publish','test');
$data['rows'][1]['name']='修改名称';$c->save($did,2,$data,'publish','test');check($c->search('修改名称')['total']===1,'search updated');
array_pop($data['rows']);$c->save($did,3,$data,'publish','test');check($c->search('修改名称')['total']===0,'removed search');
echo "PASS native import idempotence, schema, drafts, publish, unpublish, revision conflicts, URL safety, template preservation, new records/search/tooltips\n";
$table='<main><table><tbody><tr><td>配方一</td><td>10</td></tr></tbody></table></main>';$groups=NativePage::repeats($table);$items=$groups[0]['items'];$items[]=$items[0];$key=array_key_first($items[1]['fields']);$items[1]['fields'][$key]='新增配方';$rendered=NativePage::render($table,[],[0=>$items]);check(substr_count($rendered,'<tr>')===2&&str_contains($rendered,'新增配方'),'repeatable rows');
echo "PASS repeated table rows can be added without changing table templates\n";
