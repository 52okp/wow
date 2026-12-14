<?php
declare(strict_types=1);
namespace app\service\wow;

/** Edits content in the trusted, bundled templates without accepting executable HTML. */
final class NativePage
{
    public static function protected(string $path): bool
    {
        return (bool)preg_match('~^/(?:tools/talent-calc|map|ah|auction|dps-sim|stat-caps|raid-planner|name-generator|rage-calculator|legacy)(?:/|$)~', $path);
    }
    private static function document(string $html): \DOMDocument
    {
        $doc=new \DOMDocument('1.0','UTF-8');$old=libxml_use_internal_errors(true);
        try{$doc->loadHTML('<?xml encoding="UTF-8">'.$html,LIBXML_NONET);}finally{libxml_clear_errors();libxml_use_internal_errors($old);}
        return $doc;
    }
    private static function nodes(\DOMDocument $doc): array
    {
        $xpath=new \DOMXPath($doc);$out=[];
        // Do not expose scripts, CSS, SVG geometry, selectors, form actions or event handlers.
        foreach($xpath->query('//main//text()[not(ancestor::script or ancestor::style or ancestor::svg or ancestor::noscript)]') as $node){
            if(trim($node->nodeValue)==='')continue;
            $out[]=['node'=>$node,'type'=>'text','value'=>$node->nodeValue,'label'=>$node->parentNode->nodeName];
        }
        foreach($xpath->query('//main//*[@href or @src or @alt or @title]') as $node){
            if(in_array($node->nodeName,['script','link','iframe'],true))continue;
            foreach(['href','src','alt','title'] as $attr)if($node->hasAttribute($attr))$out[]=['node'=>$node,'attr'=>$attr,'type'=>in_array($attr,['href','src'],true)?'url':'text','value'=>$node->getAttribute($attr),'label'=>$node->nodeName.' · '.$attr];
        }
        foreach($xpath->query('//main//script[@type="application/json"]') as $node)$out[]=['node'=>$node,'type'=>'json','value'=>$node->textContent,'label'=>'交互数据 · '.($node->getAttribute('id')?:'JSON')];
        // Map pin positions are numeric presentation data, not arbitrary inline styles.
        foreach($xpath->query('//main//*[@style]') as $node)if(preg_match('/(?:left|top)\s*:\s*[\d.]+%/',$node->getAttribute('style')))$out[]=['node'=>$node,'attr'=>'style','type'=>'position','value'=>$node->getAttribute('style'),'label'=>'地图位置 · '.mb_substr($node->textContent,0,40)];
        foreach($xpath->query('//main//*') as $node)foreach(['data-level','data-skill','data-facility','data-tooltip','data-quest-map-tab','data-quest-map-view','data-quest-pin','data-quest-show-map','data-quest-show-pin','data-waypoint-copy'] as $attr)if($node->hasAttribute($attr))$out[]=['node'=>$node,'attr'=>$attr,'type'=>'text','value'=>$node->getAttribute($attr),'label'=>'交互字段 · '.$attr];
        return $out;
    }
    public static function fields(string $html): array
    {
        $out=[];foreach(self::nodes(self::document($html)) as $i=>$field){$bound=false;for($node=$field['node'];$node;$node=$node->parentNode)if($node instanceof \DOMElement&&($node->tagName==='h1'||preg_match('/(?:^|\s)record-(?:facts|detail)(?:\s|$)/',$node->getAttribute('class')))){$bound=true;break;}$out[]=['key'=>(string)$i,'type'=>$field['type'],'label'=>$field['label'],'value'=>$field['value'],'bound'=>$bound];}return $out;
    }
    private static function repeatNodes(\DOMDocument $doc): array
    {
        $nodes=iterator_to_array((new \DOMXPath($doc))->query('//main//tbody[tr] | //main//ul[contains(@class,"set-detail-list") or contains(@class,"set-bonus-list") or contains(@class,"food-recipes") or contains(@class,"recipe-items")] | //main//ol'));
        $out=[];foreach($nodes as $node){for($parent=$node->parentNode;$parent;$parent=$parent->parentNode)if(in_array($parent,$nodes,true))continue 2;$out[]=$node;}return $out;
    }
    public static function repeats(string $html): array
    {
        $doc=self::document($html);$out=[];
        foreach(self::repeatNodes($doc) as $i=>$node){$items=[];foreach($node->childNodes as $child){if(!$child instanceof \DOMElement)continue;$fields=[];foreach(self::fields('<main>'.$doc->saveHTML($child).'</main>') as $f)$fields[$f['key'].' · '.$f['label']]=$f['value'];$items[]=['template'=>count($items),'fields'=>$fields];}$out[]=['key'=>(string)$i,'label'=>($node->nodeName==='tbody'?'表格':'列表').' '.($i+1),'items'=>$items,'itemTemplate'=>$items[0]??null];}return $out;
    }
    public static function render(string $html,array $patch,array $repeatPatch=[]): string
    {
        if(!$patch&&!$repeatPatch)return $html;
        $doc=self::document($html);$nodes=self::nodes($doc);
        foreach($patch as $key=>$value){
            if(!ctype_digit((string)$key)||!isset($nodes[(int)$key])||!is_string($value)||strlen($value)>1000000)throw new Fault('INVALID_ARGUMENT','页面字段无效');
            $f=$nodes[(int)$key];$node=$f['node'];
            if($f['type']==='url'&&!self::safeUrl($value))throw new Fault('INVALID_ARGUMENT','链接只支持站内路径或 HTTP(S) 地址');
            if($f['type']==='json'){try{$decoded=json_decode($value,true,64,JSON_THROW_ON_ERROR);}catch(\JsonException $e){throw new Fault('INVALID_ARGUMENT','交互数据不是有效的 JSON');}if(!is_array($decoded))throw new Fault('INVALID_ARGUMENT','交互数据必须是 JSON 对象或数组');$value=Store::json($decoded);$value=str_replace(['<','>','&'],['\\u003c','\\u003e','\\u0026'],$value);}
            if($f['type']==='position'&&!preg_match('/^\s*(?:(?:left|top)\s*:\s*(?:100|[0-9]{1,2})(?:\.[0-9]+)?%\s*;?\s*){1,2}$/D',$value))throw new Fault('INVALID_ARGUMENT','地图位置格式为 left: 50%; top: 50%;');
            if(isset($f['attr']))$node->setAttribute($f['attr'],$value);
            else {$node->nodeValue=$value;}
        }
        $original=self::document($html);$sourceGroups=self::repeatNodes($original);$groups=self::repeatNodes($doc);
        foreach($repeatPatch as $index=>$items){
            if(!ctype_digit((string)$index)||!isset($groups[(int)$index])||!is_array($items)||count($items)>500)throw new Fault('INVALID_ARGUMENT','列表编辑参数无效');
            $sources=[];foreach($sourceGroups[(int)$index]->childNodes as $child)if($child instanceof \DOMElement)$sources[]=$original->saveHTML($child);
            $target=$groups[(int)$index];while($target->firstChild)$target->removeChild($target->firstChild);
            foreach($items as $item){$template=$item['template']??-1;if(!is_int($template)||!isset($sources[$template])||!is_array($item['fields']??null))throw new Fault('INVALID_ARGUMENT','列表模板无效');$changes=[];foreach($item['fields'] as $key=>$value)$changes[explode(' · ',(string)$key)[0]]=$value;
                $rendered=self::render('<main>'.$sources[$template].'</main>',$changes);$fragment=self::document($rendered);$wrapper=$fragment->getElementsByTagName('main')->item(0);foreach(iterator_to_array($wrapper->childNodes) as $child)$target->appendChild($doc->importNode($child,true));
            }
        }
        $main=$doc->getElementsByTagName('main')->item(0);
        return $main?$doc->saveHTML($main):$html;
    }
    public static function safeUrl(string $url): bool
    {
        if(preg_match('/[\x00-\x20\\\\]/',$url))return false;
        return $url===''||str_starts_with($url,'#')||(str_starts_with($url,'/')&&!str_starts_with($url,'//'))||(filter_var($url,FILTER_VALIDATE_URL)&&in_array(parse_url($url,PHP_URL_SCHEME),['http','https'],true)&&!parse_url($url,PHP_URL_USER));
    }
}
