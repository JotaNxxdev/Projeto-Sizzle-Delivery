import { Suspense } from 'react';
import { getGoogleClientId } from '@/lib/auth-providers';
import SignupForm from './SignupForm';

export const revalidate = 60;

export default async function SignupPage() {
  const googleClientId = await getGoogleClientId();
  return (
    <Suspense>
      <SignupForm googleClientId={googleClientId} />
    </Suspense>
  );
}
