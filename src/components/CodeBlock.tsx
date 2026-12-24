import React, { useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, Maximize2, Minimize2 } from 'lucide-react';

interface CodeBlockProps {
  language: string;
  code: string;
}

const LANG_EXTENSIONS: Record<string, string> = {
  typescript: 'ts',
  ts: 'ts',
  tsx: 'tsx',
  javascript: 'js',
  js: 'js',
  jsx: 'jsx',
  python: 'py',
  py: 'py',
  powershell: 'ps1',
  ps1: 'ps1',
  bash: 'sh',
  sh: 'sh',
  shell: 'sh',
  cmd: 'bat',
  batch: 'bat',
  bat: 'bat',
  html: 'html',
  xml: 'xml',
  css: 'css',
  scss: 'scss',
  json: 'json',
  sql: 'sql',
  csharp: 'cs',
  cs: 'cs',
  cpp: 'cpp',
  c: 'c',
  java: 'java',
  rust: 'rs',
  rs: 'rs',
  go: 'go',
  php: 'php',
  ruby: 'rb',
  yaml: 'yml',
  yml: 'yml',
  markdown: 'md',
  md: 'md',
  text: 'txt',
};

const KEYWORDS = new Set([
  'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'do', 'switch',
  'case', 'break', 'continue', 'try', 'catch', 'finally', 'throw', 'new', 'class', 'extends',
  'import', 'export', 'from', 'default', 'async', 'await', 'type', 'interface', 'enum',
  'true', 'false', 'null', 'undefined', 'def', 'elif', 'lambda', 'pass', 'with', 'as',
  'in', 'is', 'not', 'and', 'or', 'None', 'True', 'False', 'param', 'begin', 'process',
  'end', 'foreach', 'public', 'private', 'protected', 'static', 'void', 'int', 'string',
  'bool', 'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'UPDATE', 'DELETE', 'JOIN', 'CREATE',
  'TABLE', 'ORDER', 'BY', 'LIMIT', 'fn', 'mut', 'pub', 'struct', 'impl', 'match', 'package',
]);

interface Token {
  type: 'plain' | 'comment' | 'string' | 'keyword' | 'number' | 'variable' | 'fn' | 'tag';
  value: string;
}

function tokenizeLine(line: string, lang: string): Token[] {
  const lowerLang = lang.toLowerCase();
  const isHashComment = ['python', 'py', 'powershell', 'ps1', 'bash', 'sh', 'shell', 'yaml', 'yml', 'ruby'].includes(lowerLang);
  const isSqlComment = lowerLang === 'sql';
  const isHtml = ['html', 'xml', 'svg'].includes(lowerLang);

  const tokens: Token[] = [];
  let i = 0;

  while (i < line.length) {
    if (!isHashComment && !isSqlComment && line[i] === '/' && line[i + 1] === '/') {
      tokens.push({ type: 'comment', value: line.slice(i) });
      break;
    }
    if (isHashComment && line[i] === '#') {
      tokens.push({ type: 'comment', value: line.slice(i) });
      break;
    }
    if (isSqlComment && line[i] === '-' && line[i + 1] === '-') {
      tokens.push({ type: 'comment', value: line.slice(i) });
      break;
    }
    if (isHtml && line.slice(i, i + 4) === '<!--') {
      const end = line.indexOf('-->', i + 4);
      const stop = end === -1 ? line.length : end + 3;
      tokens.push({ type: 'comment', value: line.slice(i, stop) });
      i = stop;
      continue;
    }

    if (line[i] === '"' || line[i] === "'" || line[i] === '`') {
      const quote = line[i];
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === '\\') {
          j += 2;
          continue;
        }
        if (line[j] === quote) {
          j += 1;
          break;
        }
        j += 1;
      }
      tokens.push({ type: 'string', value: line.slice(i, j) });
      i = j;
      continue;
    }

    if (line[i] === '$' && /[a-zA-Z_]/.test(line[i + 1] || '')) {
      let j = i + 1;
      while (j < line.length && /[a-zA-Z0-9_:]/.test(line[j])) j++;
      tokens.push({ type: 'variable', value: line.slice(i, j) });
      i = j;
      continue;
    }

    if (isHtml && line[i] === '<' && /[a-zA-Z\/]/.test(line[i + 1] || '')) {
      let j = i + 1;
      while (j < line.length && /[a-zA-Z0-9\/:-]/.test(line[j])) j++;
      tokens.push({ type: 'tag', value: line.slice(i, j) });
      i = j;
      continue;
    }

    if (/[0-9]/.test(line[i]) && (i === 0 || !/[a-zA-Z_]/.test(line[i - 1]))) {
      let j = i + 1;
      while (j < line.length && /[0-9._xXa-fA-F]/.test(line[j])) j++;
      tokens.push({ type: 'number', value: line.slice(i, j) });
      i = j;
      continue;
    }

    if (/[a-zA-Z_]/.test(line[i])) {
      let j = i + 1;
      while (j < line.length && /[a-zA-Z0-9_-]/.test(line[j])) j++;
      const word = line.slice(i, j);
      if (KEYWORDS.has(word) || KEYWORDS.has(word.toUpperCase() === word && lowerLang === 'sql' ? word : '')) {
        tokens.push({ type: 'keyword', value: word });
      } else if (line[j] === '(' || /^(Get|Set|New|Remove|Start|Stop|Restart|Invoke|Write|Read)-[A-Z]/.test(word)) {
        tokens.push({ type: 'fn', value: word });
      } else {
        tokens.push({ type: 'plain', value: word });
      }
      i = j;
      continue;
    }

    tokens.push({ type: 'plain', value: line[i] });
    i += 1;
  }

  return tokens;
}

const TOKEN_CLASSES: Record<Token['type'], string> = {
  plain: 'text-[#E4E7EC]',
  comment: 'text-[#6D7584] italic',
  string: 'text-[#7EE787]',
  keyword: 'text-[#FF7B72] font-medium',
  number: 'text-[#F2CC60]',
  variable: 'text-[#79C0FF]',
  fn: 'text-[#D2A8FF]',
  tag: 'text-[#7EE787]',
};

const ROW_HEIGHT = 21;
const VIRTUALIZE_THRESHOLD = 400;
const OVERSCAN = 30;
const MAX_VIEWPORT_HEIGHT = 560;

export const CodeBlock: React.FC<CodeBlockProps> = ({ language, code }) => {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [scrollTop, setScrollTop] = useState(0);
  const scrollerRef = useRef<HTMLDivElement>(null);

  const displayLang = (language || 'text').toLowerCase();

  // Preserve full code without any line limit; only trim phantom trailing blank newline(s)
  const normalizedCode = useMemo(() => code.replace(/\r\n/g, '\n').replace(/\n+$/, ''), [code]);
  const lines = useMemo(() => normalizedCode.split('\n'), [normalizedCode]);
  const lineCount = lines.length;
  const lineLabel =
    lineCount === 1 ? '1 linha' : `${lineCount.toLocaleString('pt-BR')} linhas`;

  // Dynamic gutter width so line numbers like 10000 never clip
  const digits = String(lineCount).length;
  const gutterWidthClass =
    digits <= 2
      ? 'w-7'
      : digits === 3
        ? 'w-9'
        : digits === 4
          ? 'w-11'
          : digits === 5
            ? 'w-14'
            : 'w-16';

  const isVeryLong = lineCount > 80;
  const shouldVirtualize = lineCount > VIRTUALIZE_THRESHOLD && !expanded;

  const visibleRange = useMemo(() => {
    if (!shouldVirtualize) {
      return { start: 0, end: lineCount, topSpacer: 0, bottomSpacer: 0 };
    }
    const start = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
    const visibleCount = Math.ceil(MAX_VIEWPORT_HEIGHT / ROW_HEIGHT) + OVERSCAN * 2;
    const end = Math.min(lineCount, start + visibleCount);
    return {
      start,
      end,
      topSpacer: start * ROW_HEIGHT,
      bottomSpacer: Math.max(0, (lineCount - end) * ROW_HEIGHT),
    };
  }, [lineCount, scrollTop, shouldVirtualize]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(normalizedCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const handleDownload = () => {
    const ext = LANG_EXTENSIONS[displayLang] || 'txt';
    const filename = `vortex-code-snippet.${ext}`;
    const blob = new Blob([normalizedCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const renderLine = (line: string, idx: number) => (
    <div key={idx} className="flex min-w-max h-[21px] leading-[21px]">
      <span
        className={`mr-4 inline-block shrink-0 select-none text-right text-[#4E5562] tabular-nums ${gutterWidthClass}`}
      >
        {idx + 1}
      </span>
      <span className="whitespace-pre">
        {line.length === 0
          ? '\u00A0'
          : line.length > 600
            ? <span className="text-[#E4E7EC]">{line}</span>
            : tokenizeLine(line, displayLang).map((tok, tIdx) => (
                <span key={tIdx} className={TOKEN_CLASSES[tok.type]}>
                  {tok.value}
                </span>
              ))}
      </span>
    </div>
  );

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[#2C3038] bg-[#111215]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#22252C] bg-[#17191E] px-4 py-2">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-xs font-medium text-[#C8CDD6]">{displayLang}</span>
          <span className="text-[11px] text-[#7E8794] tabular-nums">· {lineLabel}</span>
        </div>
        <div className="flex items-center gap-1.5">
          {isVeryLong && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-[#9AA2AE] transition-colors hover:bg-[#23262E] hover:text-white whitespace-nowrap shrink-0"
            >
              {expanded ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5" />
                  <span>Recolher</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span>Expandir</span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-[#C8CDD6] transition-colors hover:bg-[#23262E] hover:text-white whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#4ADE80]" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copiado' : 'Copiar'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="flex items-center gap-1.5 rounded-md border border-[#2F333C] bg-[#1E2027] px-2.5 py-1 text-xs font-medium text-[#E4E7EC] transition-colors hover:border-[#414653] hover:bg-[#272A33] hover:text-white whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Baixar</span>
          </button>
        </div>
      </div>

      <div
        ref={scrollerRef}
        onScroll={
          shouldVirtualize ? (e) => setScrollTop(e.currentTarget.scrollTop) : undefined
        }
        className={`overflow-x-auto px-4 py-3.5 ${
          isVeryLong && !expanded ? 'max-h-[560px] overflow-y-auto' : ''
        }`}
      >
        <pre className="font-mono text-[13px]">
          <code>
            {visibleRange.topSpacer > 0 && (
              <div style={{ height: `${visibleRange.topSpacer}px` }} aria-hidden="true" />
            )}
            {lines
              .slice(visibleRange.start, visibleRange.end)
              .map((line, offset) => renderLine(line, visibleRange.start + offset))}
            {visibleRange.bottomSpacer > 0 && (
              <div style={{ height: `${visibleRange.bottomSpacer}px` }} aria-hidden="true" />
            )}
          </code>
        </pre>
      </div>
    </div>
  );
};
