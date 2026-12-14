<?php
declare(strict_types=1);

// Render without site settings, remote content, or an external asset request.
function showVisitorError(int $status, bool $guide = false): never
{
    http_response_code($status);
    header('Content-Type: text/html; charset=UTF-8');
    header('Cache-Control: private, no-store');
    if ($status === 405) header('Allow: GET, HEAD');

    $retry = $status >= 500 || in_array($status, [409, 429], true);
    [$heading, $hint] = match ($status) {
        404 => [$guide ? '攻略不存在或已下架' : '找不到这个页面', '请检查网址，或返回首页查找其他内容。'],
        400, 405 => ['无法打开这个链接', '请检查网址，或返回首页重新选择。'],
        403 => ['此页面暂不可访问', '你可以返回首页，或稍后再来看看。'],
        429 => ['访问有点频繁', '请稍等一分钟，再试一次。'],
        default => ['页面暂时未能加载', '请稍等片刻，再试一次。'],
    };
    $home = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) === '/';
    $tool = '/tools/talent-calc/?v=hub5';
    ?>
<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,follow">
<meta name="theme-color" content="#f8efdc">
<title><?= $heading ?> · 魔兽世界无限资料站</title>
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;min-height:100svh;display:grid;place-items:center;padding:24px 16px;
  background:radial-gradient(ellipse at 50% 35%,#fffaf0 0%,#f8efdc 65%,#efe1c3);
  color:#09344c;font:16px/1.65 "Microsoft YaHei UI","PingFang SC",system-ui,sans-serif}
main{width:100%;max-width:32rem;padding:36px 24px;text-align:center;
  border:1px solid #d6bf96;border-radius:16px;background:#fff9ec;
  box-shadow:0 12px 36px #6c482015,inset 0 0 0 5px #fff9ec,inset 0 0 0 6px #ecdfc4}
.brand{color:#805927;font-size:.88rem;font-weight:600;letter-spacing:.12em}
.compass{display:flex;align-items:center;justify-content:center;gap:16px;margin:22px auto 18px}
.compass:before,.compass:after{content:"";height:1px;width:18%;background:linear-gradient(90deg,transparent,#c7a36b)}
.compass:after{transform:rotate(180deg)}
h1{font-size:clamp(1.38rem,5vw,1.8rem);line-height:1.4;margin:0}
p{color:#685f50;margin:9px 0 26px;font-size:.97rem}
nav{display:flex;flex-wrap:wrap;justify-content:center;gap:12px}
a{color:#164562;text-decoration:none}
.action{display:inline-flex;align-items:center;justify-content:center;gap:9px;min-height:46px;min-width:136px;
  padding:8px 18px;background:#fffdf7;border:1px solid #c6af86;border-radius:8px;font-weight:650}
.action:hover{background:#f6ecd6;border-color:#ad8a54}
.primary{background:#093b54;color:#fff;border-color:#093b54;box-shadow:0 3px 7px #093b5421}
.primary:hover{background:#125e7a;border-color:#125e7a}
a:focus-visible{outline:3px solid #b0762c;outline-offset:4px}
.action:active{transform:translateY(1px)}
.more{display:inline-block;margin-top:20px;font-size:.9rem}
.more:hover{text-decoration:underline}
@media(max-width:398px){main{padding:28px 20px}nav{flex-direction:column;gap:10px}}
@media(prefers-reduced-motion:no-preference){[aria-busy=true] svg{animation:spin .9s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}}
</style>
</head>
<body>
<main>
  <div class="brand">魔兽世界无限资料站</div>
  <div class="compass" aria-hidden="true">
    <svg width="84" height="84" viewBox="0 0 88 88">
      <circle cx="44" cy="44" r="38" fill="#f9edcf" stroke="#bc9659"/>
      <circle cx="44" cy="44" r="33" fill="#103c53" stroke="#946935" stroke-width="1.5"/>
      <circle cx="44" cy="44" r="28" fill="none" stroke="#d7b981" stroke-dasharray="1 4.5"/>
      <path d="M44 1l3 5-3 5-3-5zm0 76l3 5-3 5-3-5zM1 44l5-3 5 3-5 3zm76 0 5-3 5 3-5 3z" fill="#b27d39"/>
      <path d="M44 16l5 23 20 5-20 5-5 23-5-23-20-5 20-5z" fill="#c99149" transform="rotate(30 44 44)"/>
      <path d="M44 16v28l-5-5zm0 28h25l-20 5zm0 0v28l5-23zm0 0H19l20 5z" fill="#ffdf99" transform="rotate(30 44 44)"/>
      <circle cx="44" cy="44" r="4" fill="#fff4ce" stroke="#905e26"/>
    </svg>
  </div>
  <h1><?= $heading ?></h1>
  <p><?= $hint ?></p>
  <nav aria-label="页面操作">
    <?php if ($retry): ?>
    <a class="action primary" id="retry" href="">
      <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">
        <path d="M20 10a8.2 8.2 0 1 0-.9 6M20 4v6h-6"/>
      </svg>
      <span>重新加载</span>
    </a>
    <?php endif; ?>
    <?php if (!$home): ?><a class="action<?= $retry?'':' primary' ?>" href="/">返回首页</a><?php endif; ?>
    <?php if ($home || !$retry): ?><a class="action" href="<?= $tool ?>">天赋模拟器</a><?php endif; ?>
  </nav>
  <?php if (!$home && $retry): ?><a class="more" href="<?= $tool ?>">天赋模拟器　›</a><?php endif; ?>
</main>
<?php if ($retry): ?>
<script>
(function () {
  var retry = document.getElementById('retry');
  var label = retry.querySelector('span');
  function reset() {
    retry.removeAttribute('aria-busy');
    label.textContent = '重新加载';
  }
  retry.addEventListener('click', function (event) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (retry.hasAttribute('aria-busy')) return;
    retry.setAttribute('aria-busy','true');
    label.textContent = '加载中…';
    setTimeout(reset, 10000);
    window.location.reload();
  });
  window.addEventListener('pageshow', reset);
})();
</script>
<?php endif; ?>
</body>
</html>
<?php
    exit;
}
