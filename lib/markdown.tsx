/**
 * A small, safe Markdown renderer for AI-written summaries: `##`/`###` headings, bullet and
 * numbered lists, paragraphs, **bold** and *italic*. Text is rendered as React text, never as
 * HTML, so nothing in the summary can inject markup.
 */
import type { ReactNode } from "react";

function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    out.push(
      t.startsWith("**") ? (
        <strong key={`${key}-${i++}`}>{t.slice(2, -2)}</strong>
      ) : (
        <em key={`${key}-${i++}`}>{t.slice(1, -1)}</em>
      ),
    );
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export type MarkdownClasses = { h?: string; p?: string; ul?: string; ol?: string; li?: string };

export function Markdown({ text, classes = {} }: { text: string; classes?: MarkdownClasses }) {
  const blocks: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let para: string[] = [];
  const flushPara = () => {
    if (para.length) {
      const k = `p${blocks.length}`;
      blocks.push(
        <p key={k} className={classes.p}>
          {inline(para.join(" "), k)}
        </p>,
      );
    }
    para = [];
  };
  const flushList = () => {
    if (list) {
      const k = `l${blocks.length}`;
      const items = list.items.map((it, i) => (
        <li key={i} className={classes.li}>
          {inline(it, `${k}-${i}`)}
        </li>
      ));
      blocks.push(
        list.ordered ? (
          <ol key={k} className={classes.ol}>
            {items}
          </ol>
        ) : (
          <ul key={k} className={classes.ul}>
            {items}
          </ul>
        ),
      );
    }
    list = null;
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const heading = /^#{1,4}\s+(.*)$/.exec(line);
    const bullet = /^[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\d+[.)]\s+(.*)$/.exec(line);
    if (!line) {
      flushPara();
      flushList();
    } else if (heading) {
      flushPara();
      flushList();
      const k = `h${blocks.length}`;
      blocks.push(
        <h3 key={k} className={classes.h}>
          {inline(heading[1], k)}
        </h3>,
      );
    } else if (bullet || numbered) {
      flushPara();
      const ordered = !!numbered;
      if (!list || list.ordered !== ordered) {
        flushList();
        list = { ordered, items: [] };
      }
      list.items.push((bullet ?? numbered)![1]);
    } else if (list) {
      // A wrapped list item continues the last item.
      list.items[list.items.length - 1] += ` ${line}`;
    } else {
      para.push(line);
    }
  }
  flushPara();
  flushList();
  return <>{blocks}</>;
}
