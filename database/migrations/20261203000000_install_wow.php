<?php
declare(strict_types=1);
use think\migration\Migrator;
final class InstallWow extends Migrator
{
    public function up(): void
    {
        \app\service\wow\Schema::install($this->getAdapter()->getConnection(),(string)config('database.connections.'.config('database.default').'.prefix',''));
        $prefix=(string)config('database.connections.'.config('database.default').'.prefix','');
        $exists=$this->fetchRow("SELECT id FROM `{$prefix}system_menu` WHERE node='admin/wow/index'");
        if(!$exists)$this->table('system_menu')->insert(['pid'=>0,'title'=>'魔兽资料与攻略','icon'=>'layui-icon layui-icon-read','node'=>'admin/wow/index','url'=>'admin/wow/index','sort'=>45,'status'=>1])->saveData();
        if(!$this->fetchRow("SELECT id FROM `{$prefix}system_menu` WHERE node='admin/update/index'"))$this->table('system_menu')->insert(['pid'=>0,'title'=>'魔兽后台更新','icon'=>'layui-icon layui-icon-refresh','node'=>'admin/update/index','url'=>'admin/update/index','sort'=>30,'status'=>1])->saveData();
    }
    public function down(): void { throw new RuntimeException('魔兽资料包含用户内容，不允许自动删除表。请回退程序或资料版本。'); }
}
