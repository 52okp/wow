<?php
declare(strict_types=1);
namespace app\service;

use think\facade\Db;
use app\service\wow\Fault;

/** Server credentials, never browser credentials. No schema migration or config cache. */
final class SiteAccess
{
    private const TYPE='wow_clients';
    public static function origin(string $value): string
    {
        $p=parse_url(trim($value));
        if(!$p || !isset($p['scheme'],$p['host']) || !in_array(strtolower($p['scheme']),['http','https'],true) ||
            isset($p['user'],$p['pass']) || isset($p['user']) || isset($p['query']) || isset($p['fragment']) ||
            !in_array($p['path']??'',['','/'],true) || !preg_match('/^(?:[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?)$/i',$p['host']))
            throw new \InvalidArgumentException('请输入完整网站来源，例如 https://wow.52okp.com，不含路径或通配符');
        $scheme=strtolower($p['scheme']);$port=$p['port']??($scheme==='https'?443:80);
        if($port<1||$port>65535)throw new \InvalidArgumentException('端口无效');
        return $scheme.'://'.strtolower($p['host']).(($scheme==='https'&&$port===443)||($scheme==='http'&&$port===80)?'':':'.$port);
    }
    private static function query(){return Db::name('system_config')->where('type',self::TYPE);}
    public static function policy(array $v): array
    {
        if(!isset($v['protocols'])){
            $p=parse_url(self::origin((string)$v['origin']));
            return ['domain'=>$p['host'],'port'=>$p['port']??null,'protocols'=>[$p['scheme']]];
        }
        return ['domain'=>$v['domain'],'port'=>$v['port']??null,'protocols'=>$v['protocols']];
    }
    private static function inputPolicy(array $input): array
    {
        // Older clients may still create an authorization using one origin.
        if(!array_key_exists('protocols',$input))return self::policy(['origin'=>self::origin((string)($input['origin']??''))]);
        $protocols=$input['protocols'];
        if(is_string($protocols))$protocols=json_decode($protocols,true);
        if(!is_array($protocols)||!array_is_list($protocols)||!$protocols||count($protocols)>2)throw new \InvalidArgumentException('请至少选择 HTTP 或 HTTPS');
        foreach($protocols as $protocol)if(!is_string($protocol)||!in_array($protocol,['http','https'],true))throw new \InvalidArgumentException('协议仅支持 HTTP 和 HTTPS');
        $protocols=array_values(array_intersect(['http','https'],$protocols));
        $domain=trim((string)($input['domain']??''));
        if(!preg_match('/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/iD',$domain))throw new \InvalidArgumentException('域名只填写主机名，不含协议、路径或端口');
        $port=trim((string)($input['port']??''));
        if($port!==''&&(!ctype_digit($port)||(int)$port<1||(int)$port>65535))throw new \InvalidArgumentException('端口须为 1 至 65535，留空使用协议默认端口');
        return ['domain'=>strtolower($domain),'port'=>$port===''?null:(int)$port,'protocols'=>$protocols];
    }
    public static function allows(array $v,string $origin): bool
    {
        try{$p=parse_url(self::origin($origin));$policy=self::policy($v);}catch(\InvalidArgumentException $e){return false;}
        return hash_equals($policy['domain'],$p['host'])&&in_array($p['scheme'],$policy['protocols'],true)&&
            ($p['port']??($p['scheme']==='https'?443:80))===($policy['port']??($p['scheme']==='https'?443:80));
    }
    public static function listing(): array
    {
        $rows=[];foreach(self::query()->order('id desc')->select()->toArray() as $row){$v=json_decode($row['value'],true,512,JSON_THROW_ON_ERROR);unset($v['hash']);$v=array_merge($v,self::policy($v));$v['id']=$row['name'];$rows[]=$v;}return $rows;
    }
    public static function change(string $action,array $input): array
    {
        return Db::transaction(function()use($action,$input){
            $id=(string)($input['id']??'');$secret='';
            if($action==='create'){
                $id=bin2hex(random_bytes(12));$policy=self::inputPolicy($input);
                $label=trim((string)($input['label']??''));if($label===''||mb_strlen($label)>80)throw new \InvalidArgumentException('名称须为 1 至 80 字符');
                $v=array_merge(['label'=>$label,'enabled'=>true,'created_at'=>date(DATE_ATOM)],$policy);
            }else{
                if(!preg_match('/^[a-f0-9]{24}$/D',$id))throw new \InvalidArgumentException('授权不存在');
                $row=self::query()->where('name',$id)->lock(true)->find();if(!$row)throw new \InvalidArgumentException('授权不存在');
                $v=json_decode($row['value'],true,512,JSON_THROW_ON_ERROR);
            }
            if($action==='create'||$action==='rotate'){$secret=bin2hex(random_bytes(32));$v['hash']=hash('sha256',$secret);}
            elseif($action==='update'){
                $label=trim((string)($input['label']??''));if($label===''||mb_strlen($label)>80)throw new \InvalidArgumentException('名称须为 1 至 80 字符');
                $v=array_merge($v,self::inputPolicy($input),['label'=>$label]);
            }
            elseif($action==='toggle')$v['enabled']=(string)($input['enabled']??'')==='1';
            elseif($action==='delete'){self::query()->where('name',$id)->delete();return ['id'=>$id];}
            else throw new \InvalidArgumentException('未知操作');
            $v=array_merge($v,self::policy($v));
            $v['origin']=$v['protocols'][0].'://'.$v['domain'].($v['port']===null?'':':'.$v['port']);
            $v['updated_at']=date(DATE_ATOM);$json=json_encode($v,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
            if($action==='create')self::query()->insert(['type'=>self::TYPE,'name'=>$id,'value'=>$json]);else self::query()->where('name',$id)->update(['value'=>$json]);
            return ['id'=>$id,'origin'=>$v['origin'],'token'=>$secret!==''?$id.'.'.$secret:''];
        });
    }
    public static function verify(string $authorization,string $origin): void
    {
        $denied=static function(){throw new Fault('SITE_ACCESS_DENIED','站点未授权或凭据已失效',403);};
        if(!preg_match('/^Bearer ([a-f0-9]{24})\.([a-f0-9]{64})$/D',$authorization,$m))$denied();
        $row=self::query()->where('name',$m[1])->find();if(!$row)$denied();
        $v=json_decode($row['value'],true);if(!is_array($v)||empty($v['enabled'])||!hash_equals((string)($v['hash']??''),hash('sha256',$m[2])))$denied();
        if(!self::allows($v,$origin))$denied();
    }
}
