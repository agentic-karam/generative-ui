import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center p-6 text-center">
      <div>
        <h1 className="text-lg font-semibold">Page not found</h1>
        <p className="mt-1 text-sm text-muted-foreground">It may have been deleted, or you may not have access.</p>
        <Link href="/" className="mt-4 inline-block text-sm font-medium text-brand hover:underline">
          Go home
        </Link>
      </div>
    </main>
  );
}
