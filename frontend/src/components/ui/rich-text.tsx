"use client";

import { useCallback, useEffect, useId, useRef, useState, type ClipboardEvent } from "react";
import { Bold, Italic, List, ListOrdered, Quote, Redo2, RemoveFormatting, Underline, Undo2 } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Formatted-text editing for the narrative parts of a form (Budget Call
 * instructions, Terms of Reference, justifications). The value is a small
 * HTML fragment; only the tags below survive, so nothing a user pastes can
 * carry script, style or event handlers into the record or into a print view.
 */
const ALLOWED_TAGS = new Set(["p", "br", "strong", "b", "em", "i", "u", "s", "ul", "ol", "li", "h3", "h4", "blockquote"]);

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " " };

/**
 * Keeps only the allowed tags and drops every attribute. Runs the same way on
 * the server and in the browser, so a stored fragment is sanitised wherever it
 * is rendered — never only where it was typed.
 */
export function sanitizeRichText(html: string): string {
  return html
    .replace(/<(script|style|iframe|object|embed)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g, (match, rawTag: string) => {
      // Browsers insert <div> for a new line; keep it as a paragraph.
      const tag = rawTag.toLowerCase() === "div" ? "p" : rawTag.toLowerCase();

      if (!ALLOWED_TAGS.has(tag)) {
        return "";
      }

      return match.startsWith("</") ? `</${tag}>` : tag === "br" ? "<br>" : `<${tag}>`;
    })
    .replace(/<>|<\/>/g, "");
}

/** The text a reader would see — used for validation, search and plain-text exports. */
export function richTextToPlain(html: string): string {
  const text = sanitizeRichText(html)
    .replace(/<\/(p|li|h3|h4|blockquote|ul|ol)>/gi, "\n")
    .replace(/<br>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&[a-z#0-9]+;/gi, (entity) => ENTITIES[entity.toLowerCase()] ?? entity);

  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
}

export function isRichTextEmpty(html: string): boolean {
  return richTextToPlain(html) === "";
}

/** One line per list item or paragraph — for values the rest of the app still stores as lines. */
export function richTextToLines(html: string): string[] {
  return richTextToPlain(html).split("\n").filter(Boolean);
}

/** Plain seed text (or lines) as a fragment the editor can open. */
export function linesToRichText(lines: string[]): string {
  return lines.length === 0 ? "" : `<ul>${lines.map((line) => `<li>${escapeText(line)}</li>`).join("")}</ul>`;
}

export function plainToRichText(text: string): string {
  const paragraphs = text.split(/\n{2,}/).map((block) => block.trim()).filter(Boolean);

  return paragraphs.map((block) => `<p>${escapeText(block).replaceAll("\n", "<br>")}</p>`).join("");
}

function escapeText(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

/** True when the value looks like a fragment this editor produced rather than plain text. */
export function isRichText(value: string): boolean {
  return /<(p|ul|ol|li|h3|h4|strong|em|u|s|br|blockquote)\b/i.test(value);
}

/** Renders a stored fragment. Always sanitises, whatever the fragment claims to be. */
export function RichText({ html, className, emptyText = "—" }: { html: string; className?: string; emptyText?: string }) {
  const value = isRichText(html) ? sanitizeRichText(html) : plainToRichText(html);

  if (isRichTextEmpty(value)) {
    return <p className={cn("text-sm text-slate-500", className)}>{emptyText}</p>;
  }

  return <div className={cn(PROSE, className)} dangerouslySetInnerHTML={{ __html: value }} />;
}

const PROSE =
  "text-sm leading-relaxed text-slate-700 [&_p]:my-2 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-0.5 [&_h3]:mt-3 [&_h3]:mb-1 [&_h3]:text-[15px] [&_h3]:font-semibold [&_h3]:text-slate-900 [&_h4]:mt-3 [&_h4]:mb-1 [&_h4]:text-sm [&_h4]:font-semibold [&_h4]:text-slate-900 [&_blockquote]:my-2 [&_blockquote]:border-l-2 [&_blockquote]:border-slate-200 [&_blockquote]:pl-3 [&_blockquote]:text-slate-600 [&_strong]:font-semibold";

interface ToolDef {
  command: string;
  value?: string;
  label: string;
  icon: typeof Bold;
  block?: string;
}

const TOOLS: ToolDef[] = [
  { command: "bold", label: "Bold", icon: Bold },
  { command: "italic", label: "Italic", icon: Italic },
  { command: "underline", label: "Underline", icon: Underline },
  { command: "insertUnorderedList", label: "Bulleted list", icon: List },
  { command: "insertOrderedList", label: "Numbered list", icon: ListOrdered },
  { command: "formatBlock", value: "blockquote", label: "Quote", icon: Quote, block: "blockquote" },
  { command: "removeFormat", label: "Clear formatting", icon: RemoveFormatting },
  { command: "undo", label: "Undo", icon: Undo2 },
  { command: "redo", label: "Redo", icon: Redo2 },
];

export interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  id?: string;
  /** Roughly how many lines of text fit before the box scrolls. */
  rows?: number;
  invalid?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
}

/**
 * A small formatted-text box. The document keeps the fragment as its value, so
 * the same markup is shown on the record page and on printed forms.
 */
export function RichTextEditor({ value, onChange, id, rows = 5, invalid, placeholder, ariaLabel, disabled = false }: RichTextEditorProps) {
  const generatedId = useId();
  const editorId = id ?? generatedId;
  const ref = useRef<HTMLDivElement>(null);
  const lastHtml = useRef<string>("");
  const [focused, setFocused] = useState(false);
  const [empty, setEmpty] = useState(() => isRichTextEmpty(value));

  const opening = isRichText(value) ? sanitizeRichText(value) : plainToRichText(value);

  useEffect(() => {
    const node = ref.current;

    // Only write into the box when the value came from outside the editor;
    // writing on every keystroke would move the caret to the start.
    if (node && opening !== lastHtml.current) {
      node.innerHTML = opening;
      lastHtml.current = opening;
      setEmpty(isRichTextEmpty(opening));
    }
  }, [opening]);

  const emit = useCallback(() => {
    const node = ref.current;

    if (!node) {
      return;
    }

    const cleaned = sanitizeRichText(node.innerHTML);
    const html = cleaned === "" || /^<(p|ul|ol|h3|h4|blockquote)>/i.test(cleaned) ? cleaned : `<p>${cleaned}</p>`;

    lastHtml.current = html;
    setEmpty(isRichTextEmpty(html));
    onChange(html);
  }, [onChange]);

  function run(tool: ToolDef) {
    const node = ref.current;

    if (!node || disabled) {
      return;
    }

    node.focus();

    if (tool.command === "formatBlock") {
      const inBlock = document.queryCommandValue("formatBlock").toLowerCase() === tool.block;

      document.execCommand("formatBlock", false, inBlock ? "p" : (tool.value as string));
    } else {
      document.execCommand(tool.command, false);
    }

    emit();
  }

  function onPaste(event: ClipboardEvent<HTMLDivElement>) {
    // Paste as text: anything richer would have to be stripped anyway.
    event.preventDefault();
    document.execCommand("insertText", false, event.clipboardData.getData("text/plain"));
    emit();
  }

  return (
    <div
      className={cn(
        "rounded-md bg-white shadow-sm ring-1 ring-inset transition",
        invalid ? "ring-red-400" : "ring-slate-300",
        focused ? (invalid ? "ring-2 ring-red-500" : "ring-2 ring-brand-600") : "",
        disabled ? "bg-slate-50" : "",
      )}
    >
      <div className="flex flex-wrap items-center gap-0.5 border-b border-slate-200 px-1.5 py-1" role="toolbar" aria-label="Text formatting" aria-controls={editorId}>
        {TOOLS.map((tool) => {
          const Icon = tool.icon;

          return (
            <button
              key={tool.label}
              type="button"
              title={tool.label}
              aria-label={tool.label}
              disabled={disabled}
              // Keep the selection in the box: focus must not leave it on mouse-down.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => run(tool)}
              className="flex size-7 items-center justify-center rounded text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-600 disabled:opacity-40"
            >
              <Icon className="size-4" aria-hidden />
            </button>
          );
        })}
      </div>
      <div className="relative">
        {empty && placeholder ? <p className="pointer-events-none absolute left-3 top-2 text-sm text-slate-400">{placeholder}</p> : null}
        <div
          ref={ref}
          id={editorId}
          role="textbox"
          aria-multiline="true"
          aria-label={ariaLabel}
          aria-invalid={invalid || undefined}
          contentEditable={!disabled}
          suppressContentEditableWarning
          onInput={emit}
          onBlur={() => {
            setFocused(false);
            emit();
          }}
          onFocus={() => {
            setFocused(true);
            document.execCommand("defaultParagraphSeparator", false, "p");
          }}
          onPaste={onPaste}
          style={{ minHeight: `${Math.max(2, rows) * 1.5 + 1}rem` }}
          className={cn(PROSE, "max-h-96 overflow-y-auto scroll-thin px-3 py-2 focus:outline-hidden", disabled ? "cursor-not-allowed text-slate-500" : "")}
        />
      </div>
    </div>
  );
}
