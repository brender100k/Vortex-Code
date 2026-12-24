import React, { useMemo, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';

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
    // Comments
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

    // Strings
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

    // PowerShell / Bash variables ($var) or flags (-Force)
    if (line[i] === '$' && /[a-zA-Z_]/.test(line[i + 1] || '')) {
      let j = i + 1;
      while (j < line.length && /[a-zA-Z0-9_:]/.test(line[j])) j++;
      tokens.push({ type: 'variable', value: line.slice(i, j) });
      i = j;
      continue;
    }

    // HTML tags
    if (isHtml && line[i] === '<' && /[a-zA-Z\/]/.test(line[i + 1] || '')) {
      let j = i + 1;
      while (j < line.length && /[a-zA-Z0-9\/:-]/.test(line[j])) j++;
      tokens.push({ type: 'tag', value: line.slice(i, j) });
      i = j;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(line[i]) && (i === 0 || !/[a-zA-Z_]/.test(line[i - 1]))) {
      let j = i + 1;
      while (j < line.length && /[0-9._xXa-fA-F]/.test(line[j])) j++;
      tokens.push({ type: 'number', value: line.slice(i, j) });
      i = j;
      continue;
    }

    // Identifiers / Keywords / Function names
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

export const CodeBlock: React.FC<CodeBlockProps> = ({ language, code }) => {
  const [copied, setCopied] = useState(false);
  const displayLang = (language || 'text').toLowerCase();

  const lines = useMemo(() => code.replace(/\n$/, '').split('\n'), [code]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const handleDownload = () => {
    const ext = LANG_EXTENSIONS[displayLang] || 'txt';
    const filename = `vortex-code-snippet.${ext}`;
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[#2C3038] bg-[#111215]">
      <div className="flex items-center justify-between border-b border-[#22252C] bg-[#17191E] px-4 py-2">
        <span className="font-mono text-xs text-[#9AA2AE]">{displayLang}</span>
        <div className="flex items-center gap-2">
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
      <div className="overflow-x-auto px-4 py-3.5">
        <pre className="font-mono text-[13px] leading-relaxed">
          <code>
            {lines.map((line, idx) => (
              <div key={idx} className="flex min-w-max">
                <span className="mr-4 inline-block w-6 select-none text-right text-[#4E5562] tabular-nums">
                  {idx + 1}
                </span>
                <span>
                  {line.length === 0
                    ? '\u00A0'
                    : tokenizeLine(line, displayLang).map((tok, tIdx) => (
                        <span key={tIdx} className={TOKEN_CLASSES[tok.type]}>
                          {tok.value}
                        </span>
                      ))}
                </span>
              </div>
            ))}
          </code>
        </pre>
      </div>
    </div>
  );
};
