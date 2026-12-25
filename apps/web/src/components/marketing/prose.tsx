import * as React from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { Link } from "@/i18n/navigation";
import { PageBanner } from "@/components/marketing/page-banner";
import { PrismaDiagram, parsePrisma } from "@/components/marketing/prisma-diagram";
import { cn } from "@/lib/utils";

/* ── Reading pages (about, methodology, research, privacy, legal) ─────────────────────────────
   Page head, then the article on a 720px measure, with the links to its sections in the margin and
   the live figures on the other side when there is room. */

export type TocItem = { id: string; text: string };

/** Typographic pass over running text (never code): typographic apostrophes, curly quotes in
 *  English, and in French the narrow no-break space (U+202F) before ; : ! ? », after «, inside
 *  thousands ("9 582") and before %. The Markdown sources keep plain ASCII. */
export function typeset(s: string, locale: string): string {
  let r = s.replace(/([A-Za-zÀ-ÖØ-öø-ÿŒœ])'([A-Za-zÀ-ÖØ-öø-ÿŒœ])/g, "$1’$2");
  if (locale === "fr") {
    r = r
      .replace(/'/g, "’")
      .replace(/«[ \u00a0]?/g, "«\u202f")
      .replace(/[ \u00a0]?»/g, "\u202f»")
      .replace(/([^\s])[ \u00a0]([;:!?])(?=\s|$)/g, "$1\u202f$2")
      .replace(/(\d)[ \u00a0](?=\d{3}(?!\d))/g, "$1\u202f")
      .replace(/(\d)[ \u00a0]%/g, "$1\u202f%");
  } else {
    r = r.replace(/"([^"\n]+)"/g, "“$1”");
  }
  return r;
}

const EXPLICIT_ID = /\s*\{#([A-Za-z0-9_-]+)\}\s*$/;

/** Anchor for a heading: an explicit `{#id}` suffix wins, otherwise a slug of its text. */
function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** The h2s of a Markdown source, for the links to the sections (fenced code is skipped). */
export function extractHeadings(source: string, locale: string): TocItem[] {
  const out: TocItem[] = [];
  let fence: string | null = null;
  for (const line of source.split("\n")) {
    const f = line.match(/^\s*(```|~~~)/);
    if (f) {
      fence = fence === null ? f[1] : fence === f[1] ? null : fence;
      continue;
    }
    if (fence) continue;
    const m = line.match(/^##\s+(.+?)\s*#*\s*$/);
    if (!m) continue;
    const explicit = m[1].match(EXPLICIT_ID);
    const raw = m[1]
      .replace(EXPLICIT_ID, "")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/[*_`]/g, "")
      .trim();
    out.push({ id: explicit ? explicit[1] : slugify(raw), text: typeset(raw, locale) });
  }
  return out;
}

/** Splits off what comes before the first h2: the page's lede (a paragraph) or its version line
 *  (a single italic line, as on privacy and legal). */
export function splitIntro(source: string): { intro: string; body: string } {
  const lines = source.split("\n");
  const i = lines.findIndex((l) => /^##\s/.test(l));
  if (i <= 0) return { intro: "", body: source };
  return { intro: lines.slice(0, i).join("\n").trim(), body: lines.slice(i).join("\n") };
}

/* ── remark plugin: heading anchors, table cells named after their column, typographic pass ── */

type MdNode = {
  type: string;
  value?: string;
  depth?: number;
  lang?: string | null;
  children?: MdNode[];
  data?: { hProperties?: Record<string, unknown> };
};

const SKIP = new Set(["code", "inlineCode", "html", "math", "inlineMath"]);

function plainText(n: MdNode): string {
  if (typeof n.value === "string") return n.value;
  return (n.children ?? []).map(plainText).join("");
}

const setProps = (n: MdNode, props: Record<string, unknown>) => {
  n.data = { ...n.data, hProperties: { ...n.data?.hProperties, ...props } };
};

/** From three columns on, a table does not fit a phone: globals.css turns each row into a short list
 *  there (`.stack`), whose cells carry the name of their column. The roles keep it a table for
 *  screen readers, which a changed `display` would undo. */
function labelTable(table: MdNode, locale: string) {
  const [head, ...rows] = table.children ?? [];
  const names = (head?.children ?? []).map((c) => typeset(`${plainText(c)}${locale === "fr" ? " :" : ":"}`, locale));
  setProps(table, { role: "table", className: names.length > 2 ? "stack" : undefined });
  if (head) setProps(head, { role: "row" });
  head?.children?.forEach((c) => setProps(c, { role: "columnheader" }));
  for (const row of rows) {
    setProps(row, { role: "row" });
    row.children?.forEach((c, i) => setProps(c, { role: "cell", "data-label": names[i] }));
  }
}

function remarkReading({ locale }: { locale: string }) {
  const walk = (node: MdNode) => {
    if (SKIP.has(node.type)) return;
    if (node.type === "table") labelTable(node, locale);
    if (node.type === "heading" && node.children?.length) {
      const last = node.children[node.children.length - 1];
      let id: string | undefined;
      if (last.type === "text" && typeof last.value === "string") {
        const m = last.value.match(EXPLICIT_ID);
        if (m) {
          id = m[1];
          last.value = last.value.replace(EXPLICIT_ID, "");
        }
      }
      if (node.depth === 2 || node.depth === 3) setProps(node, { id: id ?? slugify(plainText(node).trim()) });
    }
    if (node.type === "text" && typeof node.value === "string") node.value = typeset(node.value, locale);
    node.children?.forEach(walk);
  };
  return (tree: MdNode) => walk(tree);
}

/* ── Markdown ──────────────────────────────────────────────────────────────────────────────── */

/** A formula, from a fenced block of language `formula`: what it gives on the first line, then one
 *  term a line, its operator apart so that the terms line up. Long terms wrap, nothing scrolls. */
function Formula({ source, locale }: { source: string; locale: string }) {
  const [name, ...terms] = source.trim().split("\n").map((l) => typeset(l.trim(), locale));
  return (
    <p className="formula">
      <span>{name}</span>
      {terms.map((line) => {
        const [, op = "", term] = line.match(/^(?:([+−×÷])\s+)?(.*)$/) ?? [];
        return (
          <span key={line} className="formula-term">
            <span className="formula-op">{op}</span> {term}
          </span>
        );
      })}
    </p>
  );
}

export function Markdown({ source, locale }: { source: string; locale: string }) {
  const components: Components = {
    a: ({ href, children }) => {
      const h = href ?? "#";
      if (h.startsWith("/")) return <Link href={h}>{children}</Link>;
      const external = /^https?:\/\//.test(h);
      return <a href={h} {...(external ? { target: "_blank", rel: "noreferrer" } : {})}>{children}</a>;
    },
    pre: ({ node, children }) => {
      const code = node?.children[0];
      if (code && code.type === "element" && code.tagName === "code") {
        const cls = code.properties?.className;
        const text = code.children.map((c) => (c.type === "text" ? c.value : "")).join("");
        if (Array.isArray(cls) && cls.includes("language-prisma")) return <PrismaDiagram d={parsePrisma(text)} />;
        if (Array.isArray(cls) && cls.includes("language-formula")) return <Formula source={text} locale={locale} />;
      }
      return <pre>{children}</pre>;
    },
    thead: ({ children }) => <thead role="rowgroup">{children}</thead>,
    tbody: ({ children }) => <tbody role="rowgroup">{children}</tbody>,
    // eslint-disable-next-line @next/next/no-img-element
    img: ({ src, alt }) => <img src={typeof src === "string" ? src : ""} alt={alt ?? ""} loading="lazy" />,
  };
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm, [remarkReading, { locale }]]} components={components}>
      {source}
    </ReactMarkdown>
  );
}

/* ── Layout ───────────────────────────────────────────────────────────────────────────────── */

/** The links to the page's sections. In the margin from 1024px (they follow the reading); below
 *  that, in a closed list above the article of the longer pages. */
function Contents({ items, label, folded = false }: { items: TocItem[]; label: string; folded?: boolean }) {
  const list = (
    <ol className={folded ? "pb-3" : "mt-2"}>
      {items.map((h) => (
        <li key={h.id}>
          <a
            href={`#${h.id}`}
            className={cn(
              "block text-md leading-[1.35] text-ink-2 no-underline hover:text-link hover:underline hover:underline-offset-3",
              folded ? "py-2" : "py-1.5",
            )}
          >
            {h.text}
          </a>
        </li>
      ))}
    </ol>
  );
  if (!folded) {
    return (
      <nav aria-label={label} className="border-t border-border pt-4">
        <p className="text-md font-bold">{label}</p>
        {list}
      </nav>
    );
  }
  return (
    <nav aria-label={label} className="lg:hidden">
      <details className="border-t border-border">
        <summary className="cursor-pointer py-3 text-md font-semibold">{label}</summary>
        {list}
      </details>
    </nav>
  );
}

/** Shared layout of the Markdown pages: the section links in a 220px margin, the article, and
 *  `aside` (the live figures) on the right from 1280px, after the article below that. With `figure`,
 *  the article is cut in two around a figure that spans the measure and the right column (the PRISMA
 *  diagram); `after` is the second part. The three columns open on the same thin rule. */
export function ProseLayout({ crumb, title, lede, meta, toc, tocLabel, aside, figure, after, children }: {
  crumb: React.ReactNode;
  title: React.ReactNode;
  lede?: React.ReactNode;
  meta?: React.ReactNode;
  toc: TocItem[];
  tocLabel: string;
  aside?: React.ReactNode;
  figure?: React.ReactNode;
  after?: React.ReactNode;
  children: React.ReactNode;
}) {
  const split = !!figure;
  const prose = "prose-enermod max-w-[720px]";
  return (
    <>
      <PageBanner crumbs={[{ label: crumb }]} title={title} lede={lede}>
        {meta && <div className="mt-3 text-md leading-[1.45] text-muted-foreground">{meta}</div>}
      </PageBanner>
      <div className="mx-auto w-full max-w-[1800px] px-6 pb-[72px] pt-10 lg:px-12 max-md:px-4 max-md:pb-14 max-md:pt-7">
        {toc.length > 4 && <Contents items={toc} label={tocLabel} folded />}
        <div
          className={cn(
            "grid grid-cols-[minmax(0,1fr)] gap-x-12",
            split ? "lg:grid-cols-[220px_minmax(0,760px)_minmax(0,1fr)]" : "lg:grid-cols-[220px_minmax(0,760px)]",
            aside && "xl:grid-cols-[220px_minmax(0,760px)_320px] xl:justify-between",
          )}
        >
          <div className={cn("max-lg:hidden lg:col-start-1 lg:row-start-1", split && "lg:row-span-3")}>
            <div className="sticky top-24"><Contents items={toc} label={tocLabel} /></div>
          </div>
          <article className="contents">
            <div className={cn(prose, "lg:col-start-2 lg:row-start-1")}>{children}</div>
            {split && (
              <>
                <div className="mt-10 min-w-0 lg:col-span-2 lg:col-start-2 lg:row-start-2">{figure}</div>
                {after && <div className={cn(prose, "mt-10 lg:col-start-2 lg:row-start-3")}>{after}</div>}
              </>
            )}
          </article>
          {aside && (
            <aside className="mt-11 min-w-0 max-w-[720px] lg:col-start-2 xl:col-start-3 xl:row-start-1 xl:mt-0">
              <div className="xl:sticky xl:top-24">{aside}</div>
            </aside>
          )}
        </div>
      </div>
    </>
  );
}
