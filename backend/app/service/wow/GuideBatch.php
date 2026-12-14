<?php
declare(strict_types=1);
namespace app\service\wow;

/** Each upload creates at most one guide. Never take ids, revisions or publication state from a file. */
final class GuideBatch
{
    public static function parse(string $ext, string $raw, string $metadata): array
    {
        if ($ext === 'json') {
            if (strlen($raw)>262144) throw new Fault('INVALID_ARGUMENT','任务 JSON 不能超过 256 KB');
            $guide=QuestRoute::import($raw);
            if (!$guide['quest']['steps']) throw new Fault('INVALID_ARGUMENT','任务攻略没有步骤');
            return $guide;
        }
        if (!in_array($ext,['html','htm'],true)) throw new Fault('INVALID_ARGUMENT','请选择 HTML 或任务 JSON');
        $guide=GuideHtml::parse($raw);
        if ($guide['title']==='') throw new Fault('INVALID_ARGUMENT','请先补充文章标题');
        // Only the locally extracted tags and related paths can supplement HTML.
        if (strlen($metadata)>16384) throw new Fault('INVALID_ARGUMENT','标签和关联路径过长');
        try { $fields=Store::decode($metadata); }
        catch (\JsonException|\TypeError $e) { throw new Fault('INVALID_ARGUMENT','标签和关联路径格式错误'); }
        foreach (['tags','paths'] as $key) {
            $values=$fields[$key]??[];
            if (!is_array($values)||!array_is_list($values)) throw new Fault('INVALID_ARGUMENT','标签和关联路径应为列表');
            $guide[$key]=$values;
        }
        return $guide;
    }

    /** Called under Store's save lock, so a retry cannot overwrite an edit or create a second copy. */
    public static function checkNew(Store $store, string $title): void
    {
        $key=Store::normalize($title);
        $rows=$store->sql("SELECT g.title,COALESCE(NULLIF(p.live,''),g.published) AS entry
            FROM {guide} g LEFT JOIN {guideprofile} p ON p.id=g.id");
        while ($row=$rows->fetch(\PDO::FETCH_ASSOC)) {
            if (Store::normalize($row['title'])===$key ||
                ($row['entry']!=='{}' && Store::normalize(Store::decode($row['entry'])['title']??'')===$key)) {
                throw new Fault('DUPLICATE_GUIDE','同名草稿或已发布文章已存在');
            }
        }
    }
}
