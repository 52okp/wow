<?php
declare(strict_types=1);
namespace app\api\controller;

use app\service\wow\{Fault,MiniRequest,MiniGuides,MiniHome,MiniData,MiniSettings};

final class MiniProgram
{
    public function endpoint()
    {
        $requestId=bin2hex(random_bytes(8));
        $status=200;
        $action='';
        $record=false;
        $headers=['Cache-Control'=>'private, no-store','X-Content-Type-Options'=>'nosniff','Referrer-Policy'=>'no-referrer','X-Request-Id'=>$requestId];
        try{
            $action=MiniRequest::action((string)request()->pathinfo());
            if(!request()->isGet()) throw new Fault('METHOD_NOT_ALLOWED','只允许 GET',405);
            if(!config('mini.public_enabled',false)) throw new Fault('SERVICE_UNAVAILABLE','小程序接口未开放',503);
            MiniRequest::limit(rtrim(app()->getRuntimePath(),'/').'/mini-rate',(string)request()->server('REMOTE_ADDR',''),(int)config('mini.requests_per_minute',120));
            $query=request()->get();
            if(defined('WOW_MINI_NO_SESSION')) unset($query['not_init_session']);
            $params=MiniRequest::params($action,$query);
            $settings=MiniSettings::read();
            if(empty($settings['enabled'])) throw new Fault('SERVICE_UNAVAILABLE','小程序接口未开放',503);
            $record=true;
            $feature=['guides'=>'guides','guide-detail'=>'guides','records'=>'library','record-detail'=>'library','talents'=>'talent'][$action]??null;
            if($feature!==null && isset($settings['features'][$feature]) && !$settings['features'][$feature]) throw new Fault('NOT_FOUND','此入口未开放',404);
            switch($action){
                case 'home': $data=MiniHome::get();break;
                case 'guides': $data=MiniGuides::listing($params);break;
                case 'guide-detail': $data=MiniGuides::detail($params['id']);break;
                case 'records': $data=MiniData::records($params);break;
                case 'record-detail': $data=MiniData::detail($params);break;
                case 'version': $data=MiniData::version(null,$settings['features']??[]);break;
                case 'talents': $data=MiniData::talents($params);break;
                default: throw new Fault('NOT_FOUND','接口不存在',404);
            }
            if($data===null) throw new Fault('NOT_FOUND','资料不存在或已下架',404);
        }catch(Fault $e){
            $status=$e->status;
            if($status===405)$headers['Allow']='GET';
            if($status===429)$headers['Retry-After']='60';
            $messages=[400=>'查询参数无效',401=>'未授权',403=>'当前内容不可访问',404=>'资料不存在或未开放',
                405=>'只允许 GET',409=>'资料版本已变更，请重新查询',429=>'请求过于频繁，请稍后重试',503=>'小程序接口未开放或暂不可用'];
            $data=['error'=>['key'=>$e->key,'message'=>$messages[$status]??'服务暂不可用','requestId'=>$requestId]];
        }catch(\Throwable $e){
            $status=503;
            trace('mini request '.$requestId.' '.get_class($e),'error');
            $data=['error'=>['key'=>'SERVICE_UNAVAILABLE','message'=>'服务暂不可用','requestId'=>$requestId]];
        }
        if($record) {
            try{MiniSettings::record(['guide-detail'=>'guides/detail','record-detail'=>'records/detail'][$action]??$action,$status);}catch(\Throwable $error){trace('mini aggregate failed '.get_class($error),'warning');}
        }
        return json($data,$status)->header($headers);
    }
}
