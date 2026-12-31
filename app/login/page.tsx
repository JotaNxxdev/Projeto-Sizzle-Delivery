import { Suspense } from 'react';
import { getGoogleClientId } from '@/lib/auth-providers';
import LoginForm from './LoginForm';

export const revalidate = 60;

export default async function LoginPage() {
  const googleClientId = await getGoogleClientId();
  return (
    <Suspense>
      <LoginForm googleClientId={googleClientId} />
    </Suspense>
  );
}
