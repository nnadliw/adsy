export default function AttributionMappingsLoading() {
  return (
    <div className="space-y-4" role="status">
      <div className="h-8 w-72 animate-pulse rounded bg-slate-200" />
      <div className="h-10 animate-pulse rounded bg-slate-100" />
      <div className="h-56 animate-pulse rounded-lg border bg-white" />
      <span className="sr-only">Memuat attribution mapping...</span>
    </div>
  );
}
