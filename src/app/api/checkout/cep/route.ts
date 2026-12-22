import { lookupCep } from '@/lib/shipping';
import { onlyDigits } from '@/lib/checkout/validation';
import { rateLimit, ipKey } from '@/lib/rate-limit';

// Address autofill (ViaCEP).
export async function GET(req: Request) {
  const cep = onlyDigits(new URL(req.url).searchParams.get('cep'));
  if (cep.length !== 8) return Response.json({ error: 'CEP inválido' }, { status: 400 });
  if (!(await rateLimit(`cep:${await ipKey()}`, 30, 60))) return Response.json({ error: 'Muitas consultas. Preencha o endereço ou tente em 1 minuto.' }, { status: 429 });
  try {
    const info = await lookupCep(cep);
    // 200 (not 404): an unknown CEP is an answer, not a failure (a 404 shows up as an error in the browser console)
    if (!info) return Response.json({ error: 'CEP não encontrado. Confira os números ou preencha o endereço.', notFound: true });
    return Response.json(info, { headers: { 'Cache-Control': 'public, max-age=86400' } });
  } catch {
    return Response.json({ error: 'Não foi possível buscar o CEP agora. Preencha o endereço.' }, { status: 502 });
  }
}
