<?php
declare(strict_types=1);
namespace app\service\wow;

/** Import article content only; never stores or executes an uploaded document. */
final class GuideHtml
{
    /** wangEditor turns indentation between blocks into paragraphs and can lose indented tables. */
    private static function removeIndentation(\DOMXPath $xpath, \DOMNode $root): void
    {
        $blocks = array_flip(explode(' ', 'article main section div p h1 h2 h3 h4 h5 h6 ul ol li blockquote pre hr table thead tbody tfoot tr th td'));
        $spaces = $xpath->query('.//text()[normalize-space(.)="" and not(ancestor::pre or ancestor::code)]', $root);
        foreach ($spaces as $text) {
            $parent = $text->parentNode;
            $prev = $text->previousSibling;
            $next = $text->nextSibling;
            // Keep separators between inline elements, e.g. <strong>WoW</strong> <em>Forever</em>.
            if (isset($blocks[$prev?->nodeName]) || isset($blocks[$next?->nodeName])
                || (($parent === $root || in_array($parent->nodeName, ['div','section','main'], true)) && (!$prev || !$next))) {
                $parent->removeChild($text);
            }
        }
    }

    public static function parse(string $html): array
    {
        if ($html === '' || strlen($html) > 1024*1024 || !mb_check_encoding($html, 'UTF-8'))
            throw new Fault('INVALID_ARGUMENT', '请选择不超过 1MB 的 UTF-8 HTML 文件');
        $doc = new \DOMDocument('1.0', 'UTF-8');
        $prior = libxml_use_internal_errors(true);
        try { $doc->loadHTML('<?xml encoding="UTF-8">'.$html, LIBXML_NONET); }
        finally { libxml_clear_errors(); libxml_use_internal_errors($prior); }
        $xpath = new \DOMXPath($doc);
        $root = $xpath->query('//article')->item(0) ?? $xpath->query('//main')->item(0) ?? $xpath->query('//body')->item(0);
        if (!$root) throw new Fault('INVALID_ARGUMENT', '未找到攻略正文');
        $title = trim($doc->getElementsByTagName('title')->item(0)?->textContent ?? '');
        if ($title === '') $title = trim($xpath->query('.//h1', $root)->item(0)?->textContent ?? '');
        $summary = trim($xpath->query('//meta[translate(@name,"ABCDEFGHIJKLMNOPQRSTUVWXYZ","abcdefghijklmnopqrstuvwxyz")="description"]')->item(0)?->getAttribute('content') ?? '');
        $warnings = ['仅导入正文，脚本、表单、全局样式和导航不保留；请核对编辑器中的排版。'];
        foreach (iterator_to_array($xpath->query('.//nav|.//footer', $root)) as $node) $node->parentNode?->removeChild($node);
        $missing = 0;
        foreach (iterator_to_array($xpath->query('.//img', $root)) as $img) {
            if (!RichText::safeUrl($img->getAttribute('src'))) {
                $missing++;
                $placeholder = $doc->createElement('p');
                $placeholder->appendChild($doc->createTextNode('[图片待补充'.($img->getAttribute('alt')!==''?'：'.$img->getAttribute('alt'):'').']'));
                $img->parentNode?->replaceChild($placeholder, $img);
            }
        }
        if ($missing) $warnings[] = "有 {$missing} 张图片地址不能直接使用，请在编辑器中通过素材库或上传图片替换。";
        self::removeIndentation($xpath, $root);
        $body = ''; foreach ($root->childNodes as $node) $body .= $doc->saveHTML($node);
        $content = RichText::clean($body);
        if (trim(strip_tags($content)) === '' && !str_contains($content, '<img')) throw new Fault('INVALID_ARGUMENT', '文件没有可导入的正文');
        if (mb_strlen($content) > 500000) throw new Fault('INVALID_ARGUMENT', '正文不能超过 50 万字符');
        return ['title'=>mb_substr($title,0,255),'summary'=>mb_substr($summary,0,1000),'content'=>$content,'warnings'=>$warnings];
    }
}
