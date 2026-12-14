<?php

declare(strict_types=1);
/**
 * // +----------------------------------------------------------------------
 * // | Payment Plugin for ThinkAdmin
 * // +----------------------------------------------------------------------
 * // | 版权所有 2014~2026 ThinkAdmin [ thinkadmin.top ]
 * // +----------------------------------------------------------------------
 * // | 官方网站: https://thinkadmin.top
 * // +----------------------------------------------------------------------
 * // | 开源协议 ( https://mit-license.org )
 * // | 免责声明 ( https://thinkadmin.top/disclaimer )
 * // | 会员免费 ( https://thinkadmin.top/vip-introduce )
 * // +----------------------------------------------------------------------
 * // | gitee 代码仓库：https://gitee.com/zoujingli/ThinkAdmin
 * // | github 代码仓库：https://github.com/zoujingli/ThinkAdmin
 * // +----------------------------------------------------------------------
 */
use think\admin\service\RuntimeService;

if(!is_file(__DIR__.'/../install.lock')||trim((string)file_get_contents(__DIR__.'/../install.lock'))!=='installed'){http_response_code(503);header('Content-Type: text/plain; charset=utf-8');exit('魔兽后台尚未安装完成，请通过 install.php 初始化独立空数据库。');}

// 加载基础文件
require __DIR__ . '/../vendor/autoload.php';

// WEB应用初始化
RuntimeService::doWebsiteInit();
