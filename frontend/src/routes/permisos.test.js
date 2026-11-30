import { describe, expect, it } from 'vitest';
import { menuPara } from './menu.js';
import { puede, rutaInicio, rutaPermitida } from './permisos.js';

describe('permisos', () => {
  it('rutaInicio por rol', () => {
    expect(rutaInicio('SUPER_ADMIN')).toBe('/plataforma');
    expect(rutaInicio('ADMIN_AGENCIA')).toBe('/panel');
    expect(rutaInicio('AGENTE')).toBe('/panel');
  });

  it('puede(): matriz de acciones', () => {
    expect(puede({ rol: 'ADMIN_AGENCIA' }, 'clientes.eliminar')).toBe(true);
    expect(puede({ rol: 'AGENTE' }, 'clientes.eliminar')).toBe(false);
    expect(puede('AGENTE', 'clientes.escribir')).toBe(true);
    expect(puede('AGENTE', 'paquetes.escribir')).toBe(false);
    expect(puede('ADMIN_AGENCIA', 'paquetes.escribir')).toBe(true);
    expect(puede('AGENTE', 'reservas.completar')).toBe(false);
    expect(puede('ADMIN_AGENCIA', 'reservas.completar')).toBe(true);
    expect(puede('AGENTE', 'usuarios.gestionar')).toBe(false);
    expect(puede('SUPER_ADMIN', 'clientes.escribir')).toBe(false);
    expect(puede('SUPER_ADMIN', 'plataforma.gestionar')).toBe(true);
    expect(puede(null, 'perfil.ver')).toBe(false);
    expect(puede('AGENTE', 'accion.inexistente')).toBe(false);
  });

  it('rutaPermitida(): respeta roles y patrones con parámetros', () => {
    expect(rutaPermitida('AGENTE', '/reservas/12/editar')).toBe(true);
    expect(rutaPermitida('AGENTE', '/usuarios')).toBe(false);
    expect(rutaPermitida('ADMIN_AGENCIA', '/usuarios')).toBe(true);
    expect(rutaPermitida('SUPER_ADMIN', '/plataforma/agencias/3')).toBe(true);
    expect(rutaPermitida('ADMIN_AGENCIA', '/plataforma')).toBe(false);
    expect(rutaPermitida('SUPER_ADMIN', '/panel')).toBe(false);
    expect(rutaPermitida('AGENTE', '/perfil')).toBe(true);
    expect(rutaPermitida('AGENTE', '/')).toBe(false);
  });
});

describe('menu', () => {
  const textos = (rol) => menuPara(rol).map((i) => i.texto);

  it('SUPER_ADMIN', () => {
    expect(textos('SUPER_ADMIN')).toEqual(['Panel de plataforma', 'Agencias', 'Planes', 'Mi perfil']);
  });
  it('ADMIN_AGENCIA', () => {
    expect(textos('ADMIN_AGENCIA')).toEqual(['Panel', 'Reservas', 'Clientes', 'Paquetes', 'Salidas', 'Usuarios', 'Mi agencia', 'Mi perfil']);
  });
  it('AGENTE', () => {
    expect(textos('AGENTE')).toEqual(['Panel', 'Mis reservas', 'Clientes', 'Paquetes', 'Salidas', 'Mi perfil']);
    expect(menuPara('AGENTE').find((i) => i.texto === 'Mis reservas').a).toBe('/reservas');
  });
  it('rol desconocido: vacío', () => {
    expect(menuPara(undefined)).toEqual([]);
  });
});
