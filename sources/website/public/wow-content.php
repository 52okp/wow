<?php
declare(strict_types=1);
require_once __DIR__.'/_wow/GuideClient.php';
require_once __DIR__.'/_wow/GuidePanels.php';
header('Cache-Control: private, no-store');header('X-Wow-Release: astra-6.3');header('X-Content-Type-Options: nosniff');
function nativeEscape(mixed $v): string{return htmlspecialchars((string)$v,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');}
function nativeMedia(mixed $value,string $backend): mixed
{
    if(is_array($value)){foreach($value as &$v)$v=nativeMedia($v,$backend);return $value;}
    return is_string($value)&&preg_match('~^/(?:upload|uploads)/~',$value)?$backend.$value:$value;
}
function nativeError(int $status): never
{
    require_once __DIR__.'/_wow/VisitorError.php';
    showVisitorError($status);
}
try{
    if(!in_array($_SERVER['REQUEST_METHOD']??'GET',['GET','HEAD'],true))nativeError(405);
    $path=rawurldecode(parse_url($_SERVER['REQUEST_URI']??'/',PHP_URL_PATH)?:'/');
    if(!preg_match('~^/[a-zA-Z0-9_./-]*$~D',$path)||str_contains($path,'..')||str_contains($path,'//'))nativeError(404);
    // Keep native task records and existing bespoke pages on their original handlers.
    if(preg_match('~^/quests/([a-z0-9]+(?:-[a-z0-9]+)*)/$~D',$path,$match)
        && !in_array($match[1],['sleeping-bag','first-mount','paladin-warhorse','page','index'],true)){
        $questSlug=$match[1];
        require __DIR__.'/guides/index.php';
        exit;
    }
    $client=new WebsiteGuideClient(__DIR__,'native');
    $aliases=['talents'=>'/tools/talent-calc/','class-food'=>'/class-food/paladin/','auction'=>'/ah/'];
    if(preg_match('~^/([a-z0-9-]+)\.html$~D',$path,$alias)){header('Location: '.($aliases[$alias[1]]??'/'.$alias[1].'/'),true,true,308);exit;}
    if(in_array($path,['/talents/','/class-food/'],true)){header('Location: '.$aliases[trim($path,'/')],true,true,308);exit;}
    if($path==='/record/'){$kind=$_GET['kind']??'';$id=$_GET['id']??'';if(!is_string($kind)||!is_string($id)||!in_array($kind,['item','spell','npc','quest','dungeon'],true)||!preg_match('/^[1-9][0-9]{0,14}$/D',$id))nativeError(404);header('Location: /'.($kind==='dungeon'?'dungeons':$kind).'/'.$id.'/',true,true,308);exit;}
    $isData=str_starts_with($path,'/data/');
    if(!$isData&&!str_ends_with($path,'/')){header('Location: '.$path.'/',true,true,308);exit;}
    if($isData){$data=$client->request('native-content',['path'=>$path])['data'];header('Content-Type: application/json; charset=UTF-8');echo json_encode(nativeMedia($data['value'],$client->backend),JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);exit;}
    if($path==='/native-sitemap/'){
        $page=max(1,(int)($_GET['page']??1));$data=$client->request('native-sitemap',['page'=>(string)$page])['data'];header('Content-Type: application/xml; charset=UTF-8');
        if(!isset($_GET['page'])){echo '<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';for($i=1;$i<=ceil($data['total']/$data['pageSize']);$i++)echo '<sitemap><loc>'.nativeEscape($client->site.'/native-sitemap/?page='.$i).'</loc></sitemap>';echo '<sitemap><loc>'.nativeEscape($client->site.'/guides/sitemap.php').'</loc></sitemap></sitemapindex>';exit;}
        echo '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';foreach($data['list'] as $row)echo '<url><loc>'.nativeEscape($client->site.$row['path']).'</loc></url>';if($page===1)foreach($data['tools']??[] as $tool)echo '<url><loc>'.nativeEscape($client->site.$tool).'</loc></url>';echo '</urlset>';exit;
    }
    $params=['path'=>$path];
    if ($path==='/search/') {
        $q=is_string($_GET['q']??null)?mb_substr(trim($_GET['q']),0,100):'';
        $page=max(1,min(10000,(int)($_GET['page']??1)));
        $params+=['q'=>$q,'page'=>(string)$page];
    }
    $response=$client->request('native-content',$params,true);
    $data=$response['data']['value'];
    $templates=__DIR__.'/_wow/templates/';
    $routes=require $templates.'routes.php';
    $template=$routes['pages'][$path]??$routes['default'];
    if(preg_match('~^/(item|spell|npc|quest)/[1-9][0-9]*/$~D',$path,$detail))$template=$routes['records'][$detail[1]];
    if(!is_string($template)||!preg_match('/^[a-f0-9]{64}$/D',$template)||!is_file($templates.$template.'.php'))nativeError(503);
    $shell=require $templates.$template.'.php';$main=$data['main'];
    $main=preg_replace_callback('~((?:src|href|poster)=["\'])(/(?:upload|uploads)/[^"\']+)(["\'])~i',fn($m)=>$m[1].nativeEscape($client->backend).$m[2].$m[3],$main);
    if($path==='/search/'){
        $results=$response['searchResults']??$client->request('native-search',['q'=>$q,'page'=>(string)$page])['data'];
        $main='<main class="content-width search-page"><h1>站内搜索</h1><form class="search-form" action="/search/"><label for="native-q">关键词</label><input id="native-q" name="q" value="'.nativeEscape($q).'" placeholder="输入名称或编号"><button class="search-button">搜索</button></form><p>共 '.(int)$results['total'].' 个结果</p><ul class="search-results">';
        foreach($results['list'] as $row)$main.='<li><a href="'.nativeEscape($row['path']).'">'.nativeEscape($row['title']).'</a><p>'.nativeEscape($row['description']).'</p></li>';
        $main.='</ul><nav>';foreach(['上一页'=>$page-1,'下一页'=>$page+1] as $label=>$p)if($p>=1&&($p-1)*30<$results['total'])$main.='<a class="search-button" href="?'.nativeEscape(http_build_query(['q'=>$q,'page'=>$p])).'">'.$label.'</a> ';$main.='</nav></main>';
        // Remove the old Pagefind bootstrap and reload-query reset; the new search is server rendered.
        $shell=preg_replace_callback('~<script\b[^>]*>[\s\S]*?</script>~i',function($m){
            if(str_contains($m[0],'getEntriesByType')&&str_contains($m[0],'searchParams'))return '';
            if(preg_match('~src=["\']/assets/([a-zA-Z0-9_.-]+\.js)["\']~',$m[0],$src)){$file=__DIR__.'/assets/'.$src[1];if(is_file($file)&&str_contains(file_get_contents($file),'data-search-view'))return '';}
            return $m[0];
        },$shell);
    }
    $mode=json_decode((string)@file_get_contents(__DIR__.'/data-source.json'),true);
    $showGuides=($mode['guides']['enabled']??false)===true;
    if($showGuides && !empty($response['guideSections']['routes'])){
        require_once __DIR__.'/_wow/QuestView.php';
        $main=QuestView::cards($main,$path,$response['guideSections']['routes'],$client);
        $shell=str_replace('</head>','<link rel="stylesheet" href="/quest-route.css?v=1"></head>',$shell);
    }
    if($showGuides)$main=GuidePanels::decorate($main,$path,$response['guideSections']??[]);
    // The native response supplies <main>; put the homepage-only banner in that fragment.
    if($path==='/' && !str_contains($main,'id="wow-xiaolong-promo"')){
        $foodAnchor = '~<section\b[^>]*\saria-labelledby=(?:"home-class-food-title"|\'home-class-food-title\')(?=\s|>)[^>]*>~i';
        $anchorCount = preg_match_all($foodAnchor,$main,$foodMatches,PREG_OFFSET_CAPTURE);
        $headEnd = strripos($shell,'</head>');
        if($anchorCount===1 && $headEnd!==false){
            $banner = <<<'XIAOLONG_HTML'
<section id="wow-xiaolong-promo" aria-label="小龙攻略书">
  <img class="wow-xl-desktop" src="/images/xiaolong-promo/xiaolong-banner-v2.webp" width="2048" height="546" loading="lazy" decoding="async" alt="小龙攻略书：用微信小程序查物品、看任务路线、试天赋加点">
  <details class="wow-xl-mobile">
    <summary>
      <strong>小龙攻略书</strong>
      <span>用微信小程序查物品、看任务路线、试天赋加点</span>
      <span class="wow-xl-expand">小程序码</span>
    </summary>
    <div class="wow-xl-code">
      <a href="/images/xiaolong-promo/xiaolong-wechat-code.jpg" aria-label="打开小龙攻略书小程序码原图">
        <img src="/images/xiaolong-promo/xiaolong-wechat-code.jpg" width="344" height="344" loading="lazy" decoding="async" alt="小龙攻略书微信小程序码">
      </a>
      <small>微信内长按识别，也可以点开原图。</small>
    </div>
  </details>
</section>
XIAOLONG_HTML;
            $promoStyle = <<<'XIAOLONG_CSS'
<style id="wow-xiaolong-promo-css">
#wow-xiaolong-promo{width:100%;margin:1.25rem auto}
#wow-xiaolong-promo .wow-xl-desktop{display:block;width:100%;height:auto}
#wow-xiaolong-promo .wow-xl-mobile{display:none}
@media(max-width:767px){
  #wow-xiaolong-promo .wow-xl-desktop{display:none}
  #wow-xiaolong-promo .wow-xl-mobile{display:block;border:1px solid #d7bd8b;border-radius:.85rem;background:#f8edd6;color:#352819}
  #wow-xiaolong-promo summary{display:flex;flex-direction:column;align-items:flex-start;gap:.35rem;padding:1rem 1.1rem;cursor:pointer}
  #wow-xiaolong-promo summary::-webkit-details-marker{display:none}
  #wow-xiaolong-promo summary strong{font-size:1.15rem;line-height:1.3}
  #wow-xiaolong-promo summary span{line-height:1.5}
  #wow-xiaolong-promo .wow-xl-expand{display:inline-flex;gap:.45rem;align-items:center;margin-top:.15rem;border:1px solid #ba955a;border-radius:1rem;background:#fff9eb;padding:.2rem .65rem;font-size:.9rem}
  #wow-xiaolong-promo .wow-xl-expand::after{content:"▾"}
  #wow-xiaolong-promo details[open] .wow-xl-expand::after{content:"▴"}
  #wow-xiaolong-promo .wow-xl-code{display:flex;flex-direction:column;align-items:center;gap:.5rem;padding:0 1rem 1rem;text-align:center}
  #wow-xiaolong-promo .wow-xl-code a{display:block;max-width:100%;width:12rem}
  #wow-xiaolong-promo .wow-xl-code img{display:block;max-width:100%;height:auto}
}
</style>
XIAOLONG_CSS;
            $main = substr_replace($main,$banner."\n",$foodMatches[0][0][1],0);
            $shell = substr_replace($shell,$promoStyle."\n",$headEnd,0);
        }
    }
    $shell=preg_replace_callback('~<main\b[\s\S]*?</main>~i',fn()=>$main,$shell,1);
    $shell=preg_replace_callback('~<title>[\s\S]*?</title>~i',fn()=>'<title>'.nativeEscape($data['title']).' - 魔兽世界无限</title>',$shell,1);
    $shell=preg_replace('~<meta\b[^>]*name=["\']description["\'][^>]*>|<link\b[^>]*rel=["\']canonical["\'][^>]*>|<script\b[^>]*type=["\']application/ld\+json["\'][^>]*>[\s\S]*?</script>~i','',$shell);
    if($path!=='/search/')$shell=preg_replace('~<meta\b[^>]*name=["\']robots["\'][^>]*>~i','',$shell);
    $seo='<meta name="description" content="'.nativeEscape($data['description']??'').'"><link rel="canonical" href="'.nativeEscape($client->site.$path).'"><link rel="alternate" hreflang="zh-CN" href="'.nativeEscape($client->site.$path).'">';
    if($path==='/search/')$seo.='<meta name="robots" content="noindex,follow">';
    $shell=preg_replace('~<meta\b[^>]*property=["\']og:(?:title|description|url)["\'][^>]*>~i','',$shell);
    $seo.='<meta property="og:title" content="'.nativeEscape($data['title']).'"><meta property="og:description" content="'.nativeEscape($data['description']??'').'"><meta property="og:url" content="'.nativeEscape($client->site.$path).'">';
    $seo.='<script type="application/ld+json">'.json_encode(['@context'=>'https://schema.org','@type'=>'WebPage','name'=>$data['title'],'description'=>$data['description']??'','url'=>$client->site.$path],JSON_HEX_TAG|JSON_HEX_AMP|JSON_HEX_APOS|JSON_HEX_QUOT|JSON_THROW_ON_ERROR).'</script>';
    $shell=str_replace('</head>',$seo.'</head>',$shell);
    $settings=$client->settingsFor($response);
    $settingsJson=json_encode($settings,JSON_HEX_TAG|JSON_HEX_AMP|JSON_HEX_APOS|JSON_HEX_QUOT|JSON_THROW_ON_ERROR);
    $shell=str_replace('</head>','<script id="wow-site-settings" type="application/json">'.$settingsJson.'</script><script type="module" src="/wow-site-settings.js"></script></head>',$shell);
    if(!str_contains($shell,'/wow-guides-widget.js'))$shell=str_replace('</head>','<link rel="stylesheet" href="/wow-guides.css"><script type="module" src="/wow-guides-widget.js"></script></head>',$shell);
    if($showGuides)$shell=GuidePanels::shell($shell);
    $shell=str_replace('/assets/','/native-assets/',$shell);
    // Compatibility for the already-built inline food filter. Fresh builds contain this fix.
    $shell=preg_replace_callback('~<script\b[^>]*>[\s\S]*?</script>~i',fn($m)=>str_contains($m[0],'data-food-status')?str_replace('queueMicrotask(','setTimeout(',$m[0]):$m[0],$shell);
    header('Content-Type: text/html; charset=UTF-8');echo $shell;
}catch(GuideRequestError $e){nativeError($e->status);}
catch(Throwable $e){error_log('native website: '.get_class($e));nativeError(503);}
