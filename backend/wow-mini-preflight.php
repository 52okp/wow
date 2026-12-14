<?php
declare(strict_types=1);
/*
 * CLI only. No database, application startup, writes, network, subprocesses or
 * execution of project/vendor PHP files. Designed for the stock ThinkAdmin
 * layout at 962e8c44078f5ba1cfb736f7cb3c74bb18b8e047, not a fresh install.
 */
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
ini_set('display_errors', '0');
function stopCheck(string $why): void {
    fwrite(STDERR, "[STOP] $why\n未执行部署。请暂停更新，不要在线重建加载表。\n");
    exit(1);
}
set_exception_handler(static function (Throwable $e): void {
    stopCheck('检查未完成。请核对 PHP CLI、可读权限与网站目录，勿提供密码。');
});
function readText(string $file, string $label): string {
    if (!is_file($file) || !is_readable($file) || ($s = @file_get_contents($file)) === false) {
        stopCheck($label.' 缺失或不可读');
    }
    return $s;
}
function safeTarget(string $dir, string $rel): string {
    $path = $dir;
    foreach (explode('/', $rel) as $part) {
        if ($part === '' || $part === '.' || $part === '..') stopCheck('清单路径异常');
        $path .= '/'.$part;
        if (is_link($path)) stopCheck("更新路径含符号链接，需人工核对：$rel");
    }
    return $path;
}
function shaMatch(string $path, string $hash, string $label): void {
    if (!is_file($path) || @hash_file('sha256', $path) !== $hash) {
        stopCheck("文件缺失或 SHA-256 不一致：$label");
    }
}
function compactSource(string $source): string {
    $result = '';
    foreach (token_get_all($source) as $t) {
        if (!is_array($t)) $result .= $t;
        elseif (!in_array($t[0], [T_WHITESPACE,T_COMMENT,T_DOC_COMMENT,T_OPEN_TAG], true)) $result .= $t[1];
    }
    return $result;
}
if ($argc !== 3 || !in_array($argv[1], ['before', 'after'], true) || $argv[2] === '' || $argv[2][0] !== '/') {
    stopCheck('用法：php wow-mini-preflight.php before或after /完整的后端项目根路径');
}
$before = $argv[1] === 'before';
$root = realpath($argv[2]);
if (!$root || $root === '/' || !is_dir($root.'/app') || !is_dir($root.'/public')) stopCheck('请输入同时含 app、public 和 think 的项目根，不是 public 目录');
if ($before && ($root === __DIR__ || str_starts_with(__DIR__.'/', $root.'/'))) stopCheck('请先在网站目录之外单独解压修正版，再运行 before');
echo '检查模式：'.$argv[1].'，PHP CLI '.PHP_VERSION."\n";
if (PHP_VERSION_ID < 80200) stopCheck('随包依赖基线最低检查 PHP 8.2，实际开发测试为 PHP 8.4；请先核对 CLI 和网站版本，不要直接切换生产 PHP');
foreach (['tokenizer','pdo_mysql','mbstring','intl','dom','gd','curl','zlib','openssl'] as $ext) {
    if (!extension_loaded($ext)) stopCheck("PHP CLI 缺少扩展：$ext");
}
$base = [
    'app/admin/controller/Console.php' => '925875860d43cd234dc3d68fb8eac744dee7c4125320f36f294c90f0d6de5191',
    'app/service/wow/GuideDiscovery.php' => 'e765b73b5c6f1cb4a79cb656b87fe7d4eb234caf21c40a518cda9546ab0052d4',
    'app/service/wow/GuideMigration.php' => '0600e41b0ca7fa4eaf1c0158f683c50003b998184ee57135b8c4930135937858',
    'app/service/wow/GuidePublication.php' => 'bbbabe33e51fdddda2b4d79f07924974ab11afb3586fc116ba90d4cb6e1d37d7',
    'app/service/wow/GuideQuery.php' => 'c0da178c0f1e3b655e3d70486e9f5d9af8f1edd6800a581b792c220a99e525dd',
    'app/service/wow/QuestRoute.php' => 'a733eef7897ad176283b494a5abd4a80966a55004defeef203bc3d3bb66dd0be',
    'app/service/wow/RichText.php' => '8ad7abe0f34b081d93aceb6e35c92cbe2d752c28527beb2408bb35aaf5b83923',
];
$added = [
    'app/admin/controller/MiniProgram.php','app/api/controller/MiniProgram.php',
    'app/api/route/mini.php','app/api/sys.php','app/service/wow/MiniData.php',
    'app/service/wow/MiniGuideContent.php','app/service/wow/MiniGuides.php',
    'app/service/wow/MiniHome.php','app/service/wow/MiniRequest.php','app/service/wow/MiniSettings.php',
    'config/mini.php','database/migrations/20261214000001_install_mini_program.php',
];
$php = array_merge(array_keys($base),$added);
$meta = ['wow-mini-preflight.php', '宝塔更新与回退说明.md','修正版测试说明.md'];
$manifest = '小程序修正版文件清单-SHA256.txt';
$console = 'public/static/console/';
$configJs = $console.'_app.config.js';
$source = readText(__DIR__.'/'.$manifest, $manifest);
$seen = [];
$static = 0;
foreach (preg_split('/\r?\n/',rtrim($source,"\r\n")) as $line) {
    if (!preg_match('/^([a-f0-9]{64})  ([^\x00-\x1f\\\\]+)$/D',$line,$m)) stopCheck('文件清单格式错误');
    [, $hash, $rel] = $m;
    if (isset($seen[$rel])) stopCheck('文件清单包含重复路径');
    $seen[$rel] = true;
    $isPhp = in_array($rel,$php,true);
    if (str_starts_with($rel, $console)) {
        if ($rel === $configJs || !preg_match('~^public/static/console/[A-Za-z0-9._/-]+\.(?:js|html|css|svg|ico|woff2?)$~D',$rel)) stopCheck('清单含不应覆盖的 Admin 资源');
        ++$static;
    } elseif (!$isPhp && !in_array($rel,$meta,true)) {
        stopCheck('清单含不在本版允许范围内的文件');
    }
    $file = safeTarget(__DIR__, $rel);
    $dest = safeTarget($root, $rel);
    shaMatch($file, $hash, '增量包 '.$rel);
    if ($isPhp) {
        try { token_get_all(readText($file,$rel), TOKEN_PARSE); }
        catch (ParseError $e) { stopCheck("当前 PHP 无法解析：$rel"); }
    }
    if (!$before) {
        shaMatch($dest,$hash,'目标站 '.$rel);
    } elseif (isset($base[$rel])) {
        $old = readText($dest,$rel);
        if (hash('sha256',str_replace("\r\n","\n",$old)) !== $base[$rel] && hash('sha256',$old) !== $hash) {
            stopCheck("当前站点与原始 PHP 基线不同，请先比对本地定制：$rel");
        }
    } elseif ($isPhp && file_exists($dest)) {
        shaMatch($dest,$hash,"新文件已被占用，禁止直接覆盖：$rel");
    } elseif (file_exists($dest) && !is_file($dest)) {
        stopCheck("目标不是普通文件：$rel");
    }
}
foreach (array_merge($php,$meta,[$console.'index.html']) as $rel) {
    if (!isset($seen[$rel])) stopCheck("清单缺少：$rel");
}
if ($static !== 187) stopCheck('编译资源数量不匹配，请使用本版完整包');
if ($before) {
    $scan = new RecursiveIteratorIterator(new RecursiveDirectoryIterator(__DIR__,FilesystemIterator::SKIP_DOTS));
    foreach ($scan as $entry) {
        $path = substr($entry->getPathname(),strlen(__DIR__)+1);
        if ($entry->isLink() || !$entry->isFile() || ($path !== $manifest && !isset($seen[$path]))) {
            stopCheck('站外解压目录含额外文件或链接，请换空目录解压');
        }
    }
    safeTarget($root,$manifest);
} else {
    shaMatch(safeTarget($root,$manifest),hash('sha256',$source),$manifest);
}
echo '[OK] 更新清单、'.count($php)." 份 PHP 语法、$static 份编译资源和目标路径。\n";
if (trim(readText($root.'/install.lock','install.lock')) !== 'installed') stopCheck('不是已安装站点；不要运行安装器');
foreach (['app/api/route/wow.php','app/api/controller/Wow.php','app/middleware/AdminAccess.php','app/service/wow/Store.php','app/service/wow/Fault.php','vendor/autoload.php','vendor/composer/ClassLoader.php'] as $path) {
    if (!is_file($root.'/'.$path) || !is_readable($root.'/'.$path)) stopCheck("现网所需文件不存在或不可读：$path");
}
foreach (['public/index.php'=>'doWebsiteInit','think'=>'doConsoleInit'] as $rel=>$init) {
    $src = compactSource(readText($root.'/'.$rel,$rel));
    if (!str_contains($src,'vendor/autoload.php') || !str_contains($src,'RuntimeService::'.$init.'(') ||
        str_contains($src,'WOW_MINI_NO_SESSION')) stopCheck("$rel 非预期入口或含旧版小程序改动，请先核对备份");
}
if (!str_contains(compactSource(readText($root.'/app/provider.php','app/provider.php')), 'AdminAccess::class')) {
    stopCheck('现有 AdminAccess 权限中间件未按基线注册，需人工核对');
}
$js = readText(safeTarget($root,$configJs),$configJs);
if (!str_contains($js,'_VBEN_ADMIN_PRO_APP_CONF_') || !str_contains($js,'VITE_GLOB_API_URL')) stopCheck('找不到原管理台运行时 API 设置，请先核对原有配置');
if (!preg_match("~[\x22']?VITE_GLOB_API_URL[\x22']?\\s*:\\s*[\x22']/admin/?[\x22']~",$js)) {
    $manual = true;
    echo "[核对] 原管理台 API 地址不是标准 /admin；先由维护者核实同源、路径和登录兼容性，确认前不要继续。\n";
}
echo "[OK] 原入口、权限中间件标记和原管理台配置文件。\n";
// Read the standard Composer 2 generated map as TEXT, without executing any site code.
$real = compactSource(readText($root.'/vendor/composer/autoload_real.php','autoload_real.php'));
$map = compactSource(readText($root.'/vendor/composer/autoload_static.php','autoload_static.php'));
if (!preg_match('/(ComposerStaticInit[a-zA-Z0-9_]+)::getInitializer/',$real,$match) || !str_contains($map, 'class'.$match[1].'{')) {
    stopCheck('未识别到匹配的 Composer 静态加载表，请在副本人工确认');
}
$onlyMap = str_contains($real,'setClassMapAuthoritative(true)');
$checks = [
    ['think\\admin\\','zoujingli/think-library/src','service/RuntimeService'],
    ['think\\admin\\','zoujingli/think-library/src','Library'],
    ['think\\admin\\','zoujingli/think-library/src','Controller'],
    ['think\\','topthink/framework/src/think','App'],
    ['think\\migration\\','topthink/think-migration/src','Migrator'],
];
foreach ($checks as [$prefix,$dir,$name]) {
    $class = $prefix.str_replace('/','\\',$name);
    $relative = $dir.'/'.$name.'.php';
    $key = var_export($class,true).'=>';
    $pfx = var_export($prefix,true).'=>array(';
    $index = strpos($map,$pfx);
    $end = $index === false ? false : strpos($map,')',$index);
    $inPsr4 = $end !== false && str_contains(substr($map,$index,$end-$index),"/$dir'");
    $pos = strpos($map,$key);
    $inMap = $pos !== false && str_contains(explode(',',substr($map,$pos,512),2)[0],"/$relative'");
    $path = $root.'/vendor/'.$relative;
    if (!is_file($path) || !is_readable($path) || (!$inMap && ($onlyMap || !$inPsr4))) {
        stopCheck("原依赖文件或标准静态映射异常：$class");
    }
}
$lib = compactSource(readText($root.'/vendor/zoujingli/think-library/src/Library.php','ThinkAdmin Library'));
$scanPos = strpos($lib,'ToolsExtend::find($dir,2,');
$sessionPos = strpos($lib,'->add(JwtSession::class)');
if ($scanPos === false || $sessionPos === false || $scanPos >= $sessionPos || !str_contains($lib,'"sys{$ext}"') || !str_contains($lib,'Library::load($info->getPathname())')) {
    stopCheck('当前 ThinkAdmin 版本的 sys.php 扫描钩子与本版不匹配，请勿覆盖');
}
$services = readText($root.'/vendor/services.php','vendor/services.php');
foreach (['think\\admin\\Library','think\\migration\\Service'] as $class) {
    if (!str_contains(str_replace('\\\\','\\',$services),$class)) stopCheck("原服务注册表未找到：$class");
}
echo "[OK] ThinkAdmin、ThinkPHP、迁移静态映射及 sys.php 启动钩子标记。\n";
if (isset($manual)) {
    fwrite(STDERR, "[REVIEW] 文件核验完成，尚需人工确认管理台 API 地址，未完成前请暂停。\n");
    exit(2);
}
echo "PASS：".($before ? '覆盖前文件检查通过' : '覆盖后文件检查通过')."。未执行站点代码、未访问数据库；仍需按说明验证登录、权限、迁移和接口。\n";
