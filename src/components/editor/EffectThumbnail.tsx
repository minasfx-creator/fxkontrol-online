import { useState } from 'react';
import type { Effect } from '@/data/effectLibrary';
import { displayEffectSwatch, resolveEffectThumb } from '@/data/effectThumbnails';
import { cn } from '@/lib/utils';

/** A decorative catalog thumbnail, not a rendered or validated effect. */
export default function EffectThumbnail({ effect, className }: { effect: Effect; className?: string }) {
  const thumb = resolveEffectThumb(effect);
  const [failed, setFailed] = useState<string | null>(null);
  const showImage = !!thumb && failed !== thumb;
  return (
    <div aria-hidden="true" className={cn('rounded-sm overflow-hidden bg-black/60', className)}>
      {showImage ? (
        <img key={thumb} src={thumb!} alt="" loading="lazy" decoding="async"
          className="w-full h-full object-contain"
          onError={() => setFailed(thumb)} />
      ) : (
        <div className="w-full h-full" style={{ backgroundColor: displayEffectSwatch(effect.color) }} />
      )}
    </div>
  );
}
