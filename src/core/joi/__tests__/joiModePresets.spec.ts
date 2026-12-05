import { describe, it, expect } from 'vitest';
import { JOI_MODE_PRESETS } from '../joiModes';

describe('Joi quick presets', () => {
  it('lists each preset once per mode', () => {
    const keys = JOI_MODE_PRESETS.map((p) => `${p.mode}:${p.label}`);
    expect(keys.filter((k, i) => keys.indexOf(k) !== i)).toEqual([]);
  });
});
