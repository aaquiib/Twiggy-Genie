import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md px-4 py-24 text-center">
      <h1 className="text-3xl">This page does not exist</h1>
      <p className="mt-2 mb-6 text-ink-soft">The link may be old or mistyped.</p>
      <Link href="/" className="btn btn-primary">
        Go to the chat
      </Link>
    </main>
  );
}
