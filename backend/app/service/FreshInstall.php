<?php
declare(strict_types=1);
namespace app\service;
use PDO;
use RuntimeException;
use think\facade\Db;

final class FreshInstall
{
    public static function credentials(string $username,string $password): void
    {
        if(!preg_match('/^[a-zA-Z0-9_]{4,40}$/D',$username)||!AdminPassword::validateNew($password))throw new RuntimeException('管理员账号需为 4–40 位字母、数字或下划线；密码需符合 12–72 字节要求。');
    }
    public static function schema(\think\App $app,string $username,string $password): void
    {
        self::credentials($username,$password);
        $app->console->call('migrate:run',['--no-interaction']);
        if(Db::name('system_user')->count())throw new RuntimeException('管理员已存在，拒绝覆盖。');
        Db::name('system_user')->insert(['id'=>10000,'username'=>$username,'password'=>AdminPassword::make($password),'nickname'=>'魔兽管理员','status'=>1,'is_deleted'=>0]);
        SchemaHealth::check($app->getRootPath());
    }
    public static function install(string $root,array $input): void
    {
        if(is_file($root.'/.env')||is_file($root.'/install.lock'))throw new RuntimeException('配置或安装锁已存在，拒绝覆盖。');
        self::credentials($input['admin'],$input['admin_password']);
        foreach(['database','username'] as $key)if(!preg_match('/^[a-zA-Z0-9_]{1,64}$/D',$input[$key]))throw new RuntimeException('数据库名或用户名格式无效。');
        if(!in_array($input['host'],['127.0.0.1','localhost'],true)||!ctype_digit($input['port'])||(int)$input['port']<1||(int)$input['port']>65535)throw new RuntimeException('仅支持连接本机 MySQL，请检查端口。');
        $db=new PDO('mysql:host='.$input['host'].';port='.$input['port'].';dbname='.$input['database'].';charset=utf8mb4',$input['username'],$input['password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
        if($db->query('SHOW TABLES')->fetchColumn()!==false)throw new RuntimeException('请选择新的空数据库；不会修改已有站点数据库。');
        $handle=@fopen($root.'/install.lock','x');if(!$handle)throw new RuntimeException('无法创建安装锁，或另一个安装正在进行。');
        fwrite($handle,'installing');fclose($handle);chmod($root.'/install.lock',0600);
        $config=['ADMIN_USERNAME'=>$input['admin'],'APP_DEBUG'=>'false','APP_VERSION'=>'1.1.3','DB_TYPE'=>'mysql','DB_MYSQL_HOST'=>$input['host'],'DB_MYSQL_PORT'=>$input['port'],'DB_MYSQL_DATABASE'=>$input['database'],'DB_MYSQL_USERNAME'=>$input['username'],'DB_MYSQL_PASSWORD_B64'=>base64_encode($input['password']),'DB_MYSQL_PREFIX'=>'','DB_MYSQL_CHARSET'=>'utf8mb4','CACHE_TYPE'=>'file','SESSION_TYPE'=>'file','SESSION_NAME'=>'wow_admin','SESSION_EXPIRE'=>'7200','OSS_ORIGIN'=>'https://app.52okp.com','OSS_PROJECT'=>'wow52okp','OSS_TOKEN'=>''];
        $text='';foreach($config as $key=>$value)$text.=$key.'='.$value."\n";
        $env=fopen($root.'/.env','x');if(!$env)throw new RuntimeException('无法创建配置。');
        try{if(fwrite($env,$text)!==strlen($text))throw new RuntimeException('配置写入不完整。');}finally{fclose($env);}chmod($root.'/.env',0600);
        $app=\think\admin\service\RuntimeService::init(new \think\App($root.DIRECTORY_SEPARATOR));$app->initialize();
        self::schema($app,$input['admin'],$input['admin_password']);
        if(file_put_contents($root.'/install.lock','installed',LOCK_EX)!==9)throw new RuntimeException('无法完成安装锁。');
    }
}
