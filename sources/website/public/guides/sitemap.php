<?php
declare(strict_types=1);
require dirname(__DIR__).'/_wow/GuideClient.php';
require_once dirname(__DIR__).'/_wow/GuidePanels.php';
header('Content-Type: application/xml; charset=utf-8');header('Cache-Control: private, no-store');header('X-Content-Type-Options: nosniff');
try{
    if(($_SERVER['REQUEST_METHOD']??'GET')!=='GET'||$_GET)throw new GuideRequestError(400,'请求无效');
    $client=new WebsiteGuideClient(dirname(__DIR__));$rows=$client->request('guide-sitemap')['data']['list'];
    echo '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';
    foreach($rows as $r)echo '<url><loc>'.htmlspecialchars($client->site.GuidePanels::url($r),ENT_XML1|ENT_QUOTES,'UTF-8').'</loc><lastmod>'.htmlspecialchars($r['publishedAt'],ENT_XML1|ENT_QUOTES,'UTF-8').'</lastmod></url>';
    echo '</urlset>';
}catch(Throwable $e){http_response_code($e instanceof GuideRequestError?$e->status:503);echo '<?xml version="1.0" encoding="UTF-8"?><error>Guide sitemap unavailable</error>';}
