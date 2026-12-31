import { Suspense } from 'react';
import { isGoogleLoginEnabled } from '@/lib/auth-providers';
import LoginForm from './LoginForm';

export const revalidate = 60;

export default async function LoginPage() {
  const googleEnabled = await isGoogleLoginEnabled();
  return (
    <Suspense>
      <LoginForm googleEnabled={googleEnabled} />
    </Suspense>
  );
}
