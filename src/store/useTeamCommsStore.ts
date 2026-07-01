/**
 * useTeamCommsStore — Lightweight local broadcast bus for operator/safety/pilot chat.
 * READ-ONLY comms surface: does NOT touch CommandBus / SafetyStateMachine.
 * Ring buffer 60 messages, persisted per-session (not across reload — comms are ephemeral).
 */
import { create } from 'zustand';

export type Channel = 'ops' | 'safety' | 'pilot' | 'all';
export type Priority = 'info' | 'warn' | 'alert';

export interface TeamMessage {
  id: string;
  ts: number;
  author: string;
  channel: Channel;
  priority: Priority;
  text: string;
}

interface State {
  messages: TeamMessage[];
  operatorName: string;
  activeChannel: Channel;
  setOperatorName: (n: string) => void;
  setActiveChannel: (c: Channel) => void;
  post: (text: string, opts?: { channel?: Channel; priority?: Priority; author?: string }) => void;
  clear: () => void;
}

const CAP = 60;

export const useTeamCommsStore = create<State>((set, get) => ({
  messages: [
    { id: 'sys-0', ts: Date.now(), author: 'SYSTEM', channel: 'all', priority: 'info', text: 'Canal aberto. Broadcast é local (não sai da estação).' },
  ],
  operatorName: 'OP-01',
  activeChannel: 'all',
  setOperatorName: (n) => set({ operatorName: n.slice(0, 12) || 'OP-01' }),
  setActiveChannel: (c) => set({ activeChannel: c }),
  post: (text, opts = {}) => {
    const t = text.trim();
    if (!t) return;
    const msg: TeamMessage = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ts: Date.now(),
      author: opts.author ?? get().operatorName,
      channel: opts.channel ?? get().activeChannel,
      priority: opts.priority ?? 'info',
      text: t.slice(0, 240),
    };
    set((s) => ({ messages: [...s.messages.slice(-(CAP - 1)), msg] }));
  },
  clear: () => set({ messages: [] }),
}));

export const CHANNELS: { id: Channel; label: string; color: string }[] = [
  { id: 'all',    label: 'ALL',    color: 'hsl(var(--muted-foreground))' },
  { id: 'ops',    label: 'OPS',    color: 'hsl(190 70% 58%)' },
  { id: 'safety', label: 'SAFETY', color: 'hsl(32 100% 60%)' },
  { id: 'pilot',  label: 'PILOT',  color: 'hsl(140 60% 55%)' },
];
