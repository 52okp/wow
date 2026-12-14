<?php
declare(strict_types=1);
return [
    // Administrative switch must also be on. Default deployment exposes nothing.
    'public_enabled' => filter_var(env('WOW_MINI_PUBLIC_ENABLED', false), FILTER_VALIDATE_BOOLEAN),
    'asset_origin' => (string)env('WOW_MINI_ASSET_ORIGIN', ''),
    // An edge proxy can enforce per-client quotas; at origin use the socket peer.
    'requests_per_minute' => max(10, min(6000, (int) env('WOW_MINI_REQUESTS_PER_MINUTE', 120))),
];
