<?php
return [
    // Reverse proxies may share a peer address. Raise this quota at the origin
    // and enforce individual visitor quotas at the trusted edge when needed.
    'requests_per_minute' => max(1, (int)env('WOW_REQUESTS_PER_MINUTE', 3000)),
];
