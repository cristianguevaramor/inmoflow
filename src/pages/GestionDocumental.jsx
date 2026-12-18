import { useEffect, useMemo, useState } from 'react';
import {
  FolderPlus,
  FolderSearch,
  Archive,
  FileText,
  Upload,
  CheckCircle2,
  History,
  RotateCcw,
  Eye,
  Edit3,
  Search,
  X,
  Loader2,
  ChevronRight,
  Calendar,
  User,
  Settings,
  Plus,
  Trash2,
  Save,
} from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from '../context/AuthContext';

const tipoContractual = tipo => ['Contrato de arrendamiento', 'Compraventa', 'Corretaje'].includes(tipo);
const hoyContractual = () => new Intl.DateTimeFormat('en-CA', {timeZone:'America/Bogota',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const vigenciaContrato = c => {
  if (c.estado === 'Finalizado') return 'Finalizado';
  const hoy = hoyContractual();
  if (c.fecha_inicio > hoy) return 'Por iniciar';
  if (!c.fecha_vencimiento) return 'Vigente';
  const dias = (Date.parse(c.fecha_vencimiento)-Date.parse(hoy))/86400000;
  return dias < 0 ? 'Vencido' : dias <= 30 ? 'Por vencer' : 'Vigente';
};
const monedaContrato = v => new Intl.NumberFormat('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:2}).format(v);
const TIPOS_DOCUMENTO = [
  'Cédula de arrendatario',
  'Estudios de arrendamiento',
  'Contrato firmado',
  'Inventario del inmueble',
  'Póliza o garantía',
  'Escritura / Certificado de tradición',
];

export default function GestionDocumental() {
  const { agencia, perfil, tienePermiso } = useAuth();
  const [config, setConfig] = useState(null);
  const [configActual, setConfigActual] = useState({plantillas_documentales: [], motivos_archivo: []});
  const [archivoModal, setArchivoModal] = useState(null);
  const [edicion, setEdicion] = useState(null);
  const [histDoc, setHistDoc] = useState(null);
  const [versiones, setVersiones] = useState([]);
  const [errorModal, setErrorModal] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [mostrarEliminados, setMostrarEliminados] = useState(false);
  const [requisitoCarga, setRequisitoCarga] = useState('');

  // Subvistas principales: 'crear' | 'consultar' | 'archivados' | 'detalle'
  const [vista, setVista] = useState('consultar');
  const [expedientes, setExpedientes] = useState([]);
  const [documentos, setDocumentos] = useState([]);
  const [historial, setHistorial] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [mensaje, setMensaje] = useState({ tipo: '', texto: '' });

  // Catálogos auxiliares para selectores del paso 1
  const [clientesCatalogo, setClientesCatalogo] = useState([]);
  const [inmueblesCatalogo, setInmueblesCatalogo] = useState([]);
  const [contratosCatalogo, setContratosCatalogo] = useState([]);
  const [historialContratos, setHistorialContratos] = useState([]);
  const [formContrato, setFormContrato] = useState(null);
  const [guardandoContrato, setGuardandoContrato] = useState(false);
  const [errorContrato, setErrorContrato] = useState('');

  // Wizard de creación de expediente (Pasos 1, 2 y 3)
  const [pasoWizard, setPasoWizard] = useState(1);
  const [guardandoWizard, setGuardandoWizard] = useState(false);
  const [expedienteCreadoNum, setExpedienteCreadoNum] = useState('');
  const [expedienteWizardId, setExpedienteWizardId] = useState(null);

  const [formExpediente, setFormExpediente] = useState({
    plantilla_id: '',
      tipo: 'Contrato de arrendamiento',
    referencia: '',
    cliente_nombre: '',
    prospecto_id: '',
    inmueble_id: '',
    contrato_id: '',
    inmueble_ref: '',
    contrato_ref: '',
    estado: 'En creación',
    observaciones: '',
  });

  // Carga de documento en Wizard (Paso 2) o en Detalle
  const [archivoDoc, setArchivoDoc] = useState(null);
  const [tipoDocSeleccionado, setTipoDocSeleccionado] = useState(TIPOS_DOCUMENTO[0]);
  const [descripcionDoc, setDescripcionDoc] = useState('');
  const [subiendoDoc, setSubiendoDoc] = useState(false);

  // Filtros de consulta y archivados
  const [filtroTipo, setFiltroTipo] = useState('TODOS');
  const [filtroEstado, setFiltroEstado] = useState('TODOS');
  const [busqueda, setBusqueda] = useState('');
  const [busquedaArchivados, setBusquedaArchivados] = useState('');
  const [menuAccionId, setMenuAccionId] = useState(null);

  // Expediente seleccionado para vista detalle y pestañas internas
  const [expedienteActual, setExpedienteActual] = useState(null);
  const [tabDetalle, setTabDetalle] = useState('general'); // 'general' | 'documentos' | 'historial'
  const [busquedaDocDetalle, setBusquedaDocDetalle] = useState('');
  const [modalSubirDocAbierto, setModalSubirDocAbierto] = useState(false);

  // Modal de Historial del expediente (estilo Modulo4.6)
  const [modalHistorialExp, setModalHistorialExp] = useState(null);

  const cargarTodo = async () => {
    if (!agencia?.id) return;
    setCargando(true);
    try {
      const [resExp, resDocs, resHist, resProsp, resInm, resCont, resConfig, resHistCont] = await Promise.all([
        supabase
          .from('expedientes')
          .select('*')
          .eq('agencia_id', agencia.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('documentos_expediente')
          .select('*')
          .eq('agencia_id', agencia.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('historial_expedientes')
          .select('*')
          .eq('agencia_id', agencia.id)
          .order('created_at', { ascending: false }),
        supabase.from('prospectos').select('id, nombre_cliente, inmueble_id').eq('agencia_id', agencia.id),
        supabase.from('inmuebles').select('id, titulo, direccion, codigo').eq('agencia_id', agencia.id),
        supabase.from('contratos').select('*').eq('agencia_id', agencia.id),
        supabase.from('agencias').select('plantillas_documentales,motivos_archivo').eq('id', agencia.id).single(),
        supabase.from('historial_contratos').select('*').eq('agencia_id', agencia.id).order('created_at',{ascending:false}),
      ]);

      const fallo = [resExp, resDocs, resHist, resProsp, resInm, resCont, resConfig, resHistCont].find(r => r.error);
      if (fallo) throw fallo.error;
      setConfigActual(resConfig.data);
      setExpedienteActual(prev => prev ? resExp.data.find(e => e.id === prev.id) || null : null);
      setExpedientes(resExp.error ? [] : resExp.data || []);
      setDocumentos(resDocs.error ? [] : resDocs.data || []);
      setHistorial(resHist.error ? [] : resHist.data || []);
      setClientesCatalogo(resProsp.error ? [] : resProsp.data || []);
      setInmueblesCatalogo(resInm.error ? [] : resInm.data || []);
      setContratosCatalogo(resCont.data || []);
      setHistorialContratos(resHistCont.data || []);
    } catch (err) {
      setMensaje({ tipo: 'error', texto: `Error al cargar gestión documental: ${err.message}` });
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarTodo();
  }, [agencia?.id, perfil?.id]);


  const consultarHistDoc = async doc => {
    setErrorModal(''); setHistDoc(doc); setVersiones([]);
    const {data,error}=await supabase.from('versiones_documentos').select('*').eq('documento_id',doc.id).order('version',{ascending:false});
    if(error) setErrorModal(error.message); else setVersiones(data||[]);
  };
  const guardarEdicion = async e => {
    e.preventDefault(); if(ocupado)return; setOcupado(true);setErrorModal('');
    try {
      const {doc,accion,motivo,file,descripcion,tipo}=edicion;
      await verificarExpedienteActivo(doc.expediente_id);
      const payload={descripcion,tipo_documento:tipo,motivo_cambio:null};
      if(accion==='eliminar'){payload.eliminado=true;payload.motivo_eliminacion=motivo;}
      if(accion==='retirar'){payload.archivo_url=null;payload.estado='Pendiente';payload.motivo_cambio=motivo;}
      if(accion==='reemplazar'){
        if(!file||file.size>10*1024*1024)throw new Error('Selecciona un archivo de máximo 10 MB');
        const ruta=`${agencia.id}/${doc.expediente_id}/${crypto.randomUUID()}.${file.name.split('.').pop().replace(/[^a-zA-Z0-9]/g,'')||'bin'}`;
        const {error}=await supabase.storage.from('expedientes-docs').upload(ruta,file,{upsert:false});if(error)throw error;
        Object.assign(payload,{archivo_url:ruta,nombre_archivo:file.name,estado:'Recibido',motivo_cambio:motivo||null});
      }
      const {error}=await supabase.from('documentos_expediente').update(payload).eq('id',doc.id).select('id').single();if(error)throw error;
      setEdicion(null);await cargarTodo();
    }catch(err){setErrorModal(err.message);}finally{setOcupado(false);}
  };
  const guardarConfig=async e=>{e.preventDefault();if(ocupado)return;setOcupado(true);setErrorModal('');try{const {error}=await supabase.from('agencias').update(config).eq('id',agencia.id).select('id').single();if(error)throw error;setConfig(null);await cargarTodo();}catch(err){setErrorModal(err.message);}finally{setOcupado(false);}};
  const cambiarPlantilla=(i,patch)=>setConfig(c=>({...c,plantillas_documentales:c.plantillas_documentales.map((p,j)=>i===j?{...p,...patch}:p)}));
  const cambiarRequisito=(i,j,patch)=>cambiarPlantilla(i,{requisitos:config.plantillas_documentales[i].requisitos.map((r,k)=>j===k?{...r,...patch}:r)});
  // KPIs superiores
  const kpis = useMemo(() => {
    const activos = expedientes.filter((e) => !e.archivado);
    const archivados = expedientes.filter((e) => e.archivado);
    const contratosActivos = contratosCatalogo.filter(c => activos.some(e=>e.contrato_id===c.id) && ['Vigente','Por vencer'].includes(vigenciaContrato(c))).length;
    const porCompletar = activos.filter(
      (e) => (e.estado || '').toLowerCase() !== 'completado'
    ).length;

    return {
      totalExpedientes: activos.length,
      contratosActivos,
      porCompletar,
      totalArchivados: archivados.length,
    };
  }, [expedientes, contratosCatalogo]);


  // Iniciar asistente de creación
  const iniciarCreacion = () => {
    setPasoWizard(1);
    setExpedienteWizardId(null);
    setExpedienteCreadoNum('');
    setFormExpediente({
      plantilla_id: '',
      tipo: 'Contrato de arrendamiento',
      referencia: '',
      cliente_nombre: '',
    prospecto_id: '',
    inmueble_id: '',
    contrato_id: '',
      inmueble_ref: '',
      contrato_ref: '',
      estado: 'En creación',
      observaciones: '',
    });
    setArchivoDoc(null);
    setDescripcionDoc('');
    setVista('crear');
  };

  // Paso 1 -> Guardar expediente base y pasar a Paso 2 (Documentos)
  const handleGuardarPaso1 = async (e) => {
    e.preventDefault();
    if (!agencia?.id) return;
    setGuardandoWizard(true);
    setMensaje({ tipo: '', texto: '' });

    try {
      const { data, error } = await supabase
        .from('expedientes')
        .insert({
          agencia_id: agencia.id,
          tipo: formExpediente.tipo,
          plantilla_id: formExpediente.plantilla_id || null,
          referencia: formExpediente.referencia.trim(),
          cliente_nombre: formExpediente.cliente_nombre.trim(),
          prospecto_id: formExpediente.prospecto_id || null,
          inmueble_id: formExpediente.inmueble_id || null,
          contrato_id: formExpediente.contrato_id || null,
          inmueble_ref: formExpediente.inmueble_ref.trim(),
          contrato_ref: formExpediente.contrato_ref.trim(),
          responsable_id: perfil?.id || null,
          estado: formExpediente.estado,
          observaciones: formExpediente.observaciones.trim(),
          archivado: false,
        })
        .select()
        .single();

      if (error) throw error;

      setExpedienteWizardId(data.id);
      setExpedienteCreadoNum(data.numero_expediente);

      await cargarTodo();
      setRequisitoCarga('');
      setPasoWizard(2);
    } catch (err) {
      setMensaje({ tipo: 'error', texto: `No se pudo crear el expediente: ${err.message}` });
    } finally {
      setGuardandoWizard(false);
    }
  };

  const mensajeArchivado = 'Este expediente se encuentra archivado. Debes restaurarlo antes de añadir o modificar documentos.';
  const verificarExpedienteActivo = async (id) => {
    const {data,error} = await supabase.from('expedientes').select('archivado').eq('id',id).eq('agencia_id',agencia.id).single();
    if(error) throw error;
    if(data.archivado) throw new Error(mensajeArchivado);
  };

  // Subir documento a Storage y registrar en documentos_expediente
  const subirDocumentoAExpediente = async (expId) => {
    if (!archivoDoc || !expId || !agencia?.id) throw new Error('Selecciona un archivo y un expediente válido.');

    await verificarExpedienteActivo(expId);
    const tamanoMaxBytes = 10 * 1024 * 1024;
    if (archivoDoc.size > tamanoMaxBytes) {
      throw new Error('El archivo supera el límite permitido de 10 MB.');
    }

    const extension = archivoDoc.name.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'bin';
    const rutaStorage = `${agencia.id}/${expId}/${crypto.randomUUID()}.${extension}`;
    const { error: upError } = await supabase.storage
      .from('expedientes-docs')
      .upload(rutaStorage, archivoDoc, { upsert: false });
    if (upError) throw upError;

    const payload = {
      expediente_id: expId,
      agencia_id: agencia.id,
      tipo_documento: tipoDocSeleccionado,
      nombre_archivo: archivoDoc.name,
      archivo_url: rutaStorage,
      descripcion: descripcionDoc.trim(),
      estado: 'Recibido',
    };
    const {error: dbError} = requisitoCarga ? await supabase.from('documentos_expediente').update({nombre_archivo: payload.nombre_archivo, archivo_url: rutaStorage, descripcion: payload.descripcion, estado: 'Recibido', motivo_cambio: null}).eq('id', requisitoCarga).eq('expediente_id', expId).select('id').single() : await supabase.from('documentos_expediente').insert(payload);

    if (dbError) throw new Error(`Archivo cargado, pero no registrado: ${dbError.message}. Informa al administrador.`);

  };

  // Paso 2 -> Guardar documento y avanzar al Paso 3 (Finalizar)
  const handleGuardarPaso2 = async (e) => {
    e.preventDefault();
    if (!expedienteWizardId) return;

    setSubiendoDoc(true);
    setMensaje({ tipo: '', texto: '' });

    try {
      if (archivoDoc) {
        await subirDocumentoAExpediente(expedienteWizardId);
      }
      await cargarTodo();
      setPasoWizard(3);
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err.message });
    } finally {
      setSubiendoDoc(false);
    }
  };

  // Finalizar asistente y volver a consultar
  const finalizarAsistente = async () => {
    await cargarTodo();
    setMensaje({
      tipo: 'exito',
      texto: `Expediente N° ${expedienteCreadoNum} registrado correctamente.`,
    });
    setVista('consultar');
  };

  // Abrir vista de detalle de un expediente
  const abrirDetalleExpediente = (exp, pestanaInicial = 'general') => {
    setFormContrato(null); setErrorContrato('');
    setExpedienteActual(exp);
    setTabDetalle(pestanaInicial);
    setBusquedaDocDetalle('');
    setVista('detalle');
  };

  // Cambiar estado de un expediente
  const cambiarEstadoExpediente = async (exp, nuevoEstado) => {
    try {
      const { error } = await supabase
        .from('expedientes')
        .update({ estado: nuevoEstado })
        .eq('id', exp.id).select('id').single();
      if (error) throw error;


      setExpedienteActual((prev) => (prev ? { ...prev, estado: nuevoEstado } : prev));
      await cargarTodo();
      setMensaje({ tipo: 'exito', texto: `Estado actualizado a "${nuevoEstado}".` });
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err.message });
    }
  };

  // Archivar o restaurar expediente
  const toggleArchivarExpediente = async (exp, archivar, datos = null) => {
    if (archivar && !datos) { setErrorModal(''); setArchivoModal({exp, motivo: '', detalle: ''}); setMenuAccionId(null); return; }
    try {
      const { error } = await supabase
        .from('expedientes')
        .update({
          archivado: archivar,
          ...(archivar ? {motivo_archivo_id: datos.motivo, observaciones_archivo: datos.detalle} : {}),
        })
        .eq('id', exp.id).select('id').single();

      if (error) throw error;


      setMenuAccionId(null);
      setArchivoModal(null);
      await cargarTodo();
      setMensaje({
        tipo: 'exito',
        texto: archivar
          ? `Expediente N° ${exp.numero_expediente} archivado.`
          : `Expediente N° ${exp.numero_expediente} restaurado.`,
      });
    } catch (err) {
      setErrorModal(err.message);
      setMensaje({ tipo: 'error', texto: err.message });
    }
  };


  const abrirArchivoPrivado = async (doc) => {
    const ventana = window.open('about:blank', '_blank');
    if (!ventana) {
      setMensaje({ tipo: 'error', texto: 'Permite las ventanas emergentes para abrir el archivo.' });
      return;
    }
    ventana.opener = null;
    try {
      const { data, error } = await supabase.storage.from('expedientes-docs').createSignedUrl(doc.archivo_url, 60);
      if (error || !data?.signedUrl) throw error || new Error('No se pudo generar el enlace.');
      ventana.location.replace(data.signedUrl);
    } catch (err) {
      ventana.close();
      setMensaje({ tipo: 'error', texto: `No se pudo abrir el archivo: ${err.message}` });
    }
  };

  // Subir documento desde el modal dentro de Detalle
  const handleSubirDocDesdeDetalle = async (e) => {
    e.preventDefault();
    if (!expedienteActual?.id || !archivoDoc) return;
    setSubiendoDoc(true);
    setErrorModal('');
    try {
      await subirDocumentoAExpediente(expedienteActual.id);
      setArchivoDoc(null);
      setDescripcionDoc('');
      setModalSubirDocAbierto(false);
      await cargarTodo();
      setMensaje({ tipo: 'exito', texto: 'Documento adjuntado al expediente.' });
    } catch (err) {
      setErrorModal(err.message);
    } finally {
      setSubiendoDoc(false);
    }
  };

  // Código real del inmueble, según el catálogo que el usuario tiene permitido consultar.
  const codigosInmueblePorId = useMemo(
    () => new Map(inmueblesCatalogo.map(i => [i.id, i.codigo])),
    [inmueblesCatalogo]
  );

  // Listas filtradas
  const expedientesActivosFiltrados = useMemo(() => {
    return expedientes
      .filter((e) => !e.archivado)
      .filter((e) => {
        const q = busqueda.trim().toLowerCase();
        const coincideTexto =
          !q ||
          String(codigosInmueblePorId.get(e.inmueble_id) ?? '').toLowerCase().includes(q) ||
          e.numero_expediente?.toLowerCase().includes(q) ||
          e.cliente_nombre?.toLowerCase().includes(q) ||
          e.inmueble_ref?.toLowerCase().includes(q) ||
          e.referencia?.toLowerCase().includes(q);
        const coincideTipo = filtroTipo === 'TODOS' || e.tipo === filtroTipo;
        const coincideEstado = filtroEstado === 'TODOS' || e.estado === filtroEstado;
        return coincideTexto && coincideTipo && coincideEstado;
      });
  }, [expedientes, busqueda, filtroTipo, filtroEstado, codigosInmueblePorId]);

  const expedientesArchivadosFiltrados = useMemo(() => {
    return expedientes
      .filter((e) => e.archivado)
      .filter((e) => {
        const q = busquedaArchivados.trim().toLowerCase();
        return (
          !q ||
          String(codigosInmueblePorId.get(e.inmueble_id) ?? '').toLowerCase().includes(q) ||
          e.numero_expediente?.toLowerCase().includes(q) ||
          e.cliente_nombre?.toLowerCase().includes(q) ||
          e.inmueble_ref?.toLowerCase().includes(q)
        );
      });
  }, [expedientes, busquedaArchivados, codigosInmueblePorId]);

  const docsExpedienteActual = useMemo(() => {
    if (!expedienteActual?.id) return [];
    return documentos
      .filter((d) => d.expediente_id === expedienteActual.id && (mostrarEliminados || !d.eliminado))
      .filter((d) => {
        const q = busquedaDocDetalle.toLowerCase();
        return (
          !q ||
          d.tipo_documento?.toLowerCase().includes(q) ||
          d.nombre_archivo?.toLowerCase().includes(q)
        );
      });
  }, [documentos, expedienteActual?.id, busquedaDocDetalle, mostrarEliminados]);

  const historialExpedienteActual = useMemo(() => {
    if (!expedienteActual?.id) return [];
    return [...historial.filter(h => h.expediente_id === expedienteActual.id), ...historialContratos.filter(h=>h.contrato_id===expedienteActual.contrato_id).map(h=>({...h, contractual:true}))].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
  }, [historial, historialContratos, expedienteActual?.id, expedienteActual?.contrato_id]);

  const contratoActual = contratosCatalogo.find(c=>c.id===expedienteActual?.contrato_id);
  const abrirFormContrato = accion => {
    setErrorContrato('');
    setFormContrato({expId:expedienteActual.id, accion, inicio:contratoActual?.fecha_inicio || hoyContractual(), fin:contratoActual?.fecha_vencimiento || '', valor:contratoActual?.valor_canon_venta ?? ''});
  };
  const guardarContrato = async e => {
    e.preventDefault(); if(guardandoContrato || !formContrato)return;
    setGuardandoContrato(true);setErrorContrato('');
    try {
      const f=formContrato;
      const {error}=await supabase.rpc('guardar_contrato_expediente',{p_expediente_id:f.expId,p_fecha_inicio:f.inicio||null,p_fecha_vencimiento:f.fin||null,p_valor:f.valor===''?null:f.valor,p_accion:f.accion});
      if(error)throw error;
      setFormContrato(null); await cargarTodo();
      setMensaje({tipo:'exito',texto:'Información contractual guardada correctamente.'});
    }catch(err){setErrorContrato(err.message);}finally{setGuardandoContrato(false);}
  };

  const badgeEstado = (estado) => {
    const est = (estado || '').toLowerCase();
    if (est.includes('complet')) return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (est.includes('revisi')) return 'bg-amber-50 text-amber-800 border-amber-200';
    if (est.includes('pendien')) return 'bg-red-50 text-red-700 border-red-200';
    return 'bg-blue-50 text-blue-700 border-blue-200';
  };

  return (
    <div className="space-y-6">
      {/* Encabezado Superior */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Gestión Documental</h1>
        {tienePermiso('configurar_flujos_documentales') && <button type="button" className="mt-3 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 text-sm font-semibold cursor-pointer transition" onClick={()=>{setErrorModal('');setConfig(structuredClone(configActual));}}><Settings className="w-4 h-4"/> Configurar plantillas y motivos de archivo</button>}
        <p className="text-sm text-slate-500 mt-1">
          Administra expedientes digitales, carga de documentos soportados, archivo histórico y trazabilidad.
        </p>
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

      {/* Fila Superior de KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <p className="text-2xl font-bold text-slate-900">{kpis.totalExpedientes} expedientes</p>
          <p className="text-xs text-slate-500 mt-1">Expedientes activos en gestión</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <p className="text-2xl font-bold text-slate-900">
            {kpis.contratosActivos} contratos activos
          </p>
          <p className="text-xs text-slate-500 mt-1">Contratos vigentes o próximos a vencer</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <p className="text-2xl font-bold text-slate-900">{kpis.porCompletar} por completar</p>
          <p className="text-xs text-slate-500 mt-1">Pendientes de cierre o validación</p>
        </div>
      </div>

      {/* Navegación Lateral Interna + Área Principal */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Menú de acciones del módulo (Creación / Consultar / Archivados) */}
        <div className="lg:col-span-3 space-y-2.5">
          <button
            type="button"
            onClick={iniciarCreacion}
            className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border text-sm font-semibold transition cursor-pointer ${
              vista === 'crear'
                ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <FolderPlus className="w-4 h-4 text-blue-500" />
              Creación de expedientes
            </span>
            <ChevronRight className="w-4 h-4 opacity-60" />
          </button>

          <button
            type="button"
            onClick={() => setVista('consultar')}
            className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border text-sm font-semibold transition cursor-pointer ${
              vista === 'consultar' || vista === 'detalle'
                ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <FolderSearch className="w-4 h-4 text-blue-500" />
              Consultar expedientes
            </span>
            <ChevronRight className="w-4 h-4 opacity-60" />
          </button>

          <button
            type="button"
            onClick={() => setVista('archivados')}
            className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border text-sm font-semibold transition cursor-pointer ${
              vista === 'archivados'
                ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <Archive className="w-4 h-4 text-blue-500" />
              Expedientes archivados
            </span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold">
              {kpis.totalArchivados}
            </span>
          </button>
        </div>

        {/* Contenido Principal */}
        <div className="lg:col-span-9">
          {cargando ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-14 flex justify-center">
              <Loader2 className="w-7 h-7 animate-spin text-slate-700" />
            </div>
          ) : vista === 'crear' ? (
            /* ==================== ASISTENTE CREAR EXPEDIENTE (PASOS 1, 2 Y 3) ==================== */
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900 text-center">
                  Crear un nuevo expediente
                </h2>

                {/* Indicador de 3 pasos */}
                <div className="flex items-center justify-center gap-4 sm:gap-8 mt-4">
                  {[
                    { num: 1, label: 'Información básica' },
                    { num: 2, label: 'Documentos' },
                    { num: 3, label: 'Finalizar' },
                  ].map((step) => {
                    const activo = pasoWizard === step.num;
                    const completado = pasoWizard > step.num;
                    return (
                      <div key={step.num} className="flex flex-col items-center gap-1">
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold border-2 ${
                            activo
                              ? 'bg-blue-600 text-white border-blue-600'
                              : completado
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-slate-50 text-slate-400 border-slate-300'
                          }`}
                        >
                          {step.num}
                        </div>
                        <span
                          className={`text-xs font-medium ${
                            activo ? 'text-slate-900 font-semibold' : 'text-slate-500'
                          }`}
                        >
                          {step.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* PASO 1: INFORMACIÓN BÁSICA */}
              {pasoWizard === 1 && (
                <form onSubmit={handleGuardarPaso1} className="space-y-5 border-t border-slate-200 pt-6">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-slate-600">
                    Datos del expediente
                  </h3>
                  <label className="block text-sm font-semibold text-slate-700">Plantilla documental<select className="block w-full mt-1.5 px-3.5 py-2.5 border border-slate-300 rounded-lg bg-white text-sm text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-slate-100" value={formExpediente.plantilla_id} onChange={e=>setFormExpediente({...formExpediente,plantilla_id:e.target.value})}><option value="">Sin plantilla</option>{configActual.plantillas_documentales.map(p=><option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="gestiondocumental-campo-2" className="block text-xs font-semibold text-slate-700 mb-1">
                        Tipo de expediente *
                      </label>
                      <select id="gestiondocumental-campo-2"
                        required
                        value={formExpediente.tipo}
                        onChange={(e) =>
                          setFormExpediente({ ...formExpediente, tipo: e.target.value })
                        }
                        className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm bg-white outline-none focus:ring-2 focus:ring-blue-600"
                      >
                        <option value="Contrato de arrendamiento">Contrato de arrendamiento</option>
                        <option value="Compraventa">Compraventa</option>
                        <option value="Corretaje">Corretaje</option>
                        <option value="Inmueble">Inmueble</option>
                        <option value="Cliente">Cliente</option>
                        <option value="Empleado">Empleado</option>
                      </select>
                    </div>

                    <div>
                      <label htmlFor="gestiondocumental-campo-3" className="block text-xs font-semibold text-slate-700 mb-1">
                        Nombre o referencia *
                      </label>
                      <input id="gestiondocumental-campo-3"
                        type="text"
                        required
                        value={formExpediente.referencia}
                        onChange={(e) =>
                          setFormExpediente({ ...formExpediente, referencia: e.target.value })
                        }
                        placeholder="Ej: Apartamento 302 - Laura Torres"
                        className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>

                    <div>
                      <label htmlFor="gestiondocumental-campo-4" className="block text-xs font-semibold text-slate-700 mb-1">Prospecto relacionado (opcional)</label>
                      <select id="gestiondocumental-campo-4" className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-600" value={formExpediente.prospecto_id} onChange={e => {
                        const p = clientesCatalogo.find(x => x.id === e.target.value);
                        setFormExpediente(f => ({ ...f, prospecto_id: e.target.value, cliente_nombre: p?.nombre_cliente || f.cliente_nombre }));
                      }}>
                        <option value="">Sin prospecto relacionado</option>
                        {clientesCatalogo.filter(p => !formExpediente.inmueble_id || !p.inmueble_id || p.inmueble_id === formExpediente.inmueble_id).map(p => <option key={p.id} value={p.id}>{p.nombre_cliente} — {p.id.slice(0,8)}</option>)}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="gestiondocumental-campo-5" className="block text-xs font-semibold text-slate-700 mb-1">Cliente *</label>
                      <input id="gestiondocumental-campo-5" required className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-600" value={formExpediente.cliente_nombre} onChange={e => setFormExpediente(f => ({ ...f, cliente_nombre: e.target.value, prospecto_id: '' }))} placeholder="Nombre del cliente" />
                    </div>
                    <div>
                      <label htmlFor="gestiondocumental-campo-6" className="block text-xs font-semibold text-slate-700 mb-1">Inmueble relacionado (opcional)</label>
                      <select id="gestiondocumental-campo-6" className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-600" value={formExpediente.inmueble_id} onChange={e => {
                        const i = inmueblesCatalogo.find(x => x.id === e.target.value);
                        setFormExpediente(f => ({ ...f, inmueble_id: e.target.value, inmueble_ref: i?.titulo || i?.direccion || '', contrato_id: '', contrato_ref: '', prospecto_id: clientesCatalogo.some(p => p.id === f.prospecto_id && (!i || !p.inmueble_id || p.inmueble_id === i.id)) ? f.prospecto_id : '' }));
                      }}>
                        <option value="">Sin inmueble relacionado</option>
                        {inmueblesCatalogo.map(i => <option key={i.id} value={i.id}>{i.codigo} — {i.titulo || i.direccion}</option>)}
                      </select>
                    </div>

                  </div>

                  {/* Barra de metadatos: Fecha, Responsable, Estado */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs">
                    <div>
                      <span className="text-slate-500 block">Fecha de creación</span>
                      <span className="font-semibold text-slate-800">
                        {new Date().toLocaleDateString('es-CO')}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Responsable</span>
                      <span className="font-semibold text-slate-800">
                        {perfil?.nombre_completo || 'Usuario actual'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block mb-1">Estado</span>
                      <select aria-label="Estado del expediente"
                        value={formExpediente.estado}
                        onChange={(e) =>
                          setFormExpediente({ ...formExpediente, estado: e.target.value })
                        }
                        className="w-full px-2.5 py-1 border border-slate-300 rounded-md bg-white font-medium text-slate-800"
                      >
                        <option value="En creación">En creación</option>
                        <option value="En revisión">En revisión</option>
                        <option value="Pendiente">Pendiente</option>
                        <option value="Completado">Completado</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="gestiondocumental-campo-8" className="block text-xs font-semibold text-slate-700 mb-1">
                      Observaciones
                    </label>
                    <textarea id="gestiondocumental-campo-8"
                      rows={3}
                      value={formExpediente.observaciones}
                      onChange={(e) =>
                        setFormExpediente({ ...formExpediente, observaciones: e.target.value })
                      }
                      placeholder="Notas adicionales del expediente..."
                      className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-600 resize-none"
                    />
                  </div>

                  <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setVista('consultar')}
                      className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={guardandoWizard}
                      className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
                    >
                      {guardandoWizard && <Loader2 className="w-4 h-4 animate-spin" />}
                      Siguiente
                    </button>
                  </div>
                </form>
              )}

              {/* PASO 2: CARGA DE DOCUMENTOS */}
              {pasoWizard === 2 && (
                <form onSubmit={handleGuardarPaso2} className="space-y-5 border-t border-slate-200 pt-6">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-slate-600">
                    Carga de documentos
                  </h3>

                  <label className="focus-within:ring-2 focus-within:ring-blue-600 border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-2xl p-8 flex flex-col items-center justify-center text-center bg-slate-50/60 cursor-pointer transition">
                    <Upload className="w-8 h-8 text-blue-600 mb-2" />
                    <p className="text-sm font-semibold text-slate-800">
                      {archivoDoc
                        ? `Archivo seleccionado: ${archivoDoc.name}`
                        : 'Arrastra un archivo o selecciona'}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Formatos permitidos: PDF, PNG, JPG, DOC, DOCX • Máximo 10 MB
                    </p>
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                      onChange={(e) => setArchivoDoc(e.target.files?.[0] || null)}
                      className="sr-only"
                    />
                  </label>

                  <div>
                    <label htmlFor="gestiondocumental-campo-10" className="block text-xs font-semibold text-slate-700 mb-1">
                      Tipo de documento *
                    </label>
                    <select id="gestiondocumental-campo-10" className="block w-full mt-1.5 px-3.5 py-2.5 border border-slate-300 rounded-lg bg-white text-sm text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-slate-100 mb-3" value={requisitoCarga} onChange={e=>setRequisitoCarga(e.target.value)}><option value="">Documento adicional</option>{documentos.filter(d=>d.expediente_id===(vista==='crear'?expedienteWizardId:expedienteActual?.id)&&!d.eliminado&&!d.archivo_url).map(d=><option key={d.id} value={d.id}>{d.tipo_documento} {d.obligatorio?'(obligatorio)':''}</option>)}</select>
                    <select aria-label="Tipo de documento"
                      value={tipoDocSeleccionado}
                      onChange={(e) => setTipoDocSeleccionado(e.target.value)}
                      className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm bg-white outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      {TIPOS_DOCUMENTO.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="gestiondocumental-campo-12" className="block text-xs font-semibold text-slate-700 mb-1">
                      Descripción (opcional)
                    </label>
                    <textarea id="gestiondocumental-campo-12"
                      rows={3}
                      value={descripcionDoc}
                      onChange={(e) => setDescripcionDoc(e.target.value)}
                      placeholder="Ingrese una descripción..."
                      className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-600 resize-none"
                    />
                  </div>

                  <div className="pt-3 flex items-center justify-between border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setPasoWizard(3)}
                      className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Omitir carga por ahora
                    </button>

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setVista('consultar')}
                        className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={subiendoDoc}
                        className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
                      >
                        {subiendoDoc && <Loader2 className="w-4 h-4 animate-spin" />}
                        Guardar
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* PASO 3: CONFIRMACIÓN Y FINALIZAR */}
              {pasoWizard === 3 && (
                <div className="py-8 flex flex-col items-center text-center space-y-4 border-t border-slate-100">
                  <CheckCircle2 className="w-16 h-16 text-emerald-600" />
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl px-6 py-4 max-w-md">
                    <p className="text-sm font-semibold text-slate-800">
                      El expediente fue creado correctamente con el número
                    </p>
                    <p className="text-2xl font-extrabold text-blue-600 tracking-wider mt-1">
                      {expedienteCreadoNum}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={finalizarAsistente}
                    className="px-6 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
                  >
                    FINALIZAR
                  </button>
                </div>
              )}
            </div>
          ) : vista === 'detalle' && expedienteActual ? (
            /* ==================== VISTA DETALLE DE EXPEDIENTE ==================== */
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <button
                    type="button"
                    onClick={() => setVista('consultar')}
                    className="text-xs font-medium text-blue-600 hover:underline mb-1 block cursor-pointer"
                  >
                    ← Volver a la lista de expedientes
                  </button>
                  <div className="flex items-center gap-3">
                    <h2 className="text-xl font-bold text-slate-900">
                      Expediente N° {expedienteActual.numero_expediente}
                    </h2>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badgeEstado(
                        expedienteActual.estado
                      )}`}
                    >
                      {expedienteActual.estado}
                    </span>
                  </div>
                </div>

                <select aria-label="Estado del expediente"
                  value={expedienteActual.estado}
                  onChange={(e) => cambiarEstadoExpediente(expedienteActual, e.target.value)}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-medium bg-white"
                >
                  <option value="En creación">En creación</option>
                  <option value="En revisión">En revisión</option>
                  <option value="Pendiente">Pendiente</option>
                  <option value="Completado">Completado</option>
                </select>
              </div>

              {/* Pestañas: Información general | Documentos (N) | Historial */}
              <div className="flex gap-2 border-b border-slate-200">
                <button
                  type="button"
                  onClick={() => setTabDetalle('general')}
                  className={`px-4 py-2 text-xs font-bold uppercase tracking-wider border-b-2 cursor-pointer ${
                    tabDetalle === 'general'
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Información general
                </button>
                <button
                  type="button"
                  onClick={() => setTabDetalle('documentos')}
                  className={`px-4 py-2 text-xs font-bold uppercase tracking-wider border-b-2 cursor-pointer ${
                    tabDetalle === 'documentos'
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Documentos ({docsExpedienteActual.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTabDetalle('historial')}
                  className={`px-4 py-2 text-xs font-bold uppercase tracking-wider border-b-2 cursor-pointer ${
                    tabDetalle === 'historial'
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Historial
                </button>
              </div>

              {/* Tarjeta Datos de expedientes */}
              {tabDetalle === 'general' && <>
              <div className="bg-slate-50 rounded-2xl border border-slate-200 p-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div className="space-y-1.5">
                  <p>
                    <span className="text-slate-500">Tipo:</span>{' '}
                    <strong className="text-slate-900">{expedienteActual.tipo}</strong>
                  </p>
                  <p>
                    <span className="text-slate-500">Cliente:</span>{' '}
                    <strong className="text-slate-900">{expedienteActual.cliente_nombre}</strong>
                  </p>
                  <p>
                    <span className="text-slate-500">Inmueble:</span>{' '}
                    <strong className="text-slate-900">
                      {expedienteActual.inmueble_ref || '—'}
                    </strong>
                  </p>

                </div>

                <div className="space-y-1.5">
                  <p>
                    <span className="text-slate-500">Fecha de creación:</span>{' '}
                    <strong className="text-slate-900">
                      {new Date(expedienteActual.created_at).toLocaleDateString('es-CO')}
                    </strong>
                  </p>
                  <p>
                    <span className="text-slate-500">Responsable:</span>{' '}
                    <strong className="text-slate-900">
                      {expedienteActual.responsable_nombre || 'Responsable'}
                    </strong>
                  </p>
                  <p>
                    <span className="text-slate-500">Observaciones:</span>{' '}
                    <span className="text-slate-700">
                      {expedienteActual.observaciones || 'Sin observaciones'}
                    </span>
                  </p>
                </div>
              </div>

              {tipoContractual(expedienteActual.tipo) && <section className="rounded-2xl border border-slate-200 p-5 space-y-4">
                <div className="flex flex-wrap justify-between items-center gap-3"><div><h3 className="font-bold text-slate-900">Información contractual</h3><p className="text-xs text-slate-500">El contrato firmado se adjunta en Documentos.</p></div>{contratoActual && <span className={`rounded-full px-3 py-1 text-xs font-semibold ${vigenciaContrato(contratoActual)==='Vencido'?'bg-red-50 text-red-700':vigenciaContrato(contratoActual)==='Por vencer'?'bg-amber-50 text-amber-800':'bg-slate-100 text-slate-700'}`}>{vigenciaContrato(contratoActual)}</span>}</div>
                {contratoActual ? <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm bg-slate-50 rounded-xl p-4"><div><p className="text-slate-500">Inicio</p><strong>{contratoActual.fecha_inicio}</strong></div><div><p className="text-slate-500">Vencimiento</p><strong>{contratoActual.fecha_vencimiento || 'Sin vencimiento'}</strong></div><div><p className="text-slate-500">{contratoActual.tipo_contrato==='Arrendamiento'?'Canon mensual':'Valor contractual'}</p><strong>{monedaContrato(contratoActual.valor_canon_venta)}</strong></div></div> : <p className="text-sm text-slate-500">{expedienteActual.contrato_id?'Contrato vinculado no disponible para consulta.':!expedienteActual.inmueble_id?'Se requiere un inmueble relacionado para registrar información contractual.':'Aún no se ha registrado información contractual.'}</p>}
                {!expedienteActual.archivado && expedienteActual.inmueble_id && (!expedienteActual.contrato_id || contratoActual) && contratoActual?.estado!=='Finalizado' && !formContrato && <div className="flex flex-wrap gap-2"><button type="button" onClick={()=>abrirFormContrato('guardar')} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold">{contratoActual?'Editar información':'Registrar información contractual'}</button>{contratoActual?.fecha_vencimiento && <button type="button" onClick={()=>abrirFormContrato('renovar')} className="px-4 py-2 border rounded-lg text-sm font-semibold">Renovar contrato</button>}{contratoActual && <button type="button" onClick={()=>abrirFormContrato('finalizar')} className="px-4 py-2 border rounded-lg text-sm font-semibold">Finalizar contrato</button>}</div>}
                {formContrato?.expId===expedienteActual.id && <form onSubmit={guardarContrato} className="space-y-4 border-t pt-4"><h4 className="font-semibold">{formContrato.accion==='finalizar'?'Confirmar finalización':formContrato.accion==='renovar'?'Renovar contrato':'Datos contractuales'}</h4>{formContrato.accion==='finalizar'?<p className="text-sm text-slate-600">El contrato quedará finalizado y no podrá editarse ni renovarse. Los documentos se conservan.</p>:<div className="grid grid-cols-1 sm:grid-cols-3 gap-3">{[['inicio','Fecha de inicio'],['fin','Fecha de vencimiento'],['valor',expedienteActual.tipo==='Contrato de arrendamiento'?'Canon mensual':'Valor contractual']].map(([k,label])=><label key={k} className="text-sm font-semibold text-slate-700">{label}<input className="block w-full mt-1 border border-slate-300 rounded-lg p-2 text-sm disabled:bg-slate-100" type={k==='valor'?'number':'date'} min={k==='valor'?'0.01':k==='fin'?formContrato.inicio:undefined} step={k==='valor'?'0.01':undefined} required={k!=='fin'||expedienteActual.tipo==='Contrato de arrendamiento'||formContrato.accion==='renovar'} disabled={guardandoContrato||(k==='inicio'&&formContrato.accion==='renovar')} value={formContrato[k]} onChange={e=>setFormContrato(f=>({...f,[k]:e.target.value}))}/></label>)}</div>}{errorContrato&&<p role="alert" className="text-sm text-red-700">{errorContrato}</p>}<div className="flex justify-end gap-2"><button type="button" disabled={guardandoContrato} onClick={()=>setFormContrato(null)} className="px-4 py-2 border rounded-lg text-sm">Cancelar</button><button disabled={guardandoContrato} className="px-4 py-2 bg-slate-900 text-white rounded-lg text-sm font-semibold">{guardandoContrato?'Guardando…':'Confirmar'}</button></div></form>}
              </section>}
              <div className="border rounded-xl p-4 text-sm">{(()=>{const ds=documentos.filter(d=>d.expediente_id===expedienteActual.id&&!d.eliminado);const ok=ds.filter(d=>d.estado==='Recibido'&&d.archivo_url).length;return <><strong>Progreso documental: {ok}/{ds.length}</strong><progress className="block w-full mt-2" max={ds.length||1} value={ok}/><p>Obligatorios pendientes: {ds.filter(d=>d.obligatorio&&(d.estado!=='Recibido'||!d.archivo_url)).length}</p></>})()}</div>
              </>}
              {tabDetalle === 'historial' ? (
                <div className="space-y-3">
                  {historialExpedienteActual.length === 0 ? (
                    <p className="text-sm text-slate-500">No hay eventos registrados aún.</p>
                  ) : (
                    historialExpedienteActual.map((ev) => (
                      <div
                        key={ev.id}
                        className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-4 text-sm"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">{ev.titulo}</p>
                          <p className="text-xs text-slate-500">{ev.detalle}</p>
                          {ev.contractual && ev.datos_anteriores && [['fecha_inicio','Inicio'],['fecha_vencimiento','Vencimiento'],['valor_canon_venta','Valor'],['estado','Estado']].filter(([k])=>ev.datos_anteriores[k]!==ev.datos_nuevos?.[k]).map(([k,label])=><p key={k} className="text-xs text-slate-600">{label}: {ev.datos_anteriores[k]??'—'} → {ev.datos_nuevos?.[k]??'—'}</p>)}
                        </div>
                        <div className="text-right text-xs text-slate-500 shrink-0">
                          <span className="block font-medium text-slate-700">
                            {new Date(ev.created_at).toLocaleString('es-CO')}
                          </span>
                          <span>{ev.usuario_nombre}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : (
                /* Sección Documentos asociados */
                tabDetalle === 'documentos' && <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <h3 className="text-base font-bold text-slate-900">Documentos asociados</h3>
                    <label className="text-xs"><input type="checkbox" checked={mostrarEliminados} onChange={e=>setMostrarEliminados(e.target.checked)}/> Mostrar eliminados</label>
                    <div className="flex items-center gap-2.5">
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input aria-label="Buscar documento"
                          type="text"
                          value={busquedaDocDetalle}
                          onChange={(e) => setBusquedaDocDetalle(e.target.value)}
                          placeholder="Buscar..."
                          className="pl-9 pr-3 py-1.5 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>

                      <button
                        type="button"
                        aria-disabled={expedienteActual.archivado}
                        onClick={() => { if(expedienteActual.archivado) return; setErrorModal(''); setArchivoDoc(null); setDescripcionDoc(''); setRequisitoCarga(''); setModalSubirDocAbierto(true); }}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-white text-xs font-semibold ${expedienteActual.archivado ? 'bg-slate-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700 cursor-pointer'}`}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Cargar documentos
                      </button>
                    </div>
                  </div>

                  {expedienteActual.archivado && <div role="alert" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><strong>Expediente archivado.</strong> {mensajeArchivado}</div>}
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600 uppercase">
                          <th className="py-3 px-4">Documentos</th>
                          <th className="py-3 px-4">Estado</th>
                          <th className="py-3 px-4">Fecha</th>
                          <th className="py-3 px-4 text-right">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {docsExpedienteActual.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="py-8 text-center text-slate-500 text-xs">
                              No hay documentos cargados en este expediente.
                            </td>
                          </tr>
                        ) : (
                          docsExpedienteActual.map((doc) => (
                            <tr key={doc.id} className="hover:bg-slate-50/70">
                              <td className="py-3 px-4">
                                <p className="font-semibold text-slate-900">
                                  {doc.tipo_documento}
                                </p>
                                <p className="text-xs text-slate-500">{doc.nombre_archivo}</p><p className="text-xs text-slate-500">{doc.obligatorio?'Obligatorio':'Opcional'} {doc.eliminado?'· Eliminado':''}</p><p className="mt-2 text-xs text-slate-700 whitespace-pre-wrap break-words max-w-sm"><span className="font-semibold">Descripción: </span>{doc.descripcion?.trim() || 'Sin descripción'}</p>
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`px-2.5 py-0.5 rounded-md text-xs font-semibold border ${badgeEstado(
                                    doc.estado
                                  )}`}
                                >
                                  {doc.estado}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-xs text-slate-600">
                                {new Date(doc.created_at).toLocaleDateString('es-CO')}
                              </td>
                              <td className="py-3 px-4 text-right"><div className="flex flex-wrap justify-end items-center gap-2">
                                <button type="button" className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition disabled:opacity-50 cursor-pointer" onClick={()=>consultarHistDoc(doc)}><History className="w-3.5 h-3.5"/> Historial</button>
                                {!doc.eliminado&&!expedienteActual.archivado&&<button type="button" className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition disabled:opacity-50 cursor-pointer" onClick={()=>{setErrorModal('');setEdicion({doc,descripcion:doc.descripcion||'',tipo:doc.tipo_documento,accion:'editar',motivo:'',file:null});}}><Edit3 className="w-3.5 h-3.5"/> Editar</button>}
                                {doc.archivo_url ? (
                                  <button
                                    type="button"
                                    onClick={() => abrirArchivoPrivado(doc)}
                                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition disabled:opacity-50 cursor-pointer"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    Ver
                                  </button>
                                ) : (
                                  <span className="text-xs text-slate-400">Sin archivo</span>
                                )}</div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          ) : vista === 'archivados' ? (
            /* ==================== EXPEDIENTES ARCHIVADOS ==================== */
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Expedientes archivados</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Consulta y recuperación de expedientes históricos
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div className="relative flex-1 w-full">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input aria-label="Buscar expediente archivado"
                    type="text"
                    value={busquedaArchivados}
                    onChange={(e) => setBusquedaArchivados(e.target.value)}
                    placeholder="Buscar por cliente, código de inmueble o expediente..."
                    className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div className="w-24 h-24 rounded-full border-2 border-slate-300 flex flex-col items-center justify-center shrink-0">
                  <span className="text-[10px] font-semibold text-slate-500 uppercase">
                    Total
                  </span>
                  <span className="text-2xl font-bold text-slate-900">
                    {kpis.totalArchivados}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600 uppercase">
                      <th className="py-3 px-4">N° Expediente</th>
                      <th className="py-3 px-4">Cliente</th>
                      <th className="py-3 px-4">Código del inmueble</th>
                      <th className="py-3 px-4">Tipo</th>
                      <th className="py-3 px-4">Fecha de Archivo</th>
                      <th className="py-3 px-4 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {expedientesArchivadosFiltrados.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-500 text-xs">
                          No hay expedientes archivados.
                        </td>
                      </tr>
                    ) : (
                      expedientesArchivadosFiltrados.map((exp) => (
                        <tr key={exp.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-bold text-slate-900">
                            {exp.numero_expediente}
                          </td>
                          <td className="py-3 px-4 text-slate-700">{exp.cliente_nombre}</td>
                          <td className="py-3 px-4 text-slate-700 font-medium text-xs whitespace-nowrap">
                            {codigosInmueblePorId.get(exp.inmueble_id) ?? '—'}
                          </td>
                          <td className="py-3 px-4 text-slate-600">{exp.tipo}</td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {exp.fecha_archivo
                              ? new Date(exp.fecha_archivo).toLocaleDateString('es-CO')
                              : new Date(exp.created_at).toLocaleDateString('es-CO')}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => abrirDetalleExpediente(exp, 'general')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Consulta
                              </button>
                              <button
                                type="button"
                                onClick={() => setModalHistorialExp(exp)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                              >
                                <History className="w-3.5 h-3.5" />
                                Historial
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleArchivarExpediente(exp, false)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-xs font-semibold text-emerald-700 cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Restaurar
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            /* ==================== LISTA DE EXPEDIENTES (CONSULTAR) ==================== */
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
              <h2 className="text-lg font-bold text-slate-900">Lista de expedientes</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <select aria-label="Filtrar por tipo de expediente"
                  value={filtroTipo}
                  onChange={(e) => setFiltroTipo(e.target.value)}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium bg-white outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="TODOS">Todos los tipos</option>
                  <option value="Contrato de arrendamiento">Contrato de arrendamiento</option>
                  <option value="Compraventa">Compraventa</option>
                  <option value="Inmueble">Inmueble</option>
                  <option value="Cliente">Cliente</option>
                  <option value="Empleado">Empleado</option>
                </select>

                <select aria-label="Filtrar por estado"
                  value={filtroEstado}
                  onChange={(e) => setFiltroEstado(e.target.value)}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium bg-white outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="TODOS">Todos los estados</option>
                  <option value="En creación">En creación</option>
                  <option value="En revisión">En revisión</option>
                  <option value="Pendiente">Pendiente</option>
                  <option value="Completado">Completado</option>
                </select>

                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input aria-label="Buscar expediente"
                    type="text"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    placeholder="Cliente, código o expediente..."
                    className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600 uppercase">
                      <th className="py-3 px-4">N° expediente</th>
                      <th className="py-3 px-4">Tipo</th>
                      <th className="py-3 px-4">Cliente</th>
                      <th className="py-3 px-4">Código del inmueble</th>
                      <th className="py-3 px-4">Inmueble</th>
                      <th className="py-3 px-4">Estado</th>
                      <th className="py-3 px-4">Fecha</th>
                      <th className="py-3 px-4 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {expedientesActivosFiltrados.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-slate-500 text-xs">
                          No hay expedientes registrados. Haz clic en &quot;Creación de expedientes&quot; para registrar el primero.
                        </td>
                      </tr>
                    ) : (
                      expedientesActivosFiltrados.map((exp) => (
                        <tr key={exp.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-bold text-slate-900">
                            <button
                              type="button"
                              onClick={() => abrirDetalleExpediente(exp, 'general')}
                              className="hover:text-blue-600 underline-offset-2 hover:underline cursor-pointer"
                            >
                              {exp.numero_expediente}
                            </button>
                          </td>
                          <td className="py-3 px-4 text-slate-700 text-xs">{exp.tipo}</td>
                          <td className="py-3 px-4 text-slate-800 font-medium">
                            {exp.cliente_nombre}
                          </td>
                          <td className="py-3 px-4 text-slate-700 font-medium text-xs whitespace-nowrap">
                            {codigosInmueblePorId.get(exp.inmueble_id) ?? '—'}
                          </td>
                          <td className="py-3 px-4 text-slate-600 text-xs">
                            {exp.inmueble_ref || '—'}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2.5 py-0.5 rounded-md text-xs font-semibold border ${badgeEstado(
                                exp.estado
                              )}`}
                            >
                              {exp.estado}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {new Date(exp.created_at).toLocaleDateString('es-CO')}
                          </td>
                          <td className="py-3 px-4 text-right relative">
                            <button
                              type="button"
                              onClick={() =>
                                setMenuAccionId(menuAccionId === exp.id ? null : exp.id)
                              }
                              className="px-2.5 py-1 rounded-lg border border-slate-300 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
                            >
                              ⋮
                            </button>

                            {menuAccionId === exp.id && (
                              <div className="absolute right-4 mt-1 w-48 bg-white rounded-xl border border-slate-200 shadow-lg z-20 py-1 text-left text-xs">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMenuAccionId(null);
                                    abrirDetalleExpediente(exp, 'general');
                                  }}
                                  className="w-full px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5 text-blue-600" />
                                  Ver / Editar expediente
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMenuAccionId(null);
                                    setModalHistorialExp(exp);
                                  }}
                                  className="w-full px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-700 cursor-pointer"
                                >
                                  <History className="w-3.5 h-3.5 text-indigo-600" />
                                  Historial de expediente
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleArchivarExpediente(exp, true)}
                                  className="w-full px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2 text-amber-700 cursor-pointer"
                                >
                                  <Archive className="w-3.5 h-3.5" />
                                  Archivar expediente
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {(config||archivoModal||edicion||histDoc)&&<div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"><div className="bg-white rounded-2xl shadow-2xl p-6 sm:p-8 w-full max-w-3xl max-h-[90vh] overflow-y-auto space-y-5 text-slate-800"><button type="button" disabled={ocupado} className="float-right inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition disabled:opacity-50 cursor-pointer" onClick={()=>{setConfig(null);setArchivoModal(null);setEdicion(null);setHistDoc(null);setErrorModal('');}}><X className="w-4 h-4"/> Cerrar</button>
      {errorModal&&<p role="alert" className="bg-red-50 text-red-700 p-3 rounded">{errorModal}</p>}
      {config&&<form onSubmit={guardarConfig} className="space-y-4"><h2 className="font-bold text-xl text-slate-900 pr-24">Configuración documental</h2><p className="text-sm text-slate-500">Define los requisitos de nuevos expedientes y los motivos disponibles para archivarlos.</p><h3 className="font-semibold text-slate-900 border-t border-slate-200 pt-4">Plantillas</h3>{config.plantillas_documentales.map((p,i)=><div key={p.id} className="border border-slate-200 bg-slate-50 rounded-xl p-4 space-y-3"><input aria-label="Nombre de plantilla" required className="block w-full mt-1.5 px-3.5 py-2.5 border border-slate-300 rounded-lg bg-white text-sm text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-slate-100" value={p.nombre} onChange={e=>cambiarPlantilla(i,{nombre:e.target.value})}/><button type="button" className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition disabled:opacity-50 cursor-pointer text-red-700" onClick={()=>setConfig(c=>({...c,plantillas_documentales:c.plantillas_documentales.filter(x=>x.id!==p.id)}))}>Eliminar plantilla</button>{p.requisitos.map((r,j)=><div key={r.id} className="flex flex-wrap gap-2 items-center"><input aria-label="Nombre del requisito" required className="block w-full mt-1.5 px-3.5 py-2.5 border border-slate-300 rounded-lg bg-white text-sm text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-slate-100 flex-1 min-w-[160px]" value={r.nombre} onChange={e=>cambiarRequisito(i,j,{nombre:e.target.value})}/><label><input type="checkbox" checked={r.obligatorio} onChange={e=>cambiarRequisito(i,j,{obligatorio:e.target.checked})}/> Obligatorio</label><button type="button" className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition disabled:opacity-50 cursor-pointer" onClick={()=>cambiarPlantilla(i,{requisitos:p.requisitos.filter(x=>x.id!==r.id)})}><Trash2 className="w-4 h-4 text-red-600"/> Quitar</button></div>)}<button type="button" className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition disabled:opacity-50 cursor-pointer" onClick={()=>cambiarPlantilla(i,{requisitos:[...p.requisitos,{id:crypto.randomUUID(),nombre:'',obligatorio:true}]})}><Plus className="w-4 h-4"/> Requisito</button></div>)}<button type="button" className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition disabled:opacity-50 cursor-pointer" onClick={()=>setConfig(c=>({...c,plantillas_documentales:[...c.plantillas_documentales,{id:crypto.randomUUID(),nombre:'',requisitos:[]}]}))}><Plus className="w-4 h-4"/> Plantilla</button><h3 className="font-semibold text-slate-900 border-t border-slate-200 pt-4">Motivos de archivo</h3>{config.motivos_archivo.map((m,i)=><div key={m.id} className="flex gap-2"><input aria-label="Motivo de archivo" required className="block w-full mt-1.5 px-3.5 py-2.5 border border-slate-300 rounded-lg bg-white text-sm text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-slate-100 flex-1 min-w-[160px]" value={m.nombre} onChange={e=>setConfig(c=>({...c,motivos_archivo:c.motivos_archivo.map((x,j)=>i===j?{...x,nombre:e.target.value}:x)}))}/><button type="button" className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition disabled:opacity-50 cursor-pointer" onClick={()=>setConfig(c=>({...c,motivos_archivo:c.motivos_archivo.filter(x=>x.id!==m.id)}))}><Trash2 className="w-4 h-4 text-red-600"/> Quitar</button></div>)}<button type="button" className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition disabled:opacity-50 cursor-pointer" onClick={()=>setConfig(c=>({...c,motivos_archivo:[...c.motivos_archivo,{id:crypto.randomUUID(),nombre:''}]}))}><Plus className="w-4 h-4"/> Motivo</button><button disabled={ocupado} className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50 transition cursor-pointer"><Save className="w-4 h-4"/> Guardar configuración</button></form>}
      {archivoModal&&<form className="space-y-3" onSubmit={async e=>{e.preventDefault();if(ocupado)return;setOcupado(true);try{await toggleArchivarExpediente(archivoModal.exp,true,archivoModal);}finally{setOcupado(false);}}}><h2 className="font-bold text-xl pr-24">Archivar expediente</h2><p className="text-sm text-slate-500">Selecciona el motivo para conservar la trazabilidad del expediente.</p><label className="block text-sm font-semibold">Motivo obligatorio<select required className="block w-full mt-1.5 px-3.5 py-2.5 border border-slate-300 rounded-lg bg-white text-sm text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-slate-100" value={archivoModal.motivo} onChange={e=>setArchivoModal({...archivoModal,motivo:e.target.value})}><option value="">Seleccionar</option>{configActual.motivos_archivo.map(m=><option key={m.id} value={m.id}>{m.nombre}</option>)}</select></label><textarea aria-label="Observaciones de archivo" className="block w-full mt-1.5 px-3.5 py-2.5 border border-slate-300 rounded-lg bg-white text-sm text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-slate-100 min-h-[90px]" placeholder="Observaciones" required={archivoModal.motivo==='otro'} value={archivoModal.detalle} onChange={e=>setArchivoModal({...archivoModal,detalle:e.target.value})}/><button disabled={ocupado} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-sm font-semibold disabled:opacity-50">Archivar</button></form>}
      {edicion&&<form onSubmit={guardarEdicion} className="space-y-3"><h2 className="font-bold text-xl pr-24">Editar documento</h2><p className="text-sm text-slate-500">Actualiza la información o administra el archivo asociado.</p><label className="block text-sm font-semibold">Tipo<input required disabled={!!edicion.doc.requisito_id} className="block w-full mt-1.5 px-3.5 py-2.5 border border-slate-300 rounded-lg bg-white text-sm text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-slate-100" value={edicion.tipo} onChange={e=>setEdicion({...edicion,tipo:e.target.value})}/></label><label className="block text-sm font-semibold">Descripción<textarea rows={3} className="block w-full mt-1.5 px-3.5 py-2.5 border border-slate-300 rounded-lg bg-white text-sm text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-slate-100" value={edicion.descripcion} onChange={e=>setEdicion({...edicion,descripcion:e.target.value})}/></label><label className="block text-sm font-semibold">Acción<select className="block w-full mt-1.5 px-3.5 py-2.5 border border-slate-300 rounded-lg bg-white text-sm text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-slate-100" value={edicion.accion} onChange={e=>setEdicion({...edicion,accion:e.target.value})}><option value="editar">Editar información</option><option value="reemplazar">{edicion.doc.archivo_url?'Reemplazar archivo':'Cargar archivo'}</option>{edicion.doc.archivo_url&&<option value="retirar">Retirar archivo</option>}{!edicion.doc.obligatorio&&<option value="eliminar">Eliminar documento</option>}</select></label>{edicion.accion==='reemplazar'&&<input aria-label="Seleccionar archivo de reemplazo" type="file" required accept=".pdf,.png,.jpg,.jpeg,.doc,.docx" onChange={e=>setEdicion({...edicion,file:e.target.files[0]})}/>}{edicion.accion!=='editar'&&<textarea aria-label="Motivo del cambio" required={edicion.accion!=='reemplazar'||!!edicion.doc.archivo_url} className="block w-full mt-1.5 px-3.5 py-2.5 border border-slate-300 rounded-lg bg-white text-sm text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-slate-100 min-h-[90px]" placeholder="Motivo del cambio" value={edicion.motivo} onChange={e=>setEdicion({...edicion,motivo:e.target.value})}/>}<button disabled={ocupado} className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50 transition cursor-pointer"><Save className="w-4 h-4"/> Guardar cambios</button></form>}
      {histDoc&&<div className="space-y-3"><h2 className="font-bold text-xl pr-24">Historial: {histDoc.tipo_documento}</h2><h3 className="font-semibold text-slate-900">Registro de acciones</h3>{historial.filter(h=>h.documento_id===histDoc.id).map(h=><div key={h.id} className="block w-full mt-1.5 px-3.5 py-2.5 border border-slate-300 rounded-lg bg-white text-sm text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-slate-100"><strong>{h.titulo}</strong><p className="text-sm text-slate-600 whitespace-pre-wrap break-words">{h.detalle}</p><small>{h.usuario_nombre} · {new Date(h.created_at).toLocaleString('es-CO')}</small></div>)}<h3 className="font-bold">Versiones de archivo</h3>{versiones.map(v=><div key={v.id} className="block w-full mt-1.5 px-3.5 py-2.5 border border-slate-300 rounded-lg bg-white text-sm text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-slate-100"><strong>V{v.version} · {v.nombre_archivo}</strong><p>{v.motivo}</p><small>{v.usuario_nombre||'Autor no registrado'} · {new Date(v.created_at).toLocaleString('es-CO')}</small><button className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition disabled:opacity-50 cursor-pointer mt-2" onClick={()=>abrirArchivoPrivado(v)}><Eye className="w-4 h-4"/> Consultar archivo</button></div>)}</div>}
      </div></div>}
      {/* Modal: Cargar documentos desde Detalle */}
      {modalSubirDocAbierto && expedienteActual && (
        <div className="fixed inset-0 bg-slate-900/60 z-40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl overflow-hidden">
            <div className="bg-slate-900 px-6 py-4 flex items-center justify-between text-white">
              <h3 className="font-semibold text-sm">
                Cargar documento • Expediente N° {expedienteActual.numero_expediente}
              </h3>
              <button aria-label="Cerrar ventana"
                type="button"
                onClick={() => setModalSubirDocAbierto(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X aria-hidden="true" className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubirDocDesdeDetalle} className="p-6 space-y-4">
              {errorModal && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{errorModal}</p>}
              <div>
                <label htmlFor="gestiondocumental-campo-32" className="block text-xs font-semibold text-slate-700 mb-1">
                  Tipo de documento *
                </label>
                <select id="gestiondocumental-campo-32" className="block w-full mt-1.5 px-3.5 py-2.5 border border-slate-300 rounded-lg bg-white text-sm text-slate-800 outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-slate-100 mb-3" value={requisitoCarga} onChange={e=>setRequisitoCarga(e.target.value)}><option value="">Documento adicional</option>{documentos.filter(d=>d.expediente_id===(vista==='crear'?expedienteWizardId:expedienteActual?.id)&&!d.eliminado&&!d.archivo_url).map(d=><option key={d.id} value={d.id}>{d.tipo_documento} {d.obligatorio?'(obligatorio)':''}</option>)}</select>
                    <select aria-label="Tipo de documento"
                  value={tipoDocSeleccionado}
                  onChange={(e) => setTipoDocSeleccionado(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                >
                  {TIPOS_DOCUMENTO.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="gestiondocumental-campo-34" className="block text-xs font-semibold text-slate-700 mb-1">
                  Archivo (PDF, PNG, JPG, DOC, DOCX) *
                </label>
                <input id="gestiondocumental-campo-34"
                  type="file"
                  required
                  accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                  onChange={(e) => setArchivoDoc(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-800 hover:file:bg-slate-200"
                />
              </div>

              <div>
                <label htmlFor="gestiondocumental-campo-35" className="block text-xs font-semibold text-slate-700 mb-1">
                  Descripción (opcional)
                </label>
                <textarea id="gestiondocumental-campo-35"
                  rows={2}
                  value={descripcionDoc}
                  onChange={(e) => setDescripcionDoc(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm resize-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2.5 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalSubirDocAbierto(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={subiendoDoc}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                >
                  {subiendoDoc && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Guardar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Historial del expediente */}
      {modalHistorialExp && (
        <div className="fixed inset-0 bg-slate-900/60 z-40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden">
            <div className="bg-slate-900 px-6 py-4 flex items-center justify-between text-white">
              <div className="flex items-center gap-2">
                <History className="w-5 h-5 text-blue-400" />
                <div>
                  <h3 className="font-bold text-sm">Historial del expediente</h3>
                  <p className="text-[11px] text-slate-400">
                    Registro de actividades y cambios realizados
                  </p>
                </div>
              </div>
              <button aria-label="Cerrar ventana"
                type="button"
                onClick={() => setModalHistorialExp(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X aria-hidden="true" className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              <div className="bg-slate-900 text-white rounded-xl p-4">
                <p className="font-bold text-sm tracking-wide">
                  EXPEDIENTE N° {modalHistorialExp.numero_expediente}
                </p>
                <p className="text-xs text-slate-300 mt-1">
                  Cliente: {modalHistorialExp.cliente_nombre} | Inmueble:{' '}
                  {modalHistorialExp.inmueble_ref || 'No asignado'}
                </p>
              </div>

              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl">
                {historial
                  .filter((h) => h.expediente_id === modalHistorialExp.id)
                  .map((ev) => (
                    <div
                      key={ev.id}
                      className="p-4 flex items-start justify-between gap-4 text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-900 text-sm">{ev.titulo}</p>
                        <p className="text-slate-600 mt-0.5">{ev.detalle}</p>
                      </div>
                      <div className="text-right text-slate-500 shrink-0 space-y-1">
                        <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                          <Calendar className="w-3.5 h-3.5" />
                          {new Date(ev.created_at).toLocaleString('es-CO')}
                        </span>
                        <span className="flex items-center justify-end gap-1">
                          <User className="w-3.5 h-3.5" />
                          {ev.usuario_nombre || 'Responsable'}
                        </span>
                      </div>
                    </div>
                  ))}

                {historial.filter((h) => h.expediente_id === modalHistorialExp.id).length ===
                  0 && (
                  <div className="p-6 text-center text-xs text-slate-500">
                    Expediente creado el{' '}
                    {new Date(modalHistorialExp.created_at).toLocaleDateString('es-CO')} por{' '}
                    {modalHistorialExp.responsable_nombre || 'usuario autorizado'}.
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setModalHistorialExp(null)}
                  className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}