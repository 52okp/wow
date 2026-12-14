<?php
declare(strict_types=1);
namespace app\service;

/** Prevent a successful update with an incomplete SPA or missing editor. */
final class ConsoleHealth
{
    public static function check(string $root): void
    {
        $public=$root.'/public';$entry=$public.'/static/console/index.html';
        if(!is_file($entry))throw new \RuntimeException('Vben 管理界面入口缺失');
        $html=(string)file_get_contents($entry);
        if(!str_contains($html,'type="module"'))throw new \RuntimeException('Vben 管理界面入口无效');
        preg_match_all('~(?:src|href)="(/static/console/[^"?]+)(?:\?[^" ]*)?"~',$html,$matches);
        if(count($matches[1])<2)throw new \RuntimeException('Vben 管理界面资源清单无效');
        foreach($matches[1] as $asset)if(str_contains($asset,'..')||!is_file($public.$asset))throw new \RuntimeException('Vben 管理界面资源缺失：'.basename($asset));
        foreach(['/static/plugs/editor/index.js','/static/plugs/editor/css/style.css'] as $asset)if(!is_file($public.$asset))throw new \RuntimeException('富文本编辑器资源缺失');
    }
}
