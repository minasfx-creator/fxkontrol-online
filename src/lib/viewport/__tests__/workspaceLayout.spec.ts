import { describe, it, expect } from 'vitest';
import { fitWorkspaceRect, sanitizeWorkspacePanels } from '../workspaceLayout';
describe('workspace layout', () => {
  it('preserves valid window geometry', () => {
    const rect = { x: 20, y: 10, width: 350, height: 300 };
    expect(fitWorkspaceRect(rect, 900, 600)).toEqual(rect);
  });
  it('keeps windows inside the editor on smaller screens', () => {
    expect(fitWorkspaceRect({ x: 700, y: 500, width: 900, height: 800 }, 600, 400)).toEqual({x:0,y:0,width:600,height:400});
  });
  it('handles corrupt stored geometry', () => {
    expect(fitWorkspaceRect({ x: NaN, y: Infinity, width: -5, height: NaN }, 800, 500)).toEqual({x:0,y:0,width:260,height:420});
  });
  it('restores only supported unique visual panels', () => {
    expect(sanitizeWorkspacePanels(['library','scene','library','unknown',null])).toEqual(['library','scene']);
    expect(sanitizeWorkspacePanels(null)).toEqual([]);
  });
});
