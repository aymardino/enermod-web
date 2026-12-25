"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@/i18n/navigation";
import { api, ApiError, type Facets, type Study } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { useLabel } from "@/lib/labels";
import { track } from "@/lib/track";
import { Button } from "@/components/ui/button";
import { FieldHint, Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { CountryPicker } from "@/components/contribute/country-picker";
import { cn } from "@/lib/utils";

type Kind = "study" | "correction" | "tool";
type Done = { id: string; duplicate_of: number | null; kind: Kind };

const KINDS: Kind[] = ["study", "correction", "tool"];
const LEVELS = ["full", "light"];
const SCALES = ["national", "subnational", "regional", "continental"];
const LICENCES = ["open", "proprietary", "mixed"];
const OWNERSHIP = ["yes", "partial", "no"];
const CATEGORIES = ["long_term_planning", "rural_electrification", "microgrid", "dispatch", "nexus", "economic", "geospatial"];
const TOOL_LICENCES = ["open_source", "free", "freemium", "proprietary", "internal"];
const TOOL_TYPES = ["capacity_expansion", "production_cost", "geospatial_electrification", "reliability", "nexus", "demand_forecast", "system_dynamics", "hybrid_optimization", "simulation", "accounting", "other"];

const EMPTY_STUDY = { full_title: "", link_doi: "", year: "", authors: "", tools: "", countries: [] as string[], scale: "", extraction_level: "", open_source: "", study_category: "", local_ownership: "", study_objective: "", key_result: "", authors_affiliation: "", grey_literature: "" };
const EMPTY_TOOL = { tool_name: "", full_name: "", license: "", type: "", website_url: "", repo_url: "", best_for: "", origin_institution: "", strengths: "", weaknesses: "" };

/** What is typed stays in this browser tab until it is sent, so that reading the eligibility
 *  criteria or a study in the meantime loses nothing. Names and e-mails are not kept. */
const DRAFT = "enermod:contribution";

/** One numbered section of the form under a 2px rule. */
function FormSection({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="float-left w-full border-t-2 border-foreground pt-3.5 text-xl font-bold">{n}. {title}</legend>
      <div className="clear-both pt-4">{children}</div>
    </fieldset>
  );
}

/** A labelled control, its error and its help under it. */
function Field({ id, label, children, hint, error, required, className }: { id: string; label: string; children: React.ReactNode; hint?: React.ReactNode; error?: string; required?: boolean; className?: string }) {
  const t = useTranslations("contribute");
  return (
    <div className={cn("min-w-0", className)}>
      <Label htmlFor={id}>{label}{required && <span className="font-normal text-muted-foreground"> ({t("required")})</span>}</Label>
      {children}
      {error && <FieldHint error id={`${id}-error`}>{error}</FieldHint>}
      {hint && <FieldHint id={`${id}-hint`}>{hint}</FieldHint>}
    </div>
  );
}

/** An optional single choice: the first entry leaves it open. */
function Choice({ id, label, value, onChange, options, group }: { id: string; label: string; value: string; onChange: (v: string) => void; options: string[]; group: string }) {
  const lab = useLabel();
  const t = useTranslations("contribute");
  return (
    <Field id={id} label={label}>
      <NativeSelect id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t("unknown")}</option>
        {options.map((o) => <option key={o} value={o}>{lab(group, o)}</option>)}
      </NativeSelect>
    </Field>
  );
}

export function ContributionForm({ initialKind = "study", targetStudyId, targetToolName }: { initialKind?: Kind; targetStudyId?: number; targetToolName?: string }) {
  const t = useTranslations("contribute");
  const c = useTranslations("common");
  const locale = useLocale();
  const { data: me } = useMe();
  const facets = useQuery<Facets>({ queryKey: ["facets"], queryFn: () => api.get("/studies/facets"), staleTime: 600_000 });
  const [kind, setKind] = useState<Kind>(initialKind);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [who, setWho] = useState({ name: "", email: "", org: "" });
  const [study, setStudy] = useState(EMPTY_STUDY);
  const [correction, setCorrection] = useState({ target: targetStudyId ? String(targetStudyId) : "", tool: targetToolName ?? "", message: "" });
  const [tool, setTool] = useState(EMPTY_TOOL);
  const [message, setMessage] = useState("");
  const [honey, setHoney] = useState("");
  const receivedRef = useRef<HTMLHeadingElement>(null);
  const draftRead = useRef(false);

  // the study a correction is about, named as soon as its number is typed
  const about = useQuery<Study>({ queryKey: ["study", correction.target], queryFn: () => api.get(`/studies/${correction.target}`), enabled: kind === "correction" && /^\d+$/.test(correction.target), retry: false });

  useEffect(() => {
    if (draftRead.current) return;
    draftRead.current = true;
    try {
      const d = JSON.parse(sessionStorage.getItem(DRAFT) ?? "null");
      if (!d) return;
      /* eslint-disable react-hooks/set-state-in-effect -- the draft exists in the browser only, after the first render */
      setStudy((x) => ({ ...x, ...d.study }));
      setTool((x) => ({ ...x, ...d.tool }));
      setMessage(d.message ?? "");
      if (!targetStudyId && !targetToolName) setCorrection((x) => ({ ...x, ...d.correction }));
      /* eslint-enable react-hooks/set-state-in-effect */
    } catch { /* storage refused or unreadable: start empty */ }
  }, [targetStudyId, targetToolName]);
  useEffect(() => {
    try {
      const typed = [...Object.values(study), ...Object.values(tool), ...Object.values(correction), message].some((v) => v.length > 0);
      if (typed) sessionStorage.setItem(DRAFT, JSON.stringify({ study, tool, correction, message }));
    } catch { /* storage refused: nothing is kept */ }
  }, [study, tool, correction, message]);

  // bring the confirmation into view, and focus to it so that screen readers announce it
  useEffect(() => {
    if (!done) return;
    receivedRef.current?.scrollIntoView({ block: "center" });
    receivedRef.current?.focus({ preventScroll: true });
  }, [done]);

  const tools = study.tools.split(/[,;]/).map((x) => x.trim()).filter(Boolean);
  const year = Number(study.year);
  // [control, message] of every answer to correct, in the order of the form
  const problems: [string, string][] = (
    kind === "study"
      ? [
          [!study.full_title.trim(), "cf-title", "title"],
          [!tools.length, "cf-tools", "tools"],
          [!study.countries.length, "cf-countries", "countries"],
          [!!study.year && !(year >= 1990 && year <= 2100), "cf-year", "year"],
        ]
      : kind === "correction"
        ? [[!correction.message.trim(), "cf-correction", "correction"]]
        : [[!tool.tool_name.trim(), "cf-tool", "toolName"]]
  ).concat([[!!who.email && !/^\S+@\S+\.\S+$/.test(who.email), "cf-email", "email"]])
    .filter(([wrong]) => wrong).map(([, id, key]) => [String(id), t(`errors.${key}`)]);
  const errorOf = (id: string) => (tried ? problems.find(([x]) => x === id)?.[1] : undefined);
  /** What links a control to its help and error, for screen readers. */
  const link = (id: string, hint = false) => {
    const e = errorOf(id);
    return { id, "aria-invalid": e ? true : undefined, "aria-describedby": [e && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(" ") || undefined };
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    setFailure("");
    if (problems.length) {
      document.getElementById(problems[0][0])?.focus();
      return;
    }
    setBusy(true);
    try {
      const base = { submitter_name: who.name || me?.name || "", submitter_email: who.email || me?.email || "", submitter_org: who.org || me?.organisation || "", locale, website: honey };
      let body: Record<string, unknown>;
      if (kind === "study") {
        body = { ...base, kind, message, payload: { ...study, year: study.year || null, tools } };
      } else if (kind === "correction") {
        body = { ...base, kind, message: correction.message, target_study_id: correction.target ? Number(correction.target) : null, target_tool_name: correction.tool, payload: {} };
      } else {
        body = { ...base, kind, message, payload: tool };
      }
      const r = await api.post<Done>("/contributions", body);
      track("contribute", kind);
      try { sessionStorage.removeItem(DRAFT); } catch { /* nothing was kept */ }
      setDone({ ...r, kind });
    } catch (err) {
      setFailure(err instanceof ApiError && err.status < 500 ? t("refused", { reason: err.message }) : t("failed"));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <section aria-labelledby="contribution-received" className="border-t-2 border-foreground pt-5">
        <h2 id="contribution-received" ref={receivedRef} tabIndex={-1} className="text-3xl font-bold leading-[1.12] focus:outline-none">{t("received")}</h2>
        <p className="mt-3 max-w-[36em] text-lg text-ink-2">{t("thanksText")}</p>
        <p className="mt-3 text-md text-ink-2">{t("reference")} <b className="tabular-nums">C-{done.id.replace(/-/g, "").slice(0, 8).toUpperCase()}</b></p>
        {done.duplicate_of && (
          <p className="mt-3 text-md text-ink-2">{t("duplicate")} <Link href={`/observatory/studies/${done.duplicate_of}`} className="link">{t("studyNumber", { id: done.duplicate_of })}</Link></p>
        )}
        <Button className="mt-6" variant="outline" onClick={() => { setDone(null); setTried(false); setStudy(EMPTY_STUDY); setTool(EMPTY_TOOL); setCorrection({ target: "", tool: "", message: "" }); setMessage(""); }}>{t("another")}</Button>
      </section>
    );
  }

  const setS = (k: keyof typeof EMPTY_STUDY) => (v: string) => setStudy({ ...study, [k]: v });
  const setT = (k: keyof typeof EMPTY_TOOL) => (v: string) => setTool({ ...tool, [k]: v });
  return (
    <form noValidate onSubmit={submit} className="space-y-11">
      <FormSection n={1} title={t("step.kind")}>
        <div className="-mt-2">
          {KINDS.map((k) => (
            <label key={k} className="flex cursor-pointer items-start gap-3 border-b border-border py-3">
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => { setKind(k); setTried(false); }} className="mt-[5px] size-[18px] shrink-0 cursor-pointer accent-primary" />
              <span className="min-w-0">
                <span className="block font-semibold">{t(`kinds.${k}`)}</span>
                <span className="mt-0.5 block text-md text-muted-foreground">{t(`${k}Intro`)}</span>
              </span>
            </label>
          ))}
        </div>
      </FormSection>

      <FormSection n={2} title={t(`step.${kind}`)}>
        {kind === "study" && (
          <>
            <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
              <Field id="cf-title" label={t("f.title")} required error={errorOf("cf-title")} className="md:col-span-2">
                <Input {...link("cf-title")} aria-required value={study.full_title} onChange={(e) => setS("full_title")(e.target.value)} />
              </Field>
              <Field id="cf-tools" label={t("f.tools")} hint={t("f.toolsHint")} required error={errorOf("cf-tools")} className="md:col-span-2">
                <Input {...link("cf-tools", true)} aria-required value={study.tools} onChange={(e) => setS("tools")(e.target.value)} placeholder="OSeMOSYS, OnSSET" />
              </Field>
              <div className="min-w-0 md:col-span-2">
                <CountryPicker
                  id="cf-countries"
                  label={<>{t("f.countries")}<span className="font-normal text-muted-foreground"> ({t("required")})</span></>}
                  value={study.countries}
                  onChange={(v) => setStudy({ ...study, countries: v })}
                  error={errorOf("cf-countries")}
                />
              </div>
              <Field id="cf-doi" label={t("f.doi")} hint={t("f.doiHint")}>
                <Input {...link("cf-doi", true)} inputMode="url" value={study.link_doi} onChange={(e) => setS("link_doi")(e.target.value)} placeholder="https://doi.org/10…" />
              </Field>
              <Field id="cf-year" label={t("f.year")} error={errorOf("cf-year")}>
                <Input {...link("cf-year")} inputMode="numeric" maxLength={4} value={study.year} onChange={(e) => setS("year")(e.target.value.trim())} placeholder="2024" />
              </Field>
              <Field id="cf-message" label={t("f.message")} className="md:col-span-2">
                <Textarea id="cf-message" value={message} onChange={(e) => setMessage(e.target.value)} />
              </Field>
            </div>
            <details className="mt-6 border-y border-border">
              <summary className="cursor-pointer py-3.5 text-md font-semibold">{t("more")}</summary>
              <div className="grid gap-x-6 gap-y-5 pb-6 pt-2 md:grid-cols-2">
                <Field id="cf-authors" label={t("f.authors")}><Input id="cf-authors" value={study.authors} onChange={(e) => setS("authors")(e.target.value)} placeholder="Doe J., Mensah K." /></Field>
                <Field id="cf-affiliation" label={t("f.affiliation")}><Input id="cf-affiliation" value={study.authors_affiliation} onChange={(e) => setS("authors_affiliation")(e.target.value)} /></Field>
                <Choice id="cf-level" label={t("f.level")} value={study.extraction_level} onChange={setS("extraction_level")} options={LEVELS} group="level" />
                <Choice id="cf-scale" label={t("f.scale")} value={study.scale} onChange={setS("scale")} options={SCALES} group="scale" />
                <Choice id="cf-licence" label={t("f.licence")} value={study.open_source} onChange={setS("open_source")} options={LICENCES} group="open_source" />
                <Choice id="cf-ownership" label={t("f.ownership")} value={study.local_ownership} onChange={setS("local_ownership")} options={OWNERSHIP} group="ownership" />
                <Choice id="cf-category" label={t("f.category")} value={study.study_category} onChange={setS("study_category")} options={CATEGORIES} group="category" />
                <Choice id="cf-grey" label={t("f.grey")} value={study.grey_literature} onChange={setS("grey_literature")} options={["no", "yes"]} group="grey" />
                <Field id="cf-objective" label={t("f.objective")} className="md:col-span-2"><Textarea id="cf-objective" value={study.study_objective} onChange={(e) => setS("study_objective")(e.target.value)} /></Field>
                <Field id="cf-result" label={t("f.result")} className="md:col-span-2"><Textarea id="cf-result" value={study.key_result} onChange={(e) => setS("key_result")(e.target.value)} /></Field>
              </div>
            </details>
          </>
        )}
        {kind === "correction" && (
          <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
            <Field id="cf-study-id" label={t("f.studyId")} hint={about.data ? <span lang="en">{about.data.full_title}</span> : about.isError ? t("noStudy") : t("f.studyIdHint")}>
              <Input {...link("cf-study-id", true)} inputMode="numeric" value={correction.target} onChange={(e) => setCorrection({ ...correction, target: e.target.value.replace(/\D/g, "") })} placeholder="123" />
            </Field>
            <Field id="cf-tool-name" label={t("f.toolName")}>
              <Input id="cf-tool-name" value={correction.tool} onChange={(e) => setCorrection({ ...correction, tool: e.target.value })} list="tool-list" />
            </Field>
            <Field id="cf-correction" label={t("f.correction")} required error={errorOf("cf-correction")} className="md:col-span-2">
              <Textarea {...link("cf-correction")} aria-required value={correction.message} onChange={(e) => setCorrection({ ...correction, message: e.target.value })} rows={6} />
            </Field>
          </div>
        )}
        {kind === "tool" && (
          <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
            <Field id="cf-tool" label={t("f.toolName")} required error={errorOf("cf-tool")}>
              <Input {...link("cf-tool")} aria-required value={tool.tool_name} onChange={(e) => setT("tool_name")(e.target.value)} />
            </Field>
            <Field id="cf-full-name" label={t("f.fullName")}><Input id="cf-full-name" value={tool.full_name} onChange={(e) => setT("full_name")(e.target.value)} /></Field>
            <Choice id="cf-tool-licence" label={t("f.toolLicence")} value={tool.license} onChange={setT("license")} options={TOOL_LICENCES} group="license" />
            <Choice id="cf-type" label={t("f.toolType")} value={tool.type} onChange={setT("type")} options={TOOL_TYPES} group="type" />
            <Field id="cf-website" label={t("f.website")}><Input id="cf-website" inputMode="url" value={tool.website_url} onChange={(e) => setT("website_url")(e.target.value)} placeholder="https://" /></Field>
            <Field id="cf-repo" label={t("f.repo")}><Input id="cf-repo" inputMode="url" value={tool.repo_url} onChange={(e) => setT("repo_url")(e.target.value)} placeholder="https://github.com/…" /></Field>
            <Field id="cf-best-for" label={t("f.bestFor")}><Input id="cf-best-for" value={tool.best_for} onChange={(e) => setT("best_for")(e.target.value)} /></Field>
            <Field id="cf-institution" label={t("f.institution")}><Input id="cf-institution" value={tool.origin_institution} onChange={(e) => setT("origin_institution")(e.target.value)} /></Field>
            <Field id="cf-strengths" label={t("f.strengths")}><Textarea id="cf-strengths" value={tool.strengths} onChange={(e) => setT("strengths")(e.target.value)} /></Field>
            <Field id="cf-weaknesses" label={t("f.weaknesses")}><Textarea id="cf-weaknesses" value={tool.weaknesses} onChange={(e) => setT("weaknesses")(e.target.value)} /></Field>
            <Field id="cf-tool-message" label={t("f.message")} className="md:col-span-2"><Textarea id="cf-tool-message" value={message} onChange={(e) => setMessage(e.target.value)} /></Field>
          </div>
        )}
        <datalist id="tool-list">{facets.data?.tools.map((o) => <option key={o.value} value={o.value} />)}</datalist>
      </FormSection>

      <FormSection n={3} title={t("you")}>
        <p className="mb-5 max-w-[44em] text-md text-muted-foreground">
          {me ? t("signedAs", { email: me.email }) : t("youHint")}{" "}
          <Link href={me ? "/account" : "/sign-in?next=/contribute"} className="link">{me ? t("account") : t("youSignIn")}</Link>.
        </p>
        <div className="grid gap-x-6 gap-y-5 md:grid-cols-3">
          <Field id="cf-name" label={t("f.name")}><Input id="cf-name" value={who.name} onChange={(e) => setWho({ ...who, name: e.target.value })} autoComplete="name" /></Field>
          <Field id="cf-email" label={t("f.email")} error={errorOf("cf-email")}><Input {...link("cf-email")} type="email" value={who.email} onChange={(e) => setWho({ ...who, email: e.target.value.trim() })} autoComplete="email" /></Field>
          <Field id="cf-org" label={t("f.org")}><Input id="cf-org" value={who.org} onChange={(e) => setWho({ ...who, org: e.target.value })} autoComplete="organization" /></Field>
        </div>
        <input type="text" value={honey} onChange={(e) => setHoney(e.target.value)} tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" name="website" />
      </FormSection>

      <div className="border-t border-rule pt-5">
        <p className="max-w-[44em] text-md text-muted-foreground">{t("consent")}</p>
        {tried && problems.length > 0 && <p className="mt-4 text-md font-semibold text-destructive">{t("fix", { n: problems.length })}</p>}
        {failure && <p role="alert" className="mt-4 text-md font-semibold text-destructive">{failure}</p>}
        <Button type="submit" size="lg" disabled={busy} className="mt-4 max-md:w-full">{busy ? c("sending") : t("submit")}</Button>
      </div>
    </form>
  );
}
