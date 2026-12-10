export default function AdminAnalyticsLoading() {
  return (
    <div className="space-y-8 animate-pulse" aria-busy="true" aria-label="Loading analytics dashboard">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-8 w-64 rounded-lg bg-stone-200 dark:bg-stone-800" />
          <div className="h-4 w-96 rounded-md bg-stone-200 dark:bg-stone-800" />
        </div>
        <div className="h-9 w-40 rounded-lg bg-stone-200 dark:bg-stone-800" />
      </div>

      <div className="h-20 rounded-2xl bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800" />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="h-28 rounded-2xl bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800"
          />
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-80 rounded-2xl bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800"
          />
        ))}
      </div>
    </div>
  );
}
