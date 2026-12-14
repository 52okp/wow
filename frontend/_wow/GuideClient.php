<?php
declare(strict_types=1);
final class GuideRequestError extends RuntimeException
{
    public function __construct(public int $status,string $message){parent::__construct($message);}
}
final class WebsiteGuideClient
{
    private array $config;
    public string $backend;
    public string $site;
    public function __construct(string $root,string $module='guides')
    {
        $mode=json_decode((string)@file_get_contents($root.'/data-source.json'),true);
        if(($mode[$module]['enabled']??false)!==true)throw new GuideRequestError(503,'网站内容服务尚未启用');
        $file=$root.'/.env';
        if(!is_file($file)||!is_readable($file))throw new GuideRequestError(503,'网站连接尚未配置，请填写根目录 .env');
        $raw=@file_get_contents($file,false,null,0,16385);
        if(!is_string($raw)||strlen($raw)>16384)throw new GuideRequestError(503,'网站连接配置无效');
        $raw=preg_replace('/^\xEF\xBB\xBF/','',$raw);
        // Dotenv permits whole-line # comments; PHP's INI parser does not
        // consistently ignore their contents (e.g. parentheses in the example).
        // Only strip comment lines, preserving # inside quoted values.
        $raw=preg_replace('/^[\t ]*#[^\r\n]*(?:\r?\n|$)/m','',$raw);
        $env=@parse_ini_string($raw,false,INI_SCANNER_RAW);
        if(!is_array($env))throw new GuideRequestError(503,'网站连接配置无效');
        foreach(['WOW_BACKEND_URL','WOW_SITE_URL','WOW_SITE_TOKEN','WOW_ALLOW_HTTP_FOR_TEST'] as $key)if(isset($env[$key])&&!is_string($env[$key]))throw new GuideRequestError(503,'网站连接配置无效');
        $allow=strtolower(trim($env['WOW_ALLOW_HTTP_FOR_TEST']??'false'));
        if(!in_array($allow,['true','false','1','0'],true))throw new GuideRequestError(503,'网站连接配置无效');
        $c=['backend'=>trim($env['WOW_BACKEND_URL']??''),'site'=>trim($env['WOW_SITE_URL']??''),'token'=>trim($env['WOW_SITE_TOKEN']??''),'allow_http_for_test'=>in_array($allow,['true','1'],true)];
        $this->backend=rtrim((string)($c['backend']??''),'/');$this->site=rtrim((string)($c['site']??''),'/');
        foreach([$this->backend,$this->site] as $url){$p=parse_url($url);if(!$p||!isset($p['host'])||isset($p['user'])||isset($p['query'])||isset($p['fragment'])||!in_array($p['path']??'',['','/'],true)||!in_array($p['scheme']??'',['http','https'],true)||preg_match('/[\r\n]/',$url))throw new GuideRequestError(503,'攻略服务配置无效');}
        if(!str_starts_with($this->backend,'https://')&&($c['allow_http_for_test']??false)!==true)throw new GuideRequestError(503,'攻略服务连接配置无效');
        if(!preg_match('/^[a-f0-9]{24}\.[a-f0-9]{64}$/D',(string)($c['token']??'')))throw new GuideRequestError(503,'攻略服务授权尚未配置');
        $this->config=$c;
    }
    // Older servers ignore the opt-in header. Only they need a separate settings request.
    public function settingsFor(array $response): array
    {
        if (array_key_exists('siteSettings', $response)) {
            return is_array($response['siteSettings']) ? $response['siteSettings'] : [];
        }
        try {
            return $this->request('native-content',['path'=>'/_website-settings'])['data']['value'] ?? [];
        } catch (GuideRequestError $e) {
            if ($e->status === 403) throw $e;
            return [];
        }
    }
    public function request(string $path,array $params=[],bool $withSettings=false): array
    {
        if(!preg_match('~^(?:guides(?:/[a-f0-9]{32})?|guide-categories|guide-sitemap|guide-bindings|native-content|native-search|native-sitemap)$~D',$path))throw new GuideRequestError(400,'内容路径无效');
        foreach($params as $key=>$value)if(!in_array($key,['q','category','page','pageSize','path','relatedPath','tag'],true)||!is_string($value)||strlen($value)>500)throw new GuideRequestError(400,'查询参数无效');
        $url=$this->backend.'/api/wow/v1/'.$path.($params?'?'.http_build_query($params):'');
        $read='';
        $agent=$_SERVER['HTTP_USER_AGENT']??'';
        if ($withSettings && str_starts_with($path,'guides/') && ($_SERVER['REQUEST_METHOD']??'')==='GET'
            && $agent!=='' && !preg_match('/bot|spider|crawler|preview|slurp/i',$agent)
            && !isset($_SERVER['HTTP_PURPOSE']) && !isset($_SERVER['HTTP_SEC_PURPOSE'])) {
            $read=hash_hmac('sha256',gmdate('Ymd',time()+28800).'|'.($_SERVER['REMOTE_ADDR']??'').'|'.$agent,$this->config['token']);
        }
        $curl=curl_init($url);$body='';
        curl_setopt_array($curl,[CURLOPT_FOLLOWLOCATION=>false,CURLOPT_CONNECTTIMEOUT=>2,CURLOPT_TIMEOUT=>(($params['path']??'')==='/_website-settings'?2:7),CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2,CURLOPT_HTTPHEADER=>['Accept: application/json','X-Wow-Read: '.$read,'X-Wow-Page: '.($withSettings?'1':'0'),'Authorization: Bearer '.$this->config['token'],'X-Wow-Site: '.$this->site],CURLOPT_WRITEFUNCTION=>static function($curl,string $chunk)use(&$body):int{if(strlen($body)+strlen($chunk)>8*1024*1024)return 0;$body.=$chunk;return strlen($chunk);}]);
        $ok=curl_exec($curl);
        $status=(int)curl_getinfo($curl,CURLINFO_RESPONSE_CODE);
        if($ok===false||$status===0||$status>=500)throw new GuideRequestError(503,'攻略服务暂不可用，请稍后重试');
        if($status!==200)throw new GuideRequestError(in_array($status,[400,403,404,409,429],true)?$status:502,$status===404?'攻略或分类不存在，或已下架':($status===400?'查询参数无效':'攻略服务暂不可用'));
        $result=json_decode($body,true);
        if(!is_array($result)||($result['code']??0)!==1||!is_array($result['data']??null))throw new GuideRequestError(502,'攻略服务响应无效');
        return $result;
    }
    public function media(string $url): string
    {
        if(preg_match('~^/(?:upload|uploads|static)/[^\s<>]*$~D',$url))return $this->backend.$url;
        $p=parse_url($url);return filter_var($url,FILTER_VALIDATE_URL)&&in_array($p['scheme']??'',['http','https'],true)&&!isset($p['user'])?$url:'';
    }
    public function body(string $html): string
    {
        $doc=new DOMDocument('1.0','UTF-8');$old=libxml_use_internal_errors(true);
        try{$doc->loadHTML('<?xml encoding="UTF-8"><html><body>'.$html.'</body></html>',LIBXML_NONET);}finally{libxml_clear_errors();libxml_use_internal_errors($old);}
        foreach(iterator_to_array((new DOMXPath($doc))->query('//script|//iframe|//style|//link|//form|//object|//embed|//base|//meta')) as $node)$node->parentNode?->removeChild($node);
        $siteHost=strtolower((string)parse_url($this->site??'',PHP_URL_HOST));
        foreach($doc->getElementsByTagName('*') as $node){
            foreach(iterator_to_array($node->attributes) as $a)if(str_starts_with(strtolower($a->name),'on')||in_array(strtolower($a->name),['srcdoc','srcset'],true))$node->removeAttribute($a->name);
            foreach(['src','href','poster'] as $attr)if($node->hasAttribute($attr)){$url=$this->media($node->getAttribute($attr));if($url==='')$node->removeAttribute($attr);else $node->setAttribute($attr,$url);}
            // The editor strips target on save. Restore it only for validated site links.
            if($node->tagName==='a' && $node->hasAttribute('href')){
                $host=strtolower((string)parse_url($node->getAttribute('href'),PHP_URL_HOST));
                if($host!=='' && ($host===$siteHost || $host==='wow.52okp.com')){
                    $node->setAttribute('target','_blank');
                    $rel=preg_split('/\s+/',trim($node->getAttribute('rel')),-1,PREG_SPLIT_NO_EMPTY);
                    $node->setAttribute('rel',implode(' ',array_unique([...$rel,'noopener','noreferrer'])));
                }
            }
            if($node->tagName==='img'){$node->setAttribute('loading','lazy');$node->setAttribute('referrerpolicy','no-referrer');}
        }
        $out='';foreach($doc->getElementsByTagName('body')->item(0)?->childNodes??[] as $node)$out.=$doc->saveHTML($node);return $out;
    }
}
