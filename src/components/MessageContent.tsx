import React from 'react';
import { ExternalLink, Globe } from 'lucide-react';
import { CodeBlock } from './CodeBlock';
import { isHttpsUrl, openExternalHttps } from '../lib/officialLinks';

interface MessageContentProps {
  content: string;
  sources?: Array<{ url: string; title?: string }>;
}

type Segment =
  | { type: 'text'; value: string }
  | { type: 'code'; language: string; value: string };

function parseSegments(content: string): Segment[] {
  const segments: Segment[] = [];
  const regex = /```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      const before = content.slice(lastIndex, match.index).trim();
      if (before) segments.push({ type: 'text', value: before });
    }
    segments.push({
      type: 'code',
      language: (match[1] || 'text').trim(),
      value: match[2].replace(/\n$/, ''),
    });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < content.length) {
    const rest = content.slice(lastIndex).trim();
    if (rest) segments.push({ type: 'text', value: rest });
  }

  return segments.length > 0 ? segments : [{ type: 'text', value: content }];
}

function renderInline(line: string): React.ReactNode[] {
  const parts = line.split(/(\[[^\]]+\]\(https?:\/\/[^)]+\)|`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    const linkMatch = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
    if (linkMatch) {
      const targetUrl = linkMatch[2];
      if (!isHttpsUrl(targetUrl)) {
        return <span key={idx}>{linkMatch[1]}</span>;
      }
      return (
        <a
          key={idx}
          href={targetUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            if (window.vortexDesktop?.isDesktop) {
              e.preventDefault();
              void openExternalHttps(targetUrl);
            }
          }}
          className="inline-flex items-center gap-0.5 text-[#F87171] underline decoration-[#F87171]/40 underline-offset-2 hover:text-[#FCA5A5]"
        >
          <span>{linkMatch[1]}</span>
          <ExternalLink className="h-3 w-3 shrink-0" />
        </a>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded border border-[#2C3038] bg-[#1A1C22] px-1.5 py-0.5 font-mono text-[12.5px] text-[#E4E7EC]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function stripControlTokens(raw: string): string {
  return String(raw || '')
    .replace(/<vortex_action\b[\s\S]*?(?:<\/vortex_action>|<\|(?:end|eot_id|im_end|start|assistant|begin_of_text)\|>|<\/s>|$)/gi, '')
    .replace(/<\/vortex_action>/gi, '')
    .replace(/<\|(?:end|eot_id|im_end|start|assistant|begin_of_text)\|>/gi, '')
    .replace(/<\/s>/gi, '')
    .trim();
}

export const MessageContent: React.FC<MessageContentProps> = ({ content, sources }) => {
  const sanitizedContent = stripControlTokens(content);
  const segments = parseSegments(sanitizedContent);

  return (
    <div className="space-y-2.5 text-[14.5px] leading-[1.68] text-[#DCE0E8] break-words [overflow-wrap:anywhere]">
      {segments.map((seg, sIdx) => {
        if (seg.type === 'code') {
          return <CodeBlock key={sIdx} language={seg.language} code={seg.value} />;
        }

        const blocks = seg.value.split('\n');
        return (
          <div key={sIdx} className="space-y-1.5">
            {blocks.map((line, lIdx) => {
              const trimmed = line.trim();
              if (!trimmed) return <div key={lIdx} className="h-1.5" />;
              if (/^-{3,}$/.test(trimmed)) {
                return <hr key={lIdx} className="my-2 border-[#272A33]" />;
              }
              if (trimmed.startsWith('### ')) {
                return (
                  <h4 key={lIdx} className="pt-2.5 font-display text-[14px] font-semibold tracking-tight text-white">
                    {renderInline(trimmed.slice(4))}
                  </h4>
                );
              }
              if (trimmed.startsWith('## ')) {
                return (
                  <h3 key={lIdx} className="pt-2.5 font-display text-[15.5px] font-semibold tracking-tight text-white">
                    {renderInline(trimmed.slice(3))}
                  </h3>
                );
              }
              if (trimmed.startsWith('# ')) {
                return (
                  <h2 key={lIdx} className="pt-2.5 font-display text-[17px] font-semibold tracking-tight text-white">
                    {renderInline(trimmed.slice(2))}
                  </h2>
                );
              }
              if (trimmed.startsWith('> ')) {
                return (
                  <blockquote
                    key={lIdx}
                    className="my-1 border-l-2 border-[#E53935]/70 pl-3 text-[13.5px] text-[#B4BCC8]"
                  >
                    {renderInline(trimmed.slice(2))}
                  </blockquote>
                );
              }
              const numMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
              if (numMatch) {
                return (
                  <div key={lIdx} className="flex items-start gap-2.5 pl-1">
                    <span className="mt-[1px] min-w-[18px] text-[13px] font-semibold text-[#E53935]">
                      {numMatch[1]}.
                    </span>
                    <span className="min-w-0 flex-1">{renderInline(numMatch[2])}</span>
                  </div>
                );
              }
              if (/^[-*•]\s+/.test(trimmed)) {
                return (
                  <div key={lIdx} className="flex items-start gap-2.5 pl-1">
                    <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#666E7A]" />
                    <span className="min-w-0 flex-1">{renderInline(trimmed.slice(2))}</span>
                  </div>
                );
              }
              return <p key={lIdx}>{renderInline(line)}</p>;
            })}
          </div>
        );
      })}

      {sources && sources.length > 0 && (
        <div className="mt-3 rounded-xl border border-[#242832] bg-[#131519] px-3 py-2.5">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-medium text-[#8C94A0]">
            <Globe className="h-3.5 w-3.5 text-[#E53935]" />
            <span>Fontes consultadas na internet</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {sources.filter((src) => isHttpsUrl(src.url)).map((src, idx) => (
              <a
                key={`${src.url}_${idx}`}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  if (window.vortexDesktop?.isDesktop) {
                    e.preventDefault();
                    void openExternalHttps(src.url);
                  }
                }}
                className="inline-flex max-w-[240px] items-center gap-1.5 rounded-lg border border-[#2B2F39] bg-[#191B21] px-2.5 py-1 text-[11px] text-[#C8CDD6] transition-colors hover:border-[#3E4352] hover:text-white"
                title={src.title || src.url}
              >
                <span className="truncate">{src.title || getHostname(src.url)}</span>
                <ExternalLink className="h-3 w-3 shrink-0 text-[#7E8794]" />
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
