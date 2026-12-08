import { useState, useEffect } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  Kanban,
  FileSpreadsheet,
  FileSignature,
  BadgeDollarSign,
  Globe,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  Settings, PanelLeftClose, PanelLeftOpen, ExternalLink
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Layout() {
  const { perfil, agencia, rol, cerrarSesion, tienePermiso, preferencias, guardarPreferencias } = useAuth();
  const [menuAbierto, setMenuAbierto] = useState(false);
  const navigate = useNavigate();
  const [sistemaOscuro,setSistemaOscuro]=useState(()=>window.matchMedia('(prefers-color-scheme: dark)').matches);
  const [errorMenu,setErrorMenu]=useState('');
  const [ocupado,setOcupado]=useState(false);
  useEffect(()=>{const mq=window.matchMedia('(prefers-color-scheme: dark)');const fn=e=>setSistemaOscuro(e.matches);mq.addEventListener('change',fn);return()=>mq.removeEventListener('change',fn);},[]);
  const oscuro=preferencias.tema==='oscuro'||(preferencias.tema==='sistema'&&sistemaOscuro);
  const contraido=preferencias.menu_contraido;
  const alternar=async()=>{setOcupado(true);setErrorMenu('');try{await guardarPreferencias({menu_contraido:!contraido});}catch(e){setErrorMenu(e.message);}finally{setOcupado(false);}};

  const handleLogout = async () => {
    await cerrarSesion();
    navigate('/login');
  };

  const navegacion = [
    {
      nombre: 'Dashboard BI',
      ruta: '/dashboard',
      icono: LayoutDashboard,
      visible: true,
    },
    {
      nombre: 'Inmuebles',
      ruta: '/inmuebles',
      icono: Building2,
      visible: true,
    },
    {
      nombre: 'Prospectos Kanban',
      ruta: '/prospectos',
      icono: Kanban,
      visible: true,
    },

    {
      nombre: 'Gestión Documental',
      ruta: '/contratos',
      icono: FileSignature,
      visible: true,
    },
    {
      nombre: 'Gestión Financiera',
      ruta: '/finanzas',
      icono: BadgeDollarSign,
      visible: true,
    },
    {
      nombre: 'Portal Web Público',
      ruta: '/configuracion-portal',
      icono: Globe,
      visible: tienePermiso('configurar_portal_web'),
    },
    {
      nombre: 'Usuarios y Roles',
      ruta: '/usuarios-roles',
      icono: ShieldCheck,
      visible: tienePermiso('gestionar_usuarios_roles'),
    },
    {nombre:"Configuración",ruta:"/configuracion",icono:Settings,visible:true},
  ].filter((item) => item.visible);

  return (
    <div className="inmo-admin h-dvh overflow-hidden bg-slate-100 flex" data-theme={oscuro?"oscuro":"claro"} data-density={preferencias.densidad_tablas} style={{"--inmo-accent":preferencias.color_acento}}>
      {/* Overlay móvil */}
      {menuAbierto && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-20 lg:hidden"
          onClick={() => setMenuAbierto(false)}
        />
      )}

      {/* Sidebar con estilo corporativo fijo para el panel interno */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-30 w-64 ${contraido?"lg:w-20 inmo-collapsed":"lg:w-64"} shrink-0 h-full bg-slate-900 text-white flex flex-col transition-transform duration-200 ${
          menuAbierto ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3 overflow-hidden">
            {agencia?.logo_administrativo_url ? (
              <img
                src={agencia.logo_administrativo_url}
                alt={agencia.nombre_administrativo || agencia.nombre}
                className="w-9 h-9 rounded-lg object-contain bg-white p-0.5 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-lg bg-slate-800 flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5 text-blue-400" />
              </div>
            )}
            <div className="truncate inmo-sidebar-label">
              <p className="font-bold text-sm truncate">{agencia?.nombre_administrativo || agencia?.nombre || 'InmoFlow'}</p>
              <span className="text-xs text-slate-400 block truncate">{rol?.nombre}</span>
            </div>
          </div>
          <button
            type="button"
            aria-label="Cerrar menú de navegación"
            onClick={() => setMenuAbierto(false)}
            className="lg:hidden text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav aria-label="Navegación principal" className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navegacion.map((item) => {
            const Icono = item.icono;
            return (
              <NavLink
                key={item.ruta}
                to={item.ruta}
                title={item.nombre}
                aria-label={item.nombre}
                onClick={() => setMenuAbierto(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`
                }
              >
                <Icono className="w-4 h-4 shrink-0" />
                <span className="inmo-sidebar-label">{item.nombre}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-3">
          {agencia?.slug && (
            <a
              href={`/p/${agencia.slug}`} title="Ver Portal Público" aria-label="Ver Portal Público"
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition"
            >
              <span className="inmo-sidebar-label">Ver Portal Público</span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
            </a>
          )}

          <div className="flex items-center justify-between pt-1">
            <div className="truncate pr-2 inmo-sidebar-label">
              <p className="text-xs font-semibold text-white truncate">
                {perfil?.nombre_completo}
              </p>
              <p className="text-[11px] text-slate-400">Sesión activa</p>
            </div>
            <button
              type="button"
              aria-label="Cerrar sesión"
              onClick={handleLogout}
              title="Cerrar sesión"
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Contenedor Principal */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        <header className="bg-white border-b border-slate-200 px-4 lg:px-8 h-16 shrink-0 flex items-center justify-between z-10">
          <button
            type="button"
            aria-label="Abrir menú de navegación"
            aria-expanded={menuAbierto}
            onClick={() => setMenuAbierto(true)}
            className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
          >
            <Menu className="w-6 h-6" />
          </button>

          <button type="button" disabled={ocupado} onClick={alternar} title="Contraer o expandir menú" aria-label="Contraer o expandir menú" className="hidden lg:block p-2 rounded-lg text-slate-600 hover:bg-slate-100">{contraido?<PanelLeftOpen size={20}/>:<PanelLeftClose size={20}/>}</button>
          <div className="text-sm text-slate-500 hidden sm:block">
            Entorno Operativo •{' '}
            <span className="font-medium text-slate-800">{agencia?.nombre_administrativo || agencia?.nombre}</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
              {rol?.nombre}
            </span>
          </div>
        </header>

        {errorMenu && <p role="alert" className="p-2 text-red-700">{errorMenu}</p>}
        <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
          <div className="p-4 lg:p-8 max-w-7xl w-full mx-auto"><Outlet /></div>
        </main>
      </div>
    </div>
  );
}