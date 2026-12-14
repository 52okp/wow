<?php
declare(strict_types=1);
namespace app\service\wow;

/** A stable, namespaced guide id makes /quests/<slug>/ a direct primary key lookup. */
final class QuestRoute
{
    private static function check(bool $ok,string $message): void
    {
        if(!$ok)throw new Fault('INVALID_ARGUMENT',$message);
    }

    public static function id(string $slug): string
    {
        self::check(strlen($slug)<=64 && (bool)preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/D',$slug)
            && !in_array($slug,['paladin-warhorse','first-mount','sleeping-bag','page','index'],true),
            '请换一个网址短名，使用小写英文、数字和短横线，不能占用已有专题');
        return substr(hash('sha256','wow-quest-v1/'.$slug),0,32);
    }

    private static function text(mixed $v,int $max,bool $required=false): string
    {
        self::check(is_string($v) && mb_strlen($v)<=$max && (!$required || trim($v)!=='')
            && !preg_match('/[\x00-\x08\x0b\x0c\x0e-\x1f<>]/u',$v),'请检查任务文字，必填内容不能为空，使用纯文本且不超过 '.$max.' 字');
        return trim($v);
    }

    private static function image(mixed $v): string
    {
        $v=self::text($v,1000);
        self::check($v==='' || (NativePage::safeUrl($v) && preg_match('~^(?:https://|/(?:images|icons|upload|uploads|static)/)~i',$v)
            && !str_contains($v,'..') && !str_contains($v,'"')),'图片应使用 HTTPS 或站内素材路径');
        return $v;
    }

    private static function number(mixed $v,int $max): int
    {
        self::check(is_int($v) && $v>=0 && $v<=$max,'编号和排序必须是有效的非负整数');
        return $v;
    }

    private static function items(mixed $v,int $max): array
    {
        self::check(is_array($v)&&array_is_list($v)&&count($v)<=$max,'任务列表格式错误或超过 '.$max.' 项');
        return $v;
    }

    private static function fields(mixed $v,string $allowed): void
    {
        self::check(is_array($v)&&!array_diff(array_keys($v),explode(' ',$allowed)),'存在不支持的任务字段，请对照 JSON 示例检查');
    }

    /** Stable identities for old routes that predate step IDs. When a guide is edited the
     * generated keys round-trip in the draft, so changing prose or reordering cannot reset
     * existing progress. A duplicate only competes with its own siblings, never a page index. */
    public static function identify(array $steps):array
    {
        $used=[];
        foreach($steps as $step)if(array_key_exists('id',$step)){
            $id=$step['id'];
            self::check(is_string($id) && preg_match('/^s[a-f0-9]{14}$/D',$id) && !isset($used[$id]),'任务步骤标识错误或重复');
            $used[$id]=true;
        }
        foreach($steps as &$step){
            if(isset($step['id']))continue;
            $identity=[$step['side']??'both',$step['questId']??0,$step['title']];
            $n=0;
            do{
                $id='s'.substr(hash('sha256',Store::json([$identity,$n++])),0,14);
            }while(isset($used[$id]));
            $used[$id]=true;
            $step['id']=$id;
        }
        unset($step);
        return $steps;
    }

    public static function normalize(mixed $input,bool $publish): array
    {
        self::fields($input,'slug level requirements reward rewardId icon shortTitle subtitle featured hot order steps');
        $q=['slug'=>self::text($input['slug']??'',64,true)];
        self::id($q['slug']);
        foreach(['level'=>80,'requirements'=>500,'reward'=>150,'shortTitle'=>32,'subtitle'=>48] as $key=>$max)
            $q[$key]=self::text($input[$key]??'',$max);
        $q['icon']=self::image($input['icon']??'');
        $q['order']=self::number($input['order']??0,999);
        $q['rewardId']=self::number($input['rewardId']??0,999999999);
        foreach(['featured','hot'] as $k){
            $q[$k]=$input[$k]??false;
            self::check(is_bool($q[$k]),'推荐和 Hot 必须是布尔值');
        }
        $maps=require __DIR__.'/QuestMaps.php';
        $q['steps']=[];
        foreach(self::items($input['steps']??[],60) as $i=>$v){
            self::fields($v,'id side title actions questId npcId itemId note image points');
            $s=['side'=>$v['side']??'both','title'=>self::text($v['title']??'',100,$publish)];
            self::check(in_array($s['side'],['both','alliance','horde'],true),'请选择正确阵营');
            foreach(['questId','npcId','itemId'] as $k)$s[$k]=self::number($v[$k]??0,999999999);
            $s['actions']=[];
            foreach(self::items($v['actions']??[],30) as $line){
                $line=self::text($line,800);
                if($line!=='')$s['actions'][]=$line;
            }
            self::check(!$publish || !empty($s['actions']),'第 '.($i+1).' 项请填写操作步骤');
            $s['note']=self::text($v['note']??'',800);
            $s['image']=self::image($v['image']??'');
            $s['points']=[];
            foreach(self::items($v['points']??[],12) as $p){
                self::fields($p,'map x y label');
                $map=self::number($p['map']??0,999999);
                self::check(isset($maps[$map]),'未收录该地图，请重新选择');
                $point=['label'=>self::text($p['label']??'',80,$publish),'map'=>$map];
                foreach(['x','y'] as $k){
                    $n=$p[$k]??null;
                    self::check((is_int($n)||is_float($n))&&$n>=0&&$n<=100,'地图坐标须为 0 到 100 的数字');
                    $point[$k]=round($n,2);
                }
                $s['points'][]=$point;
            }
            if(array_key_exists('id',$v))$s['id']=$v['id'];
            $q['steps'][]=$s;
        }
        self::check(!$publish || count($q['steps'])>0,'请至少添加一个任务步骤');
        $q['steps']=self::identify($q['steps']);
        return $q;
    }

    public static function import(string $raw): array
    {
        try{$v=json_decode(preg_replace('/^\xEF\xBB\xBF/','',$raw),true,32,JSON_THROW_ON_ERROR);}
        catch(\JsonException $e){throw new Fault('INVALID_ARGUMENT','请导入 UTF-8 编码的合法 JSON 文件');}
        self::fields($v,'version title summary tags paths quest');
        self::check(($v['version']??0)===1,'任务模板版本应为 1');
        $tags=self::items($v['tags']??[],8);
        $paths=self::items($v['paths']??[],24);
        foreach($tags as $tag)self::text($tag,20,true);
        foreach($paths as $path)self::check(is_string($path)&&GuideDiscovery::validPath($path),'请使用有效的站内关联路径');
        return ['title'=>self::text($v['title']??'',255,true),'summary'=>self::text($v['summary']??'',1000),
            'tags'=>$tags,'paths'=>$paths,'quest'=>self::normalize($v['quest']??null,false)];
    }

    public static function index(array $q): array
    {
        $meta=array_intersect_key($q,array_flip(['slug','shortTitle','subtitle','featured','hot','order','icon','rewardId']));
        $links=['/quests/'];
        if(!empty($q['rewardId']))$links[]='/item/'.$q['rewardId'].'/';
        foreach($q['steps'] as $step)foreach(['quest','npc','item'] as $kind){
            if($id=$step[$kind.'Id']??0)$links[]='/'.$kind.'/'.$id.'/';
        }
        return $meta+['links'=>array_values(array_unique($links))];
    }

    public static function body(array $q): string
    {
        $parts=[$q['level'],$q['requirements'],$q['reward']];
        foreach($q['steps'] as $step){
            array_push($parts,$step['title'],...$step['actions']);
            $parts[]=$step['note'];
            foreach($step['points'] as $p)$parts[]=$p['label'];
        }
        return '<p>'.htmlspecialchars(implode(' ',array_filter($parts)),ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8').'</p>';
    }
}
