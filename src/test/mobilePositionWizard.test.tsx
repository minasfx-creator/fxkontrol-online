import React from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import Wizard from '../components/editor/AddPositionWizard';

const state = vi.hoisted(() => ({
  selectedPositionIds: [] as string[],
  setEditorMode: vi.fn(),
  removePosition: vi.fn(),
}));
vi.mock('@/store/useProjectStore', () => {
  const useProjectStore = (select: (s: typeof state) => unknown) => select(state);
  useProjectStore.getState = () => state;
  return { useProjectStore };
});
vi.mock('@/lib/haptics', () => ({ haptics: { tap: vi.fn(), select: vi.fn(), success: vi.fn(), toggle: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }));
vi.mock('@/data/effectLibrary', () => ({ EFFECT_LIBRARY: [] }));
vi.mock('@/data/effectsLibraries/resolveEffect', () => ({ findEffectById: () => undefined }));
vi.mock('@/store/useUndoStore', () => ({ useUndoStore: {} }));
vi.mock('../components/editor/AngleQuickEditor', () => ({ default: () => null }));

const place = (id: string, clamped = false) =>
  act(() => { window.dispatchEvent(new CustomEvent('position-placed', { detail: { id, clamped } })); });

beforeEach(() => {
  state.setEditorMode.mockClear();
  state.removePosition.mockClear();
});

it('exposes the map during placement, counts a placed point and exits placement mode', () => {
  const { container } = render(<Wizard open onClose={() => {}} />);
  expect(screen.queryByText('Efeito em Existente')).toBeNull();
  fireEvent.click(screen.getByText('Nova Posição Pyro'));
  expect(state.setEditorMode).toHaveBeenCalledWith('add-pyro');
  expect(container.querySelector('.absolute.inset-0.pointer-events-auto')).toBeNull();
  expect(document.body.dataset.fxkFocusFlow).toBe('placement');
  place('preview-point');
  expect(screen.getByText('Primeira posição!', { exact: false })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));
  expect(state.setEditorMode).toHaveBeenLastCalledWith('select');
});

it('places at the crosshair, explains clamped/missed taps and undoes the last placement', () => {
  const centerSpy = vi.fn();
  window.addEventListener('position-place-center', centerSpy);
  const { unmount } = render(<Wizard open onClose={() => {}} />);
  fireEvent.click(screen.getByText('Nova Posição Pyro'));

  fireEvent.click(screen.getByRole('button', { name: /Na mira/ }));
  expect(centerSpy).toHaveBeenCalledTimes(1);

  act(() => { window.dispatchEvent(new Event('position-place-missed')); });
  expect(screen.getByText(/Toque no chão \(área verde\)/)).toBeTruthy();

  place('a');
  place('b', true);
  expect(screen.getByText(/acima do horizonte/)).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: /Desfazer última/ }));
  expect(state.removePosition).toHaveBeenCalledWith('b');
  expect(screen.getByText('1 posição criada')).toBeTruthy();

  unmount();
  expect(document.body.dataset.fxkFocusFlow).toBeUndefined();
  window.removeEventListener('position-place-center', centerSpy);
});

it('shows a combo badge for rapid consecutive placements', () => {
  render(<Wizard open onClose={() => {}} />);
  fireEvent.click(screen.getByText('Nova Posição Pyro'));
  place('1'); place('2'); place('3');
  expect(screen.getByText('x3')).toBeTruthy();
});
