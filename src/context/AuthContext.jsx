
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { supabase } from '../lib/supabaseClient';

export const PREFERENCIAS_BASE = {tema:'claro',color_acento:'#2563EB',menu_contraido:false,densidad_tablas:'comoda',modulo_inicio:'dashboard'};
const AuthContext = createContext({});

const ALIAS_PERMISOS = {
  dashboard_global: 'ver_dashboard_global',
  inmuebles_global: 'ver_todos_inmuebles',
  prospectos_global: 'ver_todos_prospectos',
  comisiones_global: 'ver_todas_comisiones',
  finanzas_global: 'ver_todas_comisiones',
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [perfil, setPerfil] = useState(null);
  const [preferencias, setPreferencias] = useState(PREFERENCIAS_BASE);
  const [errorPreferencias, setErrorPreferencias] = useState('');
  const [loading, setLoading] = useState(true);

  const usuarioActualRef = useRef(null);
  const solicitudRef = useRef(0);
  const revisionPreferencias = useRef(0);

  const cargarPerfilCompleto = async (userId) => {
    const solicitud = ++solicitudRef.current;
    const revision = revisionPreferencias.current;

    try {
      const { data, error } = await supabase
        .from('perfiles')
        .select(`
          id,
          nombre_completo,
          telefono,
          activo,
          agencia:agencias (
            id,
            nombre,
            slug,
            logo_url,
            color_primario,
            color_secundario,
            texto_banner,
            configuracion_portal,
            telefono_contacto,
            correo_contacto,
            nombre_administrativo, logo_administrativo_url, correo_administrativo, telefono_administrativo,
            etapas_kanban
          ),
          rol:roles!perfiles_rol_agencia_fkey (
            id,
            nombre,
            permisos
          )
        `)
        .eq('id', userId)
        .single();

      if (error) throw error;
      const pref = await supabase.from('preferencias_usuario').select('tema,color_acento,menu_contraido,densidad_tablas,modulo_inicio').eq('usuario_id',userId).maybeSingle();
      if (solicitud === solicitudRef.current && usuarioActualRef.current === userId) {
        setErrorPreferencias(pref.error?.message || '');
        if (!pref.error && revision === revisionPreferencias.current) setPreferencias({...PREFERENCIAS_BASE,...pref.data});
      }

      if (
        solicitud === solicitudRef.current &&
        usuarioActualRef.current === userId
      ) {
        setPerfil(data?.activo === true && data?.agencia?.id && data?.rol?.id ? data : null);
      }
    } catch (err) {
      if (
        solicitud === solicitudRef.current &&
        usuarioActualRef.current === userId
      ) {
        console.error(
          'Error al cargar el perfil operativo:',
          err.message
        );

        setPerfil(null);
      }
    } finally {
      if (
        solicitud === solicitudRef.current &&
        usuarioActualRef.current === userId
      ) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    let activo = true;
    let temporizador;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!activo) return;

      const nuevoUsuario = session?.user ?? null;
      const nuevoId = nuevoUsuario?.id ?? null;

      setUser(nuevoUsuario);

      if (!nuevoUsuario) {
        clearTimeout(temporizador);
        solicitudRef.current += 1;
        usuarioActualRef.current = null;

        setPerfil(null);
        setLoading(false);
        return;
      }

      const cambioUsuario =
        usuarioActualRef.current !== nuevoId;

      if (event === 'INITIAL_SESSION' || cambioUsuario) {
        clearTimeout(temporizador);

        solicitudRef.current += 1;
        usuarioActualRef.current = nuevoId;

        setPerfil(null);
        setPreferencias(PREFERENCIAS_BASE);
        setErrorPreferencias('');
        setLoading(true);

        temporizador = setTimeout(() => {
          if (
            activo &&
            usuarioActualRef.current === nuevoId
          ) {
            cargarPerfilCompleto(nuevoId);
          }
        }, 0);
      }
    });

    return () => {
      activo = false;
      clearTimeout(temporizador);
      solicitudRef.current += 1;
      usuarioActualRef.current = null;
      subscription.unsubscribe();
    };
  }, []);

  // Revalidar permisos al regresar a la aplicación y periódicamente.
  useEffect(() => {
    if (!user?.id) return;
    const verificar = () => {
      if (usuarioActualRef.current === user.id) cargarPerfilCompleto(user.id);
    };
    window.addEventListener('focus', verificar);
    const intervalo = setInterval(verificar, 30000);
    return () => {
      window.removeEventListener('focus', verificar);
      clearInterval(intervalo);
    };
  }, [user?.id]);

  const iniciarSesion = async (email, password) => {
    const { data, error } =
      await supabase.auth.signInWithPassword({
        email,
        password,
      });

    if (error) throw error;

    return data;
  };

  const cerrarSesion = async () => {
    const { error } = await supabase.auth.signOut();

    if (error) throw error;

    solicitudRef.current += 1;
    usuarioActualRef.current = null;

    setUser(null);
    setPerfil(null);
    setLoading(false);
  };

  const tienePermiso = (clavePermiso) => {
    if (perfil?.activo !== true || !perfil?.agencia?.id || !perfil?.rol?.permisos) {
      return false;
    }

    const claveOficial =
      ALIAS_PERMISOS[clavePermiso] || clavePermiso;

    return perfil.rol.permisos[claveOficial] === true;
  };

  const recargarPerfil = async () => {
    const userId = usuarioActualRef.current;

    if (userId) {
      await cargarPerfilCompleto(userId);
    }
  };

  const guardarPreferencias = async (cambios) => {
    const id = usuarioActualRef.current;
    if (!id || perfil?.id !== id || perfil?.activo !== true) throw new Error('Sesión no habilitada');
    const siguiente = {...preferencias,...cambios};
    const {data,error} = await supabase.from('preferencias_usuario').upsert({...siguiente,usuario_id:id}).select('tema,color_acento,menu_contraido,densidad_tablas,modulo_inicio').single();
    if (error) throw error;
    if (usuarioActualRef.current === id) { revisionPreferencias.current++; setPreferencias(data); setErrorPreferencias(''); }
  };
  return (
    <AuthContext.Provider
      value={{
        user,
        perfil,
        agencia: perfil?.agencia || null,
        rol: perfil?.rol || null,
        loading,
        iniciarSesion,
        cerrarSesion,
        tienePermiso,
        recargarPerfil, preferencias, guardarPreferencias, errorPreferencias,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
