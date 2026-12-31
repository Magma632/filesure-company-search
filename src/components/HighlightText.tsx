import { getHighlightParts } from '../lib/searchEngine.ts';

interface HighlightTextProps {
  text: string;
  terms: string[];
  className?: string;
}

/**
 * Highlights matched tokens inside a string without using dangerouslySetInnerHTML.
 */
export function HighlightText({ text, terms, className }: HighlightTextProps) {
  const parts = getHighlightParts(text, terms);
  if (parts.length === 1 && !parts[0].highlighted) {
    return <span className={className}>{text}</span>;
  }
  return (
    <span className={className}>
      {parts.map((part, i) =>
        part.highlighted ? (
          <mark
            key={i}
            className="rounded-[3px] bg-blue-100/90 px-0.5 font-semibold text-blue-950"
          >
            {part.text}
          </mark>
        ) : (
          <span key={i}>{part.text}</span>
        ),
      )}
    </span>
  );
}
