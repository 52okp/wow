<?php
declare(strict_types=1);
namespace app\service\wow;

use DOMDocument;
use DOMElement;

/** The mini reader supports a narrower subset than the website's editor.
 * Conversion is local only: no image fetches, redirects, uploads or URL proxies. */
final class MiniGuideContent
{
    private static function bounds(bool $ok):void
    {
        if(!$ok)throw new Fault('GUIDE_UNSUPPORTED','攻略超出小程序阅读限制',409);
    }

    private static function image(string $url,string $origin):string
    {
        if(strlen($url)>1000 || str_contains($url,'..') || str_contains($url,'/./'))return '';
        $origin=rtrim($origin,'/');
        $path=$url;
        $absolute=preg_match('~^https://[a-z0-9.-]+$~Di',$origin) && str_starts_with($url,$origin.'/');
        if($absolute)$path=substr($url,strlen($origin));
        if(!preg_match('~^/(?:uploads?|static)/~D',$path) || str_contains($path,'/.'))return '';
        return preg_match('~^/(?:[A-Za-z0-9_.-]+/)*[A-Za-z0-9_.-]+\.(?:png|jpe?g|gif|webp)$~Di',$path) ? $url : '';
    }

    public static function article(string $html,string $origin=''):string
    {
        self::bounds(mb_strlen($html)<=120000);
        $safe=RichText::clean($html);
        $doc=new DOMDocument('1.0','UTF-8');
        $prior=libxml_use_internal_errors(true);
        try{$doc->loadHTML('<?xml encoding="UTF-8"><html><body>'.$safe.'</body></html>',LIBXML_NONET);}
        finally{libxml_clear_errors();libxml_use_internal_errors($prior);}
        $body=$doc->getElementsByTagName('body')->item(0);
        self::bounds($body!==null);
        $blocks=0;
        $nodes=iterator_to_array($body->getElementsByTagName('*'));
        self::bounds(count($nodes)<=5000);
        foreach($nodes as $node){
            if(!$node instanceof DOMElement)continue;
            $tag=$node->tagName;
            $href=$node->getAttribute('href');
            $src=$node->getAttribute('src');
            $alt=$node->getAttribute('alt');
            foreach(iterator_to_array($node->attributes) as $attr)$node->removeAttributeNode($attr);
            if($tag==='video'||$tag==='source'){
                $node->parentNode?->removeChild($node);
                continue;
            }
            if($tag==='a'){
                $path=preg_replace('~^https://wow\.52okp\.com(?=/)~i','',$href);
                if(RichText::internalLink($path))$node->setAttribute('href',$path);
            }
            if($tag==='img'){
                $image=self::image($src,$origin);
                if($image===''){
                    $node->parentNode?->replaceChild($doc->createTextNode($alt!==''?'[图片：'.$alt.']':'[图片不可用]'),$node);
                    continue;
                }
                $node->setAttribute('src',$image);
                if($alt!=='')$node->setAttribute('alt',$alt);
            }
            if(in_array($tag,['p','li','h1','h2','h3','h4','h5','h6','table','img','br'],true))++$blocks;
        }
        self::bounds($blocks<=400);
        $out='';
        foreach($body->childNodes as $child)$out.=$doc->saveHTML($child);
        self::bounds(trim($out)!=='' && mb_strlen($out)<=120000);
        return $out;
    }

    public static function quest(array $quest,string $origin=''):array
    {
        $maps=require __DIR__.'/QuestMaps.php';
        $result=array_intersect_key($quest,array_flip(['level','requirements','reward']));
        $result['steps']=[];
        $steps=QuestRoute::identify($quest['steps']);
        self::bounds($steps && count($steps)<=60);
        foreach($steps as $step){
            self::bounds(count($step['actions'])>=1 && count($step['actions'])<=30 && count($step['points']??[])<=12);
            $out=array_intersect_key($step,array_flip(['id','side','title','actions','note','questId','itemId','npcId']));
            $out['points']=[];
            foreach($step['points']??[] as $point){
                $out['points'][]=array_intersect_key($point,array_flip(['map','x','y','label']))+
                    ['area'=>$maps[$point['map']]??''];
            }
            $image=self::image($step['image']??'',$origin);
            if($image!=='')$out['image']=$image;
            $result['steps'][]=$out;
        }
        self::bounds(mb_strlen(Store::json($result))<=120000);
        return $result;
    }
}
