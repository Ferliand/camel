import DOMPurify from "dompurify";
import { marked } from "marked";
import { memo } from "react";

// Configure marked for safe, clean output
marked.setOptions({
 breaks: true,
 gfm: true,
});

interface Props {
 content: string;
 className?: string;
}

/** Render markdown content with sanitization. */
export const MarkdownRenderer = memo(function MarkdownRenderer({
 content,
 className = "",
}: Props) {
 if (!content.trim()) return null;

 const html = DOMPurify.sanitize(marked.parse(content) as string, {
   ALLOWED_TAGS: [
     "p",
     "h1",
     "h2",
     "h3",
     "h4",
     "ul",
     "ol",
     "li",
     "code",
     "pre",
     "blockquote",
     "a",
     "strong",
     "em",
     "hr",
     "br",
     "table",
     "thead",
     "tbody",
     "tr",
     "th",
     "td",
   ],
   ALLOWED_ATTR: ["href", "target", "rel", "class"],
   ALLOW_DATA_ATTR: false,
 });

 return (
   <div
     className={`prose prose-sm prose-neutral max-w-none break-words ${className}`}
     dangerouslySetInnerHTML={{ __html: html }}
   />
 );
});
