<?php
declare(strict_types=1);

use app\service\wow\MiniSettings;
use think\migration\Migrator;

final class InstallMiniProgram extends Migrator
{
    public function up(): void
    {
        $prefix = (string)config('database.connections.'.config('database.default').'.prefix','');
        $db = $this->getAdapter()->getConnection();
        MiniSettings::install($db, $prefix);
        $node = 'admin/mini_program/index';
        $exists = $db->prepare('SELECT id FROM '.$prefix.'system_menu WHERE node=? OR url=?');
        $exists->execute([$node, $node]);
        if (!$exists->fetchColumn()) {
            $this->table('system_menu')->insert([
                'pid'=>0, 'title'=>'小程序管理', 'icon'=>'layui-icon layui-icon-cellphone',
                'node'=>$node, 'url'=>$node, 'sort'=>44, 'status'=>1
            ])->saveData();
        }
    }

    public function down(): void
    {
        throw new RuntimeException('保留小程序配置及访问汇总，请关闭小程序接口后按备份手动回滚');
    }
}
