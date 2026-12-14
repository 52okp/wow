<?php
declare(strict_types=1);

/** Server-rendered article links shared by the homepage, native records and guide pages. */
final class GuidePanels
{
    private static function esc(string $text): string
    {
        return htmlspecialchars($text,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');
    }

    public static function shell(string $html): string
    {
        // Directory URLs can have separate stale cache entries. Only version tool links,
        // leaving canonical URLs, fragments and existing class/navigation parameters intact.
        $html=preg_replace_callback(
            '~(<a\b[^<>]*?\shref="/(?:tools/talent-calc|map|legacy|dps-sim|stat-caps|raid-planner|name-generator|rage-calculator|ah)/)(\?[^"#]*)?(?=["#])~i',
            static function(array $m):string {
                $query=$m[2]??'';
                if(preg_match('~(?:\?|&amp;|&)v=~',$query))return $m[0];
                return $m[0].($query===''?'?':'&amp;').'v=hub5';
            },$html)??$html;
        $link='<a class="gh-entry" href="/guides/">攻略中心</a>';
        $html=preg_replace_callback('~<div\b[^>]*class="navigation-shortcuts"[^>]*>~',fn($m)=>$m[0].$link,$html,1);
        $html=preg_replace_callback('~<summary[^>]*>攻略</summary>\s*<div[^>]*class="navigation-dropdown"[^>]*>~u',
            fn($m)=>$m[0].'<a class="gh-menu" href="/guides/">全部攻略 ›</a>',$html,1);
        $html=preg_replace_callback('~<button[^>]*class="site-menu-toggle button"[^>]*>[^<]*</button>~u',fn($m)=>$m[0].'<a class="gh-mobile" href="/guides/">攻略中心</a>',$html,1);
        return str_replace(['"/wow-guides-widget.js"','"/wow-guides.css"','"/wow-site-settings.js"'],
            ['"/wow-guides-widget.js?v=quest1"','"/wow-guides.css?v=hub5"','"/wow-site-settings.js?v=hub1"'],$html);
    }

    public static function url(array $row): string
    {
        $slug=$row['slug']??$row['quest']['slug']??'';
        return preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/D',$slug)?'/quests/'.$slug.'/':'/guides/?id='.$row['id'];
    }

    public static function tags(array $tags): string
    {
        $html='';
        foreach($tags as $tag)$html.='<a href="/guides/?tag='.rawurlencode($tag).'"># '.self::esc($tag).'</a>';
        return $html;
    }

    public static function date(string $value,bool $short=false): string
    {
        $time=strtotime($value);
        if(!$time)return '';
        $label=gmdate($short?'m-d':'Y-m-d',$time+28800);
        return '<time datetime="'.gmdate('c',$time).'">'.$label.'</time>';
    }

    public static function section(string $title,array $rows,string $mode='related',bool $more=true): string
    {
        if(!$rows)return '';
        $list='';
        foreach($rows as $i=>$row){
            $id=$row['id']??'';
            if(!preg_match('/^[a-f0-9]{32}$/D',$id))continue;
            $stamp=$row['publishedAt']??'';
            $age=time()-(int)strtotime($stamp);
            $before='';$after='';
            if($mode==='hot'){
                $before='<b class="gh-rank">'.($i+1).'</b>';
                $after='<small>'.(int)$row['reads'].' 次阅读</small>';
            }elseif($mode==='home'){
                if(!empty($row['featured']))$before='<b class="gh-badge">'.(!empty($row['pin'])?'置顶':'推荐').'</b>';
                elseif($age>=0 && $age<259200)$before='<b class="gh-badge gh-new">NEW</b>';
                $after=self::date($stamp,true);
            }elseif($mode==='latest')$after=self::date($stamp,true);
            $list.='<li><a href="'.self::url($row).'" target="_blank" rel="noopener">'.$before.'<span>'.self::esc($row['title']).'</span>'.$after.'</a></li>';
        }
        if($list==='')return '';
        return '<section class="gh-panel gh-'.$mode.'"><div class="gh-heading"><h2>'.self::esc($title).'</h2>'
            .($more?'<a href="/guides/"'.($mode==='home'?' target="_blank" rel="noopener"':'').'>查看全部攻略 <span aria-hidden="true">›</span></a>':'')
            .'</div><ul>'.$list.'</ul></section>';
    }

    public static function decorate(string $main,string $path,array $sections): string
    {
        if($path==='/'){
            $items=[];
            foreach(array_slice($sections['featured']??[],0,3) as $r)$items[$r['id']]=$r+['featured'=>true];
            foreach($sections['latest']??[] as $r)$items[$r['id']]??=$r;
            $panel=self::section('最新攻略',array_values(array_slice($items,0,10,true)),'home');
            if($panel==='')return $main;
            // Insert after the class grid without reconstructing the existing Astro markup.
            if(preg_match('~<section\b[^>]*class="home-directory\b~',$main,$m,PREG_OFFSET_CAPTURE)){
                return substr_replace($main,$panel,$m[0][1],0);
            }
        }else{
            $panel=self::section('相关攻略',$sections['related']??[]);
            if($panel==='')return $main;
            if(preg_match('~</header\s*>~i',$main,$m,PREG_OFFSET_CAPTURE)){
                return substr_replace($main,$panel,$m[0][1]+strlen($m[0][0]),0);
            }
        }
        return preg_replace_callback('~</main>~i',fn()=>$panel.'</main>',$main,1);
    }
}
