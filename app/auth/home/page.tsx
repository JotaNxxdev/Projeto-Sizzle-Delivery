import { redirect } from 'next/navigation';
import { getCurrentProfile, type UserRole } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const HOME_BY_ROLE: Record<UserRole, string> = {
  customer: '/',
  restaurant_owner: '/restaurant',
  admin: '/admin',
  courier: '/courier',
};

// Parada logo após o login de quem não estava indo pra nenhuma tela em
// especial: leva quem trabalha no Sizzle direto pro próprio painel.
export default async function AuthHomePage() {
  const profile = await getCurrentProfile();
  redirect(profile ? HOME_BY_ROLE[profile.role] : '/');
}
