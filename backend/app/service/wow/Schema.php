<?php
declare(strict_types=1);
namespace app\service\wow;

use PDO;

/** Additive only. Kept independent of the web app for installation tests. */
final class Schema
{
    public static function install(PDO $db, string $prefix = ''): void
    {
        if (!preg_match('/^[a-zA-Z0-9_]*$/', $prefix)) throw new \RuntimeException('Invalid prefix');
        $mysql = $db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql';
        $text = $mysql ? 'LONGTEXT' : 'TEXT';
        $suffix = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin' : '';
        $tables = [
            'state' => "id INTEGER PRIMARY KEY, batch VARCHAR(64) NOT NULL DEFAULT '', publication VARCHAR(64) NOT NULL DEFAULT '', building VARCHAR(64) NOT NULL DEFAULT '', enabled INTEGER NOT NULL DEFAULT 0",
            'batch' => "id VARCHAR(64) PRIMARY KEY, manifest $text NOT NULL, path $text NOT NULL, offset_bytes BIGINT NOT NULL DEFAULT 0, processed INTEGER NOT NULL DEFAULT 0, added INTEGER NOT NULL DEFAULT 0, changed INTEGER NOT NULL DEFAULT 0, conflicts INTEGER NOT NULL DEFAULT 0, status VARCHAR(24) NOT NULL, created_at VARCHAR(32) NOT NULL",
            'source' => "batch VARCHAR(64) NOT NULL, kind VARCHAR(16) NOT NULL, game_id BIGINT NOT NULL, name VARCHAR(255) NOT NULL, name_key VARCHAR(255) NOT NULL, search_name VARCHAR(512) NOT NULL, payload $text NOT NULL, digest VARCHAR(64) NOT NULL, PRIMARY KEY(batch,kind,game_id)",
            'override' => "kind VARCHAR(16) NOT NULL, game_id BIGINT NOT NULL, revision INTEGER NOT NULL, payload $text NOT NULL, actor VARCHAR(100) NOT NULL, updated_at VARCHAR(32) NOT NULL, PRIMARY KEY(kind,game_id)",
            'audit' => "id VARCHAR(64) PRIMARY KEY, action VARCHAR(32) NOT NULL, actor VARCHAR(100) NOT NULL, payload $text NOT NULL, created_at VARCHAR(32) NOT NULL",
            'release' => "id VARCHAR(64) PRIMARY KEY, batch VARCHAR(64) NOT NULL, status VARCHAR(24) NOT NULL, processed INTEGER NOT NULL DEFAULT 0, manifest $text NOT NULL, created_at VARCHAR(32) NOT NULL",
            'snapshot' => "publication VARCHAR(64) NOT NULL, kind VARCHAR(16) NOT NULL, game_id BIGINT NOT NULL, name VARCHAR(255) NOT NULL, name_key VARCHAR(255) NOT NULL, search_name VARCHAR(512) NOT NULL, payload $text NOT NULL, PRIMARY KEY(publication,kind,game_id)",
            'guide' => "id VARCHAR(64) PRIMARY KEY, title VARCHAR(255) NOT NULL, category VARCHAR(100) NOT NULL, cover $text NOT NULL, summary $text NOT NULL, content $text NOT NULL, published $text NOT NULL, revision INTEGER NOT NULL, actor VARCHAR(100) NOT NULL, updated_at VARCHAR(32) NOT NULL",
        ];
        foreach ($tables as $name => $columns) $db->exec('CREATE TABLE IF NOT EXISTS `'.$prefix.'wow_'.$name.'` ('.$columns.')'.$suffix);
        $sql = $mysql ? 'INSERT IGNORE' : 'INSERT OR IGNORE';
        $db->exec($sql.' INTO `'.$prefix.'wow_state` (id) VALUES (1)');
        self::check($db, $prefix);
    }

    public static function check(PDO $db, string $prefix = ''): void
    {
        foreach (['state'=>'id,batch,publication,building,enabled','batch'=>'id,status,offset_bytes,processed,manifest','source'=>'batch,kind,game_id,payload,digest','override'=>'kind,game_id,revision,payload','release'=>'id,batch,status,processed,manifest','snapshot'=>'publication,kind,game_id,payload','guide'=>'id,title,revision,published','audit'=>'id,action,payload'] as $table=>$fields) {
            $db->query('SELECT '.$fields.' FROM `'.$prefix.'wow_'.$table.'` WHERE 1=0');
        }
    }
}
