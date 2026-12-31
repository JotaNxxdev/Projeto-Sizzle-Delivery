import { Suspense } from 'react';
import { isGoogleLoginEnabled } from '@/lib/auth-providers';
import SignupForm from './SignupForm';

export const revalidate = 60;

export default async function SignupPage() {
  const googleEnabled = await isGoogleLoginEnabled();
  return (
    <Suspense>
      <SignupForm googleEnabled={googleEnabled} />
    </Suspense>
  );
}
