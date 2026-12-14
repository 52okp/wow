<?php
declare(strict_types=1);

namespace app\service\wow;

use PDO;
use PDOException;

/**
 * Read-only projection of the active, published game snapshot. The website's Query
 * also accepts retained versions and dungeons. Here an old version may not reveal
 * withdrawn records, and only the four searchable mobile categories are exposed.
 * The optional Store lets integration tests use their own in-memory database.
 */
final class MiniData
{
    private const TYPES = ['item', 'quest', 'npc', 'spell'];
    // Match the public mobile route's 12-digit record ID limit.
    private const MOBILE_IDS = 'game_id BETWEEN 1 AND 999999999999';
    private const CLASSES = ['warrior','paladin','hunter','rogue','priest','shaman','mage','warlock','druid'];

    private static function invalid(): void
    {
        throw new Fault('INVALID_ARGUMENT', '查询参数不合法');
    }

    private static function check(array $input, array $keys): void
    {
        foreach ($input as $key => $value) {
            if (!in_array($key, $keys, true) || !(is_string($value) || is_int($value))) self::invalid();
        }
        if (isset($input['dataVersion']) && !preg_match('/^[0-9a-f]{32}$/D', (string)$input['dataVersion'])) self::invalid();
    }

    private static function positive(string $value, int $max): int
    {
        if (!preg_match('/^[1-9][0-9]{0,4}$/D', $value) || (int)$value > $max) self::invalid();
        return (int)$value;
    }

    private static function text(mixed $value, int $length = 255): string
    {
        if (!is_string($value)) return '';
        $plain = preg_replace('/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/', '', strip_tags($value));
        $plain = mb_substr(trim($plain), 0, $length, 'UTF-8');
        // The client checks UTF-16 code units. Do not split a surrogate pair.
        if (strlen($plain) > $length && preg_match('/[\x{10000}-\x{10ffff}]/u', $plain)) {
            $units = 0;
            foreach (mb_str_split($plain) as $i => $char) {
                $units += strlen($char) === 4 ? 2 : 1;
                if ($units > $length) return mb_substr($plain, 0, $i);
            }
        }
        return $plain;
    }

    private static function build(mixed $value): string
    {
        return is_string($value) && preg_match('/^[0-9a-zA-Z][0-9a-zA-Z._-]{0,63}$/D', $value) ? $value : '';
    }

    private static function current(Store $store, array $input): array
    {
        $state = $store->state();
        $version = $state['publication'];
        if (!(int)$state['enabled'] || !preg_match('/^[0-9a-f]{32}$/D', $version)) {
            throw new Fault('SERVICE_UNAVAILABLE', '资料库尚未开放', 503);
        }
        if (($input['dataVersion'] ?? $version) !== $version) {
            throw new Fault('DATA_VERSION_EXPIRED', '资料已更新，请重新查询', 409);
        }
        $release = $store->release($version);
        if ($release['status'] !== 'published') throw new Fault('SERVICE_UNAVAILABLE', '资料尚未发布', 503);
        return $release;
    }

    private static function card(array $row): array
    {
        $summary = self::text($row['summary'] ?? '', 320);
        if ($summary === '') {
            $badges = array_map(fn($badge) => self::text($badge, 60), array_slice($row['badges'] ?? [], 0, 4));
            $summary = implode(' · ', array_filter($badges));
        }
        return ['type'=>$row['kind'], 'id'=>(string)$row['id'], 'title'=>self::text($row['name'], 200) ?: '#'.$row['id'], 'summary'=>$summary];
    }

    public static function records(array $input, ?Store $store = null): array
    {
        self::check($input, ['type','keyword','page','pageSize','dataVersion']);
        $type = $input['type'] ?? 'all';
        $keyword = (string)($input['keyword'] ?? '');
        if (strlen($keyword) > 320 || !mb_check_encoding($keyword, 'UTF-8')) self::invalid();
        $keyword = trim(Store::normalize($keyword));
        if (!in_array($type, [...self::TYPES, 'all'], true) || mb_strlen($keyword) > 80 ||
            ($type === 'all' && $keyword === '')) self::invalid();
        $page = self::positive((string)($input['page'] ?? '1'), 10000);
        $pageSize = self::positive((string)($input['pageSize'] ?? '12'), 50);
        $store ??= Store::live();
        return $store->readSnapshot(function () use ($store, $input, $type, $keyword, $page, $pageSize) {
            $version = self::current($store, $input)['id'];
            $where = 'publication=? AND '.self::MOBILE_IDS;
            $args = [$version];
            if ($type === 'all') {
                $where .= ' AND kind IN (?,?,?,?)';
                array_push($args, ...self::TYPES);
            } else {
                $where .= ' AND kind=?';
                $args[] = $type;
            }
            if (preg_match('/^#?([0-9]+)$/D', $keyword, $m)) {
                $where .= ' AND game_id=?';
                $args[] = strlen($m[1]) > 15 ? -1 : (int)$m[1];
            } elseif ($keyword !== '') {
                $where .= " AND search_name LIKE ? ESCAPE '!'";
                $args[] = '%'.strtr($keyword, ['!'=>'!!', '%'=>'!%', '_'=>'!_']).'%';
            }
            $total = (int)$store->sql('SELECT COUNT(*) FROM {snapshot} WHERE '.$where, $args)->fetchColumn();
            $order = $type !== 'all' ? 'game_id' : "CASE kind WHEN 'item' THEN 0 WHEN 'quest' THEN 1 WHEN 'npc' THEN 2 ELSE 3 END, game_id";
            if ($keyword !== '') {
                $order = 'CASE WHEN name_key=? THEN 0 ELSE 1 END, '.$order;
                $args[] = $keyword;
            }
            $stmt = $store->sql("SELECT payload FROM {snapshot} WHERE $where ORDER BY $order LIMIT $pageSize OFFSET ".(($page-1)*$pageSize), $args);
            $rows = [];
            while (($payload = $stmt->fetchColumn()) !== false) $rows[] = self::card(Store::decode($payload));
            return ['rows'=>$rows, 'total'=>$total, 'page'=>$page, 'pageSize'=>$pageSize,
                'hasMore'=>$page*$pageSize < $total, 'dataVersion'=>$version];
        });
    }

    public static function detail(array $input, ?Store $store = null): ?array
    {
        self::check($input, ['type','id','dataVersion']);
        $type = $input['type'] ?? '';
        $id = (string)($input['id'] ?? '');
        if (!in_array($type, self::TYPES, true)) self::invalid();
        Store::identity($type, $id);
        if (strlen($id) > 12) self::invalid();
        $store ??= Store::live();
        return $store->readSnapshot(function () use ($store, $input, $type, $id) {
            $release = self::current($store, $input);
            $version = $release['id'];
            $payload = $store->sql('SELECT payload FROM {snapshot} WHERE publication=? AND kind=? AND game_id=?',
                [$version, $type, $id])->fetchColumn();
            if ($payload === false) return null;
            $row = Store::decode($payload);
            $manifest = Store::decode($release['manifest']);
            $build = self::build($manifest['sourceBuilds'][$type] ?? null) ?: self::build($manifest['gameBuild'] ?? null);
            $fields = [];
            $remaining = 32000;
            $append = static function ($label, $value) use (&$fields, &$remaining) {
                if ($remaining <= 0) return;
                $label = self::text($label, 64);
                $value = self::text($value, min(8000, $remaining));
                if ($label !== '' && $value !== '') {
                    // Several published sources/notices can share one label.
                    if (isset($fields[$label])) {
                        $fields[$label]['value'] = self::text($fields[$label]['value']."\n".$value, 8000);
                    } elseif (count($fields) < 32) {
                        $fields[$label] = ['label'=>$label, 'value'=>$value];
                    }
                    $remaining -= mb_strlen($value);
                }
            };
            foreach ($row['facts'] as $fact) $append($fact['label'], $fact['value']);
            foreach ($row['sections'] as $section) $append($section['title'], $section['text']);
            foreach ($row['notices'] as $note) $append('提示', $note);
            foreach ($row['sources'] as $source) $append('来源', $source['name']);
            return self::card($row) + ['dataVersion'=>$version, 'version'=>$build ?: $version,
                'fields'=>array_values($fields), 'related'=>self::relations($store, $version, $row),
                'dungeons'=>self::dungeons($store, $version, $type, $id)];
        });
    }

    /** Resolve targets against the very same snapshot. Never echo imported titles for hidden or missing rows. */
    private static function relations(Store $store, string $version, array $row): array
    {
        $wanted = [];
        foreach (Store::RELATIONS[$row['kind']] as $group) {
            foreach ($row['relations'][$group] ?? [] as $link) {
                $type = $link['kind'];
                $id = (string)$link['id'];
                if (strlen($id) > 12 || !in_array($type, self::TYPES, true) || ($type === $row['kind'] && $id === (string)$row['id'])) continue;
                $wanted[$type][$id][] = Store::TITLES[$group];
                if (count($wanted[$type]) >= 80) break;
            }
        }
        $related = [];
        foreach ($wanted as $type => $ids) {
            $params = implode(',', array_fill(0, count($ids), '?'));
            $stmt = $store->sql("SELECT payload FROM {snapshot} WHERE publication=? AND kind=? AND game_id IN ($params) ORDER BY game_id",
                [$version, $type, ...array_keys($ids)]);
            while (($payload = $stmt->fetchColumn()) !== false) {
                $card = self::card(Store::decode($payload));
                $related[] = $card + ['relation'=>implode(' · ', $ids[$card['id']])];
                if (count($related) >= 80) return $related;
            }
        }
        return $related;
    }

    /** Dungeons hold the outgoing links; use published IDs only, not imported web paths. */
    private static function dungeons(Store $store, string $version, string $type, string $id): array
    {
        $group = ['item'=>'loot', 'npc'=>'bosses', 'quest'=>'quests'][$type] ?? null;
        if (!$group) return [];
        $rows = $store->sql("SELECT payload FROM {snapshot} WHERE publication=? AND kind='dungeon' AND ".self::MOBILE_IDS.' ORDER BY game_id LIMIT 256', [$version]);
        $dungeons = [];
        while (($payload = $rows->fetchColumn()) !== false) {
            $row = Store::decode($payload);
            foreach ($row['relations'][$group] ?? [] as $target) {
                if ($target['kind'] === $type && (string)$target['id'] === $id) {
                    $dungeons[] = ['id'=>(string)$row['id'], 'title'=>self::text($row['name'])];
                    if (count($dungeons) >= 40) return $dungeons;
                    break;
                }
            }
        }
        return $dungeons;
    }

    public static function version(?Store $store = null, array $features = []): array
    {
        $store ??= Store::live();
        return $store->readSnapshot(function () use ($store, $features) {
            $counts = array_fill_keys(self::TYPES, 0);
            $version = $build = $date = '';
            if ($features['library'] ?? true) {
                try {
                    $release = self::current($store, []);
                    $version = $release['id'];
                    $build = self::build(Store::decode($release['manifest'])['gameBuild'] ?? null);
                    $date = self::text($release['created_at'], 32);
                    $rows = $store->sql('SELECT kind,COUNT(*) AS n FROM {snapshot} WHERE publication=? AND '.self::MOBILE_IDS.' GROUP BY kind', [$version]);
                    foreach ($rows as $row) if (isset($counts[$row['kind']])) $counts[$row['kind']] = (int)$row['n'];
                } catch (Fault $fault) {
                    if (!in_array($fault->status, [409,503], true)) throw $fault;
                }
            }
            $talents = ($features['talent'] ?? true) ? self::talentCatalog($store) : null;
            return ['recordsAvailable'=>array_sum($counts)>0, 'dataVersion'=>$version, 'gameBuild'=>$build,
                'publishedAt'=>$date, 'counts'=>$counts, 'talentsAvailable'=>$talents !== null,
                'talentBuild'=>$talents['build'] ?? '', 'talentVersion'=>$talents['revision'] ?? ''];
        });
    }

    public static function talents(array $input, ?Store $store = null): ?array
    {
        self::check($input, ['classId','build','revision']);
        $token = $input['classId'] ?? '';
        if (!in_array($token, self::CLASSES, true)) self::invalid();
        foreach (['build','revision'] as $key) {
            if (self::build($input[$key] ?? null) === '') self::invalid();
        }
        if (!self::talentBuild($input['build'])) self::invalid();
        $store ??= Store::live();
        return $store->readSnapshot(function () use ($store, $input, $token) {
            $catalog = self::talentCatalog($store);
            if (!$catalog) return null;
            foreach (['build','revision'] as $key) {
                if (isset($input[$key]) && $input[$key] !== $catalog[$key]) {
                    throw new Fault('DATA_VERSION_EXPIRED', '天赋资料已更新，请重新查询', 409);
                }
            }
            if (!isset($catalog['classes'][$token])) return null;
            return ['build'=>$catalog['build'], 'revision'=>$catalog['revision'], 'data'=>$catalog['classes'][$token]];
        });
    }

    private static function talentBuild(string $build): bool
    {
        return (bool)preg_match('/^[0-9]{1,4}(\.[0-9]{1,9}){1,5}$/D', $build);
    }

    /** Only published data documents. Never resolve a caller-supplied URL, file or path. */
    private static function nativeDoc(Store $store, string $path): ?array
    {
        $packed = $store->sql("SELECT published FROM {native} WHERE id=? AND path=? AND kind='data'",
            [hash('sha256', $path), $path])->fetchColumn();
        if (!$packed || strlen($packed) > 400000) return null;
        $raw = base64_decode($packed, true);
        if (!$raw) return null;
        $json = @gzdecode($raw, 1000000);
        if (!$json) return null;
        $value = json_decode($json, true, 32);
        return is_array($value) ? $value : null;
    }

    /**
     * Native content is optional, separate from game snapshots. A disabled,
     * missing or incomplete publication is not a remote talent service. Only
     * public values contribute to the revision; draft saves must not invalidate it.
     */
    private static function talentCatalog(Store $store): ?array
    {
        try {
            if (!(int)$store->state()['enabled'] || !(int)(new NativeContent($store))->state()['enabled']) return null;
            $catalog = self::nativeDoc($store, '/data/talent-catalog.json');
            $build = self::build($catalog['build'] ?? null);
            $classes = $catalog['classes'] ?? [];
            if (!self::talentBuild($build) || !is_array($classes) || !$classes || count($classes) > count(self::CLASSES)) return null;
            $published = [];
            foreach ($classes as $meta) {
                $token = $meta['token'] ?? '';
                $path = $meta['path'] ?? '';
                if (!in_array($token, self::CLASSES, true) || isset($published[$token]) || !is_string($path) ||
                    !preg_match('~^/data/talents/'.preg_quote($build, '~').'/'.$token.'\.[a-f0-9]{16}\.json$~D', $path)) return null;
                $doc = self::nativeDoc($store, $path);
                if (($doc['build'] ?? null) !== $build || ($doc['token'] ?? null) !== $token) return null;
                $value = self::talentClass($meta, $doc);
                if (!$value) return null;
                $published[$token] = $value;
            }
            return ['build'=>$build, 'revision'=>hash('sha256', Store::json($published)), 'classes'=>$published];
        } catch (PDOException $e) {
            // Older installations need not have the optional NativeContent tables.
            if ($e->getCode() === '42S02' || str_contains($e->getMessage(), 'no such table')) return null;
            throw $e;
        }
    }

    /** Mirror the mini-program talent-data projection, without links, icons or source metadata. */
    private static function talentClass(array $meta, array $doc): ?array
    {
        if (!is_int($meta['id'] ?? null) || $meta['id'] <= 0 || !is_array($meta['trees'] ?? null) ||
            count($meta['trees']) !== 3 || !is_array($doc['talents'] ?? null) ||
            !$doc['talents'] || count($doc['talents']) > 150 || !is_array($doc['arrows'] ?? null) ||
            count($doc['arrows']) > 300 || !is_array($doc['recommendations'] ?? null) ||
            count($doc['recommendations']) > 50) return null;
        $name = self::text($meta['name'] ?? null, 64);
        $trees = [];
        foreach ($meta['trees'] as $tree) $trees[] = self::text($tree['name'] ?? null, 64);
        if ($name === '' || in_array('', $trees, true)) return null;
        $talents = $arrows = $recommendations = $ranksById = [];
        foreach ($doc['talents'] as $talent) {
            $node = [];
            foreach (['id','tree','row','column','pointsInTreeRequired','maxRank'] as $key) {
                if (!is_int($talent[$key] ?? null) || $talent[$key] < 0) return null;
                $node[$key] = $talent[$key];
            }
            if (!$node['id'] || isset($ranksById[$node['id']]) || $node['tree'] > 2 ||
                $node['row'] < 1 || $node['row'] > 7 || $node['column'] < 1 || $node['column'] > 4 ||
                $node['maxRank'] < 1 || $node['maxRank'] > 20 || !is_array($talent['ranks'] ?? null) ||
                count($talent['ranks']) !== $node['maxRank']) return null;
            $node['name'] = self::text($talent['name'] ?? null);
            $node['ranks'] = [];
            foreach ($talent['ranks'] as $rank) $node['ranks'][] = self::text($rank, 2048);
            if ($node['name'] === '' || in_array('', $node['ranks'], true)) return null;
            $ranksById[$node['id']] = $node['maxRank'];
            $talents[] = $node;
        }
        foreach ($doc['arrows'] as $arrow) {
            if (($arrow['required'] ?? false) !== true) continue;
            $from = $arrow['from'] ?? null;
            $to = $arrow['to'] ?? null;
            if (!is_int($from) || !is_int($to) || $from === $to || !isset($ranksById[$from], $ranksById[$to])) return null;
            $arrows[] = ['from'=>$from, 'to'=>$to, 'required'=>true];
        }
        foreach ($doc['recommendations'] as $plan) {
            $id = self::build($plan['id'] ?? null);
            $title = self::text($plan['name'] ?? null);
            $group = $plan['group'] ?? null;
            if ($id === '' || $title === '' || !in_array($group, ['max','leveling'], true) ||
                !is_array($plan['split'] ?? null) || count($plan['split']) !== 3 ||
                !is_array($plan['steps'] ?? null) || count($plan['steps']) > 150) return null;
            $split = [];
            foreach ($plan['split'] as $amount) {
                if (!is_int($amount) || $amount < 0) return null;
                $split[] = $amount;
            }
            $steps = [];
            foreach ($plan['steps'] as $step) {
                $nodeId = $step[0] ?? null;
                $points = $step[1] ?? null;
                if (!is_int($nodeId) || !isset($ranksById[$nodeId]) || !is_int($points) ||
                    $points < 1 || $points > $ranksById[$nodeId]) return null;
                $steps[] = [$nodeId, $points];
            }
            $recommendations[] = ['id'=>$id, 'name'=>$title, 'group'=>$group,
                'role'=>self::text($plan['role'] ?? ''), 'split'=>$split, 'steps'=>$steps];
        }
        return ['id'=>$meta['id'], 'token'=>$meta['token'], 'name'=>$name, 'trees'=>$trees, 'build'=>$doc['build'],
            'count'=>count($talents), 'plans'=>count($recommendations), 'talents'=>$talents,
            'arrows'=>$arrows, 'recommendations'=>$recommendations];
    }
}
