<?php
declare(strict_types=1);

namespace app\admin\controller;

use app\service\wow\{Fault, MiniHome, MiniSettings};
use think\admin\Controller;
use think\admin\service\{AdminService, NodeService};
use think\exception\HttpResponseException;
use Throwable;

/** 小程序管理 */
class MiniProgram extends Controller
{
    /** 小程序管理
     * @auth true
     * @menu true
     */
    public function index()
    {
        $this->guard(false);
        $this->respond(false);
    }

    /** 修改小程序配置
     * @auth true
     */
    public function save()
    {
        $this->guard(true);
        try {
            $revision = $this->request->post('revision');
            if ((!is_string($revision) && !is_int($revision)) || !preg_match('/^(?:0|[1-9]\d{0,9})$/D', (string)$revision)) {
                throw new Fault('INVALID_ARGUMENT', '请刷新配置后重试');
            }
            $settings = MiniSettings::parse($this->request->post('settings'));
            MiniSettings::save($settings, (int)$revision, (string)AdminService::getUserId());
        } catch (Throwable $e) {
            $this->error($e instanceof Fault ? $e->getMessage() : '小程序配置保存失败，请检查迁移和服务状态');
            return;
        }
        $this->respond(true);
    }

    private function respond(bool $saved): void
    {
        try {
            $data = MiniHome::dashboard();
        } catch (Throwable $e) {
            $this->error($saved ? '配置已保存，但状态读取失败，请刷新核对' : '无法读取小程序配置，请检查迁移和服务状态');
            return;
        }
        $this->success($saved ? '小程序配置已保存' : '小程序管理', $data);
    }

    // AdminAccess handles session validity, RBAC and POST CSRF. Additionally fail closed on missing node metadata.
    private function guard(bool $write): void
    {
        if (!AdminService::isLogin()) {
            throw new HttpResponseException(json(['code'=>0, 'info'=>'请先登录'], 401));
        }
        $method = $write ? 'POST' : 'GET';
        if ($this->request->method() !== $method) {
            throw new HttpResponseException(json(['code'=>0, 'info'=>'请求方式错误'], 405)->header(['Allow'=>$method]));
        }
        if (AdminService::isSuper()) return;
        $nodes = NodeService::getMethods();
        foreach ($write ? ['index','save'] : ['index'] as $action) {
            $node = 'admin/mini_program/'.$action;
            if (empty($nodes[$node]['isauth']) || !AdminService::check($node)) {
                throw new HttpResponseException(json(['code'=>0, 'info'=>'无小程序管理权限'], 403));
            }
        }
    }
}
