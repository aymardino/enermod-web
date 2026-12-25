"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useRouter } from "@/i18n/navigation";
import { api, ApiError, type User } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { PROVIDERS } from "@/lib/auth-providers";
import { safeNext } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { FieldHint, Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Heading of the auth column: the action, the reason for it, a 2px rule. */
export function AuthHead({ title, children }: { title: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="border-b-2 border-rule pb-5">
      <h1 className="text-balance text-3xl font-bold leading-[1.1] tracking-[-0.018em]">{title}</h1>
      {children && <div className="mt-2.5 text-base leading-[1.5] text-ink-2">{children}</div>}
    </header>
  );
}

/** What just happened, where it happened. */
export function Note({ children }: { children: React.ReactNode }) {
  return <div role="status" className="text-md leading-[1.5]">{children}</div>;
}

/** What went wrong and what to do about it, next to the button that was pressed. */
export function Failure({ children }: { children: React.ReactNode }) {
  return <p role="alert" className="text-md font-semibold leading-[1.45] text-destructive">{children}</p>;
}

const EMAIL = /^\S+@\S+\.\S+$/;
const REASONS: Record<number, string> = { 401: "credentials", 403: "disabled", 409: "exists", 422: "refused", 429: "often" };

/** The server's refusal in the visitor's language (it answers in English). */
function useReason() {
  const t = useTranslations("auth.failed");
  return (err: unknown) => t((err instanceof ApiError && REASONS[err.status]) || "network");
}

/** A labelled control; under it its help, or what to correct. */
function Field({ id, label, optional, hint, error, children, ...props }: { id: string; label: string; optional?: boolean; hint?: string; error?: string } & React.ComponentProps<typeof Input>) {
  const t = useTranslations("auth");
  return (
    <div>
      <Label htmlFor={id}>{label}{optional && <span className="font-normal text-muted-foreground"> ({t("optional")})</span>}</Label>
      <div className="relative">
        <Input id={id} aria-required={!optional || undefined} aria-invalid={!!error || undefined} aria-describedby={error || hint ? `${id}-note` : undefined} {...props} />
        {children}
      </div>
      {(error || hint) && <FieldHint error={!!error} id={`${id}-note`}>{error ?? hint}</FieldHint>}
    </div>
  );
}

/** A password, with a button that shows what was typed: there is no second field to catch a slip. */
function PasswordField(props: Omit<React.ComponentProps<typeof Field>, "type" | "children">) {
  const t = useTranslations("auth");
  const [shown, setShown] = useState(false);
  return (
    <Field {...props} type={shown ? "text" : "password"} className="pr-[92px]">
      <button type="button" aria-label={t(shown ? "hidePassword" : "showPassword")} onClick={() => setShown(!shown)} className="link absolute inset-y-0 right-0 px-3 text-sm focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ring">
        {t(shown ? "hide" : "show")}
      </button>
    </Field>
  );
}

/** Which ways of signing in this server offers (e-mail links need a mail provider, Google a client id). */
function useProviders() {
  return useQuery<{ email: boolean; password: boolean; google: boolean }>({
    queryKey: PROVIDERS.key,
    queryFn: () => api.get(PROVIDERS.path),
    staleTime: 600_000,
  });
}

/** Google's "G" in its four colours, 18px. */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="size-[18px] shrink-0">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/** The Google button: a plain link to the API, which sends the browser to Google and back. */
function GoogleButton({ next }: { next: string }) {
  const t = useTranslations("auth");
  const locale = useLocale();
  const href = api.url(`/auth/google/start?next=${encodeURIComponent(next)}&locale=${locale}`);
  return (
    <Button variant="outline" size="lg" className="w-full" asChild>
      <a href={href}>
        <GoogleMark />
        {t("google")}
      </a>
    </Button>
  );
}

export function AuthForm({ mode, next: rawNext, error }: { mode: "sign-in" | "sign-up"; next?: string; error?: string }) {
  const next = safeNext(rawNext);
  const signUp = mode === "sign-up";
  const t = useTranslations("auth");
  const c = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const qc = useQueryClient();
  const providers = useProviders();
  const reason = useReason();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [org, setOrg] = useState("");
  const [busy, setBusy] = useState<"" | "form" | "link">("");
  const [tried, setTried] = useState<"" | "form" | "link">("");
  const [failure, setFailure] = useState<{ at: "form" | "link"; text: string } | null>(null);
  const [magicSent, setMagicSent] = useState<string | null>(null);

  const emailError = EMAIL.test(email.trim()) ? undefined : t("errors.email");
  const passwordError = signUp ? (password.length < 8 ? t("errors.short") : undefined) : password ? undefined : t("errors.password");

  /** Notes what was asked and puts the cursor on the first answer to correct; true when all is well. */
  function ready(at: "form" | "link") {
    setTried(at);
    setFailure(null);
    const wrong = emailError ? "email" : at === "form" && passwordError ? "password" : null;
    if (wrong) document.getElementById(wrong)?.focus();
    return !wrong;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready("form")) return;
    setBusy("form");
    try {
      const user = signUp
        ? await api.post<User>("/auth/register", { email: email.trim(), password, name, organisation: org, locale })
        : await api.post<User>("/auth/login", { email: email.trim(), password });
      // the answer is the session: seeded here, so the next page never sees a stale "visitor"
      qc.setQueryData(["me"], user);
      router.push(next);
    } catch (err) {
      setFailure({ at: "form", text: reason(err) });
    } finally {
      setBusy("");
    }
  }

  async function magic() {
    if (!ready("link")) return;
    setBusy("link");
    try {
      const r = await api.post<{ ok: boolean; dev_link?: string }>("/auth/magic-link", { email: email.trim(), locale });
      setMagicSent(r.dev_link ?? "");
    } catch (err) {
      setFailure({ at: "link", text: reason(err) });
    } finally {
      setBusy("");
    }
  }

  const google = providers.data?.google === true;
  const emailLinks = providers.data?.email === true;

  return (
    <div>
      <AuthHead title={t(signUp ? "signUpTitle" : "signInTitle")}>{t("why")}</AuthHead>
      {error === "google" && <div className="mt-6"><Failure>{t("googleError")}</Failure></div>}

      {google && (
        <div className="mt-6">
          <GoogleButton next={next} />
          <p aria-hidden="true" className="mt-5 flex items-center gap-3 text-sm text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
            {t("or")}
          </p>
        </div>
      )}

      <form noValidate onSubmit={submit} className={google ? "mt-5 space-y-5" : "mt-6 space-y-5"}>
        <Field id="email" label={t("email")} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" error={tried ? emailError : undefined} />
        <div>
          <PasswordField
            id="password"
            label={t("password")}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={signUp ? "new-password" : "current-password"}
            hint={signUp ? t("passwordHint") : undefined}
            error={tried === "form" ? passwordError : undefined}
          />
          {!signUp && emailLinks && <p className="mt-1.5 text-sm"><Link href="/forgot-password" className="link inline-flex min-h-7 items-center">{t("forgot")}</Link></p>}
        </div>
        {signUp && (
          <>
            <Field id="name" label={t("name")} optional value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
            <Field id="org" label={t("organisation")} optional hint={t("whoHint")} value={org} onChange={(e) => setOrg(e.target.value)} autoComplete="organization" />
          </>
        )}
        {failure?.at === "form" && <Failure>{failure.text}</Failure>}
        <Button type="submit" size="lg" className="w-full" disabled={!!busy}>{busy === "form" ? c("sending") : c(signUp ? "signUp" : "signIn")}</Button>
      </form>

      {emailLinks && (
        <section aria-labelledby="magic-title" className="mt-8 border-t border-border pt-5">
          <h2 id="magic-title" className="text-lg font-bold leading-[1.3]">{t("magicTitle")}</h2>
          {magicSent === null ? (
            <>
              <p className="mt-1.5 text-md text-ink-2">{t("magicText")}</p>
              {failure?.at === "link" && <div className="mt-3"><Failure>{failure.text}</Failure></div>}
              <Button type="button" variant="outline" className="mt-3 w-full" disabled={!!busy} onClick={magic}>{busy === "link" ? c("sending") : t("magicButton")}</Button>
            </>
          ) : (
            <div className="mt-1.5">
              <Note>
                <p>
                  {t("magicSent", { email: email.trim() })}
                  {magicSent && <> <a className="link" href={magicSent}>(dev link)</a></>}
                </p>
                <button type="button" className="link mt-1.5 inline-flex min-h-7 items-center text-sm" onClick={() => setMagicSent(null)}>{t("magicAgain")}</button>
              </Note>
            </div>
          )}
        </section>
      )}

      <p className="mt-8 border-t border-border pt-5 text-md text-muted-foreground">
        {t(signUp ? "haveAccount" : "noAccount")}{" "}
        <Link href={signUp ? "/sign-in" : "/sign-up"} className="link inline-flex min-h-7 items-center font-medium">{c(signUp ? "signIn" : "signUp")}</Link>
      </p>
    </div>
  );
}

/** "Forgot your password?": asks for the address; the API mails a one-time link that signs
 *  the person in and lands on the new-password page. The answer never says whether an
 *  account exists. */
export function ForgotPasswordForm() {
  const t = useTranslations("auth");
  const c = useTranslations("common");
  const locale = useLocale();
  const providers = useProviders();
  const reason = useReason();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [failure, setFailure] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const emailError = EMAIL.test(email.trim()) ? undefined : t("errors.email");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    setFailure("");
    if (emailError) {
      document.getElementById("email")?.focus();
      return;
    }
    setBusy(true);
    try {
      const r = await api.post<{ ok: boolean; dev_link?: string }>("/auth/password/forgot", { email: email.trim(), locale });
      setSent(r.dev_link ?? "");
    } catch (err) {
      setFailure(reason(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <AuthHead title={t("forgotTitle")}>{t("forgotText")}</AuthHead>
      <div className="mt-6">
        {providers.data?.email === false ? (
          <Note>{t("forgotUnavailable")} <Link href="/contact" className="link">{c("contact")}</Link></Note>
        ) : sent === null ? (
          <form noValidate onSubmit={submit} className="space-y-5">
            <Field id="email" label={t("email")} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" error={tried ? emailError : undefined} />
            {failure && <Failure>{failure}</Failure>}
            <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? c("sending") : t("forgotButton")}</Button>
          </form>
        ) : (
          <Note>
            <p>
              {t("forgotSent")}
              {sent && <> <a className="link" href={sent}>(dev link)</a></>}
            </p>
            <button type="button" className="link mt-1.5 inline-flex min-h-7 items-center text-sm" onClick={() => setSent(null)}>{t("forgotAgain")}</button>
          </Note>
        )}
      </div>
      <p className="mt-8 border-t border-border pt-5 text-md">
        <Link href="/sign-in" className="link inline-flex min-h-7 items-center font-medium">{t("toSignIn")}</Link>
      </p>
    </div>
  );
}

/** Set a new password for the signed-in account (PATCH /auth/me). Visitors are sent to sign in
 *  and come back here. */
export function NewPasswordForm({ reset = false }: { reset?: boolean }) {
  const t = useTranslations("auth");
  const c = useTranslations("common");
  const router = useRouter();
  const qc = useQueryClient();
  const reason = useReason();
  const { data: me, isLoading, isError, refetch } = useMe();
  const [password, setPassword] = useState("");
  const [current, setCurrent] = useState("");
  // the recovery link opens a fresh session, so the old password is not asked unless the API insists
  const [askCurrent, setAskCurrent] = useState(!reset);
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [refused, setRefused] = useState("");
  const [failure, setFailure] = useState("");
  const [done, setDone] = useState(false);
  const redirected = useRef(false);

  useEffect(() => {
    if (!isLoading && me === null && !redirected.current) {
      redirected.current = true;
      router.replace("/sign-in?next=/account/password");
    }
  }, [isLoading, me, router]);

  const needCurrent = askCurrent && !!me?.has_password;
  const currentError = !needCurrent ? undefined : !current ? t("errors.password") : refused === current ? t("currentPasswordWrong") : undefined;
  const newError = password.length < 8 ? t("errors.short") : undefined;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    setFailure("");
    const wrong = currentError ? "current-password" : newError ? "new-password" : null;
    if (wrong) {
      document.getElementById(wrong)?.focus();
      return;
    }
    setBusy(true);
    try {
      const user = await api.patch<User>("/auth/me", { password, current_password: needCurrent ? current : undefined });
      qc.setQueryData(["me"], user);
      setDone(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403 && err.message === "current_password_required") {
        setAskCurrent(true);
        setRefused(current);
      } else {
        setFailure(reason(err));
      }
    } finally {
      setBusy(false);
    }
  }

  const curator = me && (me.role === "curator" || me.role === "admin");
  return (
    <div>
      <AuthHead title={t("newPasswordTitle")}>
        {isLoading ? c("loading") : me ? t("newPasswordText", { email: me.email }) : me === null ? t("signInFirst") : null}
      </AuthHead>
      {isError && (
        <div className="mt-6">
          <Failure>{t("failed.network")}</Failure>
          <button type="button" className="link mt-1.5 inline-flex min-h-7 items-center text-sm" onClick={() => refetch()}>{c("retry")}</button>
        </div>
      )}
      {me && !done && (
        <form noValidate onSubmit={submit} className="mt-6 space-y-5">
          {needCurrent && (
            <PasswordField id="current-password" label={t("currentPassword")} value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" hint={t("currentPasswordHint")} error={tried ? currentError : undefined} />
          )}
          <PasswordField id="new-password" label={t("newPassword")} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" hint={t("passwordHint")} error={tried ? newError : undefined} />
          {failure && <Failure>{failure}</Failure>}
          <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? c("sending") : c("save")}</Button>
        </form>
      )}
      {done && (
        <div className="mt-6">
          <Note><p className="font-semibold">{t("passwordSaved")}</p></Note>
          <p className="mt-3 text-md">
            <Link href={curator ? "/admin" : "/contribute"} className="link inline-flex min-h-7 items-center font-medium">{curator ? t("toAdmin") : c("contribute")}</Link>
          </p>
        </div>
      )}
    </div>
  );
}
