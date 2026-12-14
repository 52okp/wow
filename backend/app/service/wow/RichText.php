<?php
declare(strict_types=1);
namespace app\service\wow;

/** Editor HTML is stored only after a server-side allowlist pass. */
final class RichText
{
    public static function safeUrl(string $url): bool
    {
        if(preg_match('~^/(?:upload|uploads|static)/[^\s<>]*$~D',$url))return true;
        return (bool)filter_var($url,FILTER_VALIDATE_URL)
            && in_array(strtolower((string)parse_url($url,PHP_URL_SCHEME)),['https','http'],true)
            && parse_url($url,PHP_URL_USER)===null;
    }
    /** Permit canonical internal record and guide links only on anchors, not image sources. */
    public static function internalLink(string $url):bool
    {
        return (bool)preg_match('~^/(?:(?:item|quest|npc|spell)s?/[1-9][0-9]{0,9}|guides?/[a-f0-9]{32})/?$~D',$url);
    }
    public static function clean(string $html): string
    {
        $doc=new \DOMDocument('1.0','UTF-8');$prior=libxml_use_internal_errors(true);
        try{$doc->loadHTML('<?xml encoding="UTF-8"><html><body>'.$html.'</body></html>',LIBXML_NONET);}finally{libxml_clear_errors();libxml_use_internal_errors($prior);}
        $body=$doc->getElementsByTagName('body')->item(0);if(!$body)return '';
        $allowed=['p','br','h1','h2','h3','h4','h5','h6','strong','b','em','i','u','s','del','span','div','ul','ol','li','blockquote','pre','code','table','thead','tbody','tr','th','td','img','a','hr','video','source'];
        $blocked=['script','style','iframe','object','embed','svg','math','form','input','button','textarea','link','meta','base','template'];
        $walk=function(\DOMNode $node)use(&$walk,$allowed,$blocked):void{
            foreach(iterator_to_array($node->childNodes) as $child){
                if($child instanceof \DOMComment){$node->removeChild($child);continue;}
                if(!$child instanceof \DOMElement)continue;$tag=strtolower($child->tagName);
                if(in_array($tag,$blocked,true)){$node->removeChild($child);continue;}
                $walk($child);
                if(!in_array($tag,$allowed,true)){while($child->firstChild)$node->insertBefore($child->firstChild,$child);$node->removeChild($child);continue;}
                foreach(iterator_to_array($child->attributes) as $attribute){
                    $name=strtolower($attribute->name);$value=$attribute->value;$keep=false;
                    if($name==='href' && $tag==='a')$keep=self::internalLink($value) || self::safeUrl($value);
                    elseif(($name==='src'&&in_array($tag,['img','video','source'],true))||($name==='poster'&&$tag==='video'))$keep=self::safeUrl($value);
                    elseif(in_array($name,['alt','title'],true))$keep=mb_strlen($value)<=300;
                    elseif($name==='data-w-e-type')$keep=in_array($value,['video','image','link'],true);
                    elseif(in_array($name,['data-w-e-is-void','data-w-e-is-inline'],true))$keep=$value==='';
                    elseif(in_array($name,['colspan','rowspan','width','height'],true))$keep=(bool)preg_match('/^[1-9][0-9]{0,3}$/D',$value);
                    elseif($name==='style'){
                        $styles=[];foreach(explode(';',$value) as $rule){$pair=explode(':',$rule,2);if(count($pair)!==2)continue;[$key,$val]=array_map('trim',$pair);$key=strtolower($key);$valid=match($key){
                            'text-align'=>in_array($val,['left','right','center','justify'],true),
                            'color','background-color'=>(bool)preg_match('/^(#[a-fA-F0-9]{3,8}|[a-zA-Z]{3,20}|rgba?\([0-9., %]+\))$/D',$val),
                            'font-size','line-height'=>(bool)preg_match('/^[0-9.]{1,5}(px|em|rem|%)?$/D',$val),
                            'font-weight'=>in_array($val,['normal','bold','400','700'],true),
                            'font-style'=>$val==='italic', 'text-decoration'=>in_array($val,['underline','line-through'],true),default=>false};
                            if($valid)$styles[]=$key.':'.$val;
                        }$child->removeAttribute($name);if($styles)$child->setAttribute('style',implode(';',$styles));continue;
                    }
                    if(!$keep)$child->removeAttribute($name);
                }
                if($tag==='video'){$child->setAttribute('controls','controls');$child->setAttribute('preload','none');}
                if($tag==='a')$child->setAttribute('rel','noopener noreferrer');
            }
        };$walk($body);$out='';foreach($body->childNodes as $node)$out.=$doc->saveHTML($node);return $out;
    }
}
