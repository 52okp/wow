<?php
declare(strict_types=1);

/**
 * ThinkAdmin loads per-application sys.php files during Library::register(), before it decides
 * whether to start a session. This file runs on both HTTP and think CLI startup.
 * No Composer metadata, application entry point or file under vendor is changed.
 */
(static function (): void {
    // Only when the installed autoloaders did not already resolve a class.
    // The names and paths are fixed, never taken from an HTTP parameter.
    spl_autoload_register(static function (string $class): void {
        static $paths = [
            'app\\admin\\controller\\MiniProgram' => 'admin/controller/MiniProgram.php',
            'app\\api\\controller\\MiniProgram' => 'api/controller/MiniProgram.php',
            'app\\api\\controller\\Wow' => 'api/controller/Wow.php',
            'app\\admin\\controller\\Console' => 'admin/controller/Console.php',
            'app\\middleware\\AdminAccess' => 'middleware/AdminAccess.php',
            'app\\service\\AdminSecurity' => 'service/AdminSecurity.php',
            'app\\service\\SiteAccess' => 'service/SiteAccess.php',
        ];
        static $services = [
            'MiniData', 'MiniGuideContent', 'MiniGuides', 'MiniHome', 'MiniRequest', 'MiniSettings',
            // Existing shared services may only be covered by a site's legacy class map.
            'Fault', 'GuideBatch', 'GuideDiscovery', 'GuideHtml', 'GuideMigration',
            'GuidePublication', 'GuideQuery', 'GuideReads', 'NativeContent', 'NativeImport',
            'NativePage', 'NativeRecords', 'Query', 'QuestRoute', 'RichText', 'Schema', 'Store', 'Upload',
        ];
        if (isset($paths[$class])) {
            $path = dirname(__DIR__) . '/' . $paths[$class];
        } elseif (str_starts_with($class, 'app\\service\\wow\\')) {
            $name = substr($class, strlen('app\\service\\wow\\'));
            if (in_array($name, $services, true)) {
                $path = dirname(__DIR__) . '/service/wow/' . $name . '.php';
            }
        }
        if (isset($path) && is_file($path)) {
            require_once $path;
        }
    }, true, false);

    if (PHP_SAPI === 'cli') {
        return;
    }
    // Require agreement between the external URL and ThinkPHP's resolved path
    // (including an nginx index.php?s=... rewrite). Do not alter other routes.
    $path = explode('?', (string)($_SERVER['REQUEST_URI'] ?? ''), 2)[0];
    if (!preg_match('~^/api/v1/(?:home|guides(?:/detail)?|records(?:/detail)?|version|talents)/?$~D', $path)) {
        return;
    }
    $request = request();
    if (trim($request->pathinfo(), '/') !== trim($path, '/')) {
        return;
    }
    $request->setPathinfo(trim($path, '/'));
    $query = $request->get(false);
    // Keep even malformed public requests stateless. Only strip a flag we
    // inserted ourselves; a client-supplied key must fail the query allowlist.
    if (!array_key_exists('not_init_session', $query)) {
        define('WOW_MINI_NO_SESSION', true);
    }
    $query['not_init_session'] = '1';
    $request->withGet($query);
})();
