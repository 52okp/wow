<?php
declare(strict_types=1);
namespace app\service;
/** Independent product: first schema is installed once; unknown upgrade plans are rejected. */
final class UpdateMigrations
{
    public static function inspect(\ZipArchive $zip,string $root,string $job): array
    {
        $meta=json_decode((string)$zip->getFromName('update-version.json'),true,512,JSON_THROW_ON_ERROR);
        if(!empty($meta['auto_migrations'])||!empty($meta['manual_migrations']))throw new \RuntimeException('此独立版本尚不支持该数据库升级计划');
        return [];
    }
    public static function apply(string $root,string $job): void {}
    public static function restoreMenu(string $job): void {}
}
