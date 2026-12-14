<?php

declare(strict_types=1);
namespace app\service;
use think\facade\Db;

final class SchemaHealth
{
    public static function requireMigration(string $file): void
    {
        if (!preg_match('/^(\d{14})_/', basename($file), $match) ||
            !Db::name('migrations')->where('version', $match[1])->count()) {
            throw new \RuntimeException('数据库迁移尚未执行：' . basename($file));
        }
    }
    public static function check(string $root): void
    {
        foreach (glob($root . '/database/migrations/*.php') as $file) self::requireMigration($file);
        Db::name('system_user')->field('id,username,password,status,is_deleted')->limit(1)->select();
        Db::name('system_file')->field('id,hash,xurl')->limit(1)->select();
        $connection=Db::connect();$connection->free();
        \app\service\wow\Schema::check($connection->getPdo(),(string)$connection->getConfig('prefix'));
    }
}
