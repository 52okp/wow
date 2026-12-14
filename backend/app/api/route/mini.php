<?php
declare(strict_types=1);
use think\facade\Route;

// In ThinkAdmin multi-app mode these are mounted beneath /api. The old wow/v1 group is unchanged.
foreach(['home','guides','guides/detail','records','records/detail','version','talents'] as $miniRoute){
    Route::rule('v1/'.$miniRoute,'MiniProgram/endpoint','*')->completeMatch();
}
