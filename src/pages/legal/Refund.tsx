import { LegalLayout, LEGAL_CONTACT_EMAIL } from './LegalLayout';

export default function Refund() {
  return (
    <LegalLayout title="Política de Reembolso" updated="27 de julho de 2026" path="/refund" description="Regras de reembolso, cancelamento e estorno para assinaturas e pacotes de créditos de IA do FX KONTROL.">
      <p>
        Oferecemos uma <strong>garantia de reembolso de 30 dias</strong>. Se você não estiver satisfeito
        com sua assinatura FX Kontrol Starter, pode solicitar reembolso integral dentro dos 30 dias
        após a data da cobrança.
      </p>

      <h2>Como solicitar</h2>
      <p>
        Os reembolsos são processados pelo nosso Merchant of Record, Paddle. Você pode:
      </p>
      <ul>
        <li>Acessar <a href="https://paddle.net" target="_blank" rel="noopener noreferrer">paddle.net</a> com o e-mail utilizado na compra e solicitar diretamente; ou</li>
        <li>Entrar em contato conosco em <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a> e nossa equipe encaminhará a solicitação.</li>
      </ul>

      <h2>Teste grátis</h2>
      <p>
        Novas assinaturas incluem 14 dias de teste sem cobrança. Cancele em <a href="/billing">/billing</a>
        antes do fim do período de teste e nenhum valor será cobrado.
      </p>

      <h2>Cancelamento</h2>
      <p>
        Você pode cancelar sua assinatura a qualquer momento. O acesso será mantido até o final do período
        já pago; nenhuma cobrança futura será efetuada.
      </p>

      <h2>Reembolsos parciais</h2>
      <p>
        Após os 30 dias iniciais, reembolsos parciais podem ser avaliados caso a caso — em situações
        como falha técnica prolongada da nossa parte. Contate-nos para uma análise.
      </p>
    </LegalLayout>
  );
}
