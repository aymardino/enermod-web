"use client";

import { useRef, useState } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, ExternalLink, X } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { api, ApiError, type Reader, type ReaderTest, type Reading, type ReadingDetail, type ReadingRow } from "@/lib/api";
import { humanize, useLabel } from "@/lib/labels";
import { regionName } from "@/lib/region-names";
import { cn, formatDate } from "@/lib/utils";
import { AdminPage } from "@/components/admin/admin-shell";
import { StatusTag } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldHint, Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { NativeSelect } from "@/components/ui/select";
import { Block } from "@/components/observatory/page-head";
import { Awaited, EMOJI, Launch, Prisma, RoundPanel, running, Triage, useMoney, useReason } from "@/components/admin/assistant-round";

/** Which group of `labels` names the codes of a field; the others print as they are. */
const GROUPS: Record<string, string> = {
  extraction_level: "level", study_category: "category", scale: "scale", approach: "approach", method: "method",
  mathematical_approach: "math", sector: "sector", open_source: "open_source", aisesa_theme: "theme", tool_categories: "type",
};
const COUNTRIES = ["countries", "author_origin"];
const LONG = ["sentences", "list"];
const waiting = (r: Reading) => r.status === "queued" || r.status === "running";

/** A value of the record in words: the harmonised codes through their labels, free text as it is. */
function useValue() {
  const label = useLabel();
  const locale = useLocale();
  const reason = useReason();
  return (row: Pick<ReadingRow, "name" | "options">, value: string) => {
    if (!value) return "";
    if (row.name === "exclusion_reason") return reason(value);
    if (COUNTRIES.includes(row.name)) return value.split(/[;,]/).map((x) => regionName(x.trim(), locale, x.trim())).join(", ");
    const group = GROUPS[row.name] ?? (row.options.includes("yes") || ["yes", "no", "partial"].includes(value) ? "yesno" : "");
    return group ? value.split(/[;,]/).map((x) => label(group, x.trim())).join(", ") : value;
  };
}

/** What the right column shows: a reading, or one of the assistant's own lists. */
type Shown = { kind: "reading"; id: string } | { kind: "triage" | "awaited" } | { kind: "prisma"; id: string };

export default function AssistantPage() {
  const t = useTranslations("admin.reader");
  const c = useTranslations("common");
  const locale = useLocale();
  const money = useMoney();
  const qc = useQueryClient();
  const [picked, setPicked] = useState<Shown | null>(null);
  const { data, isLoading } = useQuery<Reader>({
    queryKey: ["admin-reader"], queryFn: () => api.get("/admin/reader"),
    refetchInterval: (q) => (q.state.data?.readings.some(waiting) || running(q.state.data?.rounds[0]) || q.state.data?.awaited.some((c) => c.pdf_state === "trying") ? 5000 : false),
  });
  const open = (next: Shown) => {
    setPicked(next);
    // one column: what was chosen opens below the list
    if (window.innerWidth < 1024) setTimeout(() => document.getElementById("reading-title")?.scrollIntoView({ block: "start" }), 50);
  };
  const refresh = () => { qc.invalidateQueries({ queryKey: ["admin-reader"] }); qc.invalidateQueries({ queryKey: ["admin-reader-waiting"] }); };
  const triage = (data?.unsettled.length ?? 0) + (data?.excluded.length ?? 0);
  const todo = data?.readings.filter((r) => waiting(r) || r.status === "ready" || r.status === "failed") ?? [];
  const decided = data?.readings.filter((r) => !todo.includes(r)) ?? [];
  // until a line is chosen, or once a list is empty, the first one that waits
  const over = (picked?.kind === "triage" && !triage) || (picked?.kind === "awaited" && !data?.awaited.length);
  const shown: Shown | null = (over ? null : picked) ?? (triage ? { kind: "triage" } : data?.awaited.length ? { kind: "awaited" } : todo.length ? { kind: "reading", id: todo[0].id } : null);
  const reading = shown?.kind === "reading" ? data?.readings.find((r) => r.id === shown.id) : undefined;
  const diagram = shown?.kind === "prisma" ? data?.rounds.find((r) => r.id === shown.id) : undefined;
  const [last, ...past] = data?.rounds ?? [];
  const rows = (list: Reading[]) => (
    <ul className="border-y-2 border-rule">{list.map((r) => <QueueRow key={r.id} r={r} selected={reading?.id === r.id} onOpen={() => open({ kind: "reading", id: r.id })} />)}</ul>
  );

  return (
    <AdminPage>
      <header className="flex flex-wrap items-start justify-between gap-x-12 gap-y-6">
        <div className="flex min-w-0 items-center gap-5 max-sm:gap-4">
          <span aria-hidden="true" className="grid size-[76px] shrink-0 place-items-center bg-accent text-[2.75rem] leading-none max-sm:size-14 max-sm:text-[2rem]">{EMOJI}</span>
          <div className="min-w-0">
            <h1 className="text-3xl font-bold tracking-[-0.018em]">{t("name")}</h1>
            <p className="mt-1.5 text-lg leading-[1.4] text-ink-2">{t("tagline")}</p>
          </div>
        </div>
        {data && <Launch reader={data} />}
      </header>

      {isLoading && <Skeleton className="mt-8 h-64" />}
      {data && (
        <>
          {(!data.available || !data.search_ready) && (
            <div role="note" className="mt-6 space-y-1 border-l-2 border-destructive pl-4 text-destructive">
              {!data.available && <p>{t("noKey")}</p>}
              {!data.search_ready && <p>{t("noSearch")}</p>}
            </div>
          )}
          {last && <RoundPanel round={last} />}
          <div className="mt-12 grid gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-10">
              <section aria-labelledby="queue-title">
                <h2 id="queue-title" className="scroll-mt-32 pb-3 text-xl font-semibold">{t("queue")}</h2>
                {triage + data.awaited.length + todo.length === 0 ? <EmptyState title={t("empty")} description={t("emptyHint")} /> : (
                  <ul className="border-y-2 border-rule">
                    {triage > 0 && <Row selected={shown?.kind === "triage"} onOpen={() => open({ kind: "triage" })} title={t("triage.row", { n: triage })} hint={t("triage.rowHint")} />}
                    {data.awaited.length > 0 && <Row selected={shown?.kind === "awaited"} onOpen={() => open({ kind: "awaited" })} title={t("awaited.row", { n: data.awaited.length })} hint={t("awaited.rowHint")} />}
                    {todo.map((r) => <QueueRow key={r.id} r={r} selected={reading?.id === r.id} onOpen={() => open({ kind: "reading", id: r.id })} />)}
                  </ul>
                )}
                {decided.length > 0 && (
                  <details className="mt-4" open={todo.length === 0 && !triage ? true : undefined}>
                    <summary className="mb-2 w-fit cursor-pointer py-1 text-md underline decoration-link decoration-1 underline-offset-4">{t("decidedList", { n: decided.length })}</summary>
                    {rows(decided)}
                  </details>
                )}
              </section>
              <Upload reader={data} onSent={(id) => setPicked({ kind: "reading", id })} />
              {last && (
                <section aria-labelledby="prisma-title">
                  <h2 id="prisma-title" className="text-xl font-semibold">{t("prisma.title")}</h2>
                  <p className="mt-2 text-md text-muted-foreground">{t("prisma.hint")}</p>
                  <p className="mt-2"><button type="button" className="link min-h-6 cursor-pointer" onClick={() => open({ kind: "prisma", id: last.id })}>{t("prisma.open")}</button></p>
                  {past.length > 0 && (
                    <details className="mt-3 text-md">
                      <summary className="w-fit cursor-pointer py-1 underline decoration-link decoration-1 underline-offset-4">{t("round.past")}</summary>
                      <ul className="mt-2 border-t border-rule">
                        {past.map((r) => (
                          <li key={r.id} className="border-b border-border py-2.5">
                            <button type="button" className="link cursor-pointer" onClick={() => open({ kind: "prisma", id: r.id })}>{t("round.title", { date: formatDate(r.created_at, locale) })}</button>
                            <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">{t("round.pastLine", { found: r.flow.found + r.flow.backlog, kept: r.flow.sought, published: r.flow.included, cost: money(r.cost_usd) })}</p>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </section>
              )}
              <p className="border-t border-border pt-4 text-sm leading-[1.5] text-muted-foreground">
                <span className="block tabular-nums">{t("budget", { spent: money(data.spent_usd), cap: money(data.monthly_usd) })}</span>
                {t("modelLine", { model: data.model })}
              </p>
            </div>
            <div className="min-w-0">
              {!shown && data.readings.length > 0 && <p className="border-t-2 border-rule pt-4 text-muted-foreground">{t("pick")}</p>}
              {shown?.kind === "triage" && <Triage reader={data} />}
              {shown?.kind === "awaited" && <Awaited reader={data} />}
              {diagram && <Prisma round={diagram} />}
              {reading && <Detail key={reading.id} summary={reading} reasons={data.reasons} onChange={() => { refresh(); qc.invalidateQueries({ queryKey: ["admin-reading", reading.id] }); }} />}
            </div>
          </div>
          {data.test && <TestReport test={data.test} onOpen={(id) => { document.getElementById("queue-title")?.scrollIntoView(); open({ kind: "reading", id }); }} />}
        </>
      )}
      <p className="sr-only" role="status">{data?.readings.some(waiting) ? c("loading") : ""}</p>
    </AdminPage>
  );
}

/** A line of the list that is not one article. */
function Row({ title, hint, selected, onOpen, children }: { title: string; hint: string; selected: boolean; onOpen: () => void; children?: React.ReactNode }) {
  return (
    <li className="border-b border-border last:border-b-0">
      <button type="button" aria-pressed={selected} onClick={onOpen}
        className={cn("relative block w-full py-3.5 pl-3.5 pr-3 text-left focus-visible:outline-offset-[-2px] before:absolute before:inset-y-0 before:left-0 before:w-[3px]",
          selected ? "bg-accent before:bg-foreground" : "before:bg-transparent hover:bg-sand-100")}>
        {children}
        <span className="block font-semibold leading-[1.3] [overflow-wrap:anywhere]">{title}</span>
        <span className="mt-1 block text-sm text-muted-foreground tabular-nums">{hint}</span>
      </button>
    </li>
  );
}

function Upload({ reader, onSent }: { reader: Reader; onSent: (id: string) => void }) {
  const t = useTranslations("admin.reader");
  const c = useTranslations("common");
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [refused, setRefused] = useState<{ name: string; why: string }[]>([]);
  const send = useMutation({
    mutationFn: async () => {
      const no: typeof refused = [];
      for (const file of files) {
        try {
          if (file.size > reader.max_mb * 1024 * 1024) throw new ApiError(413, "too_big");
          const form = new FormData();
          form.append("file", file);
          onSent((await api.upload<Reading>("/admin/reader/readings", form)).id);
          qc.invalidateQueries({ queryKey: ["admin-reader"] });
        } catch (e) {
          const code = e instanceof ApiError ? e.message : "";
          no.push({ name: file.name, why: t.has(`refused.${code}`) ? t(`refused.${code}`) : c("error") });
        }
      }
      return no;
    },
    onSuccess: (no) => { setRefused(no); setFiles([]); if (input.current) input.current.value = ""; },
  });

  return (
    <section aria-labelledby="drop-title">
      <h2 id="drop-title" className="text-xl font-semibold">{t("dropTitle")}</h2>
      <p className="mt-2 text-md text-muted-foreground">{t("dropHint")}</p>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <div className="min-w-0 basis-full">
          <Label htmlFor="articles">{t("fileLabel")}</Label>
          <Input ref={input} id="articles" type="file" accept="application/pdf,.pdf" multiple disabled={!reader.available || send.isPending}
            aria-describedby="articles-hint" onChange={(e) => { setFiles([...(e.target.files ?? [])]); setRefused([]); }} />
        </div>
        <Button variant="outline" onClick={() => send.mutate()} disabled={!files.length || send.isPending || !reader.available}>
          {send.isPending ? t("sending") : t("send", { n: files.length })}
        </Button>
      </div>
      <FieldHint id="articles-hint">{t("fileHint", { mb: reader.max_mb })}</FieldHint>
      <div role="status">
        {refused.length > 0 && (
          <ul className="mt-3 space-y-1 text-md text-destructive">
            {refused.map((x) => <li key={x.name} className="[overflow-wrap:anywhere]"><strong className="font-semibold">{x.name}</strong> {x.why}</li>)}
          </ul>
        )}
      </div>
    </section>
  );
}

function QueueRow({ r, selected, onOpen }: { r: Reading; selected: boolean; onOpen: () => void }) {
  const t = useTranslations("admin.reader");
  const locale = useLocale();
  const state = r.status === "ready" && r.study_id ? "test" : r.status;
  const tag = { queued: "queued", running: "running", ready: "pending", test: "pending", failed: "failed", approved: "approved", rejected: "rejected", compared: "done" }[state];
  return (
    <Row title={r.title} hint={`${formatDate(r.created_at, locale)} · ${t("pages", { n: r.pages })}`} selected={selected} onOpen={onOpen}>
      <span className="mb-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm">
        <StatusTag status={tag}>{t(`state.${state}`)}</StatusTag>
        {state === "ready" && (r.eligible === "no"
          ? <span className="font-semibold text-destructive">{t("scope.tag")}</span>
          : <span className={r.doubts ? "font-semibold text-destructive" : "text-muted-foreground"}>{t("doubts", { n: r.doubts })}</span>)}
      </span>
    </Row>
  );
}

function Detail({ summary, reasons, onChange }: { summary: Reading; reasons: string[]; onChange: () => void }) {
  const t = useTranslations("admin.reader");
  const c = useTranslations("common");
  const money = useMoney();
  // a new state of the reading is a new page of it
  const { data: d } = useQuery<ReadingDetail>({ queryKey: ["admin-reading", summary.id, summary.status], queryFn: () => api.get(`/admin/reader/readings/${summary.id}`) });
  const onError = (e: unknown) => toast.error(e instanceof ApiError ? (t.has(`refused.${e.message}`) ? t(`refused.${e.message}`) : e.message) : c("error"));
  const act = useMutation({ mutationFn: ({ what, reason = "" }: { what: "retry" | "close"; reason?: string }) => api.post(`/admin/reader/readings/${summary.id}/${what}`, { reason }), onSuccess: onChange, onError });
  const known = summary.study_id !== null;

  return (
    <article className="border-t-2 border-foreground pt-4" aria-labelledby="reading-title">
      <h2 id="reading-title" className="scroll-mt-32 text-balance text-2xl font-semibold leading-[1.2] [overflow-wrap:anywhere]">{summary.title}</h2>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-md text-muted-foreground">
        {summary.title !== summary.filename && <span className="[overflow-wrap:anywhere]">{summary.filename}</span>}
        <span className="tabular-nums">{t("pages", { n: summary.pages })}</span>
        <span className="tabular-nums">{waiting(summary) ? t("atMost", { x: money(summary.estimate_usd) }) : money(summary.cost_usd)}</span>
        {d?.has_pdf && <a className="link inline-flex items-center gap-1.5" href={api.url(`/admin/reader/readings/${summary.id}/pdf`)} target="_blank" rel="noreferrer">{t("openPdf")}<ExternalLink aria-hidden="true" className="size-4" /></a>}
        {summary.created_study_id && <Link className="link" href={`/observatory/studies/${summary.created_study_id}`}>{t("openStudy", { id: String(summary.created_study_id) })}</Link>}
      </p>

      {waiting(summary) && <Progress r={summary} />}
      {summary.status === "failed" && (
        <div className="mt-6 border-l-2 border-destructive pl-4">
          <p className="text-lg font-semibold">{t("failed.title")}</p>
          <p className="mt-1 text-ink-2">{t.has(`failed.${summary.error}`) ? t(`failed.${summary.error}`) : t("failed.other")}</p>
          {summary.error_detail && <details className="mt-2 text-sm text-muted-foreground"><summary className="w-fit cursor-pointer py-1 underline underline-offset-4">{t("failed.detail")}</summary><p className="mt-1 font-mono [overflow-wrap:anywhere]">{summary.error_detail}</p></details>}
          <div className="mt-4 flex flex-wrap gap-3">
            <Button onClick={() => act.mutate({ what: "retry" })} disabled={act.isPending || !d?.has_pdf}>{t("retry")}</Button>
            <Button variant="outline" onClick={() => act.mutate({ what: "close" })} disabled={act.isPending}>{t("drop")}</Button>
          </div>
        </div>
      )}
      {!d && !waiting(summary) && <Skeleton className="mt-6 h-64" />}
      {d && d.rows.length > 0 && (known
        ? <Comparison d={d} closing={act.isPending} onClose={() => act.mutate({ what: "close" })} />
        : <Record d={d} reasons={reasons} onChange={onChange} onRefuse={(reason) => act.mutate({ what: "close", reason })} refusing={act.isPending} />)}
    </article>
  );
}

/** Two readings, then the checks: the bar under way is the light one. */
function Progress({ r }: { r: Reading }) {
  const t = useTranslations("admin.reader");
  const at = r.status === "queued" ? -1 : r.step === "second" ? 1 : 0;
  return (
    <div className="mt-6" role="status">
      <p className="text-lg font-semibold"><span aria-hidden="true">{EMOJI} </span>{t(`steps.${r.status === "queued" ? "queued" : r.step || "first"}`)}</p>
      <ol className="mt-4 grid max-w-[40rem] grid-cols-3 gap-2">
        {(["first", "second", "check"] as const).map((k, i) => (
          <li key={k} className={cn("border-t-4 pt-2 text-md", i < at ? "border-brand-600 font-semibold" : i === at ? "border-brand-400 font-semibold" : "border-sand-200 text-muted-foreground")}>{t(`stepNames.${k}`)}</li>
        ))}
      </ol>
      <p className="mt-4 text-md text-muted-foreground">{t("steps.wait")}</p>
    </div>
  );
}

const GRID = "grid gap-x-5 gap-y-1.5 border-b border-border py-3 md:grid-cols-[10.5rem_minmax(0,1fr)_minmax(0,1.35fr)_10rem]";
const HEAD = "grid gap-x-5 border-b border-rule pb-2 text-sm font-semibold text-muted-foreground max-md:hidden md:grid-cols-[10.5rem_minmax(0,1fr)_minmax(0,1.35fr)_10rem]";

/** The record proposed: the doubts first, each with its own controls, then everything else. */
function Record({ d, reasons, onChange, onRefuse, refusing }: { d: ReadingDetail; reasons: string[]; onChange: () => void; onRefuse: (reason: string) => void; refusing: boolean }) {
  const t = useTranslations("admin.reader");
  const c = useTranslations("common");
  const qc = useQueryClient();
  const say = useReason();
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("scope");
  const editable = d.status === "ready";
  const onError = (e: unknown) => toast.error(e instanceof ApiError ? e.message : c("error"));
  const settle = useMutation({
    mutationFn: (values: Record<string, string>) => api.patch<ReadingDetail>(`/admin/reader/readings/${d.id}`, { values }),
    onSuccess: (next) => { qc.setQueryData(["admin-reading", d.id, d.status], next); qc.invalidateQueries({ queryKey: ["admin-reader"] }); }, onError,
  });
  const approve = useMutation({
    mutationFn: () => api.post(`/admin/reader/readings/${d.id}/approve`, { note }),
    onSuccess: () => { toast.success(t("approved")); onChange(); qc.invalidateQueries({ queryKey: ["admin-contributions"] }); }, onError,
  });
  const rows = d.rows.filter((r) => r.applies);
  // a doubt keeps its place once settled, so that the list does not move under the pointer
  const doubted = rows.filter((r) => ["quote", "differ", "invalid", "digits", "missing"].includes(r.status));
  const rest = rows.filter((r) => !doubted.includes(r) && (r.value || r.decided));
  const empty = rows.filter((r) => !doubted.includes(r) && !rest.includes(r));
  const line = (r: ReadingRow) => <FieldRow key={r.name} r={r} d={d} editable={editable} busy={settle.isPending} onSave={(v) => settle.mutate({ [r.name]: v })} />;
  const head = (
    <div aria-hidden="true" className={HEAD}><span>{t("col.field")}</span><span>{t("col.value")}</span><span>{t("col.quote")}</span><span>{t("col.check")}</span></div>
  );
  const stops = [...(d.blockers?.errors ?? []), ...(d.blockers?.missing ?? []).map((k) => t("missingField", { x: t.has(`f.${k}`) ? t(`f.${k}`) : t(`f.${k === "tools" ? "tools_used" : k}`) }))];

  const out = d.eligible === "no" ? d.rows.find((r) => r.name === "eligible") : undefined;
  const record = (
    <>
      {doubted.length > 0 && (
        <section className="mt-8">
          <h3 className={cn("text-xl font-semibold", d.doubts > 0 && editable && "text-destructive")}>{t("toSettle", { n: editable ? d.doubts : 0 })}</h3>
          {editable && d.doubts > 0 && <p className="mt-1 text-md text-muted-foreground">{t("toSettleHint")}</p>}
          <div className="mt-4 border-b-2 border-rule">{head}{doubted.map(line)}</div>
        </section>
      )}
      <section className="mt-10">
        <h3 className="text-xl font-semibold">{t("rest")}</h3>
        {editable && <p className="mt-1 text-md text-muted-foreground">{t("restHint")}</p>}
        <div className="mt-4 border-b-2 border-rule">{head}{rest.map(line)}</div>
        {empty.length > 0 && (
          <details className="mt-3">
            <summary className="w-fit cursor-pointer py-1 text-md underline decoration-link decoration-1 underline-offset-4">{t("emptyFields", { n: empty.length })}</summary>
            <div className="mt-2 border-t border-rule">{empty.map(line)}</div>
          </details>
        )}
      </section>

      {d.created_study_id && (
        <p className="mt-10 border-t-2 border-foreground pt-4 text-lg font-semibold">
          {t("approved")}. <Link className="link" href={`/observatory/studies/${d.created_study_id}`}>{t("openStudy", { id: String(d.created_study_id) })}</Link>
        </p>
      )}
      {editable && (
        <section className="mt-10 border-t-2 border-foreground pt-4">
          <h3 className="text-xl font-semibold">{t("decision")}</h3>
          {stops.length > 0 && (
            <div className="mt-3 text-md text-destructive">
              <p className="font-semibold">{t("blockers")}</p>
              <ul className="mt-1 space-y-1">{stops.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
          )}
          <div className="mt-4 max-w-[46rem]">
            <Label htmlFor="reading-note">{t("note")}</Label>
            <Textarea id="reading-note" className="min-h-20" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button onClick={() => approve.mutate()} disabled={approve.isPending || d.doubts > 0 || stops.length > 0}><Check aria-hidden="true" strokeWidth={1.75} />{t("approve")}</Button>
            <Button variant="outline" onClick={() => onRefuse(reason)} disabled={refusing}><X aria-hidden="true" strokeWidth={1.75} />{t("reject")}</Button>
            {d.doubts > 0 && <span className="text-md text-destructive">{t("toSettle", { n: d.doubts })}</span>}
          </div>
          <p className="mt-3 max-w-[48em] text-md leading-[1.45] text-muted-foreground">{t("approveHint")}</p>
          <div className="mt-4 max-w-[26rem]">
            <Label htmlFor="refuse-reason">{t("scope.reason")}</Label>
            <NativeSelect id="refuse-reason" value={reason} onChange={(e) => setReason(e.target.value)}>{reasons.map((k) => <option key={k} value={k}>{say(k)}</option>)}</NativeSelect>
          </div>
        </section>
      )}
    </>
  );
  if (!out) return record;
  return (
    <>
      <section className="mt-6 border-l-2 border-destructive pl-4">
        <h3 className="text-xl font-semibold">{t("scope.title")}{"\u202f"}: {say(d.exclusion_reason || "scope")}</h3>
        <div className="mt-2"><Quotes r={out} d={d} /></div>
        {editable && (
          <div className="mt-4 flex flex-wrap gap-3">
            <Button onClick={() => onRefuse(d.exclusion_reason || "scope")} disabled={refusing}>{t("scope.drop")}</Button>
            <Button variant="outline" onClick={() => settle.mutate({ eligible: "yes" })} disabled={settle.isPending}>{t("scope.keep")}</Button>
          </div>
        )}
      </section>
      <details className="mt-8">
        <summary className="w-fit cursor-pointer py-1 text-md underline decoration-link decoration-1 underline-offset-4">{t("scope.record")}</summary>
        {record}
      </details>
    </>
  );
}

function Quote({ text, page, d }: { text: string; page: number | null; d: ReadingDetail }) {
  const t = useTranslations("admin.reader");
  return (
    <span className="block text-ink-2 [overflow-wrap:anywhere]">
      <q lang="en">{text}</q>{" "}
      {page && (d.has_pdf
        ? <a className="link whitespace-nowrap" href={`${api.url(`/admin/reader/readings/${d.id}/pdf`)}#page=${page}`} target="_blank" rel="noreferrer">{t("page", { n: page })}</a>
        : <span className="whitespace-nowrap text-muted-foreground">{t("page", { n: page })}</span>)}
    </span>
  );
}

/** The sentence behind the value; both sentences while the two readings differ. */
function Quotes({ r, d }: { r: ReadingRow; d: ReadingDetail }) {
  const t = useTranslations("admin.reader");
  return (
    <div className="min-w-0 space-y-1.5 text-md leading-[1.45]">
      {r.quote ? <Quote text={r.quote} page={r.page} d={d} /> : <span className="block text-muted-foreground">{r.value || r.read ? t("noQuote") : ""}</span>}
      {r.other_quote && r.other_quote !== r.quote && <div><span className="text-muted-foreground">{t("otherReading")}</span> <Quote text={r.other_quote} page={r.other_page} d={d} /></div>}
    </div>
  );
}

function FieldRow({ r, d, editable, busy, onSave }: { r: ReadingRow; d: ReadingDetail; editable: boolean; busy: boolean; onSave: (value: string) => void }) {
  const t = useTranslations("admin.reader");
  const say = useValue();
  const [draft, setDraft] = useState<string | null>(null);
  const name = t.has(`f.${r.name}`) ? t(`f.${r.name}`) : humanize(r.name);
  const id = `field-${r.name}`;
  const options = r.kind === "yesno" ? ["yes", "no"] : r.options;
  const save = (v: string) => { onSave(v); setDraft(null); };
  const verdict = r.decided ? "decided" : r.status === "quote" && !r.quote ? "noquote" : r.status;

  return (
    <div className={cn(GRID, r.doubt && editable && "bg-alert-100/45 max-md:-mx-4 max-md:px-4 md:-mx-3 md:px-3")}>
      <p id={id} className="text-md font-semibold leading-[1.4]">{name}</p>
      <div className="min-w-0 text-md leading-[1.45]">
        {draft === null ? (
          <p className="[overflow-wrap:anywhere]">
            <span className={cn("mr-3", !r.value && "text-muted-foreground")}>{r.value ? say(r, r.value) : t("blank")}</span>
            {editable && !r.doubt && <button type="button" className="link min-h-6 cursor-pointer text-sm" onClick={() => setDraft(r.value)} aria-describedby={id}>{t("edit")}</button>}
          </p>
        ) : (
          <>
            {options.length > 0 && r.kind !== "multi" ? (
              <NativeSelect aria-labelledby={id} value={options.includes(draft) ? draft : ""} onChange={(e) => setDraft(e.target.value)}>
                <option value="">{t("blank")}</option>
                {options.map((o) => <option key={o} value={o}>{say(r, o)}</option>)}
              </NativeSelect>
            ) : LONG.includes(r.kind) || draft.length > 60 ? (
              <Textarea aria-labelledby={id} className="min-h-24" value={draft} onChange={(e) => setDraft(e.target.value)} />
            ) : (
              <Input aria-labelledby={id} value={draft} onChange={(e) => setDraft(e.target.value)} />
            )}
            {COUNTRIES.includes(r.name) && <FieldHint>{t("codes")}</FieldHint>}
            <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
              <Button size="sm" onClick={() => save(draft)} disabled={busy}>{t("save")}</Button>
              <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>{t("cancel")}</Button>
            </span>
          </>
        )}
        {r.other && !r.decided && <p className="mt-1 text-muted-foreground">{t("otherReading")} <span className="text-foreground">{say(r, r.other)}</span></p>}
        {editable && r.doubt && draft === null && (
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
            {r.status !== "invalid" && r.value && <Button size="xs" variant="outline" onClick={() => save(r.value)} disabled={busy}>{t("keep")}</Button>}
            {r.other && <Button size="xs" variant="outline" onClick={() => save(r.other)} disabled={busy}>{t("useOther")}</Button>}
            <button type="button" className="link min-h-6 cursor-pointer text-sm" onClick={() => setDraft(r.value)} aria-describedby={id}>{t("edit")}</button>
            {r.value && <button type="button" className="link min-h-6 cursor-pointer text-sm" onClick={() => save("")} disabled={busy} aria-describedby={id}>{t("clear")}</button>}
          </p>
        )}
      </div>
      <Quotes r={r} d={d} />
      <p className={cn("text-md leading-[1.4]", r.doubt && editable ? "font-semibold text-destructive" : r.status === "ok" || r.decided ? "font-semibold text-link" : "text-muted-foreground")}>
        {(r.status === "ok" || r.decided) && <Check aria-hidden="true" className="mr-1 inline size-4 align-[-2px]" strokeWidth={2.25} />}
        {t(`check.${verdict}`)}
      </p>
    </div>
  );
}

/** A study already in the inventory: the assistant's reading beside the record, nothing to publish. */
function Comparison({ d, onClose, closing }: { d: ReadingDetail; onClose: () => void; closing: boolean }) {
  const t = useTranslations("admin.reader");
  const say = useValue();
  const why = useReason();
  const counted = d.rows.filter((r) => ["same", "differ", "missed"].includes(r.result ?? ""));
  const gaps = counted.filter((r) => r.result !== "same");
  const others = d.rows.filter((r) => r.result && r.result !== "off" && !gaps.includes(r));
  const line = (r: ReadingRow) => (
    <div key={r.name} className={GRID}>
      <p className="text-md font-semibold leading-[1.4]">{t.has(`f.${r.name}`) ? t(`f.${r.name}`) : humanize(r.name)}</p>
      <dl className="min-w-0 space-y-1 text-md leading-[1.45] [overflow-wrap:anywhere]">
        {([["mine", r.read], ["inventory", r.inventory ?? ""]] as const).map(([k, v]) => (
          <div key={k}><dt className="text-sm text-muted-foreground">{t(`col.${k}`)}</dt><dd>{v ? say(r, v) : <span className="text-muted-foreground">{t("blank")}</span>}</dd></div>
        ))}
      </dl>
      <Quotes r={r} d={d} />
      <p className={cn("text-md leading-[1.4]", r.result === "same" ? "font-semibold text-link" : gaps.includes(r) ? "font-semibold text-destructive" : "text-muted-foreground")}>
        {t(`result.${r.result}`)}
        {gaps.includes(r) && ["quote", "differ", "invalid", "digits", "missing"].includes(r.status) && <span className="block font-normal text-muted-foreground">{t("result.caught")}</span>}
      </p>
    </div>
  );
  return (
    <>
      <section className="mt-6 bg-accent px-5 py-4">
        <p className="font-semibold">{t("known")}</p>
        <p className="mt-1 text-md text-ink-2">{t.rich("knownHint", { id: String(d.study_id) })} <Link href={`/observatory/studies/${d.study_id}`} className="link">{t("openStudy", { id: String(d.study_id) })}</Link></p>
        <p className="mt-3 text-2xl font-semibold tabular-nums">{t("knownScore", { same: counted.length - gaps.length, total: counted.length })}</p>
        {d.eligible === "no" && <p className="mt-2 text-md font-semibold text-destructive">{t("scope.known", { reason: why(d.exclusion_reason || "scope") })}</p>}
      </section>
      <section className="mt-8">
        <h3 className="text-xl font-semibold">{t("gaps")}</h3>
        {gaps.length ? <div className="mt-3 border-b-2 border-t border-rule">{gaps.map(line)}</div> : <p className="mt-2 text-md text-muted-foreground">{t("noGap")}</p>}
      </section>
      <details className="mt-6">
        <summary className="w-fit cursor-pointer py-1 text-md underline decoration-link decoration-1 underline-offset-4">{t("sames")} ({others.length})</summary>
        <div className="mt-2 border-t border-rule">{others.map(line)}</div>
      </details>
      {d.status === "ready" && <Button className="mt-8" variant="outline" onClick={onClose} disabled={closing}>{t("knownDone")}</Button>}
    </>
  );
}

function TestReport({ test, onOpen }: { test: ReaderTest; onOpen: (id: string) => void }) {
  const t = useTranslations("admin.reader");
  const f = useFormatter();
  const money = useMoney();
  const say = useValue();
  const gaps = test.compared - test.same;
  const fields = test.fields.filter((x) => x.studies.length > 0);
  const show = (field: string, v: string) => (v ? say({ name: field, options: [] }, v) : t("blank"));
  return (
    <Block className="mt-16" title={t("test.title")}>
      <p className="max-w-[48em]">
        {t("test.lede", { studies: test.studies, same: test.same, total: test.compared, pct: f.number(test.compared ? test.same / test.compared : 0, { style: "percent", maximumFractionDigits: 0 }) })}{" "}
        {t("test.caught", { n: gaps, caught: test.caught })} {t("test.cost", { x: money(test.cost_usd) })}
      </p>
      {fields.length > 0 && (
        <div className="mt-5 border-b-2 border-rule">
          <div aria-hidden="true" className="grid grid-cols-[10.5rem_7rem_minmax(0,1fr)] gap-x-5 border-b border-rule pb-2 text-sm font-semibold text-muted-foreground max-md:hidden">
            <span>{t("test.field")}</span><span>{t("test.score")}</span><span>{t("test.where")}</span>
          </div>
          {fields.map((x) => (
            <div key={x.field} className="grid gap-x-5 gap-y-1 border-b border-border py-3 text-md last:border-b-0 md:grid-cols-[10.5rem_7rem_minmax(0,1fr)]">
              <p className="font-semibold">{t.has(`f.${x.field}`) ? t(`f.${x.field}`) : humanize(x.field)}</p>
              <p className="tabular-nums">{x.same} / {x.total}</p>
              <ul className="min-w-0 space-y-1">
                {x.studies.map((g) => (
                  <li key={g.reading_id} className="[overflow-wrap:anywhere]">
                    <button type="button" className="link cursor-pointer" onClick={() => onOpen(g.reading_id)}>{t("test.study", { id: String(g.study_id) })}</button>{" "}
                    {show(x.field, g.ours)} <span className="text-muted-foreground">({t("test.mine")})</span>, {show(x.field, g.inventory)} <span className="text-muted-foreground">({t("test.inventory")})</span>
                    {g.caught && <span className="text-muted-foreground">, {t("result.caught")}</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </Block>
  );
}
