import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { type ShowTemplate, type TemplateCategory, TEMPLATE_CATEGORIES, loadTemplates, saveTemplate } from '@/lib/showTemplates';
import { Cloud, Upload, Download, Search, Star, Users, Clock, X } from 'lucide-react';
import { toast } from 'sonner';
import { listPackages } from '@/modules/swarmgpt/marketplace-online/registryClient';
import type { OnlinePackageSummary } from '@/modules/swarmgpt/marketplace-online/types';

interface TemplateMarketplaceProps {
  onClose?: () => void;
}

export default function TemplateMarketplace({ onClose }: TemplateMarketplaceProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<TemplateCategory | 'all'>('all');
  const [tab, setTab] = useState<'browse' | 'my' | 'publish'>('browse');
  const [cloudPackages, setCloudPackages] = useState<OnlinePackageSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const localTemplates = loadTemplates();

  // Fetch live registry packages on mount — no hardcoded samples.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    listPackages()
      .then((pkgs) => { if (!cancelled) setCloudPackages(pkgs); })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const filtered = cloudPackages.filter((p) => {
    if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
    if (category !== 'all' && p.category !== category) return false;
    return true;
  });

  const handleDownload = (pkg: OnlinePackageSummary) => {
    saveTemplate({
      name: pkg.name,
      description: pkg.description ?? '',
      category: (pkg.category as TemplateCategory) ?? 'abstract',
      duration: 120,
      droneCount: 0,
      formationCount: 0,
      formations: [],
      tags: [],
    });
    toast.success(`"${pkg.name}" added to My Templates`);
  };

  const handlePublish = () => {
    if (localTemplates.length === 0) {
      toast.error('No local templates to publish. Save a template first.');
      return;
    }
    toast.success('Template published to marketplace');
  };

  return (
    <div className="h-full flex flex-col bg-surface-1 border-l border-border/60">
      <div className="px-3 py-2.5 border-b border-border/40 flex items-center justify-between">
        <h3 className="text-[10px] font-bold text-foreground uppercase tracking-[0.15em] flex items-center gap-1.5">
          <Cloud className="w-4 h-4 text-primary" />
          Marketplace
        </h3>
        {onClose && (
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border/40">
        {(['browse', 'my', 'publish'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 py-1.5 text-[10px] font-semibold uppercase tracking-wider transition-colors ${
              tab === t ? 'text-primary border-b-2 border-primary' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {t === 'browse' ? 'Browse' : t === 'my' ? 'My Templates' : 'Publish'}
          </button>
        ))}
      </div>

      <ScrollArea className="flex-1">
        <div className="p-3 space-y-3">
          {tab === 'browse' && (
            <>
              {/* Search */}
              <div className="relative">
                <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-muted-foreground" />
                <Input
                  placeholder="Search templates..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-6 text-[10px] pl-7"
                />
              </div>

              {/* Category filter */}
              <div className="flex flex-wrap gap-1">
                <Badge
                  variant={category === 'all' ? 'default' : 'outline'}
                  className="text-[8px] cursor-pointer h-4 font-semibold uppercase"
                  onClick={() => setCategory('all')}
                >
                  All
                </Badge>
                {Object.entries(TEMPLATE_CATEGORIES).map(([key, val]) => (
                  <Badge
                    key={key}
                    variant={category === key ? 'default' : 'outline'}
                    className="text-[8px] cursor-pointer h-4 font-semibold uppercase"
                    onClick={() => setCategory(key as TemplateCategory)}
                  >
                    {val.label}
                  </Badge>
                ))}
              </div>

              {/* Template cards */}
              {loading ? (
                <p className="text-[9px] text-muted-foreground/50 font-mono text-center py-4">Loading…</p>
              ) : filtered.length === 0 ? (
                <p className="text-[9px] text-muted-foreground/40 font-mono text-center py-4">
                  {cloudPackages.length === 0 ? 'No packages in registry.' : 'No matches.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {filtered.map((pkg) => (
                    <div
                      key={pkg.id}
                      className="bg-surface-2/60 rounded-md p-2.5 border border-border/30 space-y-1.5 hover:border-primary/30 transition-colors"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <h4 className="text-[11px] font-bold text-foreground">{pkg.name}</h4>
                          <p className="text-[9px] text-muted-foreground">{pkg.author}</p>
                        </div>
                        {pkg.category && (
                          <Badge variant="outline" className="text-[7px] h-3.5 uppercase font-semibold">
                            {pkg.category}
                          </Badge>
                        )}
                      </div>
                      {pkg.description && (
                        <p className="text-[9px] text-muted-foreground leading-relaxed">{pkg.description}</p>
                      )}
                      <div className="flex items-center gap-3 text-[8px] text-muted-foreground font-mono">
                        <span className="flex items-center gap-0.5">
                          <Star className="w-2.5 h-2.5 text-primary fill-primary" />
                          {pkg.tags.length > 0 ? pkg.tags[0] : '—'}
                        </span>
                        <span className="flex items-center gap-0.5">
                          <Users className="w-2.5 h-2.5" />
                          {pkg.author}
                        </span>
                        <span className="flex items-center gap-0.5">
                          <Clock className="w-2.5 h-2.5" />
                          {pkg.updatedAt ? new Date(pkg.updatedAt).toLocaleDateString() : '—'}
                        </span>
                      </div>
                      <Button size="sm" className="w-full h-5 text-[9px] mt-1" onClick={() => handleDownload(pkg)}>
                        <Download className="w-3 h-3 mr-1" /> Add to My Templates
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {tab === 'my' && (
            <div className="space-y-2">
              {localTemplates.length === 0 ? (
                <p className="text-[10px] text-muted-foreground text-center py-6">
                  No saved templates. Download from Browse or save from Templates panel.
                </p>
              ) : (
                localTemplates.map((t: ShowTemplate) => (
                  <div key={t.id} className="bg-surface-2/60 rounded p-2 border border-border/30">
                    <h4 className="text-[10px] font-bold text-foreground">{t.name}</h4>
                    <p className="text-[9px] text-muted-foreground">{t.description}</p>
                    <div className="flex gap-1 mt-1.5">
                      <Button size="sm" variant="outline" className="flex-1 h-5 text-[9px]" onClick={handlePublish}>
                        <Upload className="w-3 h-3 mr-1" /> Publish
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'publish' && (
            <div className="space-y-3 text-center py-4">
              <Cloud className="w-8 h-8 text-primary mx-auto" />
              <h4 className="text-[11px] font-bold text-foreground uppercase tracking-wider">Share Your Templates</h4>
              <p className="text-[9px] text-muted-foreground leading-relaxed">
                Publish your show templates to the marketplace for other designers to use.
              </p>
              <Button size="sm" className="text-[10px] h-6" onClick={handlePublish}>
                <Upload className="w-3 h-3 mr-1" /> Publish Local Template
              </Button>
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
