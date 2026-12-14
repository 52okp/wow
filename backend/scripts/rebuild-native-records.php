<?php
declare(strict_types=1);
use app\service\wow\{NativeContent,NativeRecords,Store};

if (PHP_SAPI!=='cli') exit(1);
if ($argc!==2 || !in_array($argv[1],['--check','--apply'],true)) {
    fwrite(STDERR,"php scripts/rebuild-native-records.php --check | --apply\n");
    exit(2);
}
chdir(dirname(__DIR__));
require 'vendor/autoload.php';
try {
    $app=\think\admin\service\RuntimeService::init();
    $app->initialize();
    $store=Store::live();
    $records=new NativeRecords($store);
    if ($argv[1]==='--apply') {
        (new NativeContent($store))->install(false);
        $records->rebuild(false);
    }
    $report=$store->readSnapshot(fn()=>$records->inspect());
    echo json_encode($report,JSON_PRETTY_PRINT|JSON_THROW_ON_ERROR),PHP_EOL;
    foreach ($report as $row) if ($row['visibleMismatch'] || $row['missingPages']) exit(3);
} catch (Throwable $e) {
    fwrite(STDERR,"Index check failed. Verify the installed database, runtime and PHP CLI extensions. ".get_class($e)."\n");
    exit(1);
}
