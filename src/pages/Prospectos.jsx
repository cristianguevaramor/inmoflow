import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Kanban,
  Plus,
  Search,
  Settings,
  Phone,
  Mail,
  Building2,
  MessageSquare,
  X,
  Send,
  Clock,
  Loader2,
  UserCheck,
} from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from '../context/AuthContext';

const ETAPAS_DEFAULT = [
  { id: 'nuevo', nombre: '1. Nuevo prospecto' },
  { id: 'visita', nombre: '2. Visita / Estudio' },
  { id: 'borrador', nombre: '3. Contrato borrador' },
  { id: 'cerrado', nombre: '4. Cerrado / Firmado' },
];

export default function Prospectos() {
  const { agencia, perfil, recargarPerfil, tienePermiso } = useAuth();

  const global = tienePermiso('ver_todos_prospectos');
  const puedeEliminar = global && tienePermiso('gestionar_usuarios_roles');
  const [vistaArchivo, setVistaArchivo] = useState(false);
  const [accionArchivo, setAccionArchivo] = useState(null);
  const [motivoArchivo, setMotivoArchivo] = useState('');
  const [errorArchivo, setErrorArchivo] = useState('');
  const configura = tienePermiso('configurar_flujos_kanban');
  const [etapas, setEtapas] = useState(ETAPAS_DEFAULT);
  const [prospectos, setProspectos] = useState([]);
  const [requisitos, setRequisitos] = useState([]);
  const [ocupado, setOcupado] = useState(false);
  const [bitacoras, setBitacoras] = useState([]);
  const [inmuebles, setInmuebles] = useState([]);
  const [agentes, setAgentes] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [mensaje, setMensaje] = useState({ tipo: '', texto: '' });

  // Filtros superiores del wireframe
  const [alcanceVista, setAlcanceVista] = useState('TODOS'); // 'TODOS' | 'PROPIOS' | id de agente
  const [filtroTipo, setFiltroTipo] = useState('TODOS'); // 'TODOS' | 'Venta' | 'Arriendo'
  const [filtroPrioridad, setFiltroPrioridad] = useState('TODAS'); // 'TODAS' | 'alta' | 'media' | 'baja'
  const [busqueda, setBusqueda] = useState('');

  // Drag & drop
  const [arrastrandoId, setArrastrandoId] = useState(null);

  // Modal Crear Prospecto
  const [modalCrearAbierto, setModalCrearAbierto] = useState(false);
  const [guardandoProspecto, setGuardandoProspecto] = useState(false);
  const [formProspecto, setFormProspecto] = useState({
    nombre: '',
    telefono: '',
    correo: '',
    tipo_interes: 'Venta',
    etapa: 'nuevo',
    agente_id: '',
    comision_estimada: '',
    notas: '',
  });

  // Panel desplegable Detalle y Bitácora del prospecto
  const [prospectoSeleccionado, setProspectoSeleccionado] = useState(null);
  const detalleRef = useRef(null);
  const [fechaBorrador, setFechaBorrador] = useState('');
  const [errorMovimiento, setErrorMovimiento] = useState(null);
  useEffect(() => { setFechaBorrador(prospectoSeleccionado?.proximo_seguimiento || ''); }, [prospectoSeleccionado?.id, prospectoSeleccionado?.proximo_seguimiento]);
  useEffect(() => {
    if (prospectoSeleccionado?.id) detalleRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [prospectoSeleccionado?.id]);
  const [actividadForm, setActividadForm] = useState({
    tipo_actividad: 'Llamada',
    detalle: '',
  });
  const [guardandoBitacora, setGuardandoBitacora] = useState(false);
  const [filtroHistorial, setFiltroHistorial] = useState('todas');
  const historialRef = useRef(null);
  const listaHistorialRef = useRef(null);
  useEffect(() => { setFiltroHistorial('todas'); }, [prospectoSeleccionado?.id]);

  // Modal Configurar Etapas del flujo
  const [modalEtapasAbierto, setModalEtapasAbierto] = useState(false);
  const [etapasEditables, setEtapasEditables] = useState(ETAPAS_DEFAULT);
  const [guardandoEtapas, setGuardandoEtapas] = useState(false);
  const [etapasPlegadas, setEtapasPlegadas] = useState({});

  // Actualizar el tablero sin sobrescribir el borrador del formulario.
  useEffect(() => {
    const configuracion = Array.isArray(agencia?.etapas_kanban) && agencia.etapas_kanban.length > 0
      ? agencia.etapas_kanban : ETAPAS_DEFAULT;
    setEtapas(configuracion);
  }, [agencia?.etapas_kanban]);

  // El borrador se inicializa únicamente al abrir el formulario.
  // Cerrar si se pierde realmente el permiso de configuración.
  useEffect(() => {
    if (!configura) setModalEtapasAbierto(false);
  }, [configura, agencia?.id]);

  const cargarDatos = async () => {
    if (!agencia?.id) return;
    setCargando(true);
    try {
      const [resProsp, resBit, resInm, resAg, resReq] = await Promise.all([
        supabase
          .from('prospectos')
          .select('*, agente:perfiles!prospectos_agente_id_fkey(id, nombre_completo), inmueble:inmuebles!prospectos_inmueble_id_fkey(id, codigo, titulo)')
          .eq('agencia_id', agencia.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('bitacora_prospectos')
          .select('*, autor:perfiles(id,nombre_completo)')
          .eq('agencia_id', agencia.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('inmuebles')
          .select('id, codigo, titulo')
          .eq('agencia_id', agencia.id),
        supabase
          .from('perfiles')
          .select('id, nombre_completo')
          .eq('agencia_id', agencia.id)
          .eq('activo', true),
        supabase.from('prospectos_requisitos').select('*'),
      ]);

      for (const res of [resProsp,resBit,resInm,resAg,resReq]) if (res.error) throw res.error;
      setProspectos(resProsp.data || []);
      setRequisitos(resReq.data || []);
      setProspectoSeleccionado(prev => prev ? (resProsp.data || []).find(p => p.id === prev.id) || null : null);
      setBitacoras(resBit.error ? [] : resBit.data || []);
      setInmuebles(resInm.error ? [] : resInm.data || []);
      setAgentes(resAg.error ? [] : resAg.data || []);
      return true;
    } catch (err) {
      setMensaje({ tipo: 'error', texto: `Error al cargar prospectos: ${err.message}` });
      return false;
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarDatos();
  }, [agencia?.id, perfil?.id, global]);

  // El selector solo usa perfiles y prospectos ya autorizados por la consulta existente.
  // Incluir responsables históricos aunque no estén activos en el selector de creación.
  const agentesFiltro = useMemo(() => {
    if (!global) return [];
    const porId = new Map();
    for (const a of agentes) {
      if (a.id && a.id !== perfil?.id) porId.set(a.id, a.nombre_completo || 'Agente sin nombre');
    }
    for (const p of prospectos) {
      if (p.agente_id && p.agente_id !== perfil?.id && !porId.has(p.agente_id)) {
        porId.set(p.agente_id, p.agente?.nombre_completo || ('Agente no disponible · ' + String(p.agente_id).slice(-8)));
      }
    }
    return [...porId.entries()]
      .map(([id, nombre]) => ({ id, nombre }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }));
  }, [agentes, prospectos, global, perfil?.id]);

  // Restablecer el alcance al cambiar de agencia, usuario o permiso.
  useEffect(() => {
    setAlcanceVista('TODOS');
  }, [agencia?.id, perfil?.id, global]);

  // Si el agente seleccionado ya no está en el catálogo autorizado, volver a Todos.
  useEffect(() => {
    if (!cargando && global && alcanceVista !== 'TODOS' && alcanceVista !== 'PROPIOS' &&
        !agentesFiltro.some(a => a.id === alcanceVista)) {
      setAlcanceVista('TODOS');
    }
  }, [cargando, global, alcanceVista, agentesFiltro]);

  const hayFiltros = (global && alcanceVista !== 'TODOS') || filtroTipo !== 'TODOS' ||
    filtroPrioridad !== 'TODAS' || busqueda !== '';

  const limpiarFiltros = () => {
    setAlcanceVista('TODOS');
    setFiltroTipo('TODOS');
    setFiltroPrioridad('TODAS');
    setBusqueda('');
  };

  // Prospectos filtrados
  const prospectosFiltrados = useMemo(() => {
    return prospectos.filter((p) => {
      if (Boolean(p.archivado) !== vistaArchivo) return false;
      if (!global || alcanceVista === 'PROPIOS') {
        if (!perfil?.id || p.agente_id !== perfil.id) return false;
      } else if (alcanceVista !== 'TODOS' && p.agente_id !== alcanceVista) {
        return false;
      }
      // La prioridad sin asignar se muestra como media en la tarjeta actual.
      if (filtroPrioridad !== 'TODAS' && (p.prioridad || 'media').toLowerCase() !== filtroPrioridad) {
        return false;
      }
      if (
        filtroTipo !== 'TODOS' &&
        (p.tipo_interes || 'Venta').toLowerCase() !== filtroTipo.toLowerCase()
      ) {
        return false;
      }
      const q = busqueda.trim().toLowerCase();
      if (q) {
        const matchNombre = (p.nombre_cliente || '').toLowerCase().includes(q);
        const matchTel = (p.telefono || '').toLowerCase().includes(q);
        const matchInm = (p.inmueble?.titulo || '').toLowerCase().includes(q);
        if (!matchNombre && !matchTel && !matchInm) return false;
      }
      return true;
    });
  }, [prospectos, global, alcanceVista, perfil?.id, filtroTipo, filtroPrioridad, busqueda, vistaArchivo]);

  // Abrir modal crear prospecto (opcionalmente preseleccionando columna)
  const abrirModalNuevo = (etapaInicial = etapas[0]?.id || 'nuevo') => {
    setFormProspecto({
      nombre: '',
      telefono: '',
      correo: '',
      tipo_interes: 'Venta',
      inmueble_id: '',
      etapa: etapaInicial,
      agente_id: perfil?.id || agentes[0]?.id || '',
      comision_estimada: '',
      prioridad: 'media',
      proximo_seguimiento: '',
      notas: '',
    });
    setModalCrearAbierto(true);
  };

  // Guardar nuevo prospecto y registrar evento inicial
  const handleCrearProspecto = async (e) => {
    e.preventDefault();
    if (!agencia?.id) return;
    setGuardandoProspecto(true);
    setMensaje({ tipo: '', texto: '' });

    try {
      const { data, error } = await supabase
        .from('prospectos')
        .insert({
          agencia_id: agencia.id,
          agente_id: global ? (formProspecto.agente_id || perfil?.id) : perfil?.id,
          nombre_cliente: formProspecto.nombre.trim(),
          telefono: formProspecto.telefono.trim(),
          correo: formProspecto.correo.trim(),
          tipo_interes: formProspecto.tipo_interes,
          inmueble_id: formProspecto.inmueble_id || null,
          etapa: formProspecto.etapa,
          comision_estimada: Number(formProspecto.comision_estimada) || 0,
          prioridad: formProspecto.prioridad || 'media',
          proximo_seguimiento: formProspecto.proximo_seguimiento || null,
          notas: formProspecto.notas.trim(),
        })
        .select('*, agente:perfiles!prospectos_agente_id_fkey(id, nombre_completo), inmueble:inmuebles!prospectos_inmueble_id_fkey(id, codigo, titulo)')
        .single();

      if (error) throw error;

      setModalCrearAbierto(false);
      await cargarDatos();
      setMensaje({
        tipo: 'exito',
        texto: `Prospecto "${data.nombre_cliente}" agregado al tablero.`,
      });
    } catch (err) {
      setMensaje({ tipo: 'error', texto: `No se pudo crear el prospecto: ${err.message}` });
    } finally {
      setGuardandoProspecto(false);
    }
  };

  // Mover prospecto de etapa (Drag & Drop o selector)
  const moverProspectoEtapa = async (prospectoId, nuevaEtapaId) => {
    const item = prospectos.find((p) => p.id === prospectoId);
    if (!item || item.archivado || item.etapa === nuevaEtapaId) return;


    if (ocupado) return;
    setErrorMovimiento(null);
    const origen = etapas.findIndex(e => e.id === item.etapa);
    const destino = etapas.findIndex(e => e.id === nuevaEtapaId);
    if (origen >= 0 && destino > origen) {
      for (const etapa of etapas.slice(origen, destino)) {
        const pendiente = (etapa.requisitos || []).find(r => r.obligatorio && !cumplido(item, etapa.id, r.id));
        if (pendiente) {
          setErrorMovimiento({id:item.id, texto:`Requisito obligatorio pendiente: ${etapa.nombre}: ${pendiente.nombre}`});
          return;
        }
      }
    }
    setOcupado(true);
    setMensaje({tipo:'',texto:''});
    try {
      const {error} = await supabase.from('prospectos').update({etapa:nuevaEtapaId}).eq('id',prospectoId).select('id').single();
      if(error) throw error;
      await cargarDatos();
    } catch(err) { setErrorMovimiento({id:prospectoId,texto:err.message}); }
    finally {setOcupado(false);}
  };
  const cumplido = (p, etapa, r) => requisitos.some(x=>x.prospecto_id===p.id && x.etapa_id===etapa && x.requisito_id===r && x.completado);
  const cambiarRequisito = async (p,r,valor) => {
    if(p.archivado || ocupado) return;
    setOcupado(true);
    try {
      const {error}=await supabase.rpc('actualizar_requisito_prospecto',{p_prospecto_id:p.id,p_etapa_id:p.etapa,p_requisito_id:r.id,p_completado:valor});
      if(error) throw error;
      await cargarDatos();
    } catch(err){setMensaje({tipo:'error',texto:err.message});} finally {setOcupado(false);}
  };
  const actualizarSeguimiento = async (p, cambios) => {
    if(p.archivado || ocupado) return;
    setOcupado(true);
    try {
      const {error}=await supabase.from('prospectos').update(cambios).eq('id',p.id).select('id').single();
      if(error) throw error;
      await cargarDatos();
    } catch(err){setMensaje({tipo:'error',texto:err.message});} finally {setOcupado(false);}
  };
  const hoy = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bogota',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const editarEtapa = (idx,cambios) => setEtapasEditables(prev=>prev.map((e,i)=>i===idx?{...e,...cambios}:e));
  const reordenar = (idx,delta) => setEtapasEditables(prev=>{const copia=[...prev]; const destino=idx+delta; if(destino<0||destino>=copia.length)return prev; [copia[idx],copia[destino]]=[copia[destino],copia[idx]];return copia;});

  // Guardar nueva entrada en la bitácora del prospecto
  const handleGuardarBitacora = async (e) => {
    e.preventDefault();
    if (!prospectoSeleccionado?.id || prospectoSeleccionado.archivado || !actividadForm.detalle.trim() || !agencia?.id) return;

    setGuardandoBitacora(true);
    try {
      const { error } = await supabase.rpc('registrar_interaccion_prospecto', { p_prospecto_id: prospectoSeleccionado.id, p_tipo: actividadForm.tipo_actividad, p_detalle: actividadForm.detalle.trim() });

      if (error) throw error;

      setActividadForm({ tipo_actividad: 'Llamada', detalle: '' });
      const actualizado = await cargarDatos();
      if (actualizado) {
        setFiltroHistorial('todas');
        setMensaje({ tipo: 'exito', texto: 'Interacción registrada en la bitácora.' });
        requestAnimationFrame(() => {
          if (listaHistorialRef.current) listaHistorialRef.current.scrollTop = 0;
          historialRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
      } else {
        setMensaje({ tipo: 'error', texto: 'La interacción se guardó, pero no se pudo actualizar el historial. Recarga la página.' });
      }
    } catch (err) {
      setMensaje({ tipo: 'error', texto: `Error al guardar bitácora: ${err.message}` });
    } finally {
      setGuardandoBitacora(false);
    }
  };

  const gestionarArchivo = async (e) => {
    e.preventDefault();
    if (!accionArchivo || ocupado) return;
    setOcupado(true); setErrorArchivo('');
    try {
      const {error} = await supabase.rpc('gestionar_estado_prospecto', {
        p_prospecto_id: accionArchivo.id, p_accion: accionArchivo.accion,
        p_motivo: accionArchivo.accion === 'archivar' ? motivoArchivo.trim() : null
      });
      if (error) throw error;
      setAccionArchivo(null); setProspectoSeleccionado(null);
      const actualizado = await cargarDatos();
      if (actualizado) setMensaje({tipo:'exito',texto:'Acción realizada correctamente.'});
    } catch(err) { setErrorArchivo(err.message); }
    finally { setOcupado(false); }
  };
  const abrirAccion = (accion) => {
    setMotivoArchivo(''); setErrorArchivo('');
    setAccionArchivo({id:prospectoSeleccionado.id,nombre:prospectoSeleccionado.nombre_cliente,accion});
  };

  // Guardar etapas personalizadas del flujo
  const handleGuardarEtapas = async (e) => {
    e.preventDefault();
    if (!agencia?.id || !configura || guardandoEtapas) return;
    const limpias = etapasEditables

      .map((et, idx) => ({
        ...et,
        id: et.id || `etapa_${idx + 1}`,
        nombre: et.nombre.trim(),
        requisitos: (et.requisitos || []).map(r=>({...r,nombre:r.nombre.trim()})),
      }));

    if (!limpias.length || limpias.some(e=>!e.nombre || e.requisitos.some(r=>!r.nombre))) {setMensaje({tipo:"error",texto:"Completa los nombres de etapas y requisitos."});return;}

    setGuardandoEtapas(true);
    try {
      const { error } = await supabase
        .from('agencias')
        .update({ etapas_kanban: limpias })
        .eq('id', agencia.id).select('id').single();

      if (error) throw error;

      setEtapas(limpias);
      await recargarPerfil();
      setModalEtapasAbierto(false);
      setMensaje({ tipo: 'exito', texto: 'Etapas del embudo Kanban actualizadas.' });
    } catch (err) {
      setMensaje({ tipo: 'error', texto: `Error al guardar etapas: ${err.message}` });
    } finally {
      setGuardandoEtapas(false);
    }
  };

  const bitacoraProspectoActual = useMemo(() => {
    if (!prospectoSeleccionado?.id) return [];
    return bitacoras.filter((b) => b.prospecto_id === prospectoSeleccionado.id);
  }, [bitacoras, prospectoSeleccionado?.id]);

  const historialFiltrado = bitacoraProspectoActual.filter((ev) =>
    filtroHistorial === 'todas' || (filtroHistorial === 'sistema' ? ev.tipo_interaccion === 'Sistema' : ev.tipo_interaccion !== 'Sistema')
  );
  const conteoInteracciones = useMemo(() => {
    const conteo = {};
    for (const ev of bitacoras) if (ev.tipo_interaccion !== 'Sistema') conteo[ev.prospecto_id] = (conteo[ev.prospecto_id] || 0) + 1;
    return conteo;
  }, [bitacoras]);

  const formatoCOP = (val) =>
    Number(val) > 0
      ? new Intl.NumberFormat('es-CO', {
          style: 'currency',
          currency: 'COP',
          maximumFractionDigits: 0,
        }).format(Number(val))
      : null;

  return (
    <div className="space-y-6">
      {/* Encabezado Principal */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Prospectos</h1>
          <p className="text-sm text-slate-500 mt-1">
            Gestiona oportunidades comerciales en el embudo Kanban, registra interacciones y haz seguimiento.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {configura && <button
            type="button"
            onClick={() => {
              setEtapasEditables(JSON.parse(JSON.stringify(etapas)));
              setEtapasPlegadas({});
              setMensaje({ tipo: '', texto: '' });
              setModalEtapasAbierto(true);
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            <Settings className="w-4 h-4 text-slate-500" />
            Configuración (Etapas de flujo)
          </button>}

          <button
            type="button"
            onClick={() => abrirModalNuevo(etapas[0]?.id || 'nuevo')}
            className="inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold px-4 py-2.5 rounded-lg text-xs sm:text-sm transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Nuevo prospecto
          </button>
        </div>
      </div>

      {mensaje.texto && (
        <div
          className={`p-4 rounded-xl border text-sm font-medium flex items-center justify-between ${
            mensaje.tipo === 'exito'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <span>{mensaje.texto}</span>
          <button
            type="button"
            onClick={() => setMensaje({ tipo: '', texto: '' })}
            className="text-xs underline ml-4 cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Barra de Filtros y Búsqueda del Wireframe */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
        <div className={`grid grid-cols-1 sm:grid-cols-2 ${global ? 'lg:grid-cols-5' : 'lg:grid-cols-4'} gap-3`}>
        {global && (
        <div>
          <label htmlFor="prospectos-campo-1" className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
            Agente
          </label>
          <select id="prospectos-campo-1"
            value={alcanceVista}
            onChange={(e) => setAlcanceVista(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold bg-white outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="TODOS">Todos los agentes</option>
            <option value="PROPIOS">Mis prospectos</option>
            {agentesFiltro.map(a => <option key={a.id} value={a.id}>{a.nombre}</option>)}
          </select>
        </div>
        )}

        <div>
          <label htmlFor="prospectos-campo-2" className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
            Tipo de operación
          </label>
          <select id="prospectos-campo-2"
            value={filtroTipo}
            onChange={(e) => setFiltroTipo(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold bg-white outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="TODOS">Venta / Arriendo / Todos</option>
            <option value="Venta">Venta</option>
            <option value="Arriendo">Arriendo</option>
          </select>
        </div>

        <div>
          <label htmlFor="prospectos-filtro-prioridad" className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
            Prioridad
          </label>
          <select id="prospectos-filtro-prioridad"
            value={filtroPrioridad}
            onChange={(e) => setFiltroPrioridad(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold bg-white outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="TODAS">Todas las prioridades</option>
            <option value="alta">Alta</option>
            <option value="media">Media</option>
            <option value="baja">Baja</option>
          </select>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="prospectos-campo-3" className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
            Buscar prospecto
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input id="prospectos-campo-3"
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por nombre de cliente, teléfono o inmueble..."
              className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <span className="text-xs text-slate-600" role="status">
            {cargando ? 'Cargando prospectos...' : `${prospectosFiltrados.length} ${prospectosFiltrados.length === 1 ? 'prospecto' : 'prospectos'}${vistaArchivo ? (prospectosFiltrados.length === 1 ? ' archivado' : ' archivados') : ''}`}
          </span>
          <button
            type="button"
            onClick={limpiarFiltros}
            disabled={!hayFiltros}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            Limpiar filtros
          </button>
        </div>
      </div>

      <div className="flex gap-2 flex-wrap">
        {[false,true].map(v=><button key={String(v)} type="button" aria-pressed={vistaArchivo===v} onClick={()=>{setVistaArchivo(v);setProspectoSeleccionado(null);}} className={`px-4 py-2 rounded-lg border text-sm font-semibold ${vistaArchivo===v?'bg-slate-900 text-white':'bg-white text-slate-700 border-slate-200'}`}>{v?'Archivados':'Activos'}</button>)}
      </div>
      {vistaArchivo ? <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <h2 className="font-bold text-sm">Prospectos archivados</h2>
        {cargando ? <Loader2 className="animate-spin"/> : !prospectosFiltrados.length ? <p className="text-sm text-slate-500">{hayFiltros ? 'No hay prospectos archivados que coincidan con los filtros.' : 'No hay prospectos archivados.'}</p> : prospectosFiltrados.map(p=><button key={p.id} type="button" onClick={()=>setProspectoSeleccionado(p)} className="w-full text-left border border-slate-200 rounded-xl p-4 hover:border-blue-500"><p className="font-semibold">{p.nombre_cliente}</p><p className="text-xs text-slate-600">{p.agente?.nombre_completo} · {etapas.find(e=>e.id===p.etapa)?.nombre || p.etapa}</p><p className="text-sm mt-2 break-words">{p.motivo_archivo}</p><p className="text-xs text-slate-500">{p.archivado_en && new Date(p.archivado_en).toLocaleString('es-CO')} · Ver detalle</p></button>)}
      </div> : <>
      {/* Tablero Kanban */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="bg-slate-900 px-6 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2 text-white">
            <Kanban className="w-4 h-4 text-blue-400" />
            <h2 className="text-xs font-semibold uppercase tracking-wider">
              Tablero Kanban
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            Haz clic en una tarjeta para ver sus comentarios y bitácora
          </span>
        </div>

        {cargando ? (
          <div className="p-14 flex justify-center">
            <Loader2 className="w-7 h-7 animate-spin text-slate-700" />
          </div>
        ) : (
          <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 bg-slate-50/60">
            {etapas.map((etapa) => {
              const tarjetasColumna = prospectosFiltrados.filter(
                (p) => (p.etapa || etapas[0]?.id) === etapa.id
              );

              return (
                <div
                  key={etapa.id}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (arrastrandoId) {
                      moverProspectoEtapa(arrastrandoId, etapa.id);
                      setArrastrandoId(null);
                    }
                  }}
                  className="bg-white rounded-xl border border-slate-200 flex flex-col justify-between min-h-[420px] shadow-2xs"
                >
                  <div>
                    {/* Cabecera de Columna con Contador */}
                    <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 rounded-t-xl flex items-center justify-between gap-2">
                      <h3 className="font-bold text-xs text-slate-800 uppercase tracking-wide">
                        <span className="inline-block w-2.5 h-2.5 rounded-full mr-2" style={{backgroundColor:etapa.color || "#64748b"}} />{etapa.nombre}
                      </h3>
                      <span className="px-2 py-0.5 rounded-full text-xs font-extrabold bg-blue-100 text-blue-800">
                        {tarjetasColumna.length}
                      </span>
                    </div>

                    {/* Tarjetas del Prospecto */}
                    <div className="p-3 space-y-3">
                      {tarjetasColumna.length === 0 ? (
                        <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                          {hayFiltros ? 'Sin resultados para los filtros en esta etapa' : 'Sin prospectos en esta etapa'}
                        </div>
                      ) : (
                        tarjetasColumna.map((card) => {
                          const req = etapa.requisitos || [];
                          const hechos = req.filter(r=>cumplido(card,etapa.id,r.id)).length;
                          const comisionFmt = formatoCOP(card.comision_estimada);
                          const estaSeleccionada = prospectoSeleccionado?.id === card.id;

                          return (
                            <div
                              key={card.id}
                              draggable
                              onDragStart={() => setArrastrandoId(card.id)}
                              onClick={() => setProspectoSeleccionado(card)}
                              className={`p-3.5 rounded-xl border transition cursor-pointer space-y-2.5 ${
                                estaSeleccionada
                                  ? 'border-blue-600 bg-blue-50/30 ring-2 ring-blue-600/20'
                                  : 'border-slate-200 bg-white hover:border-blue-400 hover:shadow-xs'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="font-bold text-sm text-slate-900 leading-snug">
                                  {card.nombre_cliente}
                                </p>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 shrink-0">
                                  {card.tipo_interes || 'Venta'}
                                </span>
                              </div>

                              <div className="text-xs space-y-1">
                                <span className={`font-semibold ${card.prioridad==='alta'?'text-red-700':card.prioridad==='baja'?'text-emerald-700':'text-amber-700'}`}>Prioridad {card.prioridad || 'media'}</span>
                                {req.length>0 && <><p>Requisitos: {hechos}/{req.length}</p><div className="h-1.5 bg-slate-200 rounded-full overflow-hidden"><div className="h-full bg-blue-600" style={{width:`${hechos/req.length*100}%`}}/></div></>}
                                {card.proximo_seguimiento && <p className={card.proximo_seguimiento<hoy?'text-red-700 font-bold':card.proximo_seguimiento===hoy?'text-amber-700 font-bold':'text-slate-600'}>{card.proximo_seguimiento<hoy?'Seguimiento vencido':card.proximo_seguimiento===hoy?'Seguimiento hoy':'Seguimiento'}: {card.proximo_seguimiento}</p>}
                              </div>
                              {card.telefono && (
                                <p className="text-xs text-slate-600 flex items-center gap-1.5">
                                  <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  {card.telefono}
                                </p>
                              )}

                              {card.inmueble?.titulo && (
                                <p className="text-xs text-slate-700 font-medium flex items-start gap-1.5 bg-slate-50 p-2 rounded-lg border border-slate-100">
                                  <Building2 className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                                  <span className="line-clamp-2">{card.inmueble?.titulo}</span>
                                </p>
                              )}

                              <div className="pt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500 border-t border-slate-100">
                                <span className="inline-flex items-center gap-1 truncate">
                                  <UserCheck className="w-3 h-3 text-slate-400 shrink-0" />
                                  <span className="truncate">
                                    {card.agente?.nombre_completo || 'Agente'}
                                  </span>
                                </span>
                                {comisionFmt && (
                                  <span className="font-bold text-emerald-700 shrink-0">
                                    {comisionFmt}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 text-xs text-blue-700 font-medium">
                                <MessageSquare className="w-3.5 h-3.5" />
                                {conteoInteracciones[card.id] || 0} interacciones · Ver detalle
                              </div>
                              {errorMovimiento?.id === card.id && <div role="alert" className="rounded-md bg-red-50 border border-red-200 p-2 text-xs text-red-700" onClick={e=>e.stopPropagation()}>{errorMovimiento.texto}<button type="button" className="block underline mt-1" onClick={()=>setErrorMovimiento(null)}>Cerrar</button></div>}
                              {/* Selector rápido de etapa */}
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="pt-1"
                              >
                                <select aria-label="Mover prospecto a etapa"
                                  value={card.etapa || etapas[0]?.id}
                                  onChange={(e) => moverProspectoEtapa(card.id, e.target.value)}
                                  className="w-full text-[11px] px-2 py-1 rounded-md border border-slate-200 bg-slate-50 text-slate-700 outline-none focus:border-blue-500 cursor-pointer"
                                >
                                  {etapas.map((et) => (
                                    <option key={et.id} value={et.id}>
                                      Mover a: {et.nombre}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Botón + Agregar al pie de cada columna */}
                  <div className="p-3 pt-0">
                    <button
                      type="button"
                      onClick={() => abrirModalNuevo(etapa.id)}
                      className="w-full py-2 px-3 rounded-lg border border-dashed border-slate-300 hover:border-blue-600 hover:bg-blue-50/40 text-xs font-semibold text-slate-700 hover:text-blue-700 transition flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Agregar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      </>}
      {/* ==================== PANEL DESPLEGABLE: DETALLE Y BITÁCORA DEL PROSPECTO ==================== */}
      {prospectoSeleccionado && (
        <div ref={detalleRef} className="scroll-mt-24 bg-white rounded-2xl border-2 border-slate-900 shadow-lg overflow-hidden">
          <div className="bg-slate-900 px-6 py-4 flex items-center justify-between text-white">
            <div>
              <h3 className="font-bold text-sm sm:text-base">
                Panel desplegable: Detalle y Bitácora del prospecto
              </h3>
              <p className="text-xs text-slate-400">
                Seguimiento comercial y cronología de interacciones de {prospectoSeleccionado.nombre_cliente}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setProspectoSeleccionado(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
              Cerrar
            </button>
          </div>

          <div className="px-6 pt-4 flex flex-wrap gap-2 items-center">
            {prospectoSeleccionado.archivado && <p className="w-full text-sm text-amber-700 break-words">Archivado · {prospectoSeleccionado.motivo_archivo}. Restaura el prospecto para editarlo.</p>}
            <button type="button" disabled={ocupado||guardandoBitacora} onClick={()=>abrirAccion(prospectoSeleccionado.archivado?'restaurar':'archivar')} className="border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold">{prospectoSeleccionado.archivado?'Restaurar prospecto':'Archivar prospecto'}</button>
            {puedeEliminar && <button type="button" disabled={ocupado||guardandoBitacora} onClick={()=>abrirAccion('eliminar')} className="border border-red-200 text-red-700 rounded-lg px-3 py-2 text-xs font-semibold">Eliminar definitivamente</button>}
          </div>
          <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Columna Izquierda: Datos del cliente + Inmueble(s) de interés */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-3">
                <h4 className="font-bold text-sm">Seguimiento y requisitos</h4>
                <label className="block text-xs">Prioridad<select disabled={ocupado || prospectoSeleccionado?.archivado} className="block w-full border rounded-lg p-2 bg-white" value={prospectoSeleccionado.prioridad || 'media'} onChange={e=>actualizarSeguimiento(prospectoSeleccionado,{prioridad:e.target.value})}><option value="baja">Baja</option><option value="media">Media</option><option value="alta">Alta</option></select></label>
                <label className="block text-xs">Próximo seguimiento<input disabled={ocupado || prospectoSeleccionado?.archivado} type="date" className="block w-full border rounded-lg p-2 bg-white" value={fechaBorrador} min="0001-01-01" max="9999-12-31" onChange={e=>setFechaBorrador(e.target.value)}/></label>
                <button type="button" disabled={ocupado || prospectoSeleccionado.archivado || fechaBorrador === (prospectoSeleccionado.proximo_seguimiento || '') || (fechaBorrador !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(fechaBorrador))} className="rounded-lg bg-slate-900 text-white px-3 py-2 text-xs disabled:opacity-50" onClick={()=>actualizarSeguimiento(prospectoSeleccionado,{proximo_seguimiento:fechaBorrador || null})}>Guardar fecha</button>
                <p className="font-semibold text-xs">{etapas.find(e=>e.id===prospectoSeleccionado.etapa)?.nombre}</p>
                {(etapas.find(e=>e.id===prospectoSeleccionado.etapa)?.requisitos || []).map(r=><label key={r.id} className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={ocupado || prospectoSeleccionado?.archivado} checked={cumplido(prospectoSeleccionado,prospectoSeleccionado.etapa,r.id)} onChange={e=>cambiarRequisito(prospectoSeleccionado,r,e.target.checked)}/><span className="flex-1">{r.nombre}</span><span className="text-xs text-slate-500">{r.obligatorio?'Obligatorio':'Opcional'}</span></label>)}
                {!(etapas.find(e=>e.id===prospectoSeleccionado.etapa)?.requisitos || []).length && <p className="text-xs text-slate-500">Sin requisitos configurados.</p>}
              </div>
              <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1.5">
                  Datos del cliente
                </h4>
                <p className="text-base font-bold text-slate-900">
                  {prospectoSeleccionado.nombre_cliente}
                </p>
                {prospectoSeleccionado.telefono && (
                  <p className="text-xs text-slate-700 flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    {prospectoSeleccionado.telefono}
                  </p>
                )}
                {prospectoSeleccionado.correo && (
                  <p className="text-xs text-slate-700 flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-slate-400" />
                    {prospectoSeleccionado.correo}
                  </p>
                )}
                <p className="text-xs text-slate-600">
                  <span className="font-semibold">Operación:</span>{' '}
                  {prospectoSeleccionado.tipo_interes || 'Venta'}
                </p>
              </div>

              <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1.5">
                  Inmueble(s) Interés
                </h4>
                <p className="text-sm font-semibold text-slate-800 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-blue-600 shrink-0" />
                  {prospectoSeleccionado.inmueble?.titulo || 'Sin inmueble asignado aún'}
                </p>
                {prospectoSeleccionado.notas && (
                  <p className="text-xs text-slate-600 pt-1">
                    {prospectoSeleccionado.notas}
                  </p>
                )}
              </div>
            </div>

            {/* Columna Derecha: Bitácora de interacciones + Historial Cronológico */}
            <div className="lg:col-span-7 space-y-5">
              {!prospectoSeleccionado.archivado && <form
                onSubmit={handleGuardarBitacora}
                className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                    Registrar interacción
                  </h4>

                  <select aria-label="Tipo de actividad"
                    value={actividadForm.tipo_actividad}
                    onChange={(e) =>
                      setActividadForm({
                        ...actividadForm,
                        tipo_actividad: e.target.value,
                      })
                    }
                    className="px-2.5 py-1 border border-slate-300 rounded-lg text-xs font-semibold bg-white"
                  >
                    <option value="Llamada">Llamada</option>
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="Correo">Correo</option>
                  </select>
                </div>

                <textarea aria-label="Detalle de actividad"
                  rows={2}
                  required
                  value={actividadForm.detalle}
                  onChange={(e) =>
                    setActividadForm({ ...actividadForm, detalle: e.target.value })
                  }
                  placeholder="Escribir detalles de la llamada, acuerdos o compromisos..."
                  className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white outline-none focus:ring-2 focus:ring-blue-600 resize-none"
                />

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={guardandoBitacora}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    {guardandoBitacora ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    Registrar actividad
                  </button>
                </div>
              </form>}

              <div ref={historialRef} className="space-y-3 scroll-mt-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-blue-600" /> Historial de actividades
                  </h4>
                  <span className="text-xs text-slate-500">{bitacoraProspectoActual.length} registros</span>
                </div>
                <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
                  {[['todas','Todas'],['manual','Interacciones'],['sistema','Sistema']].map(([id,label]) => (
                    <button key={id} type="button" aria-pressed={filtroHistorial === id} onClick={() => setFiltroHistorial(id)} className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold cursor-pointer ${filtroHistorial === id ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:bg-white/60'}`}>{label}</button>
                  ))}
                </div>
                <div ref={listaHistorialRef} className="divide-y divide-slate-200 border border-slate-200 rounded-xl max-h-96 overflow-y-auto">
                  {historialFiltrado.length === 0 ? (
                    <p className="p-5 text-sm text-slate-500">No hay actividades en esta vista.</p>
                  ) : historialFiltrado.map((ev) => {
                    const sistema = ev.tipo_interaccion === 'Sistema';
                    const Icono = sistema ? Clock : ev.tipo_interaccion === 'Llamada' ? Phone : ev.tipo_interaccion === 'Correo' ? Mail : MessageSquare;
                    const titulo = sistema ? (ev.detalle?.startsWith('Prospecto archivado') ? 'Prospecto archivado' : ev.detalle?.startsWith('Prospecto restaurado') ? 'Prospecto restaurado' : ev.detalle?.startsWith('Etapa actualizada') ? 'Cambio de etapa' : ev.detalle?.startsWith('Prospecto registrado') ? 'Prospecto creado' : 'Evento del sistema') : ev.tipo_interaccion;
                    return (
                      <div key={ev.id} className={`flex items-start gap-3 p-4 ${sistema ? 'bg-slate-50' : 'bg-white'}`}>
                        <div className={`shrink-0 rounded-full p-2 ${sistema ? 'bg-slate-200 text-slate-500' : ev.tipo_interaccion === 'WhatsApp' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}`}><Icono className="w-4 h-4" /></div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-sm font-semibold text-slate-800">{titulo}</p>
                          <p className="text-xs text-slate-500">{ev.autor?.nombre_completo || 'Usuario'} · {new Date(ev.created_at).toLocaleString('es-CO')}</p>
                          <p className={`whitespace-pre-wrap break-words ${sistema ? 'text-xs text-slate-600' : 'text-sm text-slate-800 leading-relaxed'}`}>{ev.detalle}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {accionArchivo && <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"><form role="dialog" aria-modal="true" aria-label="Gestionar prospecto" onSubmit={gestionarArchivo} className="bg-white rounded-2xl p-6 w-full max-w-md space-y-4 shadow-xl">
        <h3 className="font-bold text-lg">{accionArchivo.accion==='eliminar'?'Eliminar definitivamente':accionArchivo.accion==='archivar'?'Archivar prospecto':'Restaurar prospecto'}</h3>
        <p className="text-sm break-words">{accionArchivo.nombre}</p>
        {accionArchivo.accion==='archivar'?<label className="block text-sm">Motivo de archivado<textarea required maxLength={500} value={motivoArchivo} onChange={e=>setMotivoArchivo(e.target.value)} className="block w-full border rounded-lg p-3 mt-2" rows={3}/></label>:<p className="text-sm text-slate-600">{accionArchivo.accion==='eliminar'?'Esta acción es irreversible. Se eliminarán también las interacciones y requisitos. Si existen expedientes u operaciones asociados, no se permitirá eliminar.':'El prospecto volverá a su etapa anterior con su historial.'}</p>}
        {errorArchivo && <p role="alert" className="text-sm text-red-700">{errorArchivo}</p>}
        <div className="flex justify-end gap-2"><button type="button" disabled={ocupado} onClick={()=>setAccionArchivo(null)} className="border rounded-lg px-4 py-2 text-sm">Cancelar</button><button type="submit" disabled={ocupado||(accionArchivo.accion==='archivar'&&!motivoArchivo.trim())} className={`rounded-lg px-4 py-2 text-sm text-white disabled:opacity-50 ${accionArchivo.accion==='eliminar'?'bg-red-700':'bg-slate-900'}`}>{ocupado?'Procesando…':'Confirmar'}</button></div>
      </form></div>}
      {/* ==================== MODAL NUEVO PROSPECTO ==================== */}
      {modalCrearAbierto && (
        <div className="fixed inset-0 bg-slate-900/60 z-40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="bg-slate-900 px-6 py-4 flex items-center justify-between text-white">
              <h3 className="font-bold text-sm">Registrar nuevo prospecto</h3>
              <button aria-label="Cerrar ventana"
                type="button"
                onClick={() => setModalCrearAbierto(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X aria-hidden="true" className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCrearProspecto} className="p-6 space-y-4">
{mensaje.tipo==='error' && <p className="text-red-700 text-sm">{mensaje.texto}</p>}
              <div>
                <label htmlFor="prospectos-campo-10" className="block text-xs font-semibold text-slate-700 mb-1">
                  Nombre completo del cliente *
                </label>
                <input id="prospectos-campo-10"
                  type="text"
                  required
                  value={formProspecto.nombre}
                  onChange={(e) =>
                    setFormProspecto({ ...formProspecto, nombre: e.target.value })
                  }
                  placeholder="Ej: Laura Gómez"
                  className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prospectos-campo-11" className="block text-xs font-semibold text-slate-700 mb-1">
                    Teléfono / WhatsApp *
                  </label>
                  <input id="prospectos-campo-11"
                    type="text"
                    required
                    value={formProspecto.telefono}
                    onChange={(e) =>
                      setFormProspecto({ ...formProspecto, telefono: e.target.value })
                    }
                    placeholder="+57 315 000 0000"
                    className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label htmlFor="prospectos-campo-12" className="block text-xs font-semibold text-slate-700 mb-1">
                    Correo electrónico
                  </label>
                  <input id="prospectos-campo-12"
                    type="email"
                    value={formProspecto.correo}
                    onChange={(e) =>
                      setFormProspecto({ ...formProspecto, correo: e.target.value })
                    }
                    placeholder="cliente@correo.com"
                    className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prospectos-campo-13" className="block text-xs font-semibold text-slate-700 mb-1">
                    Tipo de operación
                  </label>
                  <select id="prospectos-campo-13"
                    value={formProspecto.tipo_interes}
                    onChange={(e) =>
                      setFormProspecto({ ...formProspecto, tipo_interes: e.target.value })
                    }
                    className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    <option value="Venta">Venta</option>
                    <option value="Arriendo">Arriendo</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="prospectos-campo-14" className="block text-xs font-semibold text-slate-700 mb-1">
                    Etapa inicial
                  </label>
                  <select id="prospectos-campo-14"
                    value={formProspecto.etapa}
                    onChange={(e) =>
                      setFormProspecto({ ...formProspecto, etapa: e.target.value })
                    }
                    className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    {etapas.map((et) => (
                      <option key={et.id} value={et.id}>
                        {et.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="prospectos-campo-15" className="block text-xs font-semibold text-slate-700 mb-1">
                  Inmueble de interés
                </label>
                <select id="prospectos-campo-15" value={formProspecto.inmueble_id || ''} onChange={e => setFormProspecto(f => ({...f, inmueble_id: e.target.value}))} className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm bg-white">
                  <option value="">Sin inmueble asignado</option>
                  {inmuebles.map(i => <option key={i.id} value={i.id}>{i.codigo} - {i.titulo}</option>)}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prospectos-campo-16" className="block text-xs font-semibold text-slate-700 mb-1">
                    Agente asignado
                  </label>
                  <select id="prospectos-campo-16"
                    disabled={!global}
                  value={formProspecto.agente_id}
                    onChange={(e) =>
                      setFormProspecto({ ...formProspecto, agente_id: e.target.value })
                    }
                    className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    {agentes.filter(ag => global || ag.id === perfil?.id).map((ag) => (
                      <option key={ag.id} value={ag.id}>
                        {ag.nombre_completo}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="prospectos-campo-17" className="block text-xs font-semibold text-slate-700 mb-1">
                    Comisión estimada (COP)
                  </label>
                  <input id="prospectos-campo-17"
                    type="number"
                    min="0"
                    value={formProspecto.comision_estimada}
                    onChange={(e) =>
                      setFormProspecto({
                        ...formProspecto,
                        comision_estimada: e.target.value,
                      })
                    }
                    placeholder="Ej: 4500000"
                    className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3"><label className="text-xs">Prioridad<select className="block w-full border rounded-lg p-2" value={formProspecto.prioridad || 'media'} onChange={e=>setFormProspecto(f=>({...f,prioridad:e.target.value}))}><option value="baja">Baja</option><option value="media">Media</option><option value="alta">Alta</option></select></label><label className="text-xs">Próximo seguimiento<input type="date" min="0001-01-01" max="9999-12-31" className="block w-full border rounded-lg p-2" value={formProspecto.proximo_seguimiento || ''} onChange={e=>setFormProspecto(f=>({...f,proximo_seguimiento:e.target.value}))}/></label></div>
              <div className="pt-3 flex justify-end gap-2.5 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalCrearAbierto(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoProspecto}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                >
                  {guardandoProspecto && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Guardar prospecto
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Configuración de etapas */}
      {modalEtapasAbierto && configura && (
        <div className="fixed inset-0 bg-slate-900/60 z-40 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" aria-label="Configuración del flujo comercial" className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="bg-slate-900 px-6 py-5 flex items-center justify-between text-white shrink-0">
              <div className="flex items-center gap-3"><div className="p-3 rounded-xl bg-blue-600"><Settings className="w-5 h-5"/></div><div><h3 className="font-bold text-lg">Configuración del flujo comercial</h3><p className="text-xs text-slate-300 mt-1">Organiza las etapas y sus requisitos de avance.</p></div></div>
              <button type="button" aria-label="Cerrar" disabled={guardandoEtapas} onClick={()=>setModalEtapasAbierto(false)} className="p-2 rounded-lg hover:bg-slate-800"><X className="w-5 h-5"/></button>
            </div>
            <form onSubmit={handleGuardarEtapas} onKeyDown={e=>{if(e.key==='Enter' && e.target.tagName==='INPUT')e.preventDefault();}} className="flex flex-col min-h-0 flex-1">
              <div className="overflow-y-auto min-h-0 p-5 sm:p-6 space-y-4 bg-slate-50">
                <div className="flex flex-wrap gap-2 text-xs font-semibold"><span className="rounded-full bg-blue-100 text-blue-800 px-3 py-1.5">{etapasEditables.length} etapas</span><span className="rounded-full bg-slate-200 text-slate-700 px-3 py-1.5">{etapasEditables.reduce((n,e)=>n+(e.requisitos||[]).length,0)} requisitos</span></div>
                {mensaje.tipo==='error' && <p role="alert" className="rounded-lg bg-red-50 border border-red-200 p-3 text-red-700 text-sm">{mensaje.texto}</p>}
                {etapasEditables.map((et,idx)=><div key={et.id} className="border border-slate-200 rounded-xl bg-white shadow-sm overflow-hidden">
                  <div className="p-4 flex flex-wrap items-center gap-3 border-l-4" style={{borderLeftColor:et.color||'#64748b'}}>
                    <span className="bg-slate-100 rounded-lg px-2.5 py-2 text-xs font-bold text-slate-600">{String(idx+1).padStart(2,'0')}</span>
                    <input aria-label="Color de etapa" type="color" value={et.color||'#64748b'} onChange={e=>editarEtapa(idx,{color:e.target.value})} className="w-9 h-9 rounded-lg cursor-pointer border border-slate-200 p-1"/>
                    <div className="flex-1 min-w-36"><label htmlFor={`prospecto-etapa-${et.id}`} className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Nombre de etapa</label><input id={`prospecto-etapa-${et.id}`} required value={et.nombre} onChange={e=>editarEtapa(idx,{nombre:e.target.value})} className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-semibold focus:ring-2 focus:ring-blue-500 outline-none"/></div>
                    <div className="flex items-center gap-1"><button type="button" title="Subir etapa" aria-label="Subir etapa" disabled={idx===0} onClick={()=>reordenar(idx,-1)} className="p-2 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-30">↑</button><button type="button" title="Bajar etapa" aria-label="Bajar etapa" disabled={idx===etapasEditables.length-1} onClick={()=>reordenar(idx,1)} className="p-2 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-30">↓</button><button type="button" disabled={etapasEditables.length===1||prospectos.some(p=>p.etapa===et.id)} onClick={()=>setEtapasEditables(prev=>prev.filter(x=>x.id!==et.id))} className="p-2 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-lg disabled:opacity-30">Eliminar</button></div>
                  </div>
                  <button type="button" aria-expanded={!etapasPlegadas[et.id]} onClick={()=>setEtapasPlegadas(prev=>({...prev,[et.id]:!prev[et.id]}))} className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 border-y border-slate-100 text-xs font-semibold text-slate-700"><span>Requisitos de avance · {(et.requisitos||[]).length}</span><span>{etapasPlegadas[et.id]?'Mostrar +':'Ocultar −'}</span></button>
                  <div className={etapasPlegadas[et.id]?'hidden':'p-4 space-y-3'}>
                    {!(et.requisitos||[]).length && <p className="text-xs text-slate-500">Sin requisitos configurados.</p>}
                    {(et.requisitos||[]).map((r,j)=><div key={r.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 p-2.5"><input aria-label="Nombre del requisito" required={!etapasPlegadas[et.id]} placeholder="Nombre del requisito" value={r.nombre} onChange={e=>editarEtapa(idx,{requisitos:et.requisitos.map((x,k)=>k===j?{...x,nombre:e.target.value}:x)})} className="flex-1 min-w-36 border border-slate-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500"/><label className="flex items-center gap-2 text-xs font-semibold text-slate-600"><input type="checkbox" checked={r.obligatorio} onChange={e=>editarEtapa(idx,{requisitos:et.requisitos.map((x,k)=>k===j?{...x,obligatorio:e.target.checked}:x)})} className="accent-blue-600"/>Obligatorio</label><button type="button" className="text-red-600 text-xs font-semibold p-2 hover:bg-red-50 rounded-lg" onClick={()=>editarEtapa(idx,{requisitos:et.requisitos.filter(x=>x.id!==r.id)})}>Quitar</button></div>)}
                    <button type="button" className="inline-flex items-center gap-1.5 text-blue-700 text-xs font-semibold rounded-lg bg-blue-50 px-3 py-2 hover:bg-blue-100" onClick={()=>editarEtapa(idx,{requisitos:[...(et.requisitos||[]),{id:crypto.randomUUID(),nombre:'',obligatorio:false}]})}><Plus className="w-4 h-4"/> Agregar requisito</button>
                  </div>
                </div>)}
                <button type="button" onClick={()=>setEtapasEditables(prev=>[...prev,{id:crypto.randomUUID(),color:'#64748b',requisitos:[],nombre:`${prev.length+1}. Nueva etapa`}])} className="w-full flex items-center justify-center gap-2 border-2 border-dashed border-blue-200 rounded-xl p-4 text-blue-700 text-sm font-semibold hover:bg-blue-50"><Plus className="w-4 h-4"/> Agregar etapa</button>
              </div>
              <div className="shrink-0 p-4 sm:px-6 flex justify-end gap-3 border-t border-slate-200 bg-white"><button type="button" disabled={guardandoEtapas} onClick={()=>setModalEtapasAbierto(false)} className="px-4 py-2.5 rounded-lg border border-slate-300 text-sm font-medium text-slate-700">Cancelar</button><button type="submit" disabled={guardandoEtapas} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50">{guardandoEtapas&&<Loader2 className="w-4 h-4 animate-spin"/>}Guardar etapas</button></div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
