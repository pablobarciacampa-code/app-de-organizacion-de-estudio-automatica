import { describe, expect, it } from 'vitest';
import { buildICS } from './exporters';
import { generatePlan } from '../planner/planner';
import { seedState } from '../planner/seed';

describe('exportar .ics', () => {
  const s = seedState();
  const ics = buildICS(generatePlan(s, '2026-12-18'), s);
  it('incluye los 4 exámenes con su hora', () => {
    expect(ics.match(/SUMMARY:EXAMEN/g)).toHaveLength(4);
    expect(ics).toContain('DTSTART;TZID=Europe/Madrid:20270114T150000');
  });
  it('ninguna línea pasa de 75 bytes', () => {
    for (const l of ics.split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
  });
});
