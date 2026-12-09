export interface ErrorPageProps {
  readonly status: number;
  readonly message?: string;
}

export default function ErrorPage({ status, message }: ErrorPageProps) {
  return (
    <main>
      <h1>{status}</h1>
      <p>{message ?? "An error occurred."}</p>
    </main>
  );
}
