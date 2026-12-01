export default function Home() {
  return (
    <main className="flex flex-1 items-center justify-center bg-zinc-50 px-6 py-16 font-sans text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50">
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <h1 className="text-3xl font-semibold tracking-tight">
          Little Canada
        </h1>
        <p className="mt-2 text-base font-medium text-zinc-600 dark:text-zinc-300">
          QR-Based Table Ordering System
        </p>
        <p className="mt-6 text-sm text-zinc-500 dark:text-zinc-400">
          Development environment initialized successfully.
        </p>
      </div>
    </main>
  );
}
