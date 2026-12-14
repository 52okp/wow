<?php
declare(strict_types=1);
require __DIR__.'/_wow/GuideClient.php';
header('Content-Type: application/json; charset=utf-8');header('Cache-Control: private, no-store');header('X-Content-Type-Options: nosniff');
try{
    if(($_SERVER['REQUEST_METHOD']??'GET')!=='GET')throw new GuideRequestError(405,'只允许 GET');
    $path=$_GET['path']??'guides';if(!is_string($path))throw new GuideRequestError(400,'攻略路径无效');$params=$_GET;unset($params['path']);
    $client=new WebsiteGuideClient(__DIR__);$data=$client->request($path,$params);
    if(isset($data['data']['list']))foreach($data['data']['list'] as &$row){if(isset($row['cover']))$row['cover']=$client->media($row['cover']);}unset($row);
    if(isset($data['data']['content'])){$data['data']['content']=$client->body($data['data']['content']);$data['data']['cover']=$client->media($data['data']['cover']);}
    echo json_encode($data,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);
}catch(Throwable $e){$status=$e instanceof GuideRequestError?$e->status:503;http_response_code($status);if($status===405)header('Allow: GET');echo json_encode(['code'=>0,'msg'=>$e instanceof GuideRequestError?$e->getMessage():'攻略服务暂不可用','data'=>null],JSON_UNESCAPED_UNICODE);}
