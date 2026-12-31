import { NextRequest, NextResponse } from 'next/server';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { getCurrentProfile } from '@/lib/auth';
import { getAddressesForUser, isSameAddress } from '@/lib/addresses';

export async function GET() {
  if (!isSupabaseConfigured) {
    return NextResponse.json({ addresses: [] });
  }

  const profile = await getCurrentProfile();
  if (!profile) {
    return NextResponse.json({ addresses: [] });
  }

  const addresses = await getAddressesForUser(profile.id);
  return NextResponse.json({ addresses });
}

const MAX_FIELD_LENGTH = 200;

function readField(body: Record<string, unknown>, key: string): string {
  const value = body[key];
  return typeof value === 'string' ? value.trim().slice(0, MAX_FIELD_LENGTH) : '';
}

// Guarda o endereço digitado no checkout pra próxima compra. O checkout só
// chama isto depois que o pedido já foi aceito, então uma falha aqui nunca
// atrapalha o pedido.
export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured || !supabase) {
    return NextResponse.json({ error: 'Banco de dados não configurado.' }, { status: 503 });
  }

  const profile = await getCurrentProfile();
  if (!profile) {
    return NextResponse.json({ error: 'Você precisa estar logado.' }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Corpo da requisição inválido.' }, { status: 400 });
  }

  const address = {
    street: readField(body, 'street'),
    streetNumber: readField(body, 'streetNumber'),
    complement: readField(body, 'complement'),
    neighborhood: readField(body, 'neighborhood'),
    city: readField(body, 'city'),
  };
  if (!address.street || !address.streetNumber || !address.neighborhood || !address.city) {
    return NextResponse.json({ error: 'Rua, número, bairro e cidade são obrigatórios.' }, { status: 400 });
  }

  const existing = await getAddressesForUser(profile.id);
  if (existing.some((saved) => isSameAddress(saved, address))) {
    return NextResponse.json({ saved: false });
  }

  const { error } = await supabase.from('addresses').insert({
    user_id: profile.id,
    label: existing.length === 0 ? 'Casa' : 'Endereço',
    street: address.street,
    street_number: address.streetNumber,
    complement: address.complement || null,
    neighborhood: address.neighborhood,
    city: address.city,
    reference_point: readField(body, 'referencePoint') || null,
    is_default: existing.length === 0,
  });
  if (error) {
    console.error('[Sizzle] Erro ao salvar endereço do checkout:', error.message);
    return NextResponse.json({ error: 'Não foi possível salvar o endereço.' }, { status: 500 });
  }

  return NextResponse.json({ saved: true }, { status: 201 });
}
