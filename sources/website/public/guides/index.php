<?php
declare(strict_types=1);
require_once dirname(__DIR__).'/_wow/GuideClient.php';
require_once dirname(__DIR__).'/_wow/GuidePanels.php';
header('Content-Type: text/html; charset=utf-8');header('Cache-Control: private, no-store');header('X-Wow-Release: astra-6.3');header('X-Content-Type-Options: nosniff');header('Referrer-Policy: strict-origin-when-cross-origin');
function esc(mixed $s):string{return htmlspecialchars((string)$s,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');}
function guideUrl(array $params=[]):string{return '/guides/'.($params?'?'.http_build_query($params):'');}
$title='攻略中心';$description='魔兽世界无限攻略与玩法指南';$canonical='';$content='';$status=200;$structured='';
try{
    if(!in_array($_SERVER['REQUEST_METHOD']??'GET',['GET','HEAD'],true))throw new GuideRequestError(405,'只允许 GET');
    if(!isset($questSlug))foreach($_GET as $k=>$v)if(!in_array($k,['id','q','category','page','tag'],true)||!is_string($v)||strlen($v)>500)throw new GuideRequestError(400,'查询参数无效');
    $client=new WebsiteGuideClient(dirname(__DIR__));$id=isset($questSlug)?substr(hash('sha256','wow-quest-v1/'.$questSlug),0,32):($_GET['id']??'');
    if($id!==''){
        if(!isset($questSlug)&&count($_GET)!==1)throw new GuideRequestError(400,'攻略详情参数无效');
        $response=$client->request('guides/'.$id,[],true);$row=$response['data'];$title=$row['title'];$description=$row['summary'];$canonical=$client->site.GuidePanels::url($row);
        if(isset($questSlug)&&($row['quest']['slug']??'')!==$questSlug)throw new GuideRequestError(404,'无此任务攻略');
        if(!isset($questSlug)&&isset($row['quest'])){
            header('Location: '.GuidePanels::url($row),true,301);
            exit;
        }
        $sections=$response['guideSections']??[];
        if(isset($questSlug)){
            require_once dirname(__DIR__).'/_wow/QuestView.php';
            $content=QuestView::render($row,$client);
        }else{
        $content='<nav class="guide-breadcrumb"><a href="/">首页</a> / <a href="/guides/">攻略中心</a></nav><article class="guide-article"><h1>'.esc($title).'</h1><div class="gh-info">发布于 '.GuidePanels::date($row['publishedAt']).GuidePanels::tags($row['tags']??[]).'</div>';
        if($row['summary']!=='')$content.='<p class="guide-summary">'.esc($row['summary']).'</p>';
        $cover=$client->media($row['cover']);if($cover!=='')$content.='<img class="guide-cover" src="'.esc($cover).'" alt="'.esc($title).'" referrerpolicy="no-referrer">';
        $content.='<div class="guide-prose">'.$client->body($row['content']).'</div></article>';
        }
        $content.=GuidePanels::section('相关攻略',$sections['related']??[]).GuidePanels::section('其他最新攻略',$sections['latest']??[],'latest');
        $structured='<script type="application/ld+json">'.json_encode(['@context'=>'https://schema.org','@type'=>'Article','headline'=>$title,'description'=>$description,'datePublished'=>$row['publishedAt'],'mainEntityOfPage'=>$canonical],JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES|JSON_HEX_TAG|JSON_HEX_AMP).'</script>';
    }else{
        $params=$_GET;
        // Old category bookmarks continue to reach the complete article list.
        unset($params['category']);
        $params['pageSize']='18';
        $response=$client->request('guides',$params,true);
        $data=$response['data'];
        $sections=$response['guideSections']??[];
        $q=trim($_GET['q']??'');$tag=trim($_GET['tag']??'');$page=(int)$data['page'];
        $filters=array_filter(['q'=>$q,'tag'=>$tag],fn($v)=>$v!=='');
        $params=$filters+($page>1?['page'=>$page]:[]);
        if($tag!=='')$title='#'.$tag.' 的攻略';
        if($q!=='')$title='攻略搜索 · '.$q;
        $canonical=$client->site.guideUrl($params);
        $content='<nav class="guide-breadcrumb"><a href="/">首页</a> / 攻略中心</nav><header class="gh-intro"><div><h1>攻略中心</h1><p>魔兽世界无限玩法指南与实用教程</p></div>'
            .'<form class="guide-search" action="/guides/" method="get"><label class="visually-hidden" for="guide-query">搜索攻略</label><input id="guide-query" class="resource-input" name="q" type="search" maxlength="100" placeholder="搜索攻略标题、标签或正文" value="'.esc($q).'">'
            .($tag!==''?'<input type="hidden" name="tag" value="'.esc($tag).'">':'')
            .'<button class="button" type="submit">搜索攻略</button></form></header>';
        if(!empty($sections['tags'])||$filters){
            $content.='<nav class="gh-tags" aria-label="筛选攻略"><a href="/guides/"'.(!$filters?' aria-current="page"':'').'>全部攻略</a>';
            foreach(array_unique(array_merge($tag!==''?[$tag]:[],$sections['tags']??[])) as $label){
                $url=guideUrl(['tag'=>$label]+($q!==''?['q'=>$q]:[]));
                $content.='<a href="'.esc($url).'"'.($tag===$label?' aria-current="page"':'').'># '.esc($label).'</a>';
            }
            $content.='</nav>';
        }
        $side='';
        if(!$filters && $page===1){
            $side=GuidePanels::section('推荐攻略',$sections['featured']??[],'picks',false);
            if(count($sections['hot']??[])>=2)$side.=GuidePanels::section('近 7 天热门',$sections['hot'],'hot',false);
        }
        $content.='<div class="gh-layout'.($side!==''?' gh-with-side':'').'"><section class="gh-feed"><div class="gh-heading"><h2>'.($filters?esc($title):'最新攻略').'</h2><small>共 '.(int)$data['total'].' 篇攻略</small></div>';
        foreach($data['list'] as $r){
            $cover=$client->media($r['cover']);$href=esc(GuidePanels::url($r));
            $content.='<article class="gh-entry-row">';
            if($cover!=='')$content.='<a href="'.$href.'" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true"><img src="'.esc($cover).'" alt="" loading="lazy" referrerpolicy="no-referrer"></a>';
            $content.='<div><h3><a href="'.$href.'" target="_blank" rel="noopener">'.esc($r['title']).'</a></h3>';
            if(trim($r['summary'])!=='')$content.='<p>'.esc($r['summary']).'</p>';
            $content.='<div class="gh-info">'.GuidePanels::date($r['publishedAt']).GuidePanels::tags($r['tags']??[]).'</div></div></article>';
        }
        if(!$data['list'])$content.='<p class="guide-empty">'.($filters?'没找到匹配的攻略。<a href="/guides/">查看全部攻略</a>':'暂时没有已发布的攻略。').'</p>';
        if($page>1||$data['hasMore']){
            $content.='<nav class="guide-pager" aria-label="攻略分页">';
            if($page>1)$content.='<a class="button" href="'.esc(guideUrl($filters+($page>2?['page'=>$page-1]:[]))).'">上一页</a>';
            $content.='<span>第 '.$page.' 页</span>';
            if($data['hasMore'])$content.='<a class="button" href="'.esc(guideUrl($filters+['page'=>$page+1])).'">下一页</a>';
            $content.='</nav>';
        }
        $content.='</section>'.($side!==''?'<aside>'.$side.'</aside>':'').'</div>';
    }
} catch (Throwable $e) {
    require_once dirname(__DIR__).'/_wow/VisitorError.php';
    showVisitorError($e instanceof GuideRequestError ? $e->status : 503, true);
}
$shell=(string)@file_get_contents(dirname(__DIR__).'/guide-shell/index.html');
if(!str_contains($shell,'id="wow-guide-server-content"'))$shell='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>攻略中心</title><meta name="description" content=""><link rel="canonical" href=""><link rel="stylesheet" href="/wow-guides.css"></head><body><header><a href="/">魔兽世界无限</a></header><main id="wow-guide-server-content" class="content-width guide-page"></main></body></html>';
$browserTitle=$id!=='' && str_contains($title,'魔兽世界无限服') ? $title : $title.' · 魔兽世界无限';
$shell=preg_replace_callback('~<title>.*?</title>~s',fn()=>'<title>'.esc($browserTitle).'</title>',$shell,1);
foreach(['description'=>$description,'og:title'=>$title,'og:description'=>$description,'og:url'=>$canonical] as $name=>$value){$shell=preg_replace_callback('~<meta (?:name|property)="'.preg_quote($name,'~').'"[^>]*>~',fn()=>'<meta '.(str_starts_with($name,'og:')?'property':'name').'="'.$name.'" content="'.esc($value).'">',$shell);}
$shell=preg_replace_callback('~<link rel="canonical"[^>]*>~',fn()=>'<link rel="canonical" href="'.esc($canonical).'">',$shell);
if($status===200&&!isset($_GET['q']))$shell=preg_replace('~<meta name="robots"[^>]*>~','',$shell);
elseif(!str_contains($shell,'name="robots"'))$shell=str_replace('</head>','<meta name="robots" content="noindex,follow"></head>',$shell);
$shell=preg_replace_callback('~<main id="wow-guide-server-content"[^>]*>.*?</main>~s',fn()=>'<main id="wow-guide-server-content" class="content-width guide-page">'.$content.'</main>',$shell,1);
if($status===200&&isset($client)){
    $mode=json_decode((string)@file_get_contents(dirname(__DIR__).'/data-source.json'),true);
    if(($mode['native']['enabled']??false)===true){try{$settings=$client->settingsFor($response);$structured.='<script id="wow-site-settings" type="application/json">'.json_encode($settings,JSON_HEX_TAG|JSON_HEX_AMP|JSON_HEX_APOS|JSON_HEX_QUOT|JSON_THROW_ON_ERROR).'</script><script type="module" src="/wow-site-settings.js"></script>';}catch(Throwable $e){/* Article remains a successfully fetched public snapshot. */}}
}
if(isset($questSlug))$structured.='<link rel="stylesheet" href="/quest-route.css?v=1"><script defer src="/quest-route.js?v=1"></script>';
echo GuidePanels::shell(str_replace('</head>',$structured.'</head>',$shell));
