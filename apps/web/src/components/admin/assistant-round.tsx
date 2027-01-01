"use client";

import { useState } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, ExternalLink, X } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { api, ApiError, type Reader, type Round, type ScreenedRecord } from "@/lib/api";
import { cn, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { Toggle } from "@/components/observatory/filters";

export const EMOJI = "🐘";
export const running = (r?: Round) => !!r && ["queued", "running", "reading"].includes(r.status);

export function useMoney() {
  const f = useFormatter();
  return (v: number) => f.number(v, { style: "currency", currency: "USD", currencyDisplay: "narrowSymbol" });
}

/** Why an article is outside the inventory, in the words of the review's own PRISMA diagram. */
export function useReason() {
  const t = useTranslations("reading.prisma.reasons");
  return (code: string) => {
    const key = code.replace(/_([a-z])/g, (_, x: string) => x.toUpperCase());
    return t.has(key) ? t(key) : code;
  };
}

function useRefresh() {
  const qc = useQueryClient();
  return () => { qc.invalidateQueries({ queryKey: ["admin-reader"] }); qc.invalidateQueries({ queryKey: ["admin-reader-waiting"] }); };
}

function useFailure() {
  const t = useTranslations("admin.reader");
  const c = useTranslations("common");
  const known: Record<string, string> = { busy: "launch.busy", no_key: "noKey", no_search: "noSearch" };
  return (e: unknown) => toast.error(e instanceof ApiError ? (known[e.message] ? t(known[e.message]) : e.message) : c("error"));
}

/** What the next round may do, the launch button, and the weekly switch. */
export function Launch({ reader }: { reader: Reader }) {
  const t = useTranslations("admin.reader");
  const locale = useLocale();
  const money = useMoney();
  const refresh = useRefresh();
  const onError = useFailure();
  const [since, setSince] = useState(reader.since);
  const [max, setMax] = useState(String(reader.weekly.max_studies));
  const [budget, setBudget] = useState(String(reader.weekly.budget_usd));
  const [backlog, setBacklog] = useState(false);
  const limits = { max_studies: Number(max), budget_usd: Number(budget) };
  const ready = reader.available && reader.search_ready;
  const go = useMutation({ mutationFn: () => api.post("/admin/reader/rounds", { since, backlog, ...limits }), onSuccess: () => { setBacklog(false); refresh(); }, onError });
  const weekly = useMutation({ mutationFn: (on: boolean) => api.put("/admin/reader/weekly", { on, ...limits }), onSuccess: refresh, onError });
  const busy = running(reader.rounds[0]);

  return (
    <div className="min-w-0 max-lg:w-full">
      <form className="flex flex-wrap items-end gap-x-4 gap-y-3" onSubmit={(e) => { e.preventDefault(); go.mutate(); }}>
        <div className="w-[10.5rem] max-sm:w-full"><Label htmlFor="round-since">{t("launch.since")}</Label><Input id="round-since" type="date" required value={since} onChange={(e) => setSince(e.target.value)} /></div>
        <div className="w-[9rem] max-sm:w-[calc(50%-0.5rem)]"><Label htmlFor="round-max">{t("launch.max")}</Label><Input id="round-max" type="number" required min={1} max={50} value={max} onChange={(e) => setMax(e.target.value)} /></div>
        <div className="w-[9.5rem] max-sm:w-[calc(50%-0.5rem)]"><Label htmlFor="round-budget">{t("launch.budget")}</Label><Input id="round-budget" type="number" required min={0.5} max={100} step={0.5} value={budget} onChange={(e) => setBudget(e.target.value)} /></div>
        <Button type="submit" className="max-sm:w-full" disabled={!ready || busy || go.isPending}>{go.isPending ? t("launch.going") : t("launch.go")}</Button>
      </form>
      <div className="mt-4 flex flex-col items-start gap-2">
        <Toggle label={t("launch.weekly")} checked={reader.weekly.on} onChange={(on) => weekly.mutate(on)} />
        <p className="text-sm leading-[1.45] text-muted-foreground">
          {reader.weekly.on && reader.next_weekly
            ? t("launch.weeklyOn", { date: formatDate(reader.next_weekly, locale), max: reader.weekly.max_studies, budget: money(reader.weekly.budget_usd) })
            : t("launch.weeklyOff")}
        </p>
        {reader.backlog > 0 && <Toggle label={t("launch.backlog", { n: reader.backlog })} checked={backlog} onChange={setBacklog} />}
        {backlog && <p className="text-sm leading-[1.45] text-muted-foreground">{t("launch.backlogHint", { cost: money(reader.backlog_usd) })}</p>}
      </div>
    </div>
  );
}

const STEPS = ["search", "screen", "fetch", "read", "check", "agree"] as const;

/** The round under way, or the last one: a sentence, what it cost, and where its articles stand. */
export function RoundPanel({ round: r }: { round: Round }) {
  const t = useTranslations("admin.reader");
  const money = useMoney();
  const refresh = useRefresh();
  const onError = useFailure();
  const halt = useMutation({ mutationFn: () => api.post(`/admin/reader/rounds/${r.id}/stop`), onSuccess: refresh, onError });
  const f = r.flow;
  const fetched = f.sought - f.missing - f.unsought;
  const open = f.unsettled + f.excluded + f.to_approve + f.missing + f.assessed;
  const at = r.status === "running" ? Math.max(0, STEPS.indexOf((r.step === "sift" ? "screen" : r.step || "search") as (typeof STEPS)[number])) : r.status === "queued" ? -1 : r.status === "reading" ? 3 : 5;
  const say = r.status === "running" ? r.step || "search" : r.status === "done" && open === 0 ? "nothing" : r.status;
  const numbers: Record<(typeof STEPS)[number], [string, string]> = {
    search: [String(f.found + f.backlog), t("round.hint.search", { known: f.duplicates, auto: f.auto })],
    screen: [`${f.sought} / ${f.screened}`, t("round.hint.screen", { out: f.excluded, ask: f.unsettled }) + (f.sifted ? `. ${t("round.hint.sifted", { n: f.sifted })}` : "") + (f.unscreened ? `. ${t("round.hint.left", { n: f.unscreened })}` : "")],
    fetch: [`${fetched} / ${f.sought}`, t("round.hint.fetch", { n: f.missing }) + (f.unsought ? `. ${t("round.hint.unsought", { n: f.unsought })}` : "")],
    read: [`${f.assessed} / ${fetched}`, t("round.hint.read")],
    check: [String(f.to_approve), t("round.hint.check", { n: f.to_approve, out: f.rejected })],
    agree: [String(f.included), t("round.hint.agree", { n: f.included })],
  };
  return (
    <section className="mt-8 border-t-2 border-foreground pt-5" aria-labelledby="round-title">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h2 id="round-title" className="text-lg font-semibold" role="status">
          <span aria-hidden="true">{EMOJI} </span>
          {t(`round.say.${say}`, { n: fetched - f.assessed })}
        </h2>
        <p className="flex items-center gap-4 text-md text-muted-foreground">
          <span className="tabular-nums">{t("round.spent", { spent: money(r.cost_usd), cap: money(r.budget_usd) })}</span>
          {running(r) && <Button variant="outline" size="sm" onClick={() => halt.mutate()} disabled={halt.isPending || r.stop}>{t("round.stop")}</Button>}
        </p>
      </div>
      {r.stop && running(r) && <p className="mt-1 text-md text-muted-foreground">{t("round.stopping")}</p>}
      {r.limited && t.has(`round.limited.${r.limited}`) && !running(r) && <p className="mt-1 text-md text-ink-2">{t(`round.limited.${r.limited}`)}</p>}
      {r.control?.undone && <p className="mt-1 max-w-[62em] text-md font-semibold text-ink-2">{t("round.undone")}</p>}
      {!!r.control?.asked && (
        <p className="mt-1 max-w-[62em] text-md text-ink-2">
          {t("round.control", { asked: r.control.asked, kept: r.control.kept })}
          {r.control.missed.length > 0 && ` ${t("round.lostList", { n: r.control.missed.length })} `}
          {r.control.missed.slice(0, 12).map((id, i) => <span key={id}>{i > 0 && ", "}<Link className="link" href={`/observatory/studies/${id}`}>{t("round.lost", { id: String(id) })}</Link></span>)}
        </p>
      )}
      {r.status === "failed" && (
        <div className="mt-3 border-l-2 border-destructive pl-4">
          <p className="text-ink-2">{r.error === "search" ? t("round.searchFailed") : t.has(`failed.${r.error}`) ? t(`failed.${r.error}`) : t("failed.other")}</p>
          {r.error_detail && <details className="mt-1 text-sm text-muted-foreground"><summary className="w-fit cursor-pointer py-1 underline underline-offset-4">{t("failed.detail")}</summary><p className="mt-1 font-mono [overflow-wrap:anywhere]">{r.error_detail}</p></details>}
        </div>
      )}
      <ol className="mt-5 grid gap-x-3.5 gap-y-6 border-b border-border pb-5 sm:grid-cols-3 lg:grid-cols-6 max-sm:grid-cols-2">
        {STEPS.map((k, i) => {
          const now = i === at || (r.status === "reading" && i === 4);
          const done = !now && i < at;
          return (
            <li key={k} aria-current={now && running(r) ? "step" : undefined} className={cn("min-w-0 border-t-4 pt-2.5", done ? "border-brand-600" : now && (i < 5 || f.included > 0) ? "border-brand-400" : "border-sand-200")}>
              <p className={cn("text-md font-semibold", !done && !now && "text-muted-foreground")}>{t(`round.steps.${k}`)}</p>
              <p className={cn("mt-0.5 text-2xl font-semibold leading-[1.2] tabular-nums", !done && !now && "text-muted-foreground")}>{numbers[k][0]}</p>
              <p className="mt-1 text-sm leading-[1.4] text-muted-foreground">{numbers[k][1]}</p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Head({ id, title, hint }: { id: string; title: string; hint: string }) {
  return (
    <>
      <h2 id={id} className="scroll-mt-32 text-balance text-2xl font-semibold leading-[1.2]">{title}</h2>
      <p className="mt-2 max-w-[48em] text-md text-muted-foreground">{hint}</p>
    </>
  );
}

function Title({ c }: { c: ScreenedRecord }) {
  return (
    <>
      <p className="font-semibold leading-[1.35] [overflow-wrap:anywhere]">
        {c.url ? <a className="link inline" href={c.url} target="_blank" rel="noreferrer">{c.title}</a> : c.title}
      </p>
      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{[c.authors, c.year, c.venue].filter(Boolean).join(" · ")}</p>
    </>
  );
}

/** The records the two opinions set aside or disagree on. Nothing leaves without a click here. */
export function Triage({ reader }: { reader: Reader }) {
  const t = useTranslations("admin.reader.triage");
  const refresh = useRefresh();
  const onError = useFailure();
  const say = useReason();
  const [reasons, setReasons] = useState<Record<number, string>>({});
  const judge = useMutation({
    mutationFn: ({ id, decision, reason = "" }: { id: number; decision: "include" | "exclude"; reason?: string }) => api.post(`/admin/reader/records/${id}`, { decision, reason }),
    onSuccess: refresh, onError,
  });
  const confirm = useMutation({
    mutationFn: () => api.post<{ confirmed: number }>("/admin/reader/records/exclusions"),
    onSuccess: ({ confirmed }) => { toast.success(t("confirmed", { n: confirmed })); refresh(); }, onError,
  });
  const line = (c: ScreenedRecord) => {
    const ask = c.verdict !== "exclude";
    const reason = reasons[c.id] ?? c.reviews.find((x) => x.reason)?.reason ?? "scope";
    // two opinions that agree on the reason read as one line
    const shown = ask ? c.reviews : c.reviews.slice(0, 1);
    return (
      <li key={c.id} className={cn("border-b border-border py-4 last:border-b-0", !ask && "gap-x-6 md:grid md:grid-cols-[minmax(0,1fr)_auto] md:items-start")}>
        <div className="min-w-0">
          <Title c={c} />
          <dl className="mt-2.5 space-y-1.5 text-md leading-[1.45]">
            {shown.map((x) => (
              <div key={x.by}>
                <dt className="inline font-semibold">
                  {ask ? `${t(`by.${x.by}`)}${"\u202f"}: ${t(`verdict.${x.decision}`)}` : say(c.reason)}
                  {ask && x.reason ? ` (${say(x.reason)})` : ""}.
                </dt>{" "}
                <dd className="inline text-ink-2" lang="en">{x.rationale}</dd>
              </div>
            ))}
          </dl>
          <details className="mt-2 text-md">
            <summary className="w-fit cursor-pointer py-1 underline decoration-link decoration-1 underline-offset-4">{t("abstract")}</summary>
            <p className="mt-1 max-w-[60em] leading-[1.5] text-ink-2" lang={c.abstract ? "en" : undefined}>{c.abstract || t("noAbstract")}</p>
          </details>
        </div>
        <div className={cn("mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2", !ask && "md:mt-0")}>
          <Button size="sm" variant="outline" disabled={judge.isPending} onClick={() => judge.mutate({ id: c.id, decision: "include" })}><Check aria-hidden="true" strokeWidth={1.75} />{t("keep")}</Button>
          {ask && (
            <>
              <Button size="sm" variant="outline" disabled={judge.isPending} onClick={() => judge.mutate({ id: c.id, decision: "exclude", reason })}><X aria-hidden="true" strokeWidth={1.75} />{t("drop")}</Button>
              <NativeSelect className="w-[20rem] max-w-full" aria-label={t("reason")} value={reason} onChange={(e) => setReasons({ ...reasons, [c.id]: e.target.value })}>
                {reader.reasons.map((k) => <option key={k} value={k}>{say(k)}</option>)}
              </NativeSelect>
            </>
          )}
        </div>
      </li>
    );
  };
  const { unsettled, excluded } = reader;
  return (
    <article className="border-t-2 border-foreground pt-4" aria-labelledby="reading-title">
      <h2 id="reading-title" className="scroll-mt-32 text-balance text-2xl font-semibold leading-[1.2]">{t("title")}</h2>
      {unsettled.length > 0 && (
        <section className="mt-7">
          <h3 className="text-xl font-semibold">{t("ask", { n: unsettled.length })}</h3>
          <p className="mt-1 text-md text-muted-foreground">{t("askHint")}</p>
          <ul className="mt-3 border-y-2 border-rule">{unsettled.map(line)}</ul>
        </section>
      )}
      {excluded.length > 0 && (
        <section className="mt-9">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <div>
              <h3 className="text-xl font-semibold">{t("out", { n: excluded.length })}</h3>
              <p className="mt-1 text-md text-muted-foreground">{t("outHint")}</p>
            </div>
            <Button onClick={() => confirm.mutate()} disabled={confirm.isPending}>{t("confirm", { n: excluded.length })}</Button>
          </div>
          <ul className="mt-3 border-y-2 border-rule">{excluded.map(line)}</ul>
        </section>
      )}
    </article>
  );
}

/** Articles without an open copy: the curator downloads them and drops the files. */
export function Awaited({ reader }: { reader: Reader }) {
  const t = useTranslations("admin.reader");
  const refresh = useRefresh();
  const onError = useFailure();
  const act = useMutation({ mutationFn: ({ id, decision }: { id: number; decision: "give_up" | "exclude" }) => api.post(`/admin/reader/records/${id}`, { decision }), onSuccess: refresh, onError });
  const again = useMutation({ mutationFn: () => api.post("/admin/reader/records/retry"), onSuccess: refresh, onError });
  const say = (c: ScreenedRecord) => (c.pdf_state === "costly" ? "costly" : c.pdf_state === "trying" ? "trying" : c.pdf_url ? "refused" : "missing");
  return (
    <article className="border-t-2 border-foreground pt-4" aria-labelledby="reading-title">
      <Head id="reading-title" title={t("awaited.title")} hint={t("awaited.hint")} />
      {reader.awaited.some((c) => c.pdf_state === "missing") && <Button className="mt-4" variant="outline" disabled={!reader.available || again.isPending} onClick={() => again.mutate()}>{t("awaited.again")}</Button>}
      <ul className="mt-5 border-y-2 border-rule">
        {reader.awaited.map((c) => (
          <li key={c.id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b border-border py-4 last:border-b-0">
            <div className="min-w-0 flex-1 basis-[22rem]">
              <Title c={c} />
              <p className={cn("mt-1.5 text-sm font-semibold", c.pdf_state === "trying" ? "text-muted-foreground" : "text-destructive")} role="status">{t(`awaited.${say(c)}`)}</p>
              {c.pdf_url && c.pdf_state !== "trying" && <p className="mt-1 text-md"><a className="link inline-flex items-center gap-1.5" href={c.pdf_url} target="_blank" rel="noreferrer">{t("awaited.open")}<ExternalLink aria-hidden="true" className="size-4" /></a></p>}
            </div>
            <div className={cn("flex gap-3", c.pdf_state === "trying" && "invisible")}>
              <Button size="sm" variant="outline" disabled={act.isPending} onClick={() => act.mutate({ id: c.id, decision: "give_up" })}>{t("awaited.giveUp")}</Button>
              <Button size="sm" variant="ghost" disabled={act.isPending} onClick={() => act.mutate({ id: c.id, decision: "exclude" })}>{t("triage.drop")}</Button>
            </div>
          </li>
        ))}
      </ul>
    </article>
  );
}

/** The PRISMA 2020 diagram of a round, and what is still open in it. */
export function Prisma({ round: r }: { round: Round }) {
  const t = useTranslations("admin.reader");
  const locale = useLocale();
  const list = useFormatter();
  const url = api.url(`/admin/reader/rounds/${r.id}/prisma.svg?lang=${locale}`);
  const f = r.flow;
  const date = formatDate(r.created_at, locale);
  const open = ([["unscreened", f.unscreened], ["unsettled", f.unsettled], ["unsought", f.unsought], ["reading", f.reading], ["approve", f.to_approve]] as const)
    .filter(([, n]) => n > 0).map(([k, n]) => t(`prisma.${k}`, { n }));
  return (
    <article className="border-t-2 border-foreground pt-4" aria-labelledby="reading-title">
      <Head id="reading-title" title={`${t("prisma.title")}, ${t("round.title", { date }).toLowerCase()}`} hint={t("prisma.hint")} />
      {open.length > 0 && <p className="mt-2 text-md text-ink-2">{t("prisma.pending", { list: list.list(open) })}</p>}
      {/* eslint-disable-next-line @next/next/no-img-element -- drawn by the API for this round, behind the curator's session */}
      <img src={`${url}&v=${[f.screened, f.excluded, f.sought, f.missing, f.assessed, f.rejected, f.included].join("-")}`} width={609} height={651} className="mt-6 h-auto w-full max-w-[760px]"
        alt={t("prisma.alt", { date, found: f.found + f.backlog, screened: f.screened, included: f.included })} />
      <p className="mt-4 text-md"><a className="link inline-flex items-center gap-1.5" href={url} target="_blank" rel="noreferrer">{t("prisma.file")}<ExternalLink aria-hidden="true" className="size-4" /></a></p>
    </article>
  );
}
