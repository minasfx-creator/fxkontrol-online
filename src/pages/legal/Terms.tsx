import { LegalLayout, LEGAL_ENTITY, LEGAL_CONTACT_EMAIL } from './LegalLayout';

export default function Terms() {
  return (
    <LegalLayout title="Termos e Condições" updated="27 de julho de 2026" path="/terms" description="Termos de uso do FX KONTROL: licenciamento, responsabilidades operacionais de pirotecnia, assinaturas e limites de uso da plataforma.">
      <h2>1. Aceitação</h2>
      <p>
        Estes Termos regulam o uso da plataforma FX Kontrol, operada por <strong>{LEGAL_ENTITY}</strong>
        ("nós", "seller"). Ao criar conta ou utilizar o serviço, você concorda integralmente com estes Termos.
      </p>

      <h2>2. Serviço</h2>
      <p>
        FX Kontrol é uma plataforma de design, simulação e controle operacional de espetáculos pirotécnicos,
        de drones e efeitos especiais, incluindo integração com hardware de disparo, protocolos DMX/Art-Net,
        e assistentes com inteligência artificial.
      </p>

      <h2>3. Uso adequado</h2>
      <p>Você concorda em não:</p>
      <ul>
        <li>Utilizar o serviço para fins ilegais, fraude, spam ou violação de direitos de terceiros;</li>
        <li>Realizar engenharia reversa, revender, redistribuir ou circundar limites técnicos do serviço;</li>
        <li>Interferir na segurança da plataforma (malware, sondagem, scraping);</li>
        <li>Compartilhar credenciais — você é responsável por toda atividade em sua conta.</li>
      </ul>

      <h2>4. Propriedade intelectual</h2>
      <p>
        Todo o software, documentação e marca do FX Kontrol permanecem de propriedade de {LEGAL_ENTITY}.
        A assinatura concede licença limitada, não exclusiva e intransferível de uso conforme o plano contratado.
      </p>

      <h2>5. Pagamentos e assinatura</h2>
      <p>
        O processo de compra é conduzido por nosso revendedor Paddle.com Market Ltd.
        <strong> Paddle.com é o Merchant of Record de todos os nossos pedidos. </strong>
        A Paddle é responsável por atender às solicitações de clientes, gerenciar reembolsos e cumprir
        obrigações fiscais. Consulte os <a href="https://www.paddle.com/legal/checkout-buyer-terms" target="_blank" rel="noopener noreferrer">Termos do Comprador da Paddle</a>
        para detalhes de cobrança, tributação, cancelamento e reembolso.
      </p>
      <p>
        A assinatura Starter custa US$ 19,90/mês, com renovação automática mensal após 14 dias de teste grátis.
        Você pode cancelar a qualquer momento pelo portal em <a href="/billing">/billing</a>;
        o acesso é mantido até o fim do período pago.
      </p>

      <h2>6. Segurança e uso pirotécnico</h2>
      <p>
        O usuário é o único responsável pelo cumprimento de todas as normas legais e de segurança aplicáveis
        ao seu país e local de operação (NFPA, ABNT, normas do Corpo de Bombeiros, Exército, ANAC etc.).
        FX Kontrol fornece ferramentas de auxílio; a decisão final de disparo, o cumprimento de zonas de
        exclusão e a operação segura do hardware são responsabilidades exclusivas do operador licenciado.
      </p>

      <h2>7. IA generativa</h2>
      <p>
        Os assistentes de IA (SwarmGPT, AI Show Builder, FXK Assistant) geram sugestões que podem conter
        imprecisões. Você é responsável por revisar todos os resultados antes de utilizá-los em produção.
        É proibido usar os assistentes para conteúdo ilegal, discriminatório, ou para tentar burlar
        salvaguardas do sistema. A IA não pode armar, disparar ou modificar o modo de trabalho — apenas o operador humano.
      </p>

      <h2>8. Garantias e responsabilidade</h2>
      <p>
        O serviço é fornecido "no estado em que se encontra", sem garantias implícitas de comerciabilidade
        ou adequação a um fim específico, na máxima extensão permitida em lei. Nossa responsabilidade
        agregada é limitada ao valor pago nos 12 meses anteriores ao evento gerador.
      </p>

      <h2>9. Suspensão e encerramento</h2>
      <p>
        Podemos suspender ou encerrar o acesso em caso de: violação material destes Termos, inadimplência,
        risco de segurança/fraude, ou violações repetidas.
      </p>

      <h2>10. Alterações</h2>
      <p>
        Podemos atualizar estes Termos periodicamente. Alterações materiais serão comunicadas por e-mail
        ou dentro da plataforma com antecedência razoável.
      </p>

      <h2>11. Lei aplicável</h2>
      <p>
        Estes Termos são regidos pelas leis da República Federativa do Brasil. Fica eleito o foro da comarca
        da sede de {LEGAL_ENTITY} para dirimir controvérsias.
      </p>

      <h2>12. Contato</h2>
      <p>
        Dúvidas sobre estes Termos: <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>.
      </p>
    </LegalLayout>
  );
}
