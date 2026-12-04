export default function TournamentsLoading() {
  return (
    <div className="wrap space-y-6 py-8" aria-hidden="true">
      <div className="h-24 animate-pulse rounded-xl bg-secondary" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-36 animate-pulse rounded-xl bg-secondary/70" />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-xl bg-secondary/50" />
    </div>
  );
}
