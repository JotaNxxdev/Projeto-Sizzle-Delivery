// Validação simples de telefone brasileiro com DDD (fixo: 10 dígitos,
// celular: 11 dígitos), aceitando qualquer formatação (parênteses, espaço,
// traço) já que só olhamos os dígitos.
export function isValidBrazilianPhone(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  if (digits.length !== 10 && digits.length !== 11) return false;
  if (digits[0] === '0') return false;
  return true;
}

// Formata conforme a pessoa digita: (11) 91234-5678 ou (11) 3333-4444.
export function formatPhone(value: string): string {
  let digits = value.replace(/\D/g, '');
  // Número colado do WhatsApp/agenda vem com o código do Brasil na frente.
  if (digits.length > 11 && digits.startsWith('55')) digits = digits.slice(2);
  digits = digits.slice(0, 11);

  if (digits.length <= 2) return digits;
  const prefixEnd = digits.length === 11 ? 7 : 6;
  const ddd = `(${digits.slice(0, 2)}) `;
  if (digits.length <= prefixEnd) return ddd + digits.slice(2);
  return `${ddd}${digits.slice(2, prefixEnd)}-${digits.slice(prefixEnd)}`;
}
