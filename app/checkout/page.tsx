import { getCurrentProfile } from '@/lib/auth';
import { getCheckoutDefaults } from '@/lib/checkout-defaults';
import CheckoutClient from './CheckoutClient';

export const dynamic = 'force-dynamic';

export default async function CheckoutPage() {
  const profile = await getCurrentProfile();
  return <CheckoutClient defaults={await getCheckoutDefaults(profile)} />;
}
