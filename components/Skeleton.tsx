/** Placeholder panels shown the instant you navigate, while the page's data loads. */
export default function Skeleton({ title = true, panels = 2 }: { title?: boolean; panels?: number }) {
  return (
    <div className="skeleton" aria-busy="true" aria-label="Loading">
      {title && <div className="sk sk-title" />}
      {Array.from({ length: panels }, (_, i) => (
        <div key={i} className="sk sk-panel">
          <div className="sk sk-line w40" />
          <div className="sk sk-line w80" />
          <div className="sk sk-line w60" />
        </div>
      ))}
    </div>
  );
}
