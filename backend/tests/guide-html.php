<?php
declare(strict_types=1);
require dirname(__DIR__).'/vendor/autoload.php';
use app\service\wow\{GuideHtml,Fault};
function check(bool $v,string $m):void {if(!$v)throw new RuntimeException($m);}
$r=GuideHtml::parse('<!doctype html><html><head><title>测试攻略</title><meta name="description" content="测试摘要"><style>body{display:none}</style></head><body><nav>导航</nav><article><h2>步骤</h2><p onclick="alert(1)">正文<script>alert(1)</script></p><table><tr><td>材料</td></tr></table><img src="images/a.png"><img src="https://example.com/a.png" onerror="alert(2)"><iframe src="https://example.com"></iframe><a href="javascript:alert(1)">链接</a></article></body></html>');
check($r['title']==='测试攻略'&&$r['summary']==='测试摘要','metadata');
check(str_contains($r['content'],'材料')&&str_contains($r['content'],'<table>'),'table preserved');
foreach(['<script','onclick','onerror','javascript:','<iframe','<style','导航'] as $bad)check(!str_contains($r['content'],$bad),'sanitize '.$bad);
check(count($r['warnings'])===2,'missing assets warning');
$indented = <<<'HTML'
<article>
  <h2>标题</h2>

  <p><strong>WoW</strong> <em>Forever</em><br>下一行</p>
  <ul>
    <li>一</li>
    <li>二</li>
  </ul>
  <table>
    <tbody>
      <tr>
        <td>表格</td>
      </tr>
    </tbody>
  </table>
  <pre><code>  first
    second</code></pre>
</article>
HTML;
$expected = '<h2>标题</h2><p><strong>WoW</strong> <em>Forever</em><br>下一行</p>'
    . '<ul><li>一</li><li>二</li></ul><table><tbody><tr><td>表格</td></tr></tbody></table>'
    . "<pre><code>  first\n    second</code></pre>";
check(GuideHtml::parse($indented)['content'] === $expected, 'remove block indentation but keep inline spaces, br and code');
check(GuideHtml::parse("<main>\n<p>A</p>  <p>B</p>\n</main>")['content'] === '<p>A</p><p>B</p>', 'main whitespace');
check(GuideHtml::parse("<body>\n<p>A</p>\n<p>B</p>\n</body>")['content'] === '<p>A</p><p>B</p>', 'body whitespace');
check(GuideHtml::parse('<h1>片段标题</h1><p>正文</p>')['title']==='片段标题','fragment');
foreach(['',str_repeat('x',1024*1024+1),"\xff",'<script>alert(1)</script>'] as $html){try{GuideHtml::parse($html);throw new RuntimeException('invalid accepted');}catch(Fault $e){}}
echo "PASS HTML metadata, body extraction, script/event/URL filtering, table preservation, relative-image warning, size/encoding/empty rejection\n";
