<?php
declare(strict_types=1);
$root=realpath($argv[1]);require $root.'/vendor/autoload.php';
$app=\think\admin\service\RuntimeService::init(new \think\App($root.DIRECTORY_SEPARATOR));$app->initialize();
use app\service\SiteAccess as A;
use app\service\wow\Fault;
use think\facade\Db;
function check(bool $ok,string $msg):void{if(!$ok)throw new RuntimeException($msg);}
function rejected(string $token,string $origin):void{try{A::verify('Bearer '.$token,$origin);throw new RuntimeException('Unexpected authorization');}catch(Fault $e){check($e->status===403,'403 required');}}
$ids=[];
try{
 $legacy=bin2hex(random_bytes(12));$secret=bin2hex(random_bytes(32));$ids[]=$legacy;
 Db::name('system_config')->insert(['type'=>'wow_clients','name'=>$legacy,'value'=>json_encode(['label'=>'legacy test','origin'=>'https://test.example','enabled'=>true,'hash'=>hash('sha256',$secret)])]);
 $token=$legacy.'.'.$secret;A::verify('Bearer '.$token,'https://test.example/');rejected($token,'http://test.example');
 $listed=array_values(array_filter(A::listing(),fn($r)=>$r['id']===$legacy))[0];check($listed['protocols']===['https']&&$listed['domain']==='test.example'&&!isset($listed['hash']),'legacy listing');
 $input=['id'=>$legacy,'label'=>'both','domain'=>'TEST.example','port'=>'','protocols'=>'["http","https"]'];
 $r=A::change('update',$input);check($r['token']==='','editing must not rotate');
 foreach(['http://test.example','https://test.example','http://test.example:80','https://test.example:443'] as $origin)A::verify('Bearer '.$token,$origin);
 foreach(['http://test.example:443','https://test.example:80','https://other.example','https://test.example.evil','ftp://test.example','https://test.example/path'] as $origin)rejected($token,$origin);
 $input['protocols']=['http'];A::change('update',$input);A::verify('Bearer '.$token,'http://test.example');rejected($token,'https://test.example');
 $input['protocols']=['https'];A::change('update',$input);A::verify('Bearer '.$token,'https://test.example');rejected($token,'http://test.example');
 $input['protocols']=['http','https'];$input['port']='9998';A::change('update',$input);
 A::verify('Bearer '.$token,'http://test.example:9998');A::verify('Bearer '.$token,'https://test.example:9998');rejected($token,'http://test.example');
 foreach([[],['ftp'],[['http']]] as $bad){try{A::change('update',array_merge($input,['protocols'=>$bad]));throw new RuntimeException('Bad protocol accepted');}catch(InvalidArgumentException $e){}}
 A::verify('Bearer '.$token,'http://test.example:9998');
 A::change('toggle',['id'=>$legacy,'enabled'=>0]);rejected($token,'http://test.example:9998');A::change('toggle',['id'=>$legacy,'enabled'=>1]);
 $rotated=A::change('rotate',['id'=>$legacy]);rejected($token,'http://test.example:9998');A::verify('Bearer '.$rotated['token'],'https://test.example:9998');
 $new=A::change('create',['label'=>'new','domain'=>'new.example','protocols'=>['http','https']]);$ids[]=$new['id'];A::verify('Bearer '.$new['token'],'http://new.example');A::verify('Bearer '.$new['token'],'https://new.example');
 $oldClient=A::change('create',['label'=>'old client','origin'=>'http://old.example:9998']);$ids[]=$oldClient['id'];A::verify('Bearer '.$oldClient['token'],'http://old.example:9998');rejected($oldClient['token'],'https://old.example:9998');
 echo "PASS legacy token preserved; protocol editing immediate; dual protocols share token; defaults and explicit ports; invalid inputs; toggle and rotation; old API client compatibility\n";
}finally{foreach($ids as $id)Db::name('system_config')->where('type','wow_clients')->where('name',$id)->delete();}
