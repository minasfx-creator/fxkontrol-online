import { LegalLayout, LEGAL_ENTITY, LEGAL_CONTACT_EMAIL } from './LegalLayout';

export default function Privacy() {
  return (
    <LegalLayout title="Aviso de Privacidade" updated="27 de julho de 2026" path="/privacy" description="Como o FX KONTROL coleta, usa e protege dados pessoais de operadores e clientes da plataforma de shows de drones e pirotecnia.">
      <p>
        <strong>{LEGAL_ENTITY}</strong> ("nós") atua como <strong>controlador de dados</strong>
        dos dados pessoais coletados via plataforma FX Kontrol. Este Aviso descreve quais dados coletamos,
        para quais finalidades, e com quem os compartilhamos.
      </p>

      <h2>Dados coletados</h2>
      <ul>
        <li><strong>Identificação:</strong> nome, e-mail, telefone, empresa, cargo (perfil do operador);</li>
        <li><strong>Autenticação:</strong> credenciais gerenciadas pelo Supabase Auth (hash de senha, tokens);</li>
        <li><strong>Uso da plataforma:</strong> projetos, cues, disparos, telemetria de hardware, logs de comando;</li>
        <li><strong>Técnicos:</strong> endereço IP, tipo de dispositivo, user-agent, logs de erros;</li>
        <li><strong>Financeiros:</strong> processados diretamente pela Paddle — não armazenamos cartões.</li>
      </ul>

      <h2>Finalidades</h2>
      <ul>
        <li>Criação e manutenção da sua conta (execução de contrato);</li>
        <li>Fornecimento do serviço, incluindo persistência de shows e integrações de hardware;</li>
        <li>Suporte ao cliente (interesse legítimo);</li>
        <li>Segurança, prevenção a fraude e auditoria (interesse legítimo/obrigação legal);</li>
        <li>Cobrança, faturamento e conformidade fiscal via Paddle;</li>
        <li>Melhoria do produto e comunicação transacional (interesse legítimo).</li>
      </ul>

      <h2>Compartilhamento</h2>
      <p>Compartilhamos dados apenas com:</p>
      <ul>
        <li><strong>Provedores de infraestrutura</strong> (Supabase, Lovable) para hospedagem e banco de dados;</li>
        <li><strong>Paddle.com Market Ltd.</strong> como Merchant of Record para venda, gestão de assinatura, pagamentos, faturamento e conformidade fiscal;</li>
        <li><strong>Provedores de IA</strong> (via Lovable AI Gateway) para processar prompts dos assistentes;</li>
        <li><strong>Google Cloud</strong> para tiles de mapa e serviços geoespaciais quando ativados;</li>
        <li><strong>Autoridades</strong> quando exigido por lei.</li>
      </ul>

      <h2>Retenção</h2>
      <p>
        Retemos dados enquanto sua conta estiver ativa. Após encerramento, dados operacionais são excluídos
        em até 90 dias; registros financeiros são mantidos pelo prazo legal exigido.
      </p>

      <h2>Direitos do titular (LGPD)</h2>
      <p>
        Você pode solicitar acesso, correção, exclusão, anonimização, portabilidade dos seus dados ou revogação
        de consentimento entrando em contato pelo e-mail abaixo. Responderemos em até 15 dias.
      </p>

      <h2>Segurança</h2>
      <p>
        Aplicamos medidas técnicas e organizacionais apropriadas: criptografia em trânsito (TLS), Row Level Security
        no banco de dados, controle de acesso baseado em papéis, e auditoria de eventos críticos.
      </p>

      <h2>Cookies</h2>
      <p>
        Utilizamos apenas cookies estritamente necessários (sessão de autenticação e preferências).
        Não usamos cookies de rastreamento publicitário.
      </p>

      <h2>Contato / Encarregado (DPO)</h2>
      <p>
        <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>
      </p>
    </LegalLayout>
  );
}
