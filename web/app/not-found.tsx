import Link from "next/link";

export default function NotFound() {
  return (
    <main className="sign">
      <h1>Page not found</h1>
      <p className="lead">
        It may have moved. <Link href="/">Go to today</Link>.
      </p>
    </main>
  );
}
