// Privacy policy template (LGPD), created as an editable page in Admin > Loja > Páginas ("politica-de-privacidade").
// The owner must fill in the parts between [colchetes] (CNPJ, e-mail, endereço) before publishing.
export const PRIVACY_PAGE_HANDLE = 'politica-de-privacidade';
export const PRIVACY_PAGE_TITLE = 'Política de Privacidade';

export function privacyPolicyHtml(storeName: string): string {
  const n = storeName.replace(/[<>&"]/g, '');
  return `<p><strong>Última atualização:</strong> [data]</p>
<p>Esta política explica quais dados pessoais a <strong>${n}</strong> coleta, para quê, com quem compartilha e quais são os seus direitos, conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018 – LGPD).</p>
<h2>1. Quem é a responsável pelos seus dados</h2>
<p>${n} – [razão social], CNPJ [00.000.000/0000-00], [endereço]. Encarregado(a) de dados: [nome], e-mail [privacidade@seudominio.com.br].</p>
<h2>2. Quais dados coletamos</h2>
<ul>
<li><strong>Na compra:</strong> nome, e-mail, telefone, CPF, endereço de entrega e os produtos comprados.</li>
<li><strong>No pagamento:</strong> os dados do cartão são digitados direto no ambiente seguro do meio de pagamento (Mercado Pago / Appmax) e <strong>não ficam guardados na loja</strong>. Guardamos só a bandeira e os 4 últimos números.</li>
<li><strong>Na navegação:</strong> endereço IP, tipo de aparelho e navegador, páginas visitadas e a origem da visita (por exemplo, um anúncio). Usamos também cookies de medição e anúncios (veja o item 8).</li>
<li><strong>Quando você fala com a gente:</strong> o que você escreve no formulário de contato, na avaliação de produto ou na newsletter.</li>
<li><strong>Carrinho não finalizado:</strong> se você preenche seu contato no checkout e não termina a compra, guardamos nome, e-mail, telefone e os produtos escolhidos.</li>
<li><strong>“Avise-me quando chegar”:</strong> o WhatsApp ou e-mail que você deixa para saber quando a peça voltar.</li>
</ul>
<h2>3. Para que usamos</h2>
<ul>
<li>Processar o pedido, o pagamento, a entrega e o atendimento (execução do contrato – art. 7º, V).</li>
<li>Emitir nota fiscal e cumprir obrigações legais e do Código de Defesa do Consumidor (art. 7º, II).</li>
<li>Prevenir fraudes e proteger a sua conta e a loja (legítimo interesse – art. 7º, IX).</li>
<li>Medir o resultado dos nossos anúncios. Quando a compra é concluída, informamos às plataformas de anúncio (Meta, TikTok, Google) que houve uma venda, com e-mail e telefone <strong>criptografados</strong> (hash), sem CPF e sem endereço completo, para saber qual anúncio funcionou (legítimo interesse). Na navegação, só com o seu consentimento nos cookies.</li>
<li>Enviar novidades e promoções, apenas se você pedir (consentimento). Você pode sair a qualquer momento pelo link no e-mail.</li>
<li>Ajudar você a terminar uma compra que ficou no carrinho (legítimo interesse). O lembrete automático por e-mail só é enviado se você marcar que quer receber.</li>
<li>Avisar que uma peça voltou ao estoque, quando você pedir (consentimento).</li>
</ul>
<h2>4. Com quem compartilhamos</h2>
<p>Somente com quem precisamos para vender e entregar: meios de pagamento (Mercado Pago, Appmax e similares), transportadoras e plataformas de frete (Correios, Melhor Envio), serviço de envio de e-mails, hospedagem do site e do banco de dados (Vercel, Neon) e, conforme o item 3, plataformas de anúncio e de medição (Meta, TikTok, Google, UTMify). Não vendemos seus dados.</p>
<h2>5. Por quanto tempo guardamos</h2>
<p>Os dados dos pedidos são guardados pelo prazo exigido pela legislação fiscal e de consumo (em geral, 5 anos). Dados técnicos de navegação são apagados automaticamente em até 13 meses. Avisos de pagamento recebidos dos meios de pagamento e carrinhos não finalizados, em até 90 dias. Pedidos de “Avise-me”, em até 30 dias depois do aviso (ou 1 ano, se a peça não voltar).</p>
<h2>6. Seus direitos</h2>
<p>Você pode pedir a qualquer momento: confirmação de que tratamos seus dados, acesso e cópia, correção, anonimização ou eliminação (exceto o que a lei nos obriga a guardar), informação sobre com quem compartilhamos e a revogação do consentimento. Basta escrever para <strong>[privacidade@seudominio.com.br]</strong> com o e-mail usado na compra. Respondemos em até 15 dias.</p>
<h2>7. Segurança</h2>
<p>Usamos conexão criptografada (HTTPS), o CPF é guardado criptografado, o acesso ao painel da loja exige senha, e cada pessoa da equipe só vê o necessário.</p>
<h2>8. Cookies</h2>
<p>Usamos cookies essenciais (carrinho, sessão) e cookies de medição e anúncios (Meta, TikTok, Google, UTMify), que servem para saber quais anúncios trouxeram visitas e compras. Você pode apagar ou bloquear os cookies nas configurações do seu navegador.</p>
<h2>9. Mudanças</h2>
<p>Se esta política mudar, a data no topo será atualizada.</p>`;
}
