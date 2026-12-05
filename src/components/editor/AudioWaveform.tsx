import { useRef, useEffect, useState, useCallback } from 'react';
import { Upload, Music, Zap, Volume2, VolumeX, GripHorizontal, Minus, Plus, Flag, Trash2 } from 'lucide-react';
import { useProjectStore } from '@/store/useProjectStore';
import { EFFECT_LIBRARY } from '@/data/effectLibrary';
import { findEffectById } from '@/data/effectsLibraries/resolveEffect';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { AUDIO_SIGNED_URL_SECONDS } from '@/lib/persistence/audioRef';
import { useDragSession } from '@/lib/dragSession';
import { registerAudioClock, readMediaElement } from '@/lib/playback/audioClock';
import { reportAudioFailure, waveformPeaks } from '@/lib/playback/audioTrack';

function detectBPM(audioBuffer: AudioBuffer): number {
  const data = audioBuffer.getChannelData(0);
  const sampleRate = audioBuffer.sampleRate;
  const windowSize = Math.floor(sampleRate * 0.05);
  const energies: number[] = [];

  for (let i = 0; i < data.length - windowSize; i += windowSize) {
    let sum = 0;
    for (let j = i; j < i + windowSize; j++) {
      sum += data[j] * data[j];
    }
    energies.push(sum / windowSize);
  }

  const threshold = energies.reduce((a, b) => a + b, 0) / energies.length * 1.5;
  const peaks: number[] = [];
  for (let i = 1; i < energies.length - 1; i++) {
    if (energies[i] > threshold && energies[i] > energies[i - 1] && energies[i] > energies[i + 1]) {
      peaks.push(i);
    }
  }

  if (peaks.length < 2) return 120;

  const intervals: number[] = [];
  for (let i = 1; i < Math.min(peaks.length, 50); i++) {
    intervals.push(peaks[i] - peaks[i - 1]);
  }

  const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
  const secondsPerBeat = (avgInterval * windowSize) / sampleRate;
  let bpm = Math.round(60 / secondsPerBeat);

  while (bpm > 180) bpm /= 2;
  while (bpm < 60) bpm *= 2;

  return bpm;
}

function getBeats(bpm: number, duration: number): number[] {
  const interval = 60 / bpm;
  const beats: number[] = [];
  for (let t = 0; t < duration; t += interval) {
    beats.push(t);
  }
  return beats;
}

const MIN_HEIGHT = 36;
const MAX_HEIGHT = 200;
const HEIGHT_STEP = 24;

const CUE_COLORS = [
  'hsl(0, 85%, 60%)',    // red
  'hsl(45, 95%, 55%)',   // amber
  'hsl(120, 70%, 50%)',  // green
  'hsl(200, 90%, 55%)',  // blue
  'hsl(280, 80%, 60%)',  // purple
  'hsl(330, 85%, 58%)',  // pink
];

export default function AudioWaveform({ pixelsPerSecond }: { pixelsPerSecond: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const { user } = useAuth();
    const currentTime = useProjectStore(s => s.currentTime);
  const duration = useProjectStore(s => s.duration);
  const audioUrl = useProjectStore(s => s.audioUrl);
  const bpm = useProjectStore(s => s.bpm);
  const isPlaying = useProjectStore(s => s.isPlaying);
  const playbackSpeed = useProjectStore(s => s.playbackSpeed);
  const setAudioUrl = useProjectStore(s => s.setAudioUrl);
  const setBpm = useProjectStore(s => s.setBpm);
  const snapToBeat = useProjectStore(s => s.snapToBeat);
  const setSnapToBeat = useProjectStore(s => s.setSnapToBeat);
  const cueMarkers = useProjectStore(s => s.cueMarkers);
  const addCueMarker = useProjectStore(s => s.addCueMarker);
  const removeCueMarker = useProjectStore(s => s.removeCueMarker);

  const [waveform, setWaveform] = useState<{ data: Float32Array; seconds: number } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [beats, setBeats] = useState<number[]>([]);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.8);
  const [trackHeight, setTrackHeight] = useState(MIN_HEIGHT);
  const [isResizing, setIsResizing] = useState(false);

  const audioContextRef = useRef<AudioContext | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const resizeStartY = useRef(0);
  const resizeStartH = useRef(0);

  // Resize via drag handle
  const beginDrag = useDragSession();
  const onResizeStart = useCallback((e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    setIsResizing(true);
    resizeStartY.current = e.clientY;
    resizeStartH.current = trackHeight;
    beginDrag({
      move: (ev) => {
        const delta = resizeStartY.current - ev.clientY; // drag up = grow
        setTrackHeight(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, resizeStartH.current + delta)));
      },
      end: (reason) => {
        if (reason === 'escape') setTrackHeight(resizeStartH.current);
        setIsResizing(false);
      },
    });
  }, [trackHeight, beginDrag]);

  // +/- height buttons
  const shrink = useCallback(() => setTrackHeight(h => Math.max(MIN_HEIGHT, h - HEIGHT_STEP)), []);
  const grow = useCallback(() => setTrackHeight(h => Math.min(MAX_HEIGHT, h + HEIGHT_STEP)), []);

  // Create / configure <audio> element
  useEffect(() => {
    if (!audioUrl) return;
    const audio = new Audio(audioUrl);
    audio.preload = 'auto';
    audio.volume = muted ? 0 : volume;
    audio.playbackRate = playbackSpeed;
    audioRef.current = audio;

    const onError = () => reportAudioFailure('load', audio.error);
    audio.addEventListener('error', onError);
    const unregister = registerAudioClock({
      read: () => readMediaElement(audio),
      seek: (t) => { audio.currentTime = t; },
    });

    return () => {
      unregister();
      // Detach first: clearing src fires an 'error' that is not a real failure.
      audio.removeEventListener('error', onError);
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      audioRef.current = null;
    };
  }, [audioUrl]);

  // Sync volume / mute
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = muted ? 0 : volume;
  }, [muted, volume]);

  // Sync playback speed
  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = playbackSpeed;
  }, [playbackSpeed]);

  // Sync play / pause
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      if (Math.abs(audio.currentTime - currentTime) > 0.15) {
        audio.currentTime = currentTime;
      }
      audio.play().catch((err: unknown) => reportAudioFailure('play', err));
    } else {
      audio.pause();
    }
  }, [isPlaying]);

  // Sync seek (when user clicks timeline)
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || isPlaying) return;
    if (Math.abs(audio.currentTime - currentTime) > 0.15) {
      audio.currentTime = currentTime;
    }
  }, [currentTime, isPlaying]);

  // Fetch and decode the soundtrack once per URL. Zooming or changing the show
  // length only recomputes the waveform from the decoded buffer below.
  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  useEffect(() => {
    setAudioBuffer(null);
    setWaveform(null);
    if (!audioUrl) return;
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(audioUrl);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const arrayBuffer = await response.arrayBuffer();
        if (cancelled) return;
        if (!audioContextRef.current) audioContextRef.current = new AudioContext();
        const decoded = await audioContextRef.current.decodeAudioData(arrayBuffer);
        if (cancelled) return;

        // Fit the show to the soundtrack — only extend, never cut cues off.
        if (decoded.duration > 0) {
          const store = useProjectStore.getState();
          const maxItemEnd = store.timelineItems.reduce((max, item) => {
            const effect = findEffectById(item.effectId);
            return Math.max(max, item.startTime + (effect?.duration ?? 3));
          }, 0);
          store.setDuration(Math.ceil(Math.max(decoded.duration, maxItemEnd)));
        }
        const detectedBpm = detectBPM(decoded);
        setBpm(detectedBpm);
        setAudioBuffer(decoded);
        toast.success(`Áudio carregado · BPM: ${detectedBpm}`);
      } catch (err) {
        if (cancelled) return;
        // Same toast as the <audio> element's own error: one message per failure.
        reportAudioFailure('load', err);
      }
    })();
    return () => { cancelled = true; };
  }, [audioUrl, setBpm]);

  useEffect(() => {
    if (!audioBuffer) return;
    setWaveform({ data: waveformPeaks(audioBuffer, pixelsPerSecond), seconds: audioBuffer.duration });
  }, [audioBuffer, pixelsPerSecond]);

  useEffect(() => () => {
    audioContextRef.current?.close().catch(() => {});
    audioContextRef.current = null;
  }, []);

  useEffect(() => {
    if (bpm) setBeats(getBeats(bpm, duration));
  }, [bpm, duration]);

  // Draw waveform + beat markers + playhead
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = duration * pixelsPerSecond;
    const height = trackHeight;
    canvas.width = width;
    canvas.height = height;

    ctx.clearRect(0, 0, width, height);

    // Beat markers
    if (beats.length > 0) {
      beats.forEach((beat, idx) => {
        const x = beat * pixelsPerSecond;
        const isMeasure = idx % 4 === 0;
        ctx.strokeStyle = isMeasure ? 'hsla(24, 95%, 53%, 0.4)' : 'hsla(24, 95%, 53%, 0.15)';
        ctx.lineWidth = isMeasure ? 1.5 : 0.5;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();

        // Measure number
        if (isMeasure && pixelsPerSecond > 8) {
          ctx.fillStyle = 'hsla(24, 95%, 53%, 0.5)';
          ctx.font = '7px monospace';
          ctx.fillText(`${Math.floor(idx / 4) + 1}`, x + 2, 8);
        }
      });
    }

    // Waveform
    if (waveform) {
      const waveformData = waveform.data;
      const waveWidth = waveform.seconds * pixelsPerSecond;
      const mid = height / 2;
      // Gradient for waveform
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, 'hsla(207, 90%, 64%, 0.6)');
      grad.addColorStop(0.5, 'hsla(207, 90%, 54%, 0.8)');
      grad.addColorStop(1, 'hsla(207, 90%, 64%, 0.6)');
      ctx.fillStyle = grad;

      for (let i = 0; i < waveformData.length; i++) {
        const x = (i / waveformData.length) * waveWidth;
        const barHeight = waveformData[i] * height * 0.85;
        ctx.fillRect(x, mid - barHeight / 2, Math.max(1, waveWidth / waveformData.length - 0.5), barHeight);
      }

      // Played region overlay
      const playX = currentTime * pixelsPerSecond;
      ctx.fillStyle = 'hsla(207, 90%, 54%, 0.12)';
      ctx.fillRect(0, 0, playX, height);
    }

    // Cue markers
    cueMarkers.forEach((cue) => {
      const cx = cue.time * pixelsPerSecond;
      // Vertical line
      ctx.strokeStyle = cue.color;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, height);
      ctx.stroke();
      ctx.setLineDash([]);

      // Flag triangle at top
      ctx.fillStyle = cue.color;
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx + 8, 0);
      ctx.lineTo(cx + 8, 6);
      ctx.lineTo(cx + 2, 10);
      ctx.lineTo(cx, 10);
      ctx.closePath();
      ctx.fill();

      // Label
      if (trackHeight > 50) {
        ctx.fillStyle = cue.color;
        ctx.font = 'bold 8px monospace';
        ctx.fillText(cue.label, cx + 10, 8);
      }
    });

    // Playhead
    ctx.strokeStyle = 'hsl(207, 90%, 54%)';
    ctx.lineWidth = 2;
    const playX = currentTime * pixelsPerSecond;
    ctx.beginPath();
    ctx.moveTo(playX, 0);
    ctx.lineTo(playX, height);
    ctx.stroke();
  }, [waveform, beats, currentTime, duration, pixelsPerSecond, trackHeight, cueMarkers]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    setUploading(true);
    try {
      const path = `${user.id}/${Date.now()}_${file.name}`;
      const { error: uploadError } = await supabase.storage.from('audio').upload(path, file);
      if (uploadError) throw uploadError;

      const { data: signedData, error: signError } = await supabase.storage
        .from('audio')
        .createSignedUrl(path, AUDIO_SIGNED_URL_SECONDS);

      if (signError) throw signError;

      setAudioUrl(signedData.signedUrl);
      toast.success('Áudio enviado!');
    } catch (err: unknown) {
      console.error('Audio upload failed:', err);
      toast.error(err instanceof Error && err.message ? err.message : 'Erro no upload');
    } finally {
      setUploading(false);
    }
  };

  // Click on waveform to add cue marker (double-click)
  const handleWaveformDoubleClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const x = e.clientX - rect.left + container.scrollLeft;
    let time = x / pixelsPerSecond;

    // Snap to beat if enabled
    if (snapToBeat && bpm) {
      const beatInterval = 60 / bpm;
      time = Math.round(time / beatInterval) * beatInterval;
    }

    time = Math.max(0, Math.min(duration, time));

    const id = `cue-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const label = `C${cueMarkers.length + 1}`;
    const color = CUE_COLORS[cueMarkers.length % CUE_COLORS.length];

    addCueMarker({ id, time, label, color });
    toast.success(`Cue "${label}" @ ${time.toFixed(2)}s`);
  }, [pixelsPerSecond, snapToBeat, bpm, duration, cueMarkers.length, addCueMarker]);

  // Right-click on cue marker to remove
  const handleWaveformContextMenu = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const x = e.clientX - rect.left + container.scrollLeft;
    const clickTime = x / pixelsPerSecond;

    // Find nearest cue within 5px threshold
    const threshold = 5 / pixelsPerSecond;
    const nearest = cueMarkers.find(c => Math.abs(c.time - clickTime) < threshold);
    if (nearest) {
      e.preventDefault();
      removeCueMarker(nearest.id);
      toast(`Cue "${nearest.label}" removido`);
    }
  }, [pixelsPerSecond, cueMarkers, removeCueMarker]);

  const isExpanded = trackHeight > MIN_HEIGHT;

  return (
    <div className="flex border-b border-border/50 relative">
      {/* Resize drag handle — top edge */}
      <div
        className={cn(
          "absolute top-0 left-0 right-0 h-1.5 cursor-ns-resize touch-none z-10 group",
          "hover:bg-electric/20 transition-colors",
          isResizing && "bg-electric/30"
        )}
        onPointerDown={onResizeStart}
      >
        <div className="absolute left-1/2 -translate-x-1/2 top-0 opacity-0 group-hover:opacity-100 transition-opacity">
          <GripHorizontal className="h-3 w-3 text-electric/60" />
        </div>
      </div>

      <div
        className="w-28 flex-shrink-0 flex flex-col justify-center px-2 border-r border-border/50 bg-surface-1"
        style={{ height: `${trackHeight}px` }}
      >
        <div className="flex items-center gap-1 w-full">
          <Music className="h-3 w-3 text-electric flex-shrink-0" />
          <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider flex-1">Audio</span>

          {/* Volume toggle */}
          {audioUrl && (
            <button
              className="text-muted-foreground hover:text-foreground"
              onClick={() => setMuted(!muted)}
              title={muted ? 'Unmute' : 'Mute'}
            >
              {muted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
            </button>
          )}

          <label className="cursor-pointer">
            <Upload className="h-3 w-3 text-muted-foreground hover:text-primary" />
            <input type="file" accept="audio/*" className="hidden" onChange={handleUpload} disabled={uploading} />
          </label>

          {bpm && (
            <button
              className={cn(
                "text-[8px] font-mono-code px-1 py-0.5 rounded-sm border",
                snapToBeat
                  ? "bg-safety/20 text-safety border-safety/40"
                  : "bg-surface-2 text-muted-foreground border-border hover:text-safety"
              )}
              onClick={() => setSnapToBeat(!snapToBeat)}
              title="Snap to beat"
            >
              <Zap className="h-2.5 w-2.5" />
            </button>
          )}
        </div>

        {/* Height controls + BPM */}
        <div className="flex items-center gap-1 mt-1">
          {bpm && (
            <span className="text-[8px] font-mono-code text-safety">{bpm}</span>
          )}
          <div className="flex-1" />
          <button
            onClick={shrink}
            disabled={trackHeight <= MIN_HEIGHT}
            className="text-muted-foreground/50 hover:text-muted-foreground disabled:opacity-20"
            title="Reduzir altura"
          >
            <Minus className="h-2.5 w-2.5" />
          </button>
          <span className="text-[7px] font-mono-code text-muted-foreground/40 tabular-nums w-5 text-center">
            {trackHeight}
          </span>
          <button
            onClick={grow}
            disabled={trackHeight >= MAX_HEIGHT}
            className="text-muted-foreground/50 hover:text-muted-foreground disabled:opacity-20"
            title="Ampliar altura"
          >
            <Plus className="h-2.5 w-2.5" />
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        className="flex-1 relative bg-surface-0/50 overflow-hidden cursor-crosshair"
        style={{ height: `${trackHeight}px` }}
        onDoubleClick={handleWaveformDoubleClick}
        onContextMenu={handleWaveformContextMenu}
      >
        <canvas
          ref={canvasRef}
          className="w-full h-full"
          style={{ width: `${duration * pixelsPerSecond}px`, height: `${trackHeight}px` }}
        />

        {/* Cue marker tooltips (DOM overlay for hover) */}
        {cueMarkers.map((cue) => (
          <div
            key={cue.id}
            className="absolute top-0 group"
            style={{ left: `${cue.time * pixelsPerSecond}px`, width: '2px', height: '100%' }}
            title={`${cue.label} — ${cue.time.toFixed(2)}s (right-click to remove)`}
          >
            {/* Hover hitbox */}
            <div className="absolute -left-2 top-0 w-5 h-full cursor-pointer" />
          </div>
        ))}

        {!audioUrl && (
          <div className="absolute inset-0 flex items-center justify-center">
            <label className="cursor-pointer flex items-center gap-1 text-[10px] text-muted-foreground/50 hover:text-muted-foreground">
              <Upload className="h-3 w-3" />
              Upload MP3/WAV
              <input type="file" accept="audio/*" className="hidden" onChange={handleUpload} disabled={uploading} />
            </label>
          </div>
        )}

        {/* Cue count + Height indicator */}
        {isExpanded && (
          <div className="absolute right-1 top-1 flex items-center gap-2">
            {cueMarkers.length > 0 && (
              <span className="text-[7px] font-mono-code text-safety/60">
                <Flag className="h-2 w-2 inline mr-0.5" />{cueMarkers.length} cues
              </span>
            )}
            <span className="text-[7px] font-mono-code text-muted-foreground/30">
              {trackHeight}px
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
