// Finds the best FAQ answer for what the customer typed (used by the store bubble and by the test box in the admin).
import { brl } from '@/lib/money';
import type { StoreSettings } from '@/lib/settings';
import type { AssistantItem } from './types';

const STOP = new Set('a o as os um uma de da do das dos em no na nos nas por para pra pro com sem que qual quais como quando onde e ou eu me meu minha voces voce vcs vc se ja nao sim tem ter ser esta estou quero queria gostaria posso pode fazer faz oi ola bom boa dia tarde noite isso esse essa este'.split(' '));
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ');
/** very light stemming: enough to match "trocas"/"trocar"/"troca" */
const stem = (w: string) => (w.length > 4 ? w.replace(/(oes|ais|eis|ando|endo|indo|ados|adas|ado|ada|ar|er|ir|as|os|es|a|o|e|s)$/, '') : w.replace(/s$/, ''));
const words = (s: string) => [...new Set(plain(s).split(/\s+/).filter(w => w.length > 1 && !STOP.has(w)).map(stem))];
const hit = (a: string, b: string) => a === b || (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a)));

export function bestAnswer(text: string, items: AssistantItem[]): AssistantItem | null {
  const ask = words(text);
  if (!ask.length) return null;
  let best: { score: number; item: AssistantItem } | null = null;
  for (const item of items) {
    const key = words(item.keywords), q = words(item.q), a = words(item.a);
    let score = 0;
    for (const w of ask) score += key.some(k => hit(k, w)) ? 3 : q.some(k => hit(k, w)) ? 2 : a.some(k => k === w) ? 0.4 : 0;
    score /= Math.sqrt(ask.length);
    if (score > (best?.score ?? 0)) best = { score, item };
  }
  return best && best.score >= 1.1 ? best.item : null;
}

/** Ready-made questions, answered with what the store has in Configurações. Only facts the settings know. */
export function suggestedQuestions(s: StoreSettings): AssistantItem[] {
  const { payments: p, shipping: f, contact: c } = s;
  const item = (q: string, a: string, keywords: string, linkLabel = '', linkUrl = '', featured = false): AssistantItem => ({ q, a, keywords, linkLabel, linkUrl, featured });
  const ways = [p.methods.includes('pix') && 'Pix', p.methods.includes('credit_card') && `cartão em até ${p.maxInstallments}x sem juros (parcela mínima de ${brl(p.minInstallmentCents)})`, p.methods.includes('boleto') && 'boleto'].filter(Boolean) as string[];
  const reach = [c.whatsappDisplay && `WhatsApp ${c.whatsappDisplay}`, c.email && `e-mail ${c.email}`].filter(Boolean).join(' ou ');
  return [
    item('Quanto custa o frete?', f.freeShippingMinCents === 0 ? 'O frete é grátis para todo o Brasil. Se tiver pressa, você pode escolher uma entrega mais rápida e pagar a diferença na hora de fechar o pedido.'
      : f.freeShippingMinCents ? `Compras a partir de ${brl(f.freeShippingMinCents)} têm frete grátis. Abaixo disso, coloque seu CEP na página do produto para ver o valor.` : 'Depende do seu CEP. Coloque o CEP na página do produto para ver o valor e o prazo.', 'entrega, envio, gratis, cep, correios, sedex, pac', '', '', true),
    item('Quando meu pedido chega?', 'Coloque seu CEP na página do produto ou na hora de finalizar: aparece o prazo certo para o seu endereço. O prazo começa a contar quando o pagamento é aprovado.', 'prazo, demora, chegar, dias, tempo, entregar', '', '', true),
    item('Onde está meu pedido?', 'Digite o número do pedido e o seu e-mail na página de rastreio. Você também recebe o código por e-mail quando a peça sai daqui.', 'rastrear, rastreio, codigo, rastreamento, acompanhar, cade', 'Rastrear pedido', '/rastreio/', true),
    item('Posso trocar ou devolver?', 'Sim. Você tem 7 dias depois de receber para desistir da compra, sem precisar explicar o motivo. A peça precisa voltar sem uso e com a etiqueta. Fale com a gente que explicamos o passo a passo.', 'troca, trocar, devolucao, devolver, reembolso, arrependi, serviu, defeito', 'Falar com a loja', '/contato/', true),
    item('Como escolho o tamanho?', 'As medidas estão na descrição de cada peça. Compare com uma roupa sua que veste bem. Se ficar em dúvida entre dois tamanhos, chame a gente.', 'medida, medidas, tamanho, numeracao, veste, caber, busto, cintura, quadril', '', '', true),
    ...(ways.length ? [item('Quais são as formas de pagamento?', `Você pode pagar com ${ways.length > 1 ? `${ways.slice(0, -1).join(', ')} ou ${ways[ways.length - 1]}` : ways[0]}.${p.pixDiscountPercent ? ` No Pix tem ${p.pixDiscountPercent}% de desconto.` : ''}`, 'pagar, pagamento, pix, cartao, parcelar, parcela, boleto, credito, juros')] : []),
    item('Como uso um cupom?', 'Abra o carrinho, digite o código onde está escrito “Tem um cupom?” e toque em Aplicar. O desconto aparece na hora.', 'cupom, desconto, codigo, promocao'),
    item('É seguro comprar aqui?', `Sim. O pagamento é feito em ambiente protegido ${p.methods.includes('credit_card') ? 'e os dados do seu cartão não ficam guardados na loja' : 'e a loja só separa o pedido depois que o banco confirma'}. Você recebe a confirmação e o rastreio por e-mail.`, 'seguro, seguranca, confiavel, golpe, confianca, confiar'),
    item('A peça esgotou. Vai voltar?', 'Na página do produto, escolha o tamanho e toque em “Avise-me quando chegar”. Você recebe um e-mail assim que a peça voltar.', 'esgotado, esgotou, acabou, estoque, repor, reposicao, voltar, avise'),
    ...(reach ? [item('Como falo com vocês?', `Pelo ${reach}.${c.hours ? ` Atendemos ${c.hours.charAt(0).toLowerCase() + c.hours.slice(1)}.` : ''}`, 'contato, falar, atendente, humano, pessoa, telefone, whatsapp, email, horario, atendimento', 'Ver contatos', '/contato/')] : []),
  ];
}
