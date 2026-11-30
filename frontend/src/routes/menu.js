// Ítems del menú lateral por rol. `icono` es el nombre de un icono de components/ui/Icono.jsx.
import { SUPER_ADMIN, ADMIN_AGENCIA, AGENTE } from './permisos.js';

const MENUS = {
  [SUPER_ADMIN]: [
    { texto: 'Panel de plataforma', a: '/plataforma', icono: 'panel', fin: true },
    { texto: 'Agencias', a: '/plataforma/agencias', icono: 'agencia' },
    { texto: 'Planes', a: '/plataforma/planes', icono: 'planes' },
    { texto: 'Mi perfil', a: '/perfil', icono: 'perfil' },
  ],
  [ADMIN_AGENCIA]: [
    { texto: 'Panel', a: '/panel', icono: 'panel' },
    { texto: 'Reservas', a: '/reservas', icono: 'reservas' },
    { texto: 'Clientes', a: '/clientes', icono: 'clientes' },
    { texto: 'Paquetes', a: '/paquetes', icono: 'paquetes' },
    { texto: 'Salidas', a: '/salidas', icono: 'salidas' },
    { texto: 'Usuarios', a: '/usuarios', icono: 'usuarios' },
    { texto: 'Mi agencia', a: '/mi-agencia', icono: 'agencia' },
    { texto: 'Mi perfil', a: '/perfil', icono: 'perfil' },
  ],
  [AGENTE]: [
    { texto: 'Panel', a: '/panel', icono: 'panel' },
    { texto: 'Mis reservas', a: '/reservas', icono: 'reservas' },
    { texto: 'Clientes', a: '/clientes', icono: 'clientes' },
    { texto: 'Paquetes', a: '/paquetes', icono: 'paquetes' },
    { texto: 'Salidas', a: '/salidas', icono: 'salidas' },
    { texto: 'Mi perfil', a: '/perfil', icono: 'perfil' },
  ],
};

export function menuPara(rol) {
  return MENUS[rol] ?? [];
}
