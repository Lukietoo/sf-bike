import { describe, expect, it } from 'vitest';
import { parseTileAccess } from '../src/ui/apiKey';

describe('tile provider credentials', () => {
  it('preserves an explicit provider and trims the access value', () => {
    expect(parseTileAccess('{"key":" sample-ion ","provider":"cesium"}')).toEqual({ key: 'sample-ion', provider: 'cesium' });
    expect(parseTileAccess('{"key":" sample-google ","provider":"google"}')).toEqual({ key: 'sample-google', provider: 'google' });
  });

  it('rejects unknown providers, missing or blank credentials and malformed storage', () => {
    for (const value of [null, '', 'bad JSON', 'null', '{}', '{"provider":"cesium","key":2}', '{"provider":"google","key":"  "}', '{"provider":"other","key":"sample"}']) {
      expect(parseTileAccess(value)).toBeNull();
    }
  });
});
