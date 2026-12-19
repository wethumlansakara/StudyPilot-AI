import { createContext, memo, use, useMemo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { remarkCitations } from "../lib/citations";
import { hasMath, tidyMath, useMathPlugins } from "../lib/math";

const CitationContext = createContext(null);

const KATEX = { errorColor: "currentColor" };

// A source's number inside an answer. Opens the page it stands for.
function SourceMark({ number }) {
  const { sources, onCite } = use(CitationContext);
  const source = sources[number - 1];

  return (
    <button
      type="button"
      onClick={() => onCite(source)}
      disabled={!source.document_id}
      aria-label={`Source ${number}: ${source.filename}, page ${source.page}`}
      title={`${source.filename}, page ${source.page}`}
      className="relative mx-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-marker px-1 align-[0.15em] text-xs font-bold tabular-nums text-ink transition after:absolute after:-inset-2 hover:shadow-[0_0_0_3px_rgb(255_221_74/0.4)] disabled:cursor-default"
    >
      {number}
    </button>
  );
}

const components = {
  h1: ({ children }) => (
    <h1 className="mb-3 mt-5 text-xl font-bold text-foreground first:mt-0">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="mb-2 mt-5 text-lg font-bold text-foreground first:mt-0">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mb-2 mt-4 text-base font-bold text-foreground first:mt-0">
      {children}
    </h3>
  ),
  p: ({ children }) => (
    <p className="mb-3 leading-relaxed text-foreground-soft last:mb-0">
      {children}
    </p>
  ),
  ul: ({ children }) => (
    <ul className="mb-3 list-disc space-y-1 pl-5 text-foreground-soft last:mb-0">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="mb-3 list-decimal space-y-1 pl-5 text-foreground-soft last:mb-0">
      {children}
    </ol>
  ),
  li: ({ children }) => (
    <li className="leading-relaxed">{children}</li>
  ),
  strong: ({ children }) => (
    <strong className="font-semibold text-foreground">
      {children}
    </strong>
  ),
  em: ({ children }) => (
    <em className="italic">{children}</em>
  ),
  a: ({ children, href }) => {
    const [, source] = href?.match(/^#source-(\d+)$/) || [];

    return source ? (
      <SourceMark number={Number(source)} />
    ) : (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="text-brand-500 underline underline-offset-2 hover:text-brand-400"
      >
        {children}
      </a>
    );
  },
  blockquote: ({ children }) => (
    <blockquote className="mb-3 border-l-2 border-brand-500/50 pl-4 italic text-foreground-soft last:mb-0">
      {children}
    </blockquote>
  ),
  code: ({ children }) => (
    <code className="rounded-md bg-foreground/8 px-1.5 py-0.5 font-mono text-[0.88em] text-foreground">
      {children}
    </code>
  ),
  // The block has its own background, so its code needs none
  pre: ({ children }) => (
    <pre className="mb-3 overflow-x-auto rounded-xl bg-foreground/6 p-4 text-sm last:mb-0 [&_code]:bg-transparent [&_code]:p-0">
      {children}
    </pre>
  ),
  hr: () => <hr className="my-4 border-border" />,
  table: ({ children }) => (
    <div className="mb-3 overflow-x-auto last:mb-0">
      <table className="w-full border-collapse text-base">
        {children}
      </table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="border-b-2 border-border text-left text-sm text-foreground">
      {children}
    </thead>
  ),
  th: ({ children }) => (
    <th className="px-3 py-2 font-semibold">{children}</th>
  ),
  td: ({ children }) => (
    <td className="border-b border-border px-3 py-2 text-foreground-soft">
      {children}
    </td>
  ),
};

// With `sources` and onCite(source), the numbers an answer cites them by
// become buttons
function MarkdownContent({ content, className = "", sources, onCite }) {
  const needsMath = Boolean(content) && hasMath(content);
  const math = useMathPlugins(needsMath);
  const citing = useMemo(() => ({ sources, onCite }), [sources, onCite]);

  if (!content) {
    return null;
  }

  const remarkPlugins = [remarkGfm];

  if (math) {
    remarkPlugins.push(math.remarkMath);
  }

  if (onCite && sources?.length > 0) {
    remarkPlugins.push([remarkCitations, sources.length]);
  }

  return (
    <CitationContext value={citing}>
      <div className={`break-words text-base ${className}`}>
        <ReactMarkdown
          remarkPlugins={remarkPlugins}
          rehypePlugins={math ? [[math.rehypeKatex, KATEX]] : undefined}
          components={components}
        >
          {math ? tidyMath(content) : content}
        </ReactMarkdown>
      </div>
    </CitationContext>
  );
}

// Parsing is slow, and a chat re-renders with every few words of a new answer
export default memo(MarkdownContent);
