import { useState } from 'react';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { toast } from 'sonner';
import { Loader2, Send, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { supabase } from '@/integrations/supabase/client';

const leadSchema = z.object({
  name: z.string().trim().min(2, 'Informe seu nome completo').max(200, 'Nome muito longo'),
  email: z.string().trim().email('E-mail inválido').max(255, 'E-mail muito longo'),
  company: z.string().trim().max(200, 'Empresa muito longa').optional().or(z.literal('')),
  use_case: z.string().trim().max(2000, 'Máximo de 2000 caracteres').optional().or(z.literal('')),
  consent: z.literal(true, { errorMap: () => ({ message: 'É necessário aceitar a política de privacidade' }) }),
});

type FieldErrors = Partial<Record<keyof z.infer<typeof leadSchema>, string>>;

export function LeadCaptureForm() {
  const [form, setForm] = useState({ name: '', email: '', company: '', use_case: '' });
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = leadSchema.safeParse({ ...form, consent });
    if (!parsed.success) {
      const fieldErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof FieldErrors;
        if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }
    setErrors({});
    setLoading(true);
    // Tipos gerados ainda não expõem esta tabela pública de leads.
    const leadsTable = (supabase as unknown as {
      from: (t: string) => { insert: (v: Record<string, unknown>) => Promise<{ error: { message: string } | null }> };
    }).from('early_access_signups');
    const { error } = await leadsTable.insert({
      name: parsed.data.name,
      email: parsed.data.email,
      company: parsed.data.company || null,
      use_case: parsed.data.use_case || null,
      source: 'landing_lead_form',
      user_agent: navigator.userAgent.slice(0, 500),
      referrer: document.referrer.slice(0, 500) || null,
    });
    setLoading(false);
    if (error) {
      toast.error('Não foi possível enviar', { description: 'Tente novamente em instantes.' });
      return;
    }
    setSent(true);
    toast.success('Contato recebido! Retornaremos em breve.');
  };

  if (sent) {
    return (
      <div className="rounded-lg border border-primary/20 bg-card/50 p-8 text-center space-y-3">
        <CheckCircle2 className="h-10 w-10 mx-auto text-primary" aria-hidden="true" />
        <h3 className="text-lg font-bold">Contato recebido</h3>
        <p className="text-sm text-muted-foreground">
          Obrigado, {form.name.split(' ')[0]}. Nossa equipe entra em contato pelo e-mail informado.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="rounded-lg border border-primary/20 bg-card/50 p-6 space-y-4">
      <div className="space-y-2">
        <Label htmlFor="lead-name">Nome *</Label>
        <Input id="lead-name" value={form.name} onChange={set('name')} maxLength={200} autoComplete="name"
          aria-invalid={!!errors.name} aria-describedby={errors.name ? 'lead-name-err' : undefined} />
        {errors.name && <p id="lead-name-err" className="text-xs text-destructive">{errors.name}</p>}
      </div>

      <div className="space-y-2">
        <Label htmlFor="lead-email">E-mail *</Label>
        <Input id="lead-email" type="email" value={form.email} onChange={set('email')} maxLength={255} autoComplete="email"
          aria-invalid={!!errors.email} aria-describedby={errors.email ? 'lead-email-err' : undefined} />
        {errors.email && <p id="lead-email-err" className="text-xs text-destructive">{errors.email}</p>}
      </div>

      <div className="space-y-2">
        <Label htmlFor="lead-company">Empresa</Label>
        <Input id="lead-company" value={form.company} onChange={set('company')} maxLength={200} autoComplete="organization"
          aria-invalid={!!errors.company} />
        {errors.company && <p className="text-xs text-destructive">{errors.company}</p>}
      </div>

      <div className="space-y-2">
        <Label htmlFor="lead-usecase">Como pretende usar a plataforma?</Label>
        <Textarea id="lead-usecase" value={form.use_case} onChange={set('use_case')} maxLength={2000} rows={3}
          placeholder="Ex.: shows de pirotecnia com Showven e FireOne, 20 eventos/ano." />
        {errors.use_case && <p className="text-xs text-destructive">{errors.use_case}</p>}
      </div>

      <div className="flex items-start gap-3">
        <Checkbox id="lead-consent" checked={consent} onCheckedChange={(v) => setConsent(v === true)}
          aria-describedby={errors.consent ? 'lead-consent-err' : undefined} />
        <div className="space-y-1">
          <Label htmlFor="lead-consent" className="text-xs font-normal leading-relaxed text-muted-foreground">
            Autorizo o contato comercial e o tratamento dos meus dados conforme a{' '}
            <Link to="/privacy" className="text-primary underline underline-offset-2">Política de Privacidade</Link>.
          </Label>
          {errors.consent && <p id="lead-consent-err" className="text-xs text-destructive">{errors.consent}</p>}
        </div>
      </div>

      <Button type="submit" size="lg" className="w-full gap-2 h-12" disabled={loading}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        {loading ? 'Enviando...' : 'Quero falar com a equipe'}
      </Button>
    </form>
  );
}
