<?php
declare(strict_types=1);

namespace app\service\wow;

final class MiniHome
{
    private static function cards(array $settings, Store $s): array
    {
        $guides = $settings['features']['guides']
            ? MiniGuides::home(array_column($settings['recommendations'], 'id'), MiniSettings::MAX_RECOMMENDATIONS, $s)
            : ['recommendations'=>[], 'latest'=>[]];
        return [
            'recommendations' => array_map(static fn(array $row): array => [
                'type'=>'guide', 'id'=>$row['id'], 'title'=>$row['title'], 'summary'=>$row['summary'],
                'kind'=>$row['kind'], 'published'=>true
            ], $guides['recommendations']),
            'latest' => $guides['latest'],
            'features' => $settings['features'],
            'versions' => $settings['versions'],
        ];
    }

    public static function get(?Store $store = null): array
    {
        $s = $store ?? Store::live();
        $settings = MiniSettings::read($s);
        if (!$settings['enabled']) throw new Fault('SERVICE_UNAVAILABLE', '小程序接口未开放', 503);
        return self::cards($settings, $s);
    }

    /** Admin preview ignores independent deployment/channel switches, never the actual publication rules. */
    public static function dashboard(?Store $store = null): array
    {
        $s = $store ?? Store::live();
        $settings = MiniSettings::read($s);
        $contentEnabled = (bool)$s->state()['enabled'];
        $status = [
            'enabled'=>$settings['enabled'],
            'publicEnabled'=>(bool)config('mini.public_enabled', false),
            'updatedAt'=>$settings['updatedAt'],
            'contentEnabled'=>$contentEnabled,
            'guidesAvailable'=>false,
            'approvedRecommendations'=>0,
        ];
        $preview = [];
        if ($contentEnabled && $settings['features']['guides']) {
            try {
                $preview = self::cards($settings, $s)['recommendations'];
                $status['guidesAvailable'] = true;
                $status['approvedRecommendations'] = count(array_intersect(
                    array_column($settings['recommendations'], 'id'), array_column($preview, 'id')
                ));
            } catch (\Throwable $e) {
                // An unreadable guide must not prevent an operator from disabling the channel.
            }
        }
        try {
            $snapshot = MiniData::version($s, $settings['features']);
        } catch (\Throwable $e) {
            // Distinguish an unavailable projection from a healthy, empty one.
            $snapshot = null;
        }
        unset($settings['updatedAt']);
        return [
            'settings'=>$settings, 'status'=>$status, 'snapshot'=>$snapshot,
            'preview'=>$preview, 'stats'=>MiniSettings::stats($s),
        ];
    }
}
