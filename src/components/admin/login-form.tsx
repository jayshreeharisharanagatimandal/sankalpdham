"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Field, focusFirstError } from "@/components/admin/simple-ui";
import { useI18n } from "@/lib/i18n/client";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [submitting, setSubmitting] = useState(false);
  const { t } = useI18n();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = {
      email: !email.trim() ? t("enterEmail") : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? undefined : t("emailInvalid"),
      password: password ? undefined : t("passwordRequired"),
    };
    setFieldErrors(found);
    if (found.email || found.password) {
      const form = event.currentTarget;
      requestAnimationFrame(() => focusFirstError(form));
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      const response = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setError(response.status === 401 ? t("wrongLogin") : (result.error ?? t("wrongLogin")));
        return;
      }
      router.replace("/admin");
      router.refresh();
    } catch {
      setError(t("noInternet"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="s-stack" noValidate onSubmit={submit}>
      <Field error={fieldErrors.email} label={t("email")}>
        <input
          aria-invalid={Boolean(fieldErrors.email) || undefined}
          autoCapitalize="none"
          autoComplete="username"
          className="s-input"
          inputMode="email"
          onChange={(e) => { setEmail(e.target.value); setFieldErrors((f) => ({ ...f, email: undefined })); setError(""); }}
          placeholder={t("emailPlaceholder")}
          type="email"
          value={email}
        />
      </Field>
      <Field error={fieldErrors.password} label={t("password")}>
        <span className="s-password">
          <input
            aria-invalid={Boolean(fieldErrors.password) || undefined}
            autoComplete="current-password"
            className="s-input"
            onChange={(e) => { setPassword(e.target.value); setFieldErrors((f) => ({ ...f, password: undefined })); setError(""); }}
            placeholder={t("passwordPlaceholder")}
            type={showPassword ? "text" : "password"}
            value={password}
          />
          <button className="s-password-toggle" onClick={() => setShowPassword((v) => !v)} type="button">
            {showPassword ? t("hide") : t("show")}
          </button>
        </span>
      </Field>
      {error ? <p className="s-form-error" role="alert">{error}</p> : null}
      <button className="s-btn s-btn-primary s-btn-big s-btn-block" disabled={submitting} type="submit">
        {submitting ? t("signingIn") : t("signIn")}
      </button>
    </form>
  );
}
