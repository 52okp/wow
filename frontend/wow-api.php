<?php
declare(strict_types=1);
// Place in the WEBSITE public directory, not the admin public directory.
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: private, no-store');
header('X-Content-Type-Options: nosniff');
function fail(int $status,string $message): never {http_response_code($status);echo json_encode(['code'=>0,'msg'=>$message,'data'=>null],JSON_UNESCAPED_UNICODE);exit;}
if(($_SERVER['REQUEST_METHOD']??'')!=='GET')fail(405,'只允许 GET');
try {
    $mode=json_decode((string)@file_get_contents(__DIR__.'/data-source.json'),true);
    if(($mode['mode']??'local')!=='backend')fail(503,'网站当前使用本地资料');
    $file=dirname(__DIR__).'/'.basename(__DIR__).'-private/config.php';
    if(!is_file($file))fail(503,'站点资料接口尚未配置');
    $config=require $file;
    $base=rtrim((string)($config['backend']??''),'/');$site=(string)($config['site']??'');$token=(string)($config['token']??'');
    $p=parse_url($base);
    if(!$p||!isset($p['host'])||isset($p['user'])||isset($p['query'])||isset($p['fragment'])||!in_array($p['path']??'',['','/'],true)||
       (($p['scheme']??'')!=='https'&&!(($config['allow_http_for_test']??false)===true&&($p['scheme']??'')==='http'))||
       !preg_match('/^[a-f0-9]{24}\.[a-f0-9]{64}$/D',$token)||preg_match('/[\r\n]/',$site))fail(503,'站点资料接口配置无效');
    $path=$_GET['path']??'home';
    if(!is_string($path)||!preg_match('~^(?:home|categories|records(?:/(?:item|spell|npc|quest|dungeon)/[1-9][0-9]{0,14}(?:/relations)?)?)$~D',$path))fail(400,'接口路径无效');
    $query=$_GET;unset($query['path']);foreach($query as $v)if(!is_string($v)||strlen($v)>500)fail(400,'查询参数无效');
    $url=$base.'/api/wow/v1/'.$path.($query?'?'.http_build_query($query):'');
    $curl=curl_init($url);curl_setopt_array($curl,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_CONNECTTIMEOUT=>2,CURLOPT_TIMEOUT=>5,CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2,CURLOPT_HTTPHEADER=>['Accept: application/json','Authorization: Bearer '.$token,'X-Wow-Site: '.$site]]);
    $body=curl_exec($curl);
    $status=(int)curl_getinfo($curl,CURLINFO_RESPONSE_CODE);
    if($body===false||$status<200||$status>=500)fail(502,'资料服务暂不可用');
    if(!is_array(json_decode($body,true)))fail(502,'资料服务响应无效');
    http_response_code($status);echo $body;
}catch(Throwable $e){fail(502,'资料服务暂不可用');}
