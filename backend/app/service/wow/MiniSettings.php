<?php
declare(strict_types=1);

namespace app\service\wow;

use PDO;
use Throwable;

/** Independent channel settings. No website credentials, domains or publication state are modified. */
final class MiniSettings
{
    public const FEATURES = ['talent','routes','food','pets','dungeons','guides','library'];
    public const VERSION_KEYS = ['content','talent','client'];
    private const ENDPOINTS = ['home','guides','guides/detail','records','records/detail','version','talents'];
    public const MAX_RECOMMENDATIONS = 8;

    public static function defaults(): array
    {
        return [
            'enabled' => false,
            'features' => array_fill_keys(self::FEATURES, true),
            'recommendations' => [],
            // Operator-supplied display labels only, never a substitute for a real asset version.
            'versions' => array_fill_keys(self::VERSION_KEYS, ''),
        ];
    }

    /** Called by the explicit migration, NOT by any web request. */
    public static function install(PDO $pdo, string $prefix = ''): void
    {
        $s = new Store($pdo, $prefix);
        $mysql = $s->driver() === 'mysql';
        $tail = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin' : '';
        $s->sql('CREATE TABLE IF NOT EXISTS {miniconfig} (
            id INTEGER PRIMARY KEY, revision INTEGER NOT NULL,
            settings TEXT NOT NULL, updated_at VARCHAR(32) NOT NULL
        )'.$tail);
        $s->sql('CREATE TABLE IF NOT EXISTS {minivisits} (
            day_utc CHAR(10) NOT NULL, endpoint VARCHAR(32) NOT NULL,
            http_status INTEGER NOT NULL, hits BIGINT NOT NULL DEFAULT 0,
            PRIMARY KEY (day_utc,endpoint,http_status)
        )'.$tail);
        $insert = $mysql ? 'INSERT IGNORE' : 'INSERT OR IGNORE';
        $s->sql($insert.' INTO {miniconfig} (id,revision,settings,updated_at) VALUES (1,0,?,?)',
            [Store::json(self::defaults()), '']);
    }

    private static function exactKeys(mixed $value, array $keys): bool
    {
        return is_array($value) && count($value) === count($keys) && !array_diff($keys, array_keys($value));
    }

    public static function validate(array $data): array
    {
        if (!self::exactKeys($data, array_keys(self::defaults())) || !is_bool($data['enabled'])
            || !self::exactKeys($data['features'], self::FEATURES)
            || !self::exactKeys($data['versions'], self::VERSION_KEYS)) {
            throw new Fault('INVALID_ARGUMENT', '小程序配置字段不完整或包含不支持的字段');
        }
        foreach ($data['features'] as $value) {
            if (!is_bool($value)) throw new Fault('INVALID_ARGUMENT', '功能开关必须是布尔值');
        }
        foreach ($data['versions'] as $value) {
            if (!is_string($value) || !preg_match('/^[A-Za-z0-9._-]{0,48}$/D', $value)) {
                throw new Fault('INVALID_ARGUMENT', '版本标识限 48 个字母、数字、点、下划线或短横线，可留空');
            }
        }
        $cards = $data['recommendations'];
        if (!is_array($cards) || !array_is_list($cards) || count($cards) > self::MAX_RECOMMENDATIONS) {
            throw new Fault('INVALID_ARGUMENT', '首页推荐最多 8 条');
        }
        $seen = [];
        foreach ($cards as $card) {
            if (!self::exactKeys($card, ['type','id']) || $card['type'] !== 'guide' ||
                !is_string($card['id']) || !preg_match('/^[a-f0-9]{32}$/D', $card['id'])) {
                throw new Fault('INVALID_ARGUMENT', '首页推荐必须引用有效的攻略 ID');
            }
            if (isset($seen[$card['id']])) throw new Fault('INVALID_ARGUMENT', '首页推荐不能重复');
            $seen[$card['id']] = true;
        }
        return $data;
    }

    public static function parse(mixed $input): array
    {
        if (!is_string($input) || strlen($input) > 8192) throw new Fault('INVALID_ARGUMENT', '配置内容过大或格式错误');
        try {
            $decoded = json_decode($input, false, 8, JSON_THROW_ON_ERROR);
            if (!is_object($decoded) || !is_array($decoded->recommendations ?? null)) {
                throw new Fault('INVALID_ARGUMENT', '配置应包含有序的推荐列表');
            }
            return self::validate(json_decode($input, true, 8, JSON_THROW_ON_ERROR));
        } catch (\JsonException $e) {
            throw new Fault('INVALID_ARGUMENT', '小程序配置 JSON 无效');
        }
    }

    /** Invalid/uninstalled channel state always fails closed. */
    public static function read(?Store $store = null): array
    {
        try {
            $row = ($store ?? Store::live())->sql('SELECT revision,settings,updated_at FROM {miniconfig} WHERE id=1')
                ->fetch(PDO::FETCH_ASSOC);
            if ($row) return self::parse($row['settings']) + [
                'revision' => (int)$row['revision'], 'updatedAt' => (string)$row['updated_at']
            ];
        } catch (Throwable $ignored) {
            // No raw SQL or JSON in client errors.
        }
        throw new Fault('SERVICE_UNAVAILABLE', '小程序配置不可用，请检查迁移和配置状态', 503);
    }

    public static function save(array $input, int $revision, string $actor, ?Store $store = null): void
    {
        $data = self::validate($input);
        $s = $store ?? Store::live();
        $prior = self::read($s);
        if ($revision !== $prior['revision']) throw new Fault('CONFLICT', '配置已变更，请刷新后重试', 409);
        // Check only newly selected IDs. Operators can always remove a stale link, or shut the channel down.
        $added = array_diff(array_column($data['recommendations'], 'id'), array_column($prior['recommendations'], 'id'));
        if ($added) {
            $cards = MiniGuides::home(array_values($added), self::MAX_RECOMMENDATIONS, $s)['recommendations'];
            if (array_diff($added, array_column($cards, 'id'))) {
                throw new Fault('INVALID_ARGUMENT', '新增推荐中包含未发布、已下架或小程序不可见的攻略');
            }
        }
        $s->writeTransaction(static function () use ($s, $data, $revision, $actor) {
            $changed = $s->sql('UPDATE {miniconfig} SET settings=?, revision=revision+1, updated_at=? WHERE id=1 AND revision=?',
                [Store::json($data),gmdate('c'),$revision])->rowCount();
            if ($changed !== 1) throw new Fault('CONFLICT', '配置已变更，请刷新后重试', 409);
            $s->sql('INSERT INTO {audit} (id,action,actor,payload,created_at) VALUES (?,?,?,?,?)',
                [bin2hex(random_bytes(16)), 'mini-settings', $actor, Store::json([
                    'revision'=>$revision+1, 'enabled'=>$data['enabled'], 'features'=>$data['features'],
                    'recommendationCount'=>count($data['recommendations']), 'versions'=>$data['versions']
                ]), gmdate('c')]);
        });
    }

    /** Count responses, not users. No path/query, visitor ID, client address, user-agent or raw events. */
    public static function record(string $endpoint, int $status, ?Store $store = null): void
    {
        if (!in_array($endpoint, self::ENDPOINTS, true) ||
            !(($status >= 200 && $status < 300) || in_array($status,[304,404],true) || ($status >= 500 && $status < 600))) return;
        try {
            $s = $store ?? Store::live();
            $upsert = $s->driver() === 'mysql'
                ? ' ON DUPLICATE KEY UPDATE hits=hits+1'
                : ' ON CONFLICT(day_utc,endpoint,http_status) DO UPDATE SET hits=hits+1';
            $s->sql('INSERT INTO {minivisits} (day_utc,endpoint,http_status,hits) VALUES (?,?,?,1)'.$upsert,
                [gmdate('Y-m-d'),$endpoint,$status]);
        } catch (Throwable $ignored) {
            // Telemetry is best effort and may not affect delivery.
        }
    }

    public static function stats(Store $s): array
    {
        $rows = $s->sql('SELECT day_utc,endpoint,http_status,hits FROM {minivisits}
            WHERE day_utc BETWEEN ? AND ? ORDER BY day_utc DESC,endpoint,http_status',
            [gmdate('Y-m-d', time()-29*86400),gmdate('Y-m-d')])->fetchAll(PDO::FETCH_ASSOC);
        return array_map(static fn(array $row): array => [
            'day'=>$row['day_utc'], 'endpoint'=>$row['endpoint'],
            'status'=>(int)$row['http_status'], 'count'=>(int)$row['hits']
        ],$rows);
    }
}
