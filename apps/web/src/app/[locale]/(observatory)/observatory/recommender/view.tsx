"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowDown, ChevronDown } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { api, type RecommendOptions, type RecommendResult, type Recommendation } from "@/lib/api";
import { useAddress } from "@/lib/address";
import { capitalize, lowerFirst, useLabel, useListLabel } from "@/lib/labels";
import { track } from "@/lib/track";
import { openAssistant, useAssistantContext } from "@/components/assistant/assistant-store";
import { Button } from "@/components/ui/button";
import { FieldHint } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/misc";
import { NativeSelect } from "@/components/ui/select";
import { Block, PageHead } from "@/components/observatory/page-head";
import { Toggle } from "@/components/observatory/filters";
import { cn } from "@/lib/utils";

const QUESTIONS = ["objective", "scale", "budget", "capacity", "horizon", "data"] as const;
type Question = (typeof QUESTIONS)[number];
type Answers = Record<Question, string> & { extras: string[] };
const CRITERIA = [...QUESTIONS, "requirements", "track_record"] as const;
/** Tools described in full; the next ones open on demand. */
const FIRST = 3;

/** The answers of the address, without anything the API would refuse. */
function readAnswers(sp: URLSearchParams, o: RecommendOptions): Answers {
  const pick = (k: Question, values: string[]) => (values.includes(sp.get(k) ?? "") ? (sp.get(k) as string) : "");
  const objective = pick("objective", o.objectives);
  const [scales, horizons] = o.allowed[objective] ?? [o.scales, o.horizons];
  return {
    objective, scale: pick("scale", scales), budget: pick("budget", o.budgets), capacity: pick("capacity", o.capacities),
    horizon: pick("horizon", horizons), data: pick("data", o.data), extras: sp.getAll("extra").filter((x) => o.extras.includes(x)),
  };
}

/** "National energy planning (supply mix…)" → "national energy planning". */
const brief = (s: string) => lowerFirst(s.replace(/\s*\(.*$/, ""));

export default function RecommenderView() {
  const t = useTranslations("observatory.recommender");
  const r = useTranslations("recommender");
  const c = useTranslations("common");
  const id = useId();
  const [params, setAddress] = useAddress();
  const [tried, setTried] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const opts = useQuery<RecommendOptions>({ queryKey: ["reco-options"], queryFn: () => api.get("/recommend/options"), staleTime: Infinity });
  const o = opts.data;
  const a = useMemo(() => (o ? readAnswers(params, o) : null), [params, o]);
  const ready = !!a?.objective && !!a.scale;
  const { data: res, error, refetch, isFetching } = useQuery<RecommendResult>({
    queryKey: ["recommend", a],
    queryFn: () => api.post<RecommendResult>("/recommend", { ...Object.fromEntries(QUESTIONS.map((k) => [k, a?.[k] || null])), extras: a?.extras ?? [] }),
    enabled: ready,
    placeholderData: keepPreviousData,
    staleTime: Infinity,
  });
  const shown = ready ? res : undefined;
  const objective = ready ? a.objective : "";
  useEffect(() => { if (objective) track("recommend", objective); }, [objective]);

  const context = useMemo(() => {
    if (!shown || !a) return "";
    const answered = [...QUESTIONS.map((k) => `${k}: ${a[k] || "any"}`), `extras: ${a.extras.join(", ") || "none"}`].join("; ");
    return `User answers: ${answered}\nRanking (tool, score): ${shown.results.map((x) => `${x.tool_name} (${x.score})`).join(", ")}\nScoring weights: ${shown.weights}`;
  }, [shown, a]);
  useAssistantContext(context);

  const options: Record<Question, string[]> | null = o && a ? {
    objective: o.objectives, scale: o.allowed[a.objective]?.[0] ?? o.scales, budget: o.budgets, capacity: o.capacities,
    horizon: o.allowed[a.objective]?.[1] ?? o.horizons, data: o.data,
  } : null;
  const answer = (k: Question, v: string) => {
    const allowed = k === "objective" ? o?.allowed[v] : undefined;
    setAddress({
      [k]: v,
      ...(allowed && a && !allowed[0].includes(a.scale) ? { scale: null } : {}),
      ...(allowed && a && !allowed[1].includes(a.horizon) ? { horizon: null } : {}),
    });
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!ready) {
      document.getElementById(`${id}-${a?.objective ? "scale" : "objective"}`)?.focus();
      return;
    }
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "start" });
  };
  const reset = () => {
    setTried(false);
    setAddress({ ...Object.fromEntries(QUESTIONS.map((k) => [k, null])), extra: null });
  };
  // "objective: national energy planning; scale: national; requirements: open-source code required"
  const answered = a ? [
    ...QUESTIONS.filter((k) => a[k]).map((k) => t("pair", { k: lowerFirst(r(`breakdown.${k}`)), v: brief(r(`${k}.${a[k]}`)) })),
    ...(a.extras.length ? [t("pair", { k: lowerFirst(r("breakdown.requirements")), v: a.extras.map((x) => lowerFirst(r(`extras.${x}`))).join(", ") })] : []),
  ] : [];

  return (
    <div className="mx-auto w-full max-w-[1800px] px-6 lg:px-12 pb-[72px] max-md:px-4">
      <PageHead section="recommender" title={t("title")} lede={t("lede")} />
      {!options || !a || !o ? <Skeleton className="h-[560px]" /> : (
        <form noValidate onSubmit={submit} className="border-t-2 border-foreground pt-6">
          <ol className="grid gap-x-12 gap-y-6 md:grid-cols-2">
            {QUESTIONS.map((k, i) => {
              const needed = i < 2;
              const missing = needed && tried && !a[k];
              return (
                <li key={k} className="min-w-0">
                  <label htmlFor={`${id}-${k}`} className="field-label mb-2">
                    {i + 1}. {r(`q.${k}`)}
                    <span className="font-normal text-muted-foreground"> ({needed ? t("needed") : t("optional")})</span>
                  </label>
                  <NativeSelect
                    id={`${id}-${k}`}
                    value={a[k]}
                    onChange={(e) => answer(k, e.target.value)}
                    aria-required={needed || undefined}
                    aria-invalid={missing || undefined}
                    aria-describedby={missing ? `${id}-${k}-e` : undefined}
                  >
                    <option value="">{c("choose")}</option>
                    {options[k].map((v) => <option key={v} value={v}>{r(`${k}.${v}`)}</option>)}
                  </NativeSelect>
                  {missing && <FieldHint error id={`${id}-${k}-e`}>{t(`missing.${k}`)}</FieldHint>}
                </li>
              );
            })}
          </ol>
          <fieldset className="mt-7">
            <legend className="field-label">{r("q.extras")}</legend>
            <div className="mt-2 grid gap-x-12 sm:grid-cols-2 lg:grid-cols-3">
              {o.extras.map((x) => (
                <Toggle
                  key={x}
                  className="min-h-9 text-md"
                  label={r(`extras.${x}`)}
                  checked={a.extras.includes(x)}
                  onChange={(on) => setAddress({ extra: on ? [...a.extras, x] : a.extras.filter((y) => y !== x) })}
                />
              ))}
            </div>
          </fieldset>
          <div className="mt-7 flex flex-wrap items-center gap-x-7 gap-y-3">
            <Button type="submit" size="lg">{t("run")}<ArrowDown aria-hidden="true" strokeWidth={1.75} /></Button>
            {answered.length > 0 && <button type="button" onClick={reset} className="link py-1 text-md">{t("clear")}</button>}
          </div>
        </form>
      )}

      {ready && error && !shown && (
        <Block className="mt-12" title={c("error")}><Button variant="outline" onClick={() => refetch()}>{c("retry")}</Button></Block>
      )}
      {ready && !shown && !error && <Skeleton className="mt-12 h-96" />}
      {shown && a && (
        <section aria-busy={isFetching} aria-labelledby={`${id}-results`} className="mt-14 min-w-0">
          <h2 id={`${id}-results`} ref={heading} tabIndex={-1} className="scroll-mt-20 text-2xl font-bold focus:outline-none">{t("resultsTitle")}</h2>
          <p className="mt-2 max-w-[46em] text-md text-ink-2" aria-live="polite">{t("answers", { list: answered.join(t("sep")) })}</p>
          <p className="mt-1 max-w-[46em] text-md text-muted-foreground">
            {shown.open_only ? t("openOnly", { n: shown.n_ranked }) : t("ranked", { n: shown.n_ranked, internal: shown.n_internal })}
          </p>
          <ol className="mt-6 border-t-2 border-foreground">
            {shown.results.slice(0, FIRST).map((x, i) => (
              <li key={x.tool_name} className="grid gap-x-12 gap-y-5 border-b border-rule py-7 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
                <div className="min-w-0">
                  <h3 className="text-xl font-bold">
                    <span className="mr-2 font-normal tabular-nums text-muted-foreground">{i + 1}.</span>
                    <Link href={`/observatory/tools/${encodeURIComponent(x.tool_name)}`} className="underline decoration-1 underline-offset-4 hover:text-link">{x.tool_name}</Link>
                  </h3>
                  {x.full_name && <p className="mt-1 text-md text-ink-2 [overflow-wrap:anywhere]">{x.full_name}</p>}
                  <Score x={x} max={shown.max_score} className="mt-4" />
                  {!x.breakdown.objective && <p className="mt-3 text-md text-destructive">{t("offTarget")}</p>}
                </div>
                <div className="min-w-0">
                  <Reasons x={x} a={a} max={shown.max_breakdown} />
                  <Judgement x={x} />
                </div>
              </li>
            ))}
          </ol>
          {shown.results.length > FIRST && (
            <div className="mt-12 border-t-2 border-foreground pt-4">
              <h3 className="text-xl font-bold">{t("others")}</h3>
              <p className="mt-1 text-md text-muted-foreground">{t("othersNote")}</p>
              <ol className="mt-3 border-t border-border">
                {shown.results.slice(FIRST).map((x, i) => (
                  <li key={x.tool_name} className="border-b border-border">
                    <details className="group">
                      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-x-4 py-2.5 hover:text-link [&::-webkit-details-marker]:hidden">
                        <span className="w-6 shrink-0 text-md tabular-nums text-muted-foreground">{i + FIRST + 1}.</span>
                        <span className="min-w-0 flex-1">
                          <span className="text-base font-semibold">{x.tool_name}</span>
                          {x.full_name && <span className="ml-3 text-md text-muted-foreground max-md:hidden">{x.full_name}</span>}
                        </span>
                        <span className="shrink-0 text-md tabular-nums text-ink-2">{t("scoreShort", { score: x.score, max: shown.max_score })}</span>
                        <ChevronDown aria-hidden="true" strokeWidth={1.75} className="size-[18px] shrink-0 group-open:rotate-180" />
                      </summary>
                      <div className="pb-6 pl-10 max-sm:pl-0">
                        <Reasons x={x} a={a} max={shown.max_breakdown} />
                        <Judgement x={x} />
                        <p className="mt-4"><Link href={`/observatory/tools/${encodeURIComponent(x.tool_name)}`} className="link text-md">{t("openTool", { tool: x.tool_name })}</Link></p>
                      </div>
                    </details>
                  </li>
                ))}
              </ol>
            </div>
          )}
          <div className="mt-8 max-w-[46em] text-md text-ink-2">
            <p>{t("disclaimer")} <Link href="/methodology" className="link">{t("methodLink")}</Link></p>
            <p className="mt-3"><button type="button" className="link py-1 text-left" aria-haspopup="dialog" onClick={openAssistant}>{t("askWhy")}</button></p>
          </div>
        </section>
      )}
      <p className="mt-12 border-t border-border pt-5 text-md text-ink-2">{t("browse")} <Link href="/observatory/tools" className="link">{t("browseTools")}</Link></p>
    </div>
  );
}

/** The score on its own scale: the most these answers can give. */
function Score({ x, max, className }: { x: Recommendation; max: number; className?: string }) {
  const t = useTranslations("observatory.recommender");
  return (
    <div className={className}>
      <p className="text-md text-ink-2"><b className="text-xl font-bold tabular-nums text-foreground">{x.score}</b> {t("outOf", { max })}</p>
      <div aria-hidden="true" className="mt-1.5 h-2 bg-sand-200"><div className="h-full bg-mark-ink" style={{ width: `${Math.max(0, Math.min(100, (x.score / max) * 100))}%` }} /></div>
    </div>
  );
}

/** Why a tool got its rank: for each answered question, what the tool offers and the points it earned. */
function Reasons({ x, a, max }: { x: Recommendation; a: Answers; max: Record<string, number> }) {
  const t = useTranslations("observatory.recommender");
  const r = useTranslations("recommender");
  const label = useLabel();
  const list = useListLabel();
  const yes = (v: string) => v === "yes";
  const dependency = x.proprietary_dependency && !/^none\b/i.test(x.proprietary_dependency) ? x.proprietary_dependency : "";
  const join = (...parts: (string | false | null | undefined)[]) => capitalize(parts.filter(Boolean).map((p, i) => (i ? lowerFirst(p as string) : p)).join(", "));
  const offer: Record<(typeof CRITERIA)[number], string> = {
    objective: list("bestfor", x.best_for),
    scale: list("toolscale", x.scale),
    budget: join(label("license", x.license), yes(x.free_for_developing) && x.license !== "open_source" && x.license !== "free" && t("freeLic"), dependency && t("requires", { x: dependency })),
    capacity: join(t("programmingIs", { v: lowerFirst(label("programming", x.programming_required)) }), yes(x.training_available) && t("training"), yes(x.helpdesk) && t("helpdesk"), yes(x.community) && t("community")),
    horizon: list("horizon", x.time_horizon),
    data: t("dataNeed", { v: lowerFirst(label("data_intensity", x.data_intensity)) }),
    requirements: join(
      a.extras.includes("clean_cooking") && t("req.cooking", { v: lowerFirst(label("yesno", x.clean_cooking_capable)) }),
      a.extras.includes("financing") && t("req.financing", { v: lowerFirst(label("financing", x.financing_modelling)) }),
      a.extras.includes("non_windows") && t("req.os", { v: list("os", x.os) }),
      a.extras.includes("helpdesk") && t("req.helpdesk", { v: lowerFirst(label("yesno", x.helpdesk)) }),
    ),
    track_record: t("nStudies", { n: x.n_studies }),
  };
  return (
    <table className="w-full border-collapse text-md">
      <caption className="sr-only">{t("reasonsFor", { tool: x.tool_name })}</caption>
      <thead className="sr-only"><tr><th scope="col">{t("criterion")}</th><th scope="col">{t("offer")}</th><th scope="col">{t("points")}</th></tr></thead>
      <tbody>
        {CRITERIA.filter((k) => k in max).map((k) => {
          const v = x.breakdown[k] ?? 0;
          return (
            <tr key={k} className="border-b border-border last:border-b-0">
              <th scope="row" className="w-[11em] py-2 pr-4 text-left align-top font-normal text-muted-foreground max-sm:w-[6.2em] max-sm:pr-2">{r(`breakdown.${k}`)}</th>
              <td className="py-2 pr-4 align-top [overflow-wrap:anywhere] max-sm:pr-2">{offer[k]}</td>
              <td className={cn("w-[5.5em] whitespace-nowrap py-2 text-right align-top tabular-nums max-sm:w-[4.4em]", v < 0 ? "font-semibold text-destructive" : v === 0 ? "text-muted-foreground" : "font-semibold")}>
                {v < 0 ? `−${-v}` : v}<span className="font-normal text-muted-foreground"> / {max[k]}</span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Strengths and weaknesses recorded for the tool, in English, on demand. */
function Judgement({ x }: { x: Recommendation }) {
  const t = useTranslations("observatory.recommender");
  if (!x.strengths && !x.weaknesses) return null;
  return (
    <details className="mt-3 text-md">
      <summary className="w-fit cursor-pointer py-1 text-link underline decoration-1 underline-offset-4">{t("prosCons")}</summary>
      <dl className="mt-2 grid gap-x-10 gap-y-3 md:grid-cols-2">
        {x.strengths && <div><dt className="font-semibold">{t("strengths")}</dt><dd lang="en" className="mt-1 text-ink-2">{x.strengths}</dd></div>}
        {x.weaknesses && <div><dt className="font-semibold">{t("weaknesses")}</dt><dd lang="en" className="mt-1 text-ink-2">{x.weaknesses}</dd></div>}
      </dl>
    </details>
  );
}
