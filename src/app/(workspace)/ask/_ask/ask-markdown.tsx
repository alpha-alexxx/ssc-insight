"use client";

import * as React from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { Blockquote } from "@/components/ui/blockquote";
import { CodeBlock } from "@/components/ui/code-block";
import { cn } from "@/components/ui/class-names";

/**
 * Markdown for the coach's answers, in the app's own voice.
 *
 * GitHub-flavoured markdown rendered with the Hairline tokens: ruled tables,
 * per-block code with copy (Hairline's CodeBlock), safe links, calm headings.
 * Raw HTML stays escaped — react-markdown never enables it here — so a model
 * cannot inject markup into the page.
 *
 * Ask reads like a study note: roomy prose, clear answer headings
 * and restrained block treatments. StreamingText owns the outer rhythm, so
 * the individual blocks only add the separation they need. Lists reclaim width
 * on phones; tables own their accessible horizontal scroll.
 */

const SAFE_HREF = /^(https?:\/\/|mailto:|\/|#)/i;

const components: Components = {
  h1: ({ children }) => (
    <h3 className="text-balance font-sans text-lg font-semibold leading-[1.28] tracking-[-0.022em] text-foreground">
      {children}
    </h3>
  ),
  h2: ({ children }) => (
    <h3 className="text-balance font-sans text-lg font-semibold leading-[1.32] tracking-[-0.018em] text-foreground">
      {children}
    </h3>
  ),
  h3: ({ children }) => (
    <h4 className="text-balance font-sans text-base font-semibold leading-snug text-foreground">
      {children}
    </h4>
  ),
  h4: ({ children }) => (
    <h5 className="text-balance font-sans text-ask-body font-semibold leading-snug text-foreground">
      {children}
    </h5>
  ),
  p: ({ children }) => (
    <p className="max-w-[72ch] text-ask-body leading-[1.7] text-pretty break-words">{children}</p>
  ),
  strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
  ul: ({ children }) => (
    <ul className="max-w-[72ch] list-disc space-y-1 pl-4 text-foreground marker:text-muted-foreground/65 sm:pl-5">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="max-w-[72ch] list-decimal space-y-1 pl-4 text-foreground marker:font-medium marker:text-muted-foreground sm:pl-5">
      {children}
    </ol>
  ),
  li: ({ children }) => (
    <li className="text-ask-body leading-[1.7] text-pretty break-words [&>ol]:mt-1 [&>ul]:mt-1">
      {children}
    </li>
  ),
  hr: () => <hr className="my-2.5 border-border/70" />,
  blockquote: ({ children }) => (
    <Blockquote className="rounded-r-lg border-l border-primary/30 py-1.5 pr-2.5 [&>div]:space-y-1.5">
      {children}
    </Blockquote>
  ),
  a: ({ href, children }) => {
    if (!href || !SAFE_HREF.test(href)) return <span>{children}</span>;
    const external = /^https?:/i.test(href);
    return (
      <a
        href={href}
        {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        className="break-words font-medium text-primary decoration-primary/35 underline decoration-1 underline-offset-[3px] transition-colors hover:decoration-primary focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
      >
        {children}
      </a>
    );
  },

  /* Tables scroll sideways inside their own rounded frame instead of
     stretching the column on a phone. */
  table: ({ children }) => (
    <div
      role="region"
      aria-label="Scrollable comparison table"
      tabIndex={0}
      className="max-w-full overflow-x-auto rounded-lg bg-card/55 shadow-[inset_0_0_0_1px_var(--border)] outline-none [scrollbar-color:var(--border)_transparent] [scrollbar-width:thin] focus-visible:ring-2 focus-visible:ring-ring/40"
    >
      <table className="w-full min-w-max border-collapse text-ask leading-5 tabular-nums">
        {children}
      </table>
    </div>
  ),
  thead: ({ children }) => <thead>{children}</thead>,
  th: ({ children, style }) => (
    <th
      scope="col"
      style={style}
      className="whitespace-nowrap border-b border-border bg-muted/45 px-3 py-2 text-left text-ask font-medium text-muted-foreground"
    >
      {children}
    </th>
  ),
  td: ({ children, style }) => (
    <td style={style} className="border-t border-border px-3 py-1.5 align-top text-foreground">
      {children}
    </td>
  ),

  /* Inline code only: fenced blocks are handled by `pre` below. */
  code: ({ children, className }) => (
    <code
      className={cn(
        "rounded px-1 py-0.5 font-mono text-[0.88em] text-foreground shadow-[inset_0_0_0_1px_var(--border)]",
        className,
      )}
    >
      {children}
    </code>
  ),
  pre: ({ children }) => {
    const child = React.Children.toArray(children)[0] as
      React.ReactElement<{ className?: string; children?: React.ReactNode }> | undefined;
    const raw = child?.props?.children;
    const code = (Array.isArray(raw) ? raw.join("") : String(raw ?? "")).replace(/\n$/, "");
    const language = /language-([\w-]+)/.exec(child?.props?.className ?? "")?.[1];
    return (
      <CodeBlock code={code} language={language} collapseAfter={22} className="my-0.5 max-w-full" />
    );
  },
};

const plugins = [remarkGfm];

/** A soft caret trailing the last paragraph/heading while the answer streams. */
const CARET =
  "[&[data-streaming=true]>:is(p,h3,h4,h5):last-child]:after:ml-0.5 [&[data-streaming=true]>:is(p,h3,h4,h5):last-child]:after:inline-block [&[data-streaming=true]>:is(p,h3,h4,h5):last-child]:after:h-[1.05em] [&[data-streaming=true]>:is(p,h3,h4,h5):last-child]:after:w-[2px] [&[data-streaming=true]>:is(p,h3,h4,h5):last-child]:after:translate-y-[0.18em] [&[data-streaming=true]>:is(p,h3,h4,h5):last-child]:after:bg-foreground [&[data-streaming=true]>:is(p,h3,h4,h5):last-child]:after:content-[''] [&[data-streaming=true]>:is(p,h3,h4,h5):last-child]:after:animate-[ui-blink_1s_steps(2,start)_infinite] motion-reduce:[&[data-streaming=true]>:is(p,h3,h4,h5):last-child]:after:animate-none";

/** The class string that goes on `StreamingText` to turn the caret on. */
export const markdownColumnClass = CARET;

export const AskMarkdown = React.memo(function AskMarkdown({ content }: { content: string }) {
  return (
    <div className="ask-markdown space-y-4 [&>h1]:text-xl [&>h1]:leading-tight [&>h2]:text-xl [&>h2]:leading-tight [&>h3]:text-xl [&>h3]:leading-tight [&>h4]:mt-3 [&>ul]:space-y-1.5 [&_blockquote]:my-2 [&_pre]:my-3 [&>div[role='region']]:my-3 [&_h3]:mb-2 [&_h4]:mb-2">
      <Markdown remarkPlugins={plugins} components={components}>
        {content}
      </Markdown>
    </div>
  );
});
