<?php
declare(strict_types=1);

/** Render only typed route fields. All author text stays plain text. */
final class QuestView
{
    private static function e(string $v): string {return htmlspecialchars($v,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');}

    private static function picture(string $url,WebsiteGuideClient $client): string
    {
        if(preg_match('~^/(?:images|icons)/~',$url))return self::e($url);
        return self::e($client->media($url));
    }

    private static function icon(array $q,WebsiteGuideClient $client): string
    {
        if(!empty($q['icon']))return self::picture($q['icon'],$client);
        if(!empty($q['rewardId'])){
            static $icons;
            $icons??=json_decode((string)@file_get_contents(dirname(__DIR__).'/data/item-icons.json'),true)?:[];
            $id=(int)($icons[$q['rewardId']]??0);
            if($id>0)return 'https://render.worldofwarcraft.com/us/icons/56/'.$id.'.jpg';
        }
        return '/images/brand/portal-mark.png';
    }

    public static function cards(string $main,string $path,array $routes,WebsiteGuideClient $client): string
    {
        if(!$routes || !in_array($path,['/','/quests/'],true))return $main;
        $cards='';
        foreach($routes as $q){
            $cards.='<li class="qr-card"><a href="'.GuidePanels::url($q).'" target="_blank" rel="noopener">'
                .'<span><img src="'.self::icon($q,$client).'" width="28" height="28" loading="lazy" alt="">'
                .($q['hot']?'<b>Hot</b>':'').'</span><strong>'.self::e($q['shortTitle']?:$q['title']).'</strong>'
                .'<small>'.self::e($q['subtitle']?:$q['level']).'</small></a></li>';
        }
        if($path==='/'){
            return preg_replace_callback('~(<ul\b[^>]*class="home-quest-recommendations"[^>]*>)(.*?)</ul>~s',
                static fn($m)=>str_replace('home-quest-recommendations','home-quest-recommendations qr-cards',$m[1]).$m[2].$cards.'</ul>',$main,1);
        }
        $section='<section class="qr-directory"><h2>任务专题</h2><ul class="qr-cards">'.$cards.'</ul></section>';
        return preg_replace_callback('~</header\s*>|</main>~i',static fn($m)=>$m[0]==='</main>'?$section.$m[0]:$m[0].$section,$main,1);
    }

    private static function groups(array $steps): array
    {
        $groups=[];
        foreach($steps as $step){
            if($step['side']==='both'){$groups[]=['both'=>[$step]];continue;}
            if(!$groups || isset($groups[array_key_last($groups)]['both']))$groups[]=[];
            $groups[array_key_last($groups)][$step['side']][]=$step;
        }
        $out=[];
        foreach($groups as $group){
            if(count($group)>1){$out[]=$group;continue;}
            $key=array_key_first($group);
            foreach($group[$key] as $step)$out[]=[$key=>[$step]];
        }
        return $out;
    }

    private static function record(string $kind,int $id,string $title): string
    {
        return '<a href="/'.$kind.'/'.$id.'/" target="_blank" rel="noopener">'.self::e($title).' ↗</a>';
    }

    private static function step(array $s,string $name,string $number,WebsiteGuideClient $client,array $maps): void
    {
        $zones=[];
        ?>
        <article class="qr-step">
          <header><h3><?= $name ?><?= $number ?> · <?= self::e($s['title']) ?></h3></header>
          <div class="qr-inner">
            <div class="qr-links">
            <?php foreach(['quest'=>'任务','npc'=>'NPC','item'=>'物品'] as $kind=>$label)
                if($id=(int)$s[$kind.'Id'])echo self::record($kind,$id,$label.' #'.$id); ?>
            </div>
            <ol><?php foreach($s['actions'] as $line): ?><li><?= self::e($line) ?></li><?php endforeach; ?></ol>
            <?php foreach($s['points'] as $k=>$point):
                $id=(int)$point['map'];$zones[$id][$k+1]=$point;
                $xy=(float)$point['x'].' '.(float)$point['y']; ?>
              <div class="qr-point">
                <b><?= $k+1 ?></b>
                <span><?= self::e($point['label']) ?> · <?= self::e($maps[$id]) ?> <strong><?= $xy ?></strong></span>
                <button type="button" data-way="/way #<?= $id ?> <?= $xy ?>" hidden>复制坐标</button>
              </div>
            <?php endforeach; ?>
            <div class="qr-maps">
            <?php foreach($zones as $id=>$points): ?>
              <a href="/images/atlas/<?= $id ?>.webp" data-zoom target="_blank" rel="noopener">
                <span><img loading="lazy" src="/images/atlas/<?= $id ?>.webp" alt="<?= self::e($maps[$id]) ?>地图">
                <?php foreach($points as $n=>$point): ?>
                  <b style="left:<?= (float)$point['x'] ?>%;top:<?= (float)$point['y'] ?>%"><?= $n ?></b>
                <?php endforeach; ?></span>
                <?= self::e($maps[$id]) ?> · 放大地图
              </a>
            <?php endforeach; ?>
            <?php if($s['image'] && ($image=self::picture($s['image'],$client))): ?>
              <a href="<?= $image ?>" data-zoom target="_blank" rel="noopener"><span><img src="<?= $image ?>" loading="lazy" alt="<?= self::e($s['title']) ?>路线图"></span>放大路线图</a>
            <?php endif; ?>
            </div>
            <?php if($s['note']!==''): ?><p class="qr-tip"><strong>提示</strong>　<?= self::e($s['note']) ?></p><?php endif; ?>
          </div>
        </article>
        <?php
    }

    public static function render(array $row,WebsiteGuideClient $client): string
    {
        $q=$row['quest'];$groups=self::groups($q['steps']);$maps=require __DIR__.'/QuestMaps.php';
        $sides=['alliance'=>'联盟','horde'=>'部落'];
        $first=[];
        foreach($groups as $i=>$g)foreach($g as $side=>$steps)$first[$side]??=$i+1;
        ob_start();
        ?>
        <article class="qr-page">
          <nav class="guide-breadcrumb"><a href="/">首页</a> / <a href="/quests/">任务</a> / 任务攻略</nav>
          <header>
            <h1><img alt="" width="40" height="40" src="<?= self::icon($q,$client) ?>"><?= self::e($row['title']) ?></h1>
            <p><strong><?= self::e($q['level']) ?></strong>　<?= self::e($row['summary']) ?></p>
            <?php if($q['requirements']): ?><p>准备事项　<?= self::e($q['requirements']) ?></p><?php endif; ?>
            <nav class="qr-jumps" aria-label="快速定位">
              <?php foreach($sides as $key=>$name)if(isset($first[$key])): ?>
                <a class="qr-<?= $key ?>" href="#<?= $key ?>"><?= $name ?>路线</a>
              <?php endif; ?>
              <?php foreach($groups as $i=>$group): ?><a href="#step-<?= $i+1 ?>">第 <?= $i+1 ?> 步</a><?php endforeach; ?>
              <?php if($q['reward']||$q['rewardId']): ?><a href="#reward">任务奖励</a><?php endif; ?>
            </nav>
            <?php if($row['cover']): ?><img class="guide-cover" src="<?= self::picture($row['cover'],$client) ?>" alt="<?= self::e($row['title']) ?>"><?php endif; ?>
          </header>
          <?php foreach($groups as $i=>$group): $n=$i+1; ?>
            <section id="step-<?= $n ?>">
              <h2>第 <?= $n ?> 步 · <?= isset($group['both'])?'双方共用路线':(count($group)>1?'按阵营选择路线':(isset($group['alliance'])?'联盟路线':'部落路线')) ?></h2>
              <div class="qr-cols">
              <?php foreach(['both'=>'共用']+$sides as $side=>$name): if(!isset($group[$side]))continue; ?>
                <div class="qr-<?= $side ?>" <?= $first[$side]===$n?'id="'.$side.'"':'' ?>>
                <?php foreach($group[$side] as $index=>$s)
                    self::step($s,$name,count($group[$side])>1?' '.($index+1):'',$client,$maps); ?>
                </div>
              <?php endforeach; ?>
              </div>
              <?php if($n<count($groups)): ?><a class="qr-next" href="#step-<?= $n+1 ?>">接着做第 <?= $n+1 ?> 步 ↓</a><?php endif; ?>
            </section>
          <?php endforeach; ?>
          <?php if($q['reward']||$q['rewardId']): ?>
            <section id="reward"><h2>任务奖励</h2><p class="qr-reward"><img width="36" height="36" src="<?= self::icon($q,$client) ?>" alt="">
              <?= $q['rewardId']?self::record('item',$q['rewardId'],$q['reward']?:'物品 #'.$q['rewardId']):self::e($q['reward']) ?></p></section>
          <?php endif; ?>
          <div class="gh-info">发布于 <?= GuidePanels::date($row['publishedAt']) ?><?= GuidePanels::tags($row['tags']??[]) ?></div>
          <dialog id="qr-lightbox" aria-label="路线地图"><button type="button">关闭 ×</button><div></div></dialog>
        </article>
        <?php
        return (string)ob_get_clean();
    }
}
