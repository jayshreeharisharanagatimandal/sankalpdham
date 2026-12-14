import type { ReactNode } from "react";

export function AppLoader({ label = "Loading", fullPage = false }: { label?: string; fullPage?: boolean }) {
  if (fullPage) {
    return (
      <div aria-label={label} className="s-loader-screen" role="status">
        <span aria-hidden="true" className="s-loader-spinner" />
        <span className="s-loader-label">{label}</span>
      </div>
    );
  }

  return <span aria-label={label} className="s-loader-inline" role="status"><span aria-hidden="true" className="s-loader-spinner" /></span>;
}

export function LoadingAction({ loading, children }: { loading: boolean; children: ReactNode }) {
  return (
    <span className="s-loading-action">
      {loading && <AppLoader />}
      {children}
    </span>
  );
}
