#!/usr/bin/env node
/**
 * Royalchen UE5 Personal Website — Surgical Markdown Cleaner & Chunked Post Compiler
 *
 * Fixes legacy WordPress -> Hexo migration defects across all 542 posts:
 *  1. Filters out empty WordPress menu stubs (Untitled Post - 1/2, etc.)
 *  2. Removes duplicate H1 titles on line 1 (200+ posts)
 *  3. Normalizes Unicode NBSP (\u00a0), full-width ASCII in code/tech terms, & HTML entities
 *  4. Strips Hexo {% raw %}/{% endraw %} and BBCode [code]/[/code] artifacts
 *  5. Splits inline ![](url) images out of prose onto crisp standalone <figure> blocks
 *  6. Detects unfenced legacy code blocks (C++, Go, C#, Bash, Makefile, SQL, JSON, INI, Python)
 *     and cleanly unescapes WordPress backslashes (\_, \[, \], \*, \`) + auto-indents flat brace code
 *  7. Breaks ultra-long wall-of-text Chinese essays into readable paragraphs
 *  8. Renders clean Markdown tables, lists, blockquotes, TOC, & syntax highlighting
 *  9. Compiles into 8 fast lazy-loaded chunks (data/chunk-0..7.json) + posts-index.json + stats.json + sitemap.xml
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const DEFAULT_HEXO_POSTS = path.resolve(ROOT_DIR, '..', 'hexo', 'source', '_posts');
const LOCAL_POSTS = path.join(ROOT_DIR, 'content', 'posts');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const CHUNK_COUNT = 8;

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function decodeHtmlEntities(str) {
  return str
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#8217;|&#8216;/gi, "'")
    .replace(/&#8220;|&#8221;/gi, '"')
    .replace(/&#(\d+);/g, (_, n) => {
      const code = Number(n);
      return code >= 32 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&amp;/gi, '&');
}

function normalizeFullWidthAscii(str) {
  return str
    .replace(/[\uFF10-\uFF19\uFF21-\uFF3A\uFF41-\uFF5A]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) - 0xfee0)
    )
    .replace(/m\^2\^/gi, 'm²');
}

function unescapeCodeMarkdown(str) {
  return str
    .replace(/\\([\\`*_{}[\]()#+\-.!<>|&~])/g, '$1');
}

function unescapeProseMarkdown(str) {
  // Unescape WordPress-escaped punctuation in prose without breaking genuine **bold**
  return str
    .replace(/\\([\\`_{}[\]()#+\-.!<>|&~])/g, '$1')
    .replace(/\\\*/g, '*');
}

function parseFrontMatter(raw) {
  const match = raw.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/);
  if (!match) {
    return { meta: { title: '', date: '', id: '', categories: ['技术归档'], tags: [] }, body: raw };
  }
  const fmText = match[1];
  const body = raw.slice(match[0].length);
  const meta = {
    title: '',
    date: '',
    id: '',
    categories: [],
    tags: [],
  };

  const lines = fmText.split(/\r?\n/);
  let currentListKey = null;

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line.trim()) continue;

    const keyMatch = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
    if (keyMatch && !rawLine.startsWith(' ') && !rawLine.startsWith('\t')) {
      const key = keyMatch[1].toLowerCase();
      const val = keyMatch[2].trim();
      currentListKey = null;

      if (key === 'title') {
        meta.title = val.replace(/^['"]|['"]$/g, '').trim();
      } else if (key === 'date') {
        meta.date = val.replace(/^['"]|['"]$/g, '').trim();
      } else if (key === 'id') {
        meta.id = val.replace(/^['"]|['"]$/g, '').trim();
      } else if (key === 'categories' || key === 'category') {
        currentListKey = 'categories';
        if (val && val !== '[]') {
          const cleaned = val
            .replace(/^\[|\]$/g, '')
            .split(',')
            .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
            .filter(Boolean);
          meta.categories.push(...cleaned);
        }
      } else if (key === 'tags' || key === 'tag') {
        currentListKey = 'tags';
        if (val && val !== '[]') {
          const cleaned = val
            .replace(/^\[|\]$/g, '')
            .split(',')
            .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
            .filter(Boolean);
          meta.tags.push(...cleaned);
        }
      }
      continue;
    }

    if (currentListKey) {
      const item = line.replace(/^[\s-]+/, '').trim().replace(/^['"]|['"]$/g, '').trim();
      if (item && item !== '[]') {
        meta[currentListKey].push(item);
      }
    }
  }

  meta.categories = [
    ...new Set(
      meta.categories
        .map((c) => c.trim())
        .filter((c) => c && c.toLowerCase() !== 'uncategorized')
    ),
  ];
  if (meta.categories.length === 0) meta.categories = ['技术归档'];
  meta.tags = [...new Set(meta.tags.map((t) => t.trim()).filter(Boolean))];

  return { meta, body };
}

function preCleanBody(rawBody, title) {
  let s = rawBody
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u00a0\u200b\ufeff]/g, ' ')
    .replace(/<!--\s*more\s*-->/gi, '\n')
    .replace(/\{%\s*raw\s*%\}/gi, '')
    .replace(/\{%\s*endraw\s*%\}/gi, '')
    .replace(/\{%\s*codeblock(?:\s+([^\s%]+))?[^%]*%\}/gi, (_, lang) => `\n\`\`\`${lang || ''}\n`)
    .replace(/\{%\s*endcodeblock\s*%\}/gi, '\n\`\`\`\n')
    .replace(/\[code(?:=([^\]]+))?\]/gi, (_, lang) => `\n\`\`\`${lang || ''}\n`)
    .replace(/\[\/code\\?\]/gi, '\n\`\`\`\n');

  s = decodeHtmlEntities(s);
  s = normalizeFullWidthAscii(s);

  // Convert legacy CSDN/WP <pre class="cpp">...</pre> blocks to fenced markdown
  s = s.replace(/<pre\b[^>]*class=["']?([a-zA-Z0-9+#-]+)["']?[^>]*>([\s\S]*?)<\/pre>/gi, (_, lang, inner) => {
    const cleanInner = inner.replace(/<br\s*\/?>/gi, '\n').replace(/<\/?(?:code|span|font|p|div)\b[^>]*>/gi, '');
    return `\n\`\`\`${lang.toLowerCase()}\n${cleanInner.trim()}\n\`\`\`\n`;
  });
  s = s.replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_, inner) => {
    const cleanInner = inner.replace(/<br\s*\/?>/gi, '\n').replace(/<\/?(?:code|span|font|p|div)\b[^>]*>/gi, '');
    return `\n\`\`\`\n${cleanInner.trim()}\n\`\`\`\n`;
  });

  // Strip stray CSDN/WP inline HTML styling wrappers without ever touching C++ <iostream> or <T>
  s = s.replace(/<br\s*\/?>/gi, '\n');
  s = s.replace(/<\/?(?:span|font|div|center|section|article|strong|em|u|sub|sup|tbody|thead)\b(?:\s+[^>]*)?>/gi, '');
  s = s.replace(/<p\b(?:\s+[^>]*)?>/gi, '\n');
  s = s.replace(/<\/p>/gi, '\n');
  // Clean orphaned opening <pre ...> tags without closing tag (from broken CSDN exports)
  s = s.replace(/<pre\b[^>]*>/gi, '\n');
  s = s.replace(/<\/pre>/gi, '\n');

  // Strip trailing backslash line continuations from WP export
  s = s.replace(/\\\n/g, '\n');

  // Split inline "#include <" preceded by short Chinese/section heading onto a new line
  s = s.replace(/([^\n]{1,60}?)\s+(#include\s*<[a-zA-Z0-9_.\/]+>)/g, '$1\n\n$2');
  // Convert inline long dash/underscore dividers (15+) into standalone horizontal rules
  s = s.replace(/([^\n])\s*([-_]{15,})\s*([^\n])/g, '$1\n\n---\n\n$3');
  s = s.replace(/^[-_]{15,}$/gm, '---');

  // Split inline markdown images onto standalone paragraphs so images never collide with text
  s = s.replace(/([^\n])\s*(!\[[^\]]*\]\([^)\s]+(?:\s+"[^"]*")?\))/g, '$1\n\n$2');
  s = s.replace(/(!\[[^\]]*\]\([^)\s]+(?:\s+"[^"]*")?\))\s*([^\n])/g, '$1\n\n$2');

  // Remove exact/near-exact duplicate title on first non-empty line
  const lines = s.split('\n');
  let firstIdx = lines.findIndex((l) => l.trim().length > 0);
  if (firstIdx !== -1 && title) {
    const norm = (x) =>
      unescapeProseMarkdown(x)
        .replace(/^#+\s*/, '')
        .replace(/[\s\-_—:：()（）\[\]【】+]/g, '')
        .toLowerCase();
    const firstNorm = norm(lines[firstIdx]);
    const titleNorm = norm(title);
    if (
      firstNorm &&
      titleNorm &&
      (firstNorm === titleNorm ||
        (firstNorm.length >= 6 && titleNorm.includes(firstNorm) && firstNorm.length >= titleNorm.length * 0.78))
    ) {
      lines.splice(firstIdx, 1);
    }
  }

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Smart brace-based auto-indenter for legacy unindented C++/Go/C#/JSON code blocks
 */
function autoIndentBraceCode(code, lang) {
  if (!['cpp', 'go', 'csharp', 'js', 'json', 'java'].includes(lang)) {
    return code.replace(/\n{3,}/g, '\n\n').trim();
  }

  const rawLines = code.split('\n');
  // Check whether code already has meaningful indentation
  const nonEmpty = rawLines.filter((l) => l.trim().length > 0);
  const indentedCount = nonEmpty.filter((l) => /^(\t|  +)/.test(l)).length;
  const hasBraces = /\{[\s\S]*\}/.test(code);
  if (!hasBraces || (nonEmpty.length > 4 && indentedCount / nonEmpty.length > 0.45)) {
    // Just normalize tabs to 4 spaces & collapse excessive blank lines
    return rawLines
      .map((l) => l.replace(/\t/g, '    ').replace(/\s+$/, ''))
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  const out = [];
  let depth = 0;
  let inBlockComment = false;

  for (const rawLine of rawLines) {
    const t = rawLine.trim();
    if (!t) {
      if (out.length > 0 && out[out.length - 1] !== '') out.push('');
      continue;
    }

    // Count net brace delta ignoring strings & comments
    let strip = t;
    if (inBlockComment) {
      const endIdx = strip.indexOf('*/');
      if (endIdx === -1) {
        out.push('    '.repeat(depth) + t);
        continue;
      }
      strip = strip.slice(endIdx + 2);
      inBlockComment = false;
    }
    // Strip strings & line comments for brace counting
    let clean = '';
    let inStr = null;
    for (let k = 0; k < strip.length; k++) {
      const ch = strip[k];
      const next = strip[k + 1];
      if (!inStr && ch === '/' && next === '/') break;
      if (!inStr && ch === '/' && next === '*') {
        const endIdx = strip.indexOf('*/', k + 2);
        if (endIdx === -1) {
          inBlockComment = true;
          break;
        }
        k = endIdx + 1;
        continue;
      }
      if (inStr) {
        if (ch === '\\') {
          k++;
          continue;
        }
        if (ch === inStr) inStr = null;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') {
        inStr = ch;
        continue;
      }
      clean += ch;
    }

    const leadingClose = (clean.match(/^\s*\}+/)?.[0].match(/\}/g) || []).length;
    const totalOpen = (clean.match(/\{/g) || []).length;
    const totalClose = (clean.match(/\}/g) || []).length;

    const effectiveDepth = Math.max(0, depth - leadingClose);
    const isLabel =
      /^(public|private|protected)\s*:/.test(t) ||
      /^(case\s+[^:]+|default)\s*:/.test(t);
    const isPreproc = /^#\s*(include|define|ifdef|ifndef|endif|pragma|if|else|elif)\b/.test(t);

    const lineIndent = isPreproc ? 0 : isLabel ? Math.max(0, effectiveDepth - 1) : effectiveDepth;
    out.push('    '.repeat(lineIndent) + t);

    depth = Math.max(0, depth + totalOpen - totalClose);
  }

  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function guessCodeLanguage(code) {
  const s = code.trim();
  if (/^<\?xml\b|^<[a-zA-Z][\w:-]*(\s+[^>]*)?>[\s\S]*<\/[a-zA-Z][\w:-]*>\s*$/.test(s)) {
    return 'xml';
  }
  if (/^#!\/bin\/(ba)?sh\b/.test(s) || /\b(yum install|apt-get|mkdir -p|svnadmin|chmod |chown |export \w+=|rm -rf?|grep |awk |sed |systemctl |docker )\b/.test(s)) {
    return 'bash';
  }
  if (/^#makefile\b/i.test(s) || /^\.PHONY:/m.test(s) || /\$\((CC|CXX|CFLAGS|OBJS)\)/.test(s)) {
    return 'makefile';
  }
  if (/^\s*[\[{][\s\S]*"[^"]+"\s*:/.test(s) && !/\b(func |#include|int main|struct )\b/.test(s)) {
    return 'json';
  }
  if (/\b(package\s+\w+|func\s+(\([^)]+\)\s*)?\w+\s*\(|fmt\.Print|:=|chan\s+\w+|go\s+\w+\()/.test(s)) {
    return 'go';
  }
  if (/\b(SELECT\s+.+\s+FROM|CREATE\s+TABLE|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM)\b/i.test(s)) {
    return 'sql';
  }
  if (/\b(using\s+System|Console\.Write|namespace\s+\w+|public\s+class\s+\w+.*:.*MonoBehaviour)\b/.test(s)) {
    return 'csharp';
  }
  if (/^def\s+\w+\s*\(|^from\s+\w+\s+import\b|^if\s+__name__\s*==/m.test(s)) {
    return 'python';
  }
  if (/\b(#include\s*<|using\s+namespace\s+std|std::|cout\s*<<|cin\s*>>|printf\s*\(|int\s+main\s*\(|template\s*<|nullptr|virtual\s+)/.test(s)) {
    return 'cpp';
  }
  if (/^\[(users|groups|\/|mysqld|client)\]/m.test(s)) {
    return 'ini';
  }
  return 'cpp';
}

function expandCollapsedSingleLineCode(line) {
  const s = unescapeCodeMarkdown(line).trim();
  // XML config blob (e.g. Jenkins config.xml)
  if (/^<[a-zA-Z][\w:-]*(\s+[^>]*)?>/.test(s) && /<\/[a-zA-Z][\w:-]*>/.test(s) && s.length > 100) {
    const tokens = s.replace(/>\s*</g, '>\n<').split('\n');
    let depth = 0;
    return tokens
      .map((tk) => {
        const t = tk.trim();
        if (/^<\//.test(t)) depth = Math.max(0, depth - 1);
        const out = '    '.repeat(depth) + t;
        if (/^<[a-zA-Z][^/>]*>$/.test(t) && !t.includes('</')) depth++;
        return out;
      })
      .join('\n');
  }
  // Collapsed C++/Go code on one single giant line
  if (s.length > 120 && (s.match(/[{};]/g) || []).length >= 5) {
    let expanded = s
      .replace(/\{/g, '{\n')
      .replace(/\}/g, '\n}\n')
      .replace(/;(?!\s*\n)/g, ';\n')
      .replace(/\b(public|private|protected):/g, '\n$1:\n');
    return autoIndentBraceCode(expanded, guessCodeLanguage(expanded));
  }
  return null;
}

function highlightCode(code, lang = '') {
  let escaped = escapeHtml(code);
  const tokens = [];
  const stash = (cls, text) => {
    const idx = tokens.length;
    tokens.push(`<span class="tok-${cls}">${text}</span>`);
    return `\u0000TOK${idx}\u0000`;
  };

  // Block & line comments
  escaped = escaped.replace(/\/\*[\s\S]*?\*\//g, (m) => stash('comment', m));
  escaped = escaped.replace(/(^|[^:])(\/\/[^\n]*)/g, (_, p1, p2) => p1 + stash('comment', p2));
  if (/^(py|python|sh|bash|shell|yaml|yml|toml|makefile|ini|conf)$/i.test(lang)) {
    escaped = escaped.replace(/(^|\s)(#[^\n]*)/g, (_, p1, p2) => p1 + stash('comment', p2));
  }

  // Strings
  escaped = escaped.replace(
    /(&quot;(?:\\.|[^&]|&(?!quot;))*?&quot;|'(?:\\.|[^'\\])*?'|`[\s\S]*?`)/g,
    (m) => stash('string', m)
  );

  // Preprocessor directives
  escaped = escaped.replace(
    /^(\s*#\s*(?:include|define|ifdef|ifndef|endif|pragma|if|else|elif|undef)\b[^\n]*)/gm,
    (m) => stash('meta', m)
  );

  // Keywords
  const kwPattern =
    /\b(const|let|var|func|function|return|if|else|elif|for|while|do|switch|case|default|break|continue|class|struct|interface|enum|namespace|using|typedef|template|typename|public|private|protected|virtual|override|static|extern|inline|explicit|noexcept|constexpr|auto|void|int|long|short|char|float|double|bool|unsigned|signed|size_t|string|package|import|type|map|chan|go|defer|select|range|make|new|delete|try|catch|throw|from|def|async|await|yield|lambda|None|True|False|true|false|nullptr|null|nil|self|this|std|SELECT|FROM|WHERE|CREATE|TABLE|INSERT|INTO|UPDATE|DELETE|JOIN|ORDER|BY|GROUP|LIMIT|then|fi|done|esac|echo|export|local)\b/g;
  escaped = escaped.replace(kwPattern, (m) => stash('kw', m));

  // Numbers
  escaped = escaped.replace(/\b(0x[0-9a-fA-F]+|\d+(?:\.\d+)?)\b/g, (m) => stash('num', m));

  // Restore tokens iteratively to unwrap nested stashes (e.g. // comment inside #include line)
  let guard = 0;
  while (/\u0000TOK(\d+)\u0000/.test(escaped) && guard++ < 6) {
    escaped = escaped.replace(/\u0000TOK(\d+)\u0000/g, (_, i) => tokens[Number(i)]);
  }
  return escaped;
}

function renderCodeBlock(rawCode, explicitLang = '') {
  const cleaned = unescapeCodeMarkdown(rawCode).replace(/\n{3,}/g, '\n\n').trim();
  const lang = (explicitLang || guessCodeLanguage(cleaned) || 'text').toLowerCase();
  const formatted = explicitLang ? cleaned.replace(/\t/g, '    ') : autoIndentBraceCode(cleaned, lang);
  const lineCount = formatted.split('\n').length;
  return (
    `<div class="codex-codeblock" data-lang="${escapeHtml(lang)}">` +
      `<div class="codeblock-head">` +
        `<span class="codeblock-lang">${escapeHtml(lang.toUpperCase())} · ${lineCount} LINES</span>` +
        `<button type="button" class="codeblock-copy" data-copy-code>COPY</button>` +
      `</div>` +
      `<pre><code>${highlightCode(formatted, lang)}</code></pre>` +
    `</div>`
  );
}

function sanitizeExternalUrl(url) {
  let u = String(url || '').trim();
  // Replace retired http://blog.royalchen.com subdomain with live https://www.royalchen.com/
  u = u.replace(/^https?:\/\/blog\.royalchen\.com(\/|$)/i, 'https://www.royalchen.com$1');
  // Properly encode raw brackets so links like cplusplus.com/.../operator[]/ work in all browsers
  u = u.replace(/\[/g, '%5B').replace(/\]/g, '%5D');
  return u.replace(/"/g, '&quot;');
}

function renderInline(text) {
  const inlineTokens = [];
  const stash = (html) => {
    const idx = inlineTokens.length;
    inlineTokens.push(html);
    return `\u0001INL${idx}\u0001`;
  };

  // Inline code first (handle both `code` and escaped \`code\`; unwrap `[label](url)` inside inline code)
  let s = text.replace(/(?<!\\)`([^`\n]+)`/g, (_, code) => {
    const cleanCode = unescapeCodeMarkdown(code);
    const linkInside = cleanCode.trim().match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
    if (linkInside) {
      const safeUrl = sanitizeExternalUrl(linkInside[2]);
      return stash(`<a href="${safeUrl}" target="_blank" rel="noopener noreferrer"><code>${escapeHtml(linkInside[1])}</code></a>`);
    }
    return stash(`<code>${escapeHtml(cleanCode)}</code>`);
  });

  // Standalone / inline images ![alt](url)
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_, alt, url) => {
    // Skip dead local Windows file paths from 2015 CSDN downloader (e.g. F:\download\...)
    if (/^[a-zA-Z]:\\/.test(url)) {
      return '';
    }
    let cleanImgUrl = sanitizeExternalUrl(url);
    // Upgrade legacy http:// images to https:// to avoid Mixed Content blocking on https://www.royalchen.com
    cleanImgUrl = cleanImgUrl
      .replace(/^http:\/\/img\.blog\.csdn\.net\//i, 'https://img-blog.csdn.net/')
      .replace(/^http:\/\//i, 'https://');
    const cleanAlt = unescapeProseMarkdown(alt || '').trim();
    const safeAlt = escapeHtml(cleanAlt || 'Article visual');
    const cap = cleanAlt ? `<figcaption>${safeAlt}</figcaption>` : '';
    return stash(
      `<figure class="codex-figure"><img src="${cleanImgUrl}" alt="${safeAlt}" referrerpolicy="no-referrer" loading="lazy" decoding="async" data-lightbox="true" />${cap}</figure>`
    );
  });

  // Links [label](url) — also render **bold** / *italic* inside link labels
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_, label, url) => {
    const safeUrl = sanitizeExternalUrl(url);
    const labelHtml = escapeHtml(unescapeProseMarkdown(label))
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
    return stash(
      `<a href="${safeUrl}" target="_blank" rel="noopener noreferrer">${labelHtml}</a>`
    );
  });

  // Escape remaining raw HTML (critical for C++ <iostream>, <vector>, p->next, etc.)
  s = escapeHtml(unescapeProseMarkdown(s));

  // Bare URLs
  s = s.replace(/(^|[\s(>：:])(https?:\/\/[^\s<)"']+)/g, (_, pre, url) => {
    const safeUrl = sanitizeExternalUrl(url);
    return `${pre}<a href="${safeUrl}" target="_blank" rel="noopener noreferrer">${url}</a>`;
  });

  // Bold & Italic
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^\w*])\*([^*\n]+)\*(?=[^\w*]|$)/g, '$1<em>$2</em>');

  // Restore tokens iteratively to unwrap nested inline tokens (e.g. `code` inside [link](url))
  let guard = 0;
  while (/\u0001INL(\d+)\u0001/.test(s) && guard++ < 6) {
    s = s.replace(/\u0001INL(\d+)\u0001/g, (_, i) => inlineTokens[Number(i)]);
  }
  return s;
}

function isStrongCodeStart(line) {
  const t = unescapeCodeMarkdown(line).trim();
  if (!t) return false;
  if (/^#!\/bin\/(ba)?sh\b/.test(t)) return true;
  if (/^#makefile\b/i.test(t)) return true;
  if (/^#\s*(include|define|ifndef|ifdef|pragma)\b/.test(t)) return true;
  if (/^(using\s+namespace\b|package\s+\w+|import\s*\(|func\s+(\([^)]+\)\s*)?\w+\s*\(|type\s+\w+\s+struct\b|template\s*<|class\s+\w+(\s*[:{]|$)|struct\s+\w+(\s*[:{]|$)|union\s+\w*(\s*[:{]|$)|enum\s+(class\s+)?\w+|int\s+main\s*\(|void\s+\w+\s*\(|bool\s+\w+\s*\(|string\s+\w+\s*\(|double\s+\w+\s*\(|float\s+\w+\s*\(|char\s*\*?\s*\w+\s*\(|std::\w+|public\s+class\s+\w+|def\s+\w+\s*\(|function\s+\w+\s*\(|SELECT\s+.+\s+FROM\b|CREATE\s+TABLE\b)/i.test(t)) {
    return true;
  }
  if (/^\{$/.test(t)) return true;
  if (/^\/\*\s*[^*]/.test(t) && !/[\u4e00-\u9fa5]{18,}/.test(t)) return true;
  if (/^<[a-zA-Z][\w:-]*(\s+[^>]*)?>[\s\S]*<\/[a-zA-Z][\w:-]*>/.test(t) && t.length > 60) return true;
  return false;
}

function isLikelyCodeContinuation(line, braceDepth) {
  const t = unescapeCodeMarkdown(line).trim();
  if (!t) return false;
  if (/^!\[/.test(t)) return false;
  if (/^#{1,4}\s+/.test(t) && !/^#(?:include|define|ifdef|ifndef|endif|pragma|makefile)/i.test(t)) return false;

  // Always allow C/Go/Shell comments inside code
  if (/^(\/\/|\/\*|\*\/|\*\s)/.test(t)) return true;
  if (braceDepth > 0) {
    // Stop only if obvious multi-sentence Chinese narrative outside comments
    if (/^[\u4e00-\u9fa5].*[。？！]/.test(t) && !/[;{}()=<>]/.test(t)) return false;
    return true;
  }
  // Never absorb standalone Chinese prose explanations (outside comments & braces) into codeblocks
  if (/^[\u4e00-\u9fa5]{4,}/.test(t) && !/[;{}()=<>]|:=/.test(t)) return false;
  if (isStrongCodeStart(t)) return true;
  if (/^[{};()]+$/.test(t)) return true;
  if (/^"[a-zA-Z0-9_./-]+"$/.test(t)) return true; // Go import path line
  if (/^(return|for|while|if|else|switch|case|default|break|continue|const|var|let|auto|int|long|double|float|bool|char|string|vector|map|set|list|queue|stack|pair|cout|cin|printf|scanf|fprintf|fmt\.|log\.|sort\.|io\.|os\.|strings\.|http\.|json\.|public:|private:|protected:|namespace|typedef|extern|static|inline|virtual|override|try|catch|throw|do|fi|done|then|elif|echo|cd|rm|mkdir|chmod|cp|mv|ls|cat|grep|awk|sed)\b/.test(t)) {
    return true;
  }
  // Assignment / function call / C++ stream / JSON key-value
  if (/^"[^"]+"\s*:\s*/.test(t)) return true;
  if (/^[a-zA-Z_][\w.:->\[\]]*\s*(=|:=|\+=|-=|\*=|\+\+|--|\(|<<|>>)/.test(t) && !/^[\u4e00-\u9fa5]/.test(t)) {
    return true;
  }
  return false;
}

function splitLongChineseParagraph(text) {
  // Split single giant migrated essay paragraphs (> 260 chars) gently at Chinese sentence boundaries
  if (text.length < 260) return [text];
  const cjkCount = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
  if (cjkCount < 90) return [text];

  const sentences = text.split(/(?<=[。！？])(?![”」』）》\]])|(?<=[\u4e00-\u9fa5]\.)(?=\s*[\u4e00-\u9fa5A-Za-z\[])/);
  if (sentences.length <= 2) return [text];

  const chunks = [];
  let buf = '';
  for (const sent of sentences) {
    const cleanSent = sent.trim();
    if (!cleanSent) continue;
    if (buf && buf.length + cleanSent.length > 220) {
      chunks.push(buf.trim());
      buf = cleanSent;
    } else {
      buf = buf ? `${buf}${cleanSent}` : cleanSent;
    }
  }
  if (buf.trim()) chunks.push(buf.trim());
  return chunks.length > 0 ? chunks : [text];
}

function renderMarkdown(md, tocState = null) {
  const lines = md.split('\n');
  const html = [];
  const state = tocState || { toc: [], headingIdx: 0 };
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // 1. Standalone horizontal rule or long WordPress underscore divider
    if (/^(-{3,}|\*{3,}|_{3,}|(?:\\_){4,})$/.test(trimmed)) {
      html.push('<hr class="codex-hr" />');
      i++;
      continue;
    }

    // 2. Standalone image block (already split out by preCleanBody)
    if (/^!\[[^\]]*\]\([^)\s]+(?:\s+"[^"]*")?\)$/.test(trimmed)) {
      html.push(renderInline(trimmed));
      i++;
      continue;
    }

    // 3. Explicit fenced code blocks ```lang
    const fenceMatch = trimmed.match(/^```([\w#+-]*)\s*$/);
    if (fenceMatch) {
      const lang = (fenceMatch[1] || '').toLowerCase();
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++; // skip closing fence
      if (codeLines.join('').trim()) {
        html.push(renderCodeBlock(codeLines.join('\n'), lang));
      }
      continue;
    }

    // 4. Headings (# to ####), carefully excluding C/C++ preprocessor & bash/makefile comments
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (
      headingMatch &&
      !/^#(?:include|define|ifdef|ifndef|endif|pragma|if|else|elif|undef|!\/|makefile|cd\s|harry)/i.test(trimmed)
    ) {
      const level = Math.min(4, Math.max(2, headingMatch[1].length + 1));
      const rawTitle = headingMatch[2].replace(/\s+#+\s*$/, '').trim();
      const plainTitle = unescapeProseMarkdown(
        rawTitle.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*_`]/g, '')
      );
      state.headingIdx++;
      const id = `sec-${state.headingIdx}`;
      state.toc.push({ id, level, text: plainTitle });
      html.push(`<h${level} id="${id}" class="codex-h">${renderInline(rawTitle)}</h${level}>`);
      i++;
      continue;
    }

    // 5. Markdown Table (| col1 | col2 |)
    if (
      trimmed.startsWith('|') &&
      trimmed.endsWith('|') &&
      i + 1 < lines.length &&
      /^\|[\s:|-]+\|$/.test(lines[i + 1].trim())
    ) {
      const parseRow = (r) =>
        r
          .trim()
          .replace(/^\||\|$/g, '')
          .split('|')
          .map((c) => c.trim());
      const headers = parseRow(trimmed);
      i += 2; // skip header + separator
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|')) {
        rows.push(parseRow(lines[i]));
        i++;
      }
      html.push(
        `<div class="codex-table-wrap"><table class="codex-table"><thead><tr>${headers
          .map((h) => `<th>${renderInline(h)}</th>`)
          .join('')}</tr></thead><tbody>${rows
          .map((r) => `<tr>${r.map((c) => `<td>${renderInline(c)}</td>`).join('')}</tr>`)
          .join('')}</tbody></table></div>`
      );
      continue;
    }

    // 6. Blockquote (recursively parses nested headings, lists, nested quotes & code!)
    if (trimmed.startsWith('>')) {
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      const inner = renderMarkdown(quoteLines.join('\n'), state);
      html.push(`<blockquote class="codex-quote">${inner.html}</blockquote>`);
      continue;
    }

    // 7. Unordered list (avoid confusing C pointer `*p = ...` or `/* comment` with list)
    if (/^[-+]\s+\S/.test(trimmed) || (/^\*\s+\S/.test(trimmed) && !/^\*\s*\//.test(trimmed))) {
      const items = [];
      while (i < lines.length && (/^[-+]\s+\S/.test(lines[i].trim()) || /^\*\s+\S/.test(lines[i].trim()))) {
        items.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
        i++;
      }
      html.push(`<ul class="codex-list">${items.map((it) => `<li>${renderInline(it)}</li>`).join('')}</ul>`);
      continue;
    }

    // 8. Ordered list (detect CSDN numbered code snippets, including single-line `1. #include <...>`)
    if (/^\d+\.\s+\S/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+\S/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      const codeLikeCount = items.filter((it) => {
        const u = unescapeCodeMarkdown(it).trim();
        return (
          isStrongCodeStart(u) ||
          /^[{};()]+$/.test(u) ||
          /^(return|if|else|for|while|assert|cout|printf|std::|func|var|const|int|char|void|bool|struct|class|using)\b/.test(u) ||
          /[;{}()]$/.test(u)
        );
      }).length;
      if (items.length >= 1 && codeLikeCount / items.length >= 0.55 && (items.length >= 2 || isStrongCodeStart(items[0]))) {
        html.push(renderCodeBlock(items.join('\n'), ''));
      } else {
        html.push(`<ol class="codex-list ordered">${items.map((it) => `<li>${renderInline(it)}</li>`).join('')}</ol>`);
      }
      continue;
    }

    // 8.5 Single-line collapsed C++/Go/XML code block from legacy WordPress export
    if (isStrongCodeStart(line)) {
      const expanded = expandCollapsedSingleLineCode(line);
      if (expanded) {
        html.push(renderCodeBlock(expanded, ''));
        i++;
        continue;
      }
    }

    // 9. Smart Unfenced Legacy Code Block Detector (C++, Go, Bash, Makefile, JSON, SQL, C#, Python)
    if (isStrongCodeStart(line)) {
      const codeLines = [];
      let braceDepth = 0;
      let j = i;
      let codeSignals = 0;
      let blankRun = 0;

      while (j < lines.length) {
        const cur = lines[j];
        const ct = cur.trim();
        if (!ct) {
          blankRun++;
          if (braceDepth > 0 && blankRun <= 4) {
            codeLines.push('');
            j++;
            continue;
          }
          // Look ahead past 1-2 blank lines to see if code immediately continues (e.g. next function in same file)
          let look = j + 1;
          while (look < lines.length && !lines[look].trim()) look++;
          if (look - j <= 2 && look < lines.length && isLikelyCodeContinuation(lines[look], braceDepth)) {
            codeLines.push('');
            j++;
            continue;
          }
          break;
        }
        blankRun = 0;

        if (!isLikelyCodeContinuation(cur, braceDepth)) {
          break;
        }

        const unesc = unescapeCodeMarkdown(cur);
        // Strip comments/strings quickly for brace balance
        const noComment = unesc.replace(/\/\/.*$/, '').replace(/"(?:\\.|[^"])*"/g, '""');
        const opens = (noComment.match(/\{/g) || []).length;
        const closes = (noComment.match(/\}/g) || []).length;
        braceDepth = Math.max(0, braceDepth + opens - closes);

        if (isStrongCodeStart(cur) || /[;{}()]|:=|<<|>>|->/.test(unesc)) codeSignals++;
        codeLines.push(unesc);
        j++;
      }

      const trimmedCode = codeLines.join('\n').trim();
      if (trimmedCode.split('\n').length >= 2 && codeSignals >= 1) {
        html.push(renderCodeBlock(trimmedCode, ''));
        i = j;
        continue;
      }
    }

    // 10. Standard prose paragraph (with intelligent long Chinese essay splitting)
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('>') &&
      !/^!\[[^\]]*\]\([^)\s]+(?:\s+"[^"]*")?\)$/.test(lines[i].trim()) &&
      !/^(-{3,}|\*{3,}|_{3,}|(?:\\_){4,})$/.test(lines[i].trim()) &&
      !/^[-+]\s+\S/.test(lines[i].trim()) &&
      !/^\d+\.\s+\S/.test(lines[i].trim()) &&
      (paraLines.length === 0 || !isStrongCodeStart(lines[i])) &&
      !(
        /^(#{1,4})\s+/.test(lines[i].trim()) &&
        !/^#(?:include|define|ifdef|ifndef|endif|pragma|if|else|elif|undef|!\/|makefile|cd\s)/i.test(lines[i].trim())
      )
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }

    if (paraLines.length === 0) {
      // Safety guarantee: always make forward progress on unmatched lines
      paraLines.push(lines[i].trim());
      i++;
    }

    if (paraLines.length === 1) {
      const subParas = splitLongChineseParagraph(paraLines[0]);
      for (const sp of subParas) {
        html.push(`<p>${renderInline(sp)}</p>`);
      }
    } else if (paraLines.length > 1) {
      const expanded = [];
      for (const pl of paraLines) {
        if (pl.length > 320) {
          expanded.push(...splitLongChineseParagraph(pl));
        } else {
          expanded.push(pl);
        }
      }
      if (expanded.length > paraLines.length) {
        for (const sp of expanded) html.push(`<p>${renderInline(sp)}</p>`);
      } else {
        html.push(`<p>${paraLines.map((pl) => renderInline(pl)).join('<br />')}</p>`);
      }
    }
  }

  return { html: html.join('\n'), toc: state.toc };
}

function makeExcerpt(md, maxLen = 150) {
  const plain = unescapeCodeMarkdown(
    md
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[#>*`]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  );
  if (plain.length <= maxLen) return plain;
  return `${plain.slice(0, maxLen).trim()}…`;
}

function countWords(md) {
  const stripped = md.replace(/```[\s\S]*?```/g, ' ').replace(/\s+/g, ' ').trim();
  const cjk = (stripped.match(/[\u4e00-\u9fa5]/g) || []).length;
  const latin = (stripped.replace(/[\u4e00-\u9fa5]/g, ' ').match(/[A-Za-z0-9_]+/g) || []).length;
  return cjk + latin;
}

function normalizeDate(dateStr, fallbackMtime) {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}:\d{2}:\d{2}))?/);
  if (m) {
    return `${m[1]}-${m[2]}-${m[3]}${m[4] ? ` ${m[4]}` : ' 00:00:00'}`;
  }
  const d = new Date(fallbackMtime || Date.now());
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function makeSlug(meta, filename) {
  if (meta.id && /^\d+$/.test(meta.id)) {
    return `post-${meta.id}`;
  }
  const base = path.basename(filename, '.md');
  const hash = crypto.createHash('sha1').update(base).digest('hex').slice(0, 8);
  const ascii = base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  return ascii ? `${ascii}-${hash}` : `post-${hash}`;
}

function collectMarkdownFiles() {
  const map = new Map();

  if (fs.existsSync(DEFAULT_HEXO_POSTS)) {
    for (const file of fs.readdirSync(DEFAULT_HEXO_POSTS)) {
      if (file.endsWith('.md')) {
        map.set(file, path.join(DEFAULT_HEXO_POSTS, file));
      }
    }
  }

  if (fs.existsSync(LOCAL_POSTS)) {
    for (const file of fs.readdirSync(LOCAL_POSTS)) {
      if (file.endsWith('.md')) {
        map.set(file, path.join(LOCAL_POSTS, file));
      }
    }
  }

  return [...map.entries()].map(([name, fullPath]) => ({ name, fullPath }));
}

function build() {
  fs.mkdirSync(DATA_DIR, { recursive: true });

  // Clean old legacy per-post directory & old chunks
  const legacyPostsDir = path.join(DATA_DIR, 'posts');
  if (fs.existsSync(legacyPostsDir)) {
    fs.rmSync(legacyPostsDir, { recursive: true, force: true });
  }
  for (const old of fs.readdirSync(DATA_DIR)) {
    if (/^chunk-\d+\.json$/.test(old)) {
      fs.unlinkSync(path.join(DATA_DIR, old));
    }
  }

  const files = collectMarkdownFiles();
  const usedSlugs = new Set();
  const posts = [];
  let skippedEmpty = 0;

  for (const { name, fullPath } of files) {
    const raw = fs.readFileSync(fullPath, 'utf8');
    const stat = fs.statSync(fullPath);
    const { meta, body } = parseFrontMatter(raw);

    const cleanedBody = preCleanBody(body, meta.title || path.basename(name, '.md'));
    if (!cleanedBody) {
      skippedEmpty++;
      continue;
    }

    const title = (meta.title || path.basename(name, '.md')).trim();
    const date = normalizeDate(meta.date, stat.mtimeMs);
    const year = date.slice(0, 4);
    const words = countWords(cleanedBody);
    const minutes = Math.max(1, Math.ceil(words / 360));
    const excerpt = makeExcerpt(cleanedBody);

    let slug = makeSlug(meta, name);
    if (usedSlugs.has(slug)) {
      const h = crypto.createHash('sha1').update(name + date).digest('hex').slice(0, 6);
      slug = `${slug}-${h}`;
    }
    usedSlugs.add(slug);

    const { html, toc } = renderMarkdown(cleanedBody);
    posts.push({
      slug,
      fileBase: path.basename(name, '.md'),
      title,
      date,
      year,
      categories: meta.categories,
      tags: meta.tags,
      excerpt,
      words,
      minutes,
      toc,
      html,
    });
  }

  // Sort newest first
  posts.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.title.localeCompare(b.title)));

  const yearCounts = {};
  const catCounts = {};
  const tagCounts = {};
  const chunks = Array.from({ length: CHUNK_COUNT }, () => ({}));
  const chunkSize = Math.ceil(posts.length / CHUNK_COUNT);
  const legacyMap = {};
  let totalWords = 0;
  let totalCodeBlocks = 0;

  const indexList = posts.map((p, idx) => {
    totalWords += p.words;
    const cbCount = (p.html.match(/class="codex-codeblock"/g) || []).length;
    totalCodeBlocks += cbCount;

    yearCounts[p.year] = (yearCounts[p.year] || 0) + 1;
    for (const c of p.categories) catCounts[c] = (catCounts[c] || 0) + 1;
    for (const t of p.tags) tagCounts[t] = (tagCounts[t] || 0) + 1;

    const chunkIdx = Math.min(CHUNK_COUNT - 1, Math.floor(idx / chunkSize));
    const prev = idx > 0 ? { slug: posts[idx - 1].slug, title: posts[idx - 1].title } : null;
    const next = idx < posts.length - 1 ? { slug: posts[idx + 1].slug, title: posts[idx + 1].title } : null;

    chunks[chunkIdx][p.slug] = {
      slug: p.slug,
      title: p.title,
      date: p.date,
      year: p.year,
      categories: p.categories,
      tags: p.tags,
      words: p.words,
      minutes: p.minutes,
      toc: p.toc,
      html: p.html,
      prev,
      next,
    };

    // Map old Hexo permalink `/YYYY/MM/DD/<fileBase>/` -> new slug
    const [yyyy, mm, dd] = p.date.slice(0, 10).split('-');
    legacyMap[`/${yyyy}/${mm}/${dd}/${p.fileBase}/`] = p.slug;

    return {
      slug: p.slug,
      chunk: chunkIdx,
      title: p.title,
      date: p.date.slice(0, 10),
      year: p.year,
      categories: p.categories,
      tags: p.tags,
      excerpt: p.excerpt,
      words: p.words,
      minutes: p.minutes,
    };
  });

  // Write 8 chunk files
  for (let c = 0; c < CHUNK_COUNT; c++) {
    fs.writeFileSync(path.join(DATA_DIR, `chunk-${c}.json`), JSON.stringify(chunks[c]), 'utf8');
  }

  const stats = {
    totalPosts: posts.length,
    totalWords,
    totalCodeBlocks,
    chunkCount: CHUNK_COUNT,
    years: Object.entries(yearCounts)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([year, count]) => ({ year, count })),
    categories: Object.entries(catCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count })),
    tags: Object.entries(tagCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 30)
      .map(([name, count]) => ({ name, count })),
    builtAt: new Date().toISOString(),
  };

  fs.writeFileSync(path.join(DATA_DIR, 'posts-index.json'), JSON.stringify(indexList), 'utf8');
  fs.writeFileSync(path.join(DATA_DIR, 'stats.json'), JSON.stringify(stats, null, 2), 'utf8');
  fs.writeFileSync(path.join(DATA_DIR, 'legacy-map.json'), JSON.stringify(legacyMap), 'utf8');

  // Generate SEO sitemap.xml & robots.txt
  const sitemapXml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    `  <url><loc>https://www.royalchen.com/</loc><lastmod>${new Date().toISOString().slice(0, 10)}</lastmod><priority>1.0</priority></url>\n` +
    `</urlset>\n`;
  fs.writeFileSync(path.join(ROOT_DIR, 'sitemap.xml'), sitemapXml, 'utf8');
  fs.writeFileSync(
    path.join(ROOT_DIR, 'robots.txt'),
    `User-agent: *\nAllow: /\nSitemap: https://www.royalchen.com/sitemap.xml\n`,
    'utf8'
  );

  console.log(
    `[build-posts] Compiled ${posts.length} posts (skipped ${skippedEmpty} empty stubs) | ${totalWords.toLocaleString()} words | ${totalCodeBlocks} formatted code blocks | ${CHUNK_COUNT} chunks`
  );
}

build();
