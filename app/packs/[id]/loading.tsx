import PackEditorSkeleton from '@/components/PackEditorSkeleton';

/** A pack you made: the editor's own layout with placeholders. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading pack">
      <h1>Edit pack</h1>
      <PackEditorSkeleton
        bar={
          <>
            <span className="sk sk-text" style={{ width: 300 }} />
            <span className="pe-spacer" />
            <span className="sk sk-button" style={{ width: 104, height: 30, margin: 0 }} />
            <span className="sk sk-button" style={{ width: 120, height: 30, margin: 0 }} />
          </>
        }
      />
    </div>
  );
}
