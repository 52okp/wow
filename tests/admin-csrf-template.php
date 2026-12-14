<?php
declare(strict_types=1);
require dirname(__DIR__) . '/vendor/autoload.php';
$app = \think\admin\service\RuntimeService::init();
$app->initialize();
set_exception_handler(static function (Throwable $e): void { fwrite(STDERR, (string)$e); exit(1); });
$cache = dirname(__DIR__) . '/runtime/test-admin-csrf-' . bin2hex(random_bytes(6)) . '/';
$render = static function (string $source) use ($cache): string {
    $level = ob_get_level();
    ob_start();
    try {
        (new \think\Template(['cache_path' => $cache, 'tpl_cache' => false]))->display($source . '<main>render-complete</main>');
        return ob_get_clean();
    } catch (Throwable $e) {
        while (ob_get_level() > $level) ob_end_clean();
        throw $e;
    }
};
try {
    $bad = '<meta name="admin-csrf" content="{:app' . chr(92) . 'service' . chr(92) . 'AdminSecurity::csrf()}">';
    try {
        $render($bad);
        throw new RuntimeException('Broken template unexpectedly rendered');
    } catch (Error $e) {
        if (!str_contains($e->getMessage(), 'appserviceAdminSecurity')) throw $e;
    }
    foreach (['full.html', 'index/index.html'] as $name) {
        $source = file_get_contents(dirname(__DIR__) . '/app/admin/view/' . $name);
        if (!preg_match('/<meta name="admin-csrf" content="[^"]*">/', $source, $match)) {
            throw new RuntimeException('CSRF tag missing: ' . $name);
        }
        for ($i = 0; $i < 2; $i++) {
            $html = $render($match[0]);
            if (!preg_match('/content="([a-f0-9]{64})"/', $html, $token) ||
                !hash_equals(\app\service\AdminSecurity::csrf(), $token[1]) ||
                !str_ends_with($html, '<main>render-complete</main>')) {
                throw new RuntimeException('Template CSRF rendering failed: ' . $name);
            }
        }
    }
    echo "Both real CSRF template tags rendered with a valid session token; old syntax reproduced the failure.\n";
} finally {
    foreach (glob($cache . '*.php') ?: [] as $file) unlink($file);
    if (is_dir($cache)) rmdir($cache);
}
