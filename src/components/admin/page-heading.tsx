import type { ReactNode } from "react";

/** Simple page heading used on every admin page. */
export function PageHeading({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="s-heading">
      <div>
        <h1 className="s-heading-title">{title}</h1>
        {text && <p className="s-heading-text">{text}</p>}
      </div>
      {action}
    </div>
  );
}
