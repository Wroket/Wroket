import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-sm font-semibold text-zinc-500">404</p>
      <h1 className="text-2xl font-semibold text-zinc-900 dark:text-slate-100">Page introuvable</h1>
      <p className="max-w-md text-sm text-zinc-600 dark:text-slate-400">
        Cette adresse n’existe pas sur Wroket. Vérifiez le lien ou revenez à l’accueil.
      </p>
      <Link
        href="/"
        className="mt-2 inline-flex min-h-11 items-center justify-center rounded-lg bg-zinc-900 px-4 text-sm font-medium text-white dark:bg-slate-100 dark:text-zinc-900"
      >
        Accueil
      </Link>
    </main>
  );
}
