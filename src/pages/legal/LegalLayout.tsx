import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Seo } from '@/components/Seo';

export const LEGAL_ENTITY = 'MinasFX Pirotecnia';
export const LEGAL_CONTACT_EMAIL = 'contato@fxkontrol.online';

export function LegalLayout({ title, updated, path, description, children }: { title: string; updated: string; path: string; description: string; children: ReactNode }) {
  return (
    <div className="max-w-3xl mx-auto p-4 md:p-8 space-y-4">
      <Seo path={path} title={`${title} — FX KONTROL`} description={description} />
      <nav className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60 space-x-3">

        <Link to="/" className="hover:text-primary">← Voltar</Link>
        <span>·</span>
        <Link to="/terms" className="hover:text-primary">Termos</Link>
        <span>·</span>
        <Link to="/refund" className="hover:text-primary">Reembolso</Link>
        <span>·</span>
        <Link to="/privacy" className="hover:text-primary">Privacidade</Link>
      </nav>
      <header className="border-b border-border pb-3">
        <h1 className="text-2xl font-bold text-foreground">{title}</h1>
        <p className="text-xs text-muted-foreground font-mono mt-1">Atualizado em {updated}</p>
      </header>
      <article className="prose prose-invert prose-sm max-w-none text-foreground/90 space-y-4 leading-relaxed">
        {children}
      </article>
    </div>
  );
}
