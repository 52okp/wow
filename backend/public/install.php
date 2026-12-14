<?php
declare(strict_types=1);
$root=dirname(__DIR__);
ini_set('display_errors','0');set_time_limit(120);
header('Content-Type: text/html; charset=utf-8');header('Cache-Control: no-store');header('X-Frame-Options: DENY');
$https=!empty($_SERVER['HTTPS'])&&$_SERVER['HTTPS']!=='off';
session_set_cookie_params(['httponly'=>true,'secure'=>$https,'samesite'=>'Strict']);session_start();
$_SESSION['wow_install_csrf']??=bin2hex(random_bytes(24));
function h(string $s):string{return htmlspecialchars($s,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');}
$message='';$error='';$blocked=is_file($root.'/.env')||is_file($root.'/install.lock');
$checks=['PHP 8.2 或以上'=>version_compare(PHP_VERSION,'8.2.0','>='),'根目录可写'=>is_writable($root)];
foreach(['pdo_mysql','mbstring','intl','dom','curl','gd','fileinfo','openssl','zip'] as $ext)$checks['扩展 '.$ext]=extension_loaded($ext);
if(!is_dir($root.'/runtime'))@mkdir($root.'/runtime',0755,true);
$checks['运行目录可写']=is_writable($root.'/runtime');
if($blocked)$message=is_file($root.'/install.lock')&&trim(file_get_contents($root.'/install.lock'))==='installed'?'系统已安装，安装入口已锁定。':'已有配置或未完成安装记录，已停止。请检查安装日志，使用新的空库恢复安装；不会覆盖已有数据。';
elseif($_SERVER['REQUEST_METHOD']==='POST'){
    try{
        if(!is_string($_POST['csrf']??null)||!hash_equals($_SESSION['wow_install_csrf'],$_POST['csrf']))throw new RuntimeException('页面已过期，请刷新。');
        if(in_array(false,$checks,true))throw new RuntimeException('请先修复未通过的环境检查。');
        $input=[];foreach(['host','port','database','username','password','admin','admin_password'] as $key){if(!is_string($_POST[$key]??null))throw new RuntimeException('请填写完整信息。');$input[$key]=$_POST[$key];}
        require $root.'/vendor/autoload.php';
        \app\service\FreshInstall::install($root,$input);
        $message='魔兽后台安装完成。请进入管理后台，配置存储引擎并导入资料。';$blocked=true;
    }catch(Throwable $e){
        if($e instanceof PDOException){$error='数据库连接或建表失败，请检查数据库名称、账号权限和 PHP 日志。';error_log('WoW install database failure: '.$e->getCode());}
        else $error=$e->getMessage();
        $blocked=is_file($root.'/.env')||is_file($root.'/install.lock');
    }
}
?>
<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>魔兽世界无限 · 后台安装</title>
<style>body{font:16px/1.6 system-ui;background:#f3f5f8;color:#253044}main{max-width:650px;margin:32px auto;padding:28px;background:white;border-radius:12px}label{display:block;margin-top:12px}input{box-sizing:border-box;width:100%;padding:10px}button{margin:20px 0;padding:12px 22px}.error{color:#b42318}.checks{font-size:14px}</style>
<main><h1>魔兽世界无限后台</h1><p>独立项目 wow52okp · 1.1.1。使用新建空数据库，无需小程序 AppID、登录服务或教程数据。</p>
<?php if($message):?><p><?=h($message)?></p><a href="/admin/login.html">进入管理后台</a><?php endif;?>
<?php if($error):?><p class="error"><?=h($error)?></p><?php endif;?>
<?php if(!$blocked):?><div class="checks"><?php foreach($checks as $name=>$ok):?><div><?=h($name)?>：<?=$ok?'通过':'未通过'?></div><?php endforeach;?></div>
<form method="post"><input type="hidden" name="csrf" value="<?=h($_SESSION['wow_install_csrf'])?>">
<label>本机数据库地址<input name="host" value="127.0.0.1" required></label><label>数据库端口<input name="port" value="3306" required></label><label>新建的空数据库<input name="database" required></label><label>数据库用户名<input name="username" required></label><label>数据库密码<input name="password" type="password" autocomplete="new-password"></label>
<label>后台管理员账号<input name="admin" minlength="4" maxlength="40" required></label><label>后台管理员密码（12–72 字节）<input name="admin_password" type="password" minlength="12" maxlength="72" autocomplete="new-password" required></label><button type="submit">安装独立后台</button></form><?php endif;?>
</main></html>
