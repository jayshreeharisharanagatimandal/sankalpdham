"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/lib/i18n/client";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { t } = useI18n();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError(t("enterEmailPassword"));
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
      <label className="s-field">
        <span className="s-label">{t("email")}</span>
        <input
          autoCapitalize="none"
          autoComplete="username"
          className="s-input"
          inputMode="email"
          onChange={(e) => setEmail(e.target.value)}
          placeholder={t("emailPlaceholder")}
          type="email"
          value={email}
        />
      </label>
      <label className="s-field">
        <span className="s-label">{t("password")}</span>
        <span className="s-password">
          <input
            autoComplete="current-password"
            className="s-input"
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t("passwordPlaceholder")}
            type={showPassword ? "text" : "password"}
            value={password}
          />
          <button className="s-password-toggle" onClick={() => setShowPassword((v) => !v)} type="button">
            {showPassword ? t("hide") : t("show")}
          </button>
        </span>
      </label>
      {error ? <p className="s-alert s-alert-error">{error}</p> : null}
      <button className="s-btn s-btn-primary s-btn-big s-btn-block" disabled={submitting} type="submit">
        {submitting ? t("signingIn") : t("signIn")}
      </button>
    </form>
  );
}
