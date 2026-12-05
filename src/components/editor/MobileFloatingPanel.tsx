/**
 * MobileFloatingPanel — Apple-style bottom sheet
 * Smooth spring transitions, grab indicator, swipe-to-dismiss.
 * Enhanced with visible scroll indicators and better grab area.
 */
import { useRef, useCallback, useState } from 'react';
import { X, ChevronUp, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { haptics } from '@/lib/haptics';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { MobileTab } from './mobileTabTypes';

interface MobileFloatingPanelProps {
  activeTab: MobileTab | null;
  height: 'collapsed' | 'half' | 'full';
  onHeightChange?: (h: 'collapsed' | 'half' | 'full') => void;
  onDismiss?: () => void;
  children: React.ReactNode;
  title?: string;
}

export default function MobileFloatingPanel({
  activeTab,
  height,
  onHeightChange,
  onDismiss,
  children,
  title,
}: MobileFloatingPanelProps) {
  const dragRef = useRef<{ startY: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    dragRef.current = { startY: e.touches[0].clientY };
    setIsDragging(true);
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    if (!dragRef.current || e.touches.length !== 1) return;
    const dy = e.touches[0].clientY - dragRef.current.startY;
    setDragOffset(dy > 0 ? dy : dy * 0.3);
  }, []);

  const handleTouchEnd = useCallback((e: React.TouchEvent) => {
    if (!dragRef.current) return;
    const dy = (e.changedTouches[0]?.clientY ?? dragRef.current.startY) - dragRef.current.startY;
    setIsDragging(false);
    setDragOffset(0);
    dragRef.current = null;

    if (dy > 60) {
      haptics.tap();
      if (height === 'full') {
        onHeightChange?.('half');
      } else {
        onDismiss?.();
      }
    } else if (dy < -60) {
      haptics.tap();
      if (height === 'half') {
        onHeightChange?.('full');
      }
    }
  }, [height, onHeightChange, onDismiss]);

  const cancelTouch = useCallback(() => {
    dragRef.current = null;
    setIsDragging(false);
    setDragOffset(0);
  }, []);

  if (!activeTab || height === 'collapsed') return null;

  const heightValue = height === 'full'
    ? 'calc(100dvh - 64px - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 48px)'
    : 'min(50dvh, calc(100dvh - 180px))';

  return (
    <div
      className={cn(
        "fixed left-2 right-2 z-40 flex flex-col rounded-t-lg overflow-hidden motion-reduce:transition-none",
        "motion-safe:animate-in motion-safe:slide-in-from-bottom motion-safe:duration-200",
      )}
      style={{
        bottom: 'calc(64px + env(safe-area-inset-bottom))',
        height: heightValue,
        transform: isDragging ? `translateY(${dragOffset}px)` : undefined,
        transition: isDragging ? 'none' : 'height 0.45s cubic-bezier(0.32, 0.72, 0, 1), transform 0.45s cubic-bezier(0.32, 0.72, 0, 1)',
        willChange: 'transform, height',
        contain: 'layout style paint',
        background: 'rgba(10, 12, 18, 0.96)',
        borderTop: '1px solid rgba(255, 255, 255, 0.08)',
        borderLeft: '1px solid rgba(255, 255, 255, 0.04)',
        borderRight: '1px solid rgba(255, 255, 255, 0.04)',
        boxShadow: '0 -8px 40px rgba(0, 0, 0, 0.6), 0 -2px 12px rgba(0, 0, 0, 0.4)',
      }}
    >
      {/* Grab handle area — larger touch target */}
      <div
        className="flex shrink-0 flex-col items-center pt-1 pb-1">
        <div className="flex h-6 w-full touch-none cursor-grab items-center justify-center" onTouchStart={handleTouchStart} onTouchMove={handleTouchMove} onTouchEnd={handleTouchEnd} onTouchCancel={cancelTouch}>
          <div className="w-10 h-[5px] rounded-full bg-muted-foreground/40" />
        </div>
        
        {/* Header row with title and controls */}
        <div className="w-full flex items-center justify-between px-3 mt-1.5">
          <div className="flex items-center gap-2">
            {/* Height toggle */}
            <button
              type="button" aria-label={height === "full" ? "Reduzir painel" : "Expandir painel"}
              onClick={() => {
                haptics.tap();
                onHeightChange?.(height === 'full' ? 'half' : 'full');
              }}
              className="w-11 h-11 flex items-center justify-center rounded-md transition-colors"
              style={{ background: 'rgba(255, 255, 255, 0.06)' }}
            >
              {height === 'full'
                ? <ChevronDown className="w-3.5 h-3.5 text-muted-foreground/60" />
                : <ChevronUp className="w-3.5 h-3.5 text-muted-foreground/60" />
              }
            </button>
            {title && (
              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground/50">
                {title}
              </span>
            )}
          </div>

          {/* Close button */}
          {onDismiss && (
            <button
              type="button" aria-label="Fechar painel"
              onClick={() => { haptics.tap(); onDismiss(); }}
              className="w-11 h-11 flex items-center justify-center rounded-md transition-colors"
              style={{
                background: 'rgba(255, 255, 255, 0.08)',
                backdropFilter: 'blur(8px)',
              }}
            >
              <X className="w-3.5 h-3.5 text-muted-foreground/60" />
            </button>
          )}
        </div>
      </div>

      {/* Content with visible scrollbar */}
      <ScrollArea className="min-h-0 flex-1 px-1 pb-2">
        {children}
      </ScrollArea>
    </div>
  );
}
