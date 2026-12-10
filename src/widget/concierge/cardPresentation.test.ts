import { describe, expect, it } from 'vitest';
import { cardKey, dealershipVariants } from './cardPresentation';
import type { Card, UiMessage } from './types';

const dealer = (storeId: string, keys: string[]): Card => ({
    kind: 'dealership',
    storeId,
    name: storeId,
    sideOfTown: 'North Side',
    brands: ['Jeep'],
    address: '5950 N Western Ave',
    focus: 'inventory',
    note: 'Links open the store website.',
    links: keys.map((key) => ({ key, label: key, url: `https://example.com/${key}` })),
});
const ai = (id: string, cards: Card[] = []): UiMessage => ({ id, role: 'assistant', author: 'ai', text: 't', cards, at: 0 });
const user = (id: string): UiMessage => ({ id, role: 'user', text: 'q', at: 0 });

const INV = ['used', 'cpo', 'new', 'call', 'directions'];
const CONTACT = ['directions', 'call', 'contact', 'website', 'new'];

describe('dealership card presentation', () => {
  it('shows the store card in full the first time', () => {
    const v = dealershipVariants([user('u1'), ai('a1', [dealer('jeep-north', INV)])]);
    expect(v.get(cardKey('a1', 0))).toBe('full');
  });

  it('hides an identical card on the very next reply (the reported repetition)', () => {
    const v = dealershipVariants([ai('a1', [dealer('jeep-north', INV)]), user('u2'), ai('a2', [dealer('jeep-north', INV)])]);
    expect(v.get(cardKey('a2', 0))).toBe('hidden');
  });

  it('keeps new actions one tap away as a compact row', () => {
    const v = dealershipVariants([ai('a1', [dealer('jeep-north', INV)]), ai('a2', [dealer('jeep-north', CONTACT)])]);
    expect(v.get(cardKey('a2', 0))).toBe('compact');
  });

  it('compacts the same buttons when they come back after a reply without them', () => {
    const v = dealershipVariants([ai('a1', [dealer('s', INV)]), ai('a2'), ai('a3', [dealer('s', INV)])]);
    expect(v.get(cardKey('a3', 0))).toBe('compact');
  });

  it('introduces each store in full on the group site', () => {
    const v = dealershipVariants([ai('a1', [dealer('jeep-north', INV), dealer('cdjr-south', INV)])]);
    expect(v.get(cardKey('a1', 0))).toBe('full');
    expect(v.get(cardKey('a1', 1))).toBe('full');
  });

  it('never collapses one store into another', () => {
    const v = dealershipVariants([ai('a1', [dealer('jeep-north', INV)]), ai('a2', [dealer('cdjr-south', INV)])]);
    expect(v.get(cardKey('a2', 0))).toBe('full');
  });

  it('leaves other card kinds alone', () => {
    const v = dealershipVariants([ai('a1', [{ kind: 'handoff', state: 'queued' } as Card])]);
    expect(v.size).toBe(0);
  });
});

describe('dealership card presentation — changed details', () => {
  it('a changed phone or URL under the same button is never hidden', () => {
    const a = dealer('s', ['call']);
    const b: Card = { ...(dealer('s', ['call']) as Extract<Card, { kind: 'dealership' }>), links: [{ key: 'call', label: 'Call', url: 'tel:+17730000000' }] };
    const v = dealershipVariants([ai('a1', [a]), ai('a2', [b])]);
    expect(v.get(cardKey('a2', 0))).toBe('compact');
  });
});
