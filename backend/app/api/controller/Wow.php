<?php
declare(strict_types=1);
namespace app\api\controller;
use app\service\wow\{Store,Query,Fault};
final class Wow
{
    public function endpoint(string $action='',string $kind='',string $id='')
    {
        $requestId=bin2hex(random_bytes(12));
        try {
            if(!request()->isGet())return json(['code'=>0,'msg'=>'只允许 GET','data'=>null,'error'=>['key'=>'METHOD_NOT_ALLOWED','requestId'=>$requestId]],405)->header(['Allow'=>'GET','Cache-Control'=>'no-store']);
            $this->limit();
            \app\service\SiteAccess::verify((string)request()->header('Authorization',''),(string)request()->header('X-Wow-Site',''));
            if(in_array($action,['native-content','native-search','native-sitemap'],true)){
                $content=new \app\service\wow\NativeContent(Store::live());
                $params=request()->get();foreach($params as $key=>$v)if(!in_array($key,['path','q','page'],true)||!is_string($v)||strlen($v)>500)throw new Fault('INVALID_ARGUMENT','查询参数无效');
                if($action==='native-sitemap')$data=$content->sitemap(max(1,(int)($params['page']??1)));
                elseif($action==='native-search')$data=$content->search($params['q']??'',max(1,(int)($params['page']??1)));
                else $data=str_starts_with($params['path']??'','/data/tooltip/')?$content->tooltip($params['path']):$content->public($params['path']??'');
                $result=['code'=>1,'msg'=>'ok','data'=>$data];
            }elseif($action==='guide-bindings'){
                if(request()->get())throw new Fault('INVALID_ARGUMENT','查询参数无效');
                if(!(int)Store::live()->state()['enabled'])throw new Fault('SERVICE_UNAVAILABLE','公开查询尚未开启',503);
                $data=['list'=>\app\service\wow\GuideMigration::bindings()];
                $result=['code'=>1,'msg'=>'ok','data'=>$data,'meta'=>['dataVersion'=>hash('sha256',Store::json($data))]];
            }elseif(str_starts_with($action,'guide-')){
                $categories=\think\facade\Db::name('system_base')->where('type','wow_guide_category')->where('deleted',0)->where('status',1)->order('sort desc,id asc')->field('code,name,sort')->select()->toArray();
                $result=(new \app\service\wow\GuideQuery(Store::live(),$categories))->execute($action,request()->get(),$id);
            }else $result=(new Query(Store::live()))->execute($action,request()->get(),$kind,$id);
            // Bundle optional decoration only for authorized, server-rendered pages.
            if (request()->header('X-Wow-Page') === '1' &&
                (($action === 'native-content' && ($data['kind'] ?? '') === 'page') ||
                 in_array($action, ['guide-list','guide-detail'], true))) {
                $content ??= new \app\service\wow\NativeContent(Store::live());
                if ($action === 'native-content' && $data['path'] === '/search/') {
                    $result['searchResults']=$content->search($params['q']??'',max(1,(int)($params['page']??1)));
                }
                $result['siteSettings']=[];
                try {
                    $settings=$content->public('/_website-settings')['value'];
                    if (strlen(Store::json($settings)) <= 524288) $result['siteSettings']=$settings;
                } catch (\Throwable $ignored) {
                    // A missing settings document must not take down the requested page.
                }
                // Keep the primary article or data page usable if recommendations are unavailable.
                try {
                    $path=$action==='native-content'?$data['path']:'/guides/';
                    $current=$action==='guide-detail'?$id:'';
                    $reads=[];
                    if($path==='/guides/'){
                        $counter=new \app\service\wow\GuideReads(app()->getRuntimePath(),(string)request()->header('X-Wow-Site',''));
                        $reads=$counter->totals($current,(string)request()->header('X-Wow-Read',''));
                    }
                    $featured=$result['siteSettings']['featured']??[];
                    $result['guideSections']=(new \app\service\wow\GuideDiscovery(Store::live()))->sections($path,$current,is_array($featured)?$featured:[],$reads);
                } catch (\Throwable $error) {
                    trace('guide recommendations '.get_class($error),'warning');
                }
            }
            return json($result)->header(['Cache-Control'=>'private, no-store','X-Content-Type-Options'=>'nosniff']);
        }catch(Fault $e){$status=$e->status;$key=$e->key;$message=$e->getMessage();}
        catch(\Throwable $e){$status=503;$key='SERVICE_UNAVAILABLE';$message='资料服务暂不可用';trace('wow request '.$requestId.' '.get_class($e),'error');}
        return json(['code'=>0,'msg'=>$message,'data'=>null,'error'=>['key'=>$key,'requestId'=>$requestId]],$status)->header(['Cache-Control'=>'private, no-store']+($status===429?['Retry-After'=>'60']:[]));
    }
    private function limit(): void
    {
        // Use socket peer only: never trust a visitor-provided forwarding header.
        $peer=(string)request()->server('REMOTE_ADDR','unknown');$bucket=hash('sha256',$peer);$dir=app()->getRuntimePath().'wow-rate/';if(!is_dir($dir)&&!mkdir($dir,0700,true)&&!is_dir($dir))throw new Fault('SERVICE_UNAVAILABLE','服务繁忙',503);
        // Fixed number of shards bounds filesystem growth; collisions share a quota.
        $file=$dir.substr($bucket,0,3);$fp=fopen($file,'c+');if(!$fp)throw new Fault('SERVICE_UNAVAILABLE','服务繁忙',503);
        try{flock($fp,LOCK_EX);$data=json_decode(stream_get_contents($fp),true)?:[];$minute=(int)floor(time()/60);$count=($data['minute']??0)===$minute?(int)$data['count']:0;if($count>=(int)config('wow.requests_per_minute',3000))throw new Fault('RATE_LIMITED','请求过于频繁，请稍后重试',429);rewind($fp);ftruncate($fp,0);fwrite($fp,Store::json(['minute'=>$minute,'count'=>$count+1]));}finally{flock($fp,LOCK_UN);fclose($fp);}
    }
}
