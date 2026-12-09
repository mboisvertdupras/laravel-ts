export interface WelcomeProps {
  readonly appName: string;
}

export default function Welcome({ appName }: WelcomeProps) {
  return (
    <main>
      <h1>{appName}</h1>
    </main>
  );
}
