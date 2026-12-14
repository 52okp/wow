<?php
declare(strict_types=1);
namespace app\admin\controller;
use app\service\SiteAccess;
use think\admin\Controller;
use think\admin\service\AdminService;

class Sites extends Controller
{
    private function guard(): void
    {
        if(!AdminService::isLogin()||!AdminService::isSuper())throw new \think\exception\HttpResponseException(json(['code'=>0,'info'=>'仅超级管理员可以管理站点授权'],403));
    }
    /**
     * 域名授权
     * @auth true
     * @menu true
     */
    public function index(){ $this->guard();$this->success('授权列表',SiteAccess::listing()); }
    /**
     * 管理站点凭据
     * @auth true
     */
    public function change()
    {
        $this->guard();if(!$this->request->isPost())throw new \think\exception\HttpResponseException(json(['code'=>0,'info'=>'只允许 POST'],405));
        try{$result=SiteAccess::change((string)$this->request->post('operation'),$this->request->post());}
        catch(\InvalidArgumentException $e){$this->error($e->getMessage());}
        $this->success('授权已更新',$result);
    }
}
