import { describe, expect, it } from 'vitest';
import { somarMinutos } from './grade';

describe('grade', () => {
  it('soma minutos', () => {
    expect(somarMinutos('07:30', 50)).toBe('08:20');
    expect(somarMinutos('23:40', 30)).toBe('00:10');
  });
});
