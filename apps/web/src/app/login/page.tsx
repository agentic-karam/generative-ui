import type { Metadata } from 'next';
import { LoginForm } from '@/features/auth/login-form';
import { Logo } from '@/features/shell/logo';

export const metadata: Metadata = { title: 'Sign in' };

export default function LoginPage() {
  return (
    <main className="grid min-h-screen place-items-center p-6">
      <div className="w-full max-w-sm">
        <Logo className="mb-8 justify-center text-xl" />
        <div className="rounded-xl glass p-6">
          <h1 className="text-lg font-semibold">Sign in to Zuesly</h1>
          <p className="mt-1 mb-5 text-sm text-muted-foreground">Development sign-in: any email works, no password.</p>
          <LoginForm />
        </div>
      </div>
    </main>
  );
}
