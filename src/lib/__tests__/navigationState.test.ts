import { describe, expect, it } from 'vitest';
import {
  buildAdminSearch,
  buildPublicSearch,
  parseAdminTab,
  parsePublicNavState,
} from '../navigationState';

describe('navigationState', () => {
  it('parses and builds public navigation URLs while preserving demo params', () => {
    expect(parsePublicNavState('', false)).toEqual({
      surface: 'bio',
      appTab: 'home',
      bookingStep: 'services',
    });
    expect(parsePublicNavState('', true)).toEqual({
      surface: 'app',
      appTab: 'home',
      bookingStep: 'services',
    });

    const bookSearch = buildPublicSearch('?nicho=cilios&nome=Studio', {
      surface: 'app',
      appTab: 'book',
      bookingStep: 'datetime',
    });
    expect(bookSearch).toBe('?nicho=cilios&nome=Studio&aba=agendar&tab=book&passo=data');
    expect(parsePublicNavState(bookSearch, false)).toEqual({
      surface: 'app',
      appTab: 'book',
      bookingStep: 'datetime',
    });

    const backToBio = buildPublicSearch(bookSearch, { surface: 'bio' });
    expect(backToBio).toBe('?nicho=cilios&nome=Studio&aba=bio');
  });

  it('parses and builds admin tab URLs cleanly', () => {
    expect(parseAdminTab('')).toBe('agenda');
    expect(parseAdminTab('?tab=horarios')).toBe('horarios');
    expect(parseAdminTab('?tab=caixa')).toBe('caixa');
    expect(parseAdminTab('?tab=invalida')).toBe('agenda');

    expect(buildAdminSearch('?aba=bio', 'servicos')).toBe('?tab=servicos');
    expect(buildAdminSearch('', 'caixa')).toBe('?tab=caixa');
    expect(buildAdminSearch('?tab=servicos&nicho=unhas', 'agenda')).toBe('?nicho=unhas');
  });
});
