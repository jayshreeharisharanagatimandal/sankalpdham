/** Simple page heading used on every admin page. */
export function PageHeading({ title, text }: { title: string; text: string }) {
  return (
    <div className="s-heading">
      <div>
        <h1 className="s-heading-title">{title}</h1>
        <p className="s-heading-text">{text}</p>
      </div>
    </div>
  );
}
