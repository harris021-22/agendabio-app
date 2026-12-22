import { describe, expect, it } from 'vitest';
import { parseTenantLocation } from '../tenant';

describe('tenant resolver priority', () => {
  it('resolves custom domain public and admin before slug', () => {
    expect(parseTenantLocation('studiocliente.com.br', '/', '')).toEqual({
      kind: 'custom_domain',
      hostname: 'studiocliente.com.br',
      mode: 'public',
    });

    expect(parseTenantLocation('studiocliente.com.br', '/admin', '')).toEqual({
      kind: 'custom_domain',
      hostname: 'studiocliente.com.br',
      mode: 'admin',
    });
  });

  it('resolves demo routes with nome and nicho presets', () => {
    expect(
      parseTenantLocation('agendanabio.app.br', '/demo', '?nome=Studio+Exemplo&nicho=barbearia')
    ).toEqual({
      kind: 'demo',
      nome: 'Studio Exemplo',
      nicho: 'barbearia',
      mode: 'public',
    });

    expect(
      parseTenantLocation('localhost', '/demo/admin', '?nicho=unhas')
    ).toEqual({
      kind: 'demo',
      nome: '',
      nicho: 'unhas',
      mode: 'admin',
    });

    expect(
      parseTenantLocation('localhost', '/demo/apresentacao', '?nome=Studio+Luana&nicho=cilios')
    ).toEqual({
      kind: 'demo',
      nome: 'Studio Luana',
      nicho: 'cilios',
      mode: 'present',
    });
  });

  it('resolves slug public and admin routes on main domain', () => {
    expect(parseTenantLocation('agendanabio.app.br', '/studio-brenda-cristina', '')).toEqual({
      kind: 'slug',
      slug: 'studio-brenda-cristina',
      mode: 'public',
    });

    expect(
      parseTenantLocation('agendanabio.app.br', '/studio-brenda-cristina/admin', '')
    ).toEqual({
      kind: 'slug',
      slug: 'studio-brenda-cristina',
      mode: 'admin',
    });
  });

  it('resolves landing page on main domain root', () => {
    expect(parseTenantLocation('agendabio.app.br', '/', '')).toEqual({
      kind: 'landing',
    });
    expect(parseTenantLocation('www.agendabio.app.br', '/studiogabrielacordeiro', '')).toEqual({
      kind: 'slug',
      slug: 'studiogabrielacordeiro',
      mode: 'public',
    });
    expect(parseTenantLocation('agendanabio.app.br', '/', '')).toEqual({
      kind: 'landing',
    });
    expect(parseTenantLocation('bio.hrwebdesign.com.br', '/', '')).toEqual({
      kind: 'landing',
    });
    expect(parseTenantLocation('bio.hrwebdesign.com.br', '/demo', '?nicho=unhas')).toEqual({
      kind: 'demo',
      nome: '',
      nicho: 'unhas',
      mode: 'public',
    });
  });

  it('resolves /master as super_admin on main and local domains only', () => {
    expect(parseTenantLocation('agendabio.app.br', '/master', '')).toEqual({
      kind: 'super_admin',
    });
    expect(parseTenantLocation('www.agendabio.app.br', '/master/', '')).toEqual({
      kind: 'super_admin',
    });
    expect(parseTenantLocation('localhost', '/master', '')).toEqual({
      kind: 'super_admin',
    });
    expect(parseTenantLocation('studiocliente.com.br', '/master', '')).toEqual({
      kind: 'custom_domain',
      hostname: 'studiocliente.com.br',
      mode: 'public',
    });
  });

  it('parses optional custom colors in demo query params', () => {
    expect(
      parseTenantLocation(
        'localhost',
        '/demo',
        '?nome=Espa%C3%A7o+Aura&nicho=estetica&primaria=%2328525C&secundaria=%23EBF1F3&fundo=%23F7F9FA'
      )
    ).toEqual({
      kind: 'demo',
      nome: 'Espaço Aura',
      nicho: 'estetica',
      cores: {
        primaria: '#28525C',
        secundaria: '#EBF1F3',
        fundo: '#F7F9FA',
      },
      mode: 'public',
    });
  });
});
