import { useEffect, useMemo, useState, useRef } from 'react';
import { Calculator, Scale, Printer, Plus, X, Loader2, TrendingUp, BadgeDollarSign } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from '../context/AuthContext';
const formatoCOP = v => new Intl.NumberFormat('es-CO', {style:'currency',currency:'COP',maximumFractionDigits:2}).format(Number(v)||0);
const hoy = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Bogota',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const campo = 'w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white outline-none focus:ring-2 focus:ring-blue-600';
const boton = 'px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold disabled:opacity-50';
const panel = 'bg-white rounded-2xl border border-slate-200 p-5 shadow-xs';
const suma = (filas, clave) => filas.reduce((a,f)=>a+Number(f[clave]||0),0);
const calculo = (f,g=0) => { const total=Math.round(Number(f.monto_total_operacion||0)*Number(f.porcentaje_comision||0))/100; const agencia=Math.round(total*Number(f.porcentaje_agencia||0))/100; return {total,agencia,agente:total-agencia,utilidad:agencia-g}; };
function Campo({label,children}) { return <label className="block text-xs font-semibold text-slate-700 space-y-1"><span>{label}</span>{children}</label>; }
function Tarjeta({label,valor}) {return <div className={panel}><span className="text-xs uppercase font-semibold text-slate-500">{label}</span><p className="text-xl font-bold text-slate-900 mt-1">{formatoCOP(valor)}</p></div>;}
export default function CalculadoraFinanzas() {
 const {agencia,perfil,tienePermiso}=useAuth();
 const global=tienePermiso('ver_todas_comisiones');
 const puedeGestionar=global && tienePermiso('gestionar_comisiones');
 const [tabActiva,setTabActiva]=useState('simulador');
  const [modoOperacion, setModoOperacion] = useState('venta'); // 'venta' | 'arriendo'

  // Parámetros modo Venta
  const [ventaParams, setVentaParams] = useState({
    valorCompra: 380000000,
    mejorasYNotaria: 18000000,
    precioVentaEstimado: 455000000,
    costosCierreYComision: 16000000,
    mesesProyeccion: 12,
  });

  // Parámetros modo Arriendo
  const [arriendoParams, setArriendoParams] = useState({
    valorPropiedad: 350000000,
    canonMensual: 2800000,
    administracionMensual: 320000,
    gastosAnuales: 2900000,
    ocupacionPorcentaje: 95,
  });

  const resultadosRoi = useMemo(() => {
    if (modoOperacion === 'venta') {
      const inversionTotal =
        (Number(ventaParams.valorCompra) || 0) +
        (Number(ventaParams.mejorasYNotaria) || 0);
      const ingresoBruto = Number(ventaParams.precioVentaEstimado) || 0;
      const costosSalida = Number(ventaParams.costosCierreYComision) || 0;
      const utilidadNeta = ingresoBruto - inversionTotal - costosSalida;
      const roiPorcentaje =
        inversionTotal > 0 ? ((utilidadNeta / inversionTotal) * 100).toFixed(2) : '0.00';
      const meses = Math.max(Number(ventaParams.mesesProyeccion) || 12, 1);
      const roiAnualizado = (
        (Number(roiPorcentaje) / meses) *
        12
      ).toFixed(2);

      return {
        inversionTotal,
        ingresoAnual: ingresoBruto,
        utilidadNeta,
        roiPorcentaje,
        roiAnualizado,
      };
    }

    const valorProp = Number(arriendoParams.valorPropiedad) || 0;
    const factorOcupacion = Math.min(
      Math.max((Number(arriendoParams.ocupacionPorcentaje) || 0) / 100, 0),
      1
    );
    const ingresoAnual =
      (Number(arriendoParams.canonMensual) || 0) * 12 * factorOcupacion;
    const adminAnual = (Number(arriendoParams.administracionMensual) || 0) * 12;
    const otrosGastos = Number(arriendoParams.gastosAnuales) || 0;
    const gastosTotales = adminAnual + otrosGastos;
    const utilidadNeta = ingresoAnual - gastosTotales;
    const roiPorcentaje =
      valorProp > 0 ? ((utilidadNeta / valorProp) * 100).toFixed(2) : '0.00';

    return {
      inversionTotal: valorProp,
      ingresoAnual,
      utilidadNeta,
      roiPorcentaje,
      roiAnualizado: roiPorcentaje,
    };
  }, [modoOperacion, ventaParams, arriendoParams]);


 const [sim,setSim]=useState({monto_total_operacion:300000000,porcentaje_comision:3,porcentaje_agencia:40,gastos:0,tipo_operacion:'Venta'});
 const [datos,setDatos]=useState({operaciones:[],agentes:[],inmuebles:[],prospectos:[],contratos:[]});
 const [cargando,setCargando]=useState(true), [error,setError]=useState(''), [aviso,setAviso]=useState('');
 const [form,setForm]=useState(null), [gastos,setGastos]=useState([]), [guardando,setGuardando]=useState(false);
 const [periodo,setPeriodo]=useState(''), [agente,setAgente]=useState(''), [cobro,setCobro]=useState(''), [liquidacion,setLiquidacion]=useState(''), [tipo,setTipo]=useState('');
 const solicitud=useRef(0);
 const cargar=async()=>{ const token=++solicitud.current; setCargando(true); setError('');
 try { if(!agencia?.id || !perfil?.id) return;
 const q= supabase.from('comisiones').select('*, gastos_operacion(id,concepto,valor)').eq('agencia_id',agencia.id).order('created_at',{ascending:false});
 const resultados=await Promise.all([global?q:q.eq('agente_id',perfil.id), ...(puedeGestionar?[supabase.from('perfiles').select('id,nombre_completo,activo').eq('agencia_id',agencia.id),supabase.from('inmuebles').select('id,codigo,titulo,tipo_negocio').eq('agencia_id',agencia.id),supabase.from('prospectos').select('*').eq('agencia_id',agencia.id),supabase.from('contratos').select('id,inmueble_id,tipo_contrato,nombre_arrendatario_comprador,fecha_inicio').eq('agencia_id',agencia.id)]:[])]);
 if(token!==solicitud.current)return; for(const r of resultados) if(r.error)throw r.error;
 setDatos({operaciones:resultados[0].data||[],agentes:resultados[1]?.data||[],inmuebles:resultados[2]?.data||[],prospectos:resultados[3]?.data||[],contratos:resultados[4]?.data||[]});
 }catch(e){if(token===solicitud.current){setError(e.message);setDatos({operaciones:[],agentes:[],inmuebles:[],prospectos:[],contratos:[]});}}finally{if(token===solicitud.current)setCargando(false);}};
 useEffect(()=>{setForm(null);setAgente('');setDatos({operaciones:[],agentes:[],inmuebles:[],prospectos:[],contratos:[]});cargar();return()=>{solicitud.current++;};},[agencia?.id,perfil?.id,global,puedeGestionar]);
 const filas=datos.operaciones.filter(o=>(global||o.agente_id===perfil?.id)&&(!periodo||o.periodo===periodo)&&(!agente||o.agente_id===agente)&&(!cobro||o.estado_cobro===cobro)&&(!liquidacion||o.estado_liquidacion===liquidacion)&&(!tipo||o.tipo_operacion===tipo));
 const gastoTotal=o=>suma(o.gastos_operacion||[],'valor');
 const abrir=o=>{setError('');setAviso('');setForm(o?{...o}:{inmueble_id:'',agente_id:perfil?.id||'',prospecto_id:'',contrato_id:'',tipo_operacion:'Venta',fecha_cierre:hoy(),monto_total_operacion:'',porcentaje_comision:3,porcentaje_agencia:40,estado_cobro:'Pendiente',fecha_cobro:'',estado_liquidacion:'Pendiente',fecha_liquidacion:'',observaciones:''});setGastos((o?.gastos_operacion||[]).map(g=>({concepto:g.concepto,valor:g.valor})));};
 const cambiar=(k,v)=>setForm(f=>({...f,[k]:v}));
 const guardar=async e=>{e.preventDefault();if(!puedeGestionar||guardando)return;setGuardando(true);setError('');setAviso('');try{
 const claves=['inmueble_id','agente_id','prospecto_id','contrato_id','tipo_operacion','fecha_cierre','monto_total_operacion','porcentaje_comision','porcentaje_agencia','estado_cobro','fecha_cobro','estado_liquidacion','fecha_liquidacion','observaciones'];
 const payload=Object.fromEntries(claves.map(k=>[k,form[k]??null]));
 if(!form.inmueble_id||!form.agente_id||!Number.isFinite(Number(form.monto_total_operacion))||Number(form.monto_total_operacion)<=0||['porcentaje_comision','porcentaje_agencia'].some(k=>form[k]===''||!Number.isFinite(Number(form[k]))||Number(form[k])<0||Number(form[k])>100)||gastos.some(g=>!g.concepto.trim()||!Number.isFinite(Number(g.valor))||Number(g.valor)<=0))throw new Error('Revisa los importes, porcentajes y gastos.');
 if(payload.estado_cobro==='Pendiente')payload.fecha_cobro=null;if(payload.estado_liquidacion==='Pendiente')payload.fecha_liquidacion=null;
 const {error}=await supabase.rpc('guardar_operacion_comercial',{p_operacion:payload,p_gastos:gastos,p_operacion_id:form.id||null});if(error)throw error;setForm(null);await cargar();setAviso('Operación guardada correctamente.');
 }catch(e){setError(e.message);}finally{setGuardando(false);}};
 const filtros=<div className="grid grid-cols-2 lg:grid-cols-5 gap-3 p-4 bg-slate-50 border-b border-slate-200"><Campo label="Periodo de cierre"><input type="month" className={campo} value={periodo} onChange={e=>setPeriodo(e.target.value)}/></Campo>{global&&<Campo label="Agente"><select className={campo} value={agente} onChange={e=>setAgente(e.target.value)}><option value="">Todos</option>{[...new Map(datos.operaciones.map(o=>[o.agente_id,o.agente_nombre])).entries()].map(([id,n])=><option key={id} value={id}>{n}</option>)}</select></Campo>}{[["Tipo",tipo,setTipo,['Venta','Arriendo']],["Cobro",cobro,setCobro,['Pendiente','Cobrado']],["Liquidación",liquidacion,setLiquidacion,['Pendiente','Liquidado']]].map(([l,v,s,ops])=><Campo key={l} label={l}><select className={campo} value={v} onChange={e=>s(e.target.value)}><option value="">Todos</option>{ops.map(x=><option key={x}>{x}</option>)}</select></Campo>)}<button type="button" className="text-xs text-blue-700 underline text-left" onClick={()=>{setPeriodo('');setAgente('');setCobro('');setLiquidacion('');setTipo('');}}>Limpiar filtros</button></div>;
 return <div className="space-y-6"><div className="flex flex-wrap justify-between gap-3"><div><h1 className="text-2xl font-bold text-slate-900">Gestión Financiera</h1><p className="text-sm text-slate-500">Simulación, operaciones comerciales y balances.</p></div>{tabActiva==='operaciones'&&puedeGestionar&&<button className={boton} disabled={cargando||!!error} onClick={()=>abrir(null)}><Plus className="inline w-4 h-4"/> Registrar operación</button>}</div>
 {error&&!form&&<div role="alert" className="p-4 bg-red-50 text-red-700 rounded-xl">{error} <button className="underline" onClick={cargar}>Reintentar</button></div>}{aviso&&<div role="status" className="p-4 bg-emerald-50 text-emerald-800 rounded-xl">{aviso}</div>}
 <div className="flex flex-wrap gap-2 border-b border-slate-200">{[['simulador','Simulador',Calculator],['operaciones','Operaciones',BadgeDollarSign],['balances','Balances',Scale]].map(([id,label,Icon])=><button key={id} onClick={()=>setTabActiva(id)} className={`flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 ${tabActiva===id?'border-blue-600 text-blue-600':'border-transparent text-slate-500'}`}><Icon className="w-4 h-4"/>{label}</button>)}</div>
 {tabActiva==='simulador'&&<div className="space-y-5">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="bg-slate-900 px-6 py-4 flex items-center justify-between text-white">
            <h2 className="text-sm font-bold uppercase tracking-wider">
              Calculadora interactiva ROI
            </h2>
            <span className="text-xs text-slate-400">
              Modo: {modoOperacion === 'venta' ? 'Venta' : 'Arriendo'}
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            {/* Columna Izquierda: Selector Venta / Arriendo + Panel de Parámetros de Entrada */}
            <div className="p-6 space-y-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                  Panel de parámetros de entrada
                </p>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setModoOperacion('venta')}
                    className={`py-2.5 px-4 rounded-xl border text-sm font-bold transition cursor-pointer ${
                      modoOperacion === 'venta'
                        ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    Venta
                  </button>

                  <button
                    type="button"
                    onClick={() => setModoOperacion('arriendo')}
                    className={`py-2.5 px-4 rounded-xl border text-sm font-bold transition cursor-pointer ${
                      modoOperacion === 'arriendo'
                        ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    Arriendo
                  </button>
                </div>
              </div>

              {modoOperacion === 'venta' ? (
                <div className="space-y-3.5 text-sm">
                  <div>
                    <label htmlFor="calculadorafinanzas-campo-4" className="block text-xs font-semibold text-slate-700 mb-1">
                      Valor de adquisición / compra (COP)
                    </label>
                    <input id="calculadorafinanzas-campo-4"
                      type="number"
                      value={ventaParams.valorCompra}
                      onChange={(e) =>
                        setVentaParams({ ...ventaParams, valorCompra: e.target.value })
                      }
                      className="w-full px-3.5 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="calculadorafinanzas-campo-5" className="block text-xs font-semibold text-slate-700 mb-1">
                        Adecuaciones y escrituración (COP)
                      </label>
                      <input id="calculadorafinanzas-campo-5"
                        type="number"
                        value={ventaParams.mejorasYNotaria}
                        onChange={(e) =>
                          setVentaParams({
                            ...ventaParams,
                            mejorasYNotaria: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>

                    <div>
                      <label htmlFor="calculadorafinanzas-campo-6" className="block text-xs font-semibold text-slate-700 mb-1">
                        Precio de venta estimado (COP)
                      </label>
                      <input id="calculadorafinanzas-campo-6"
                        type="number"
                        value={ventaParams.precioVentaEstimado}
                        onChange={(e) =>
                          setVentaParams({
                            ...ventaParams,
                            precioVentaEstimado: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="calculadorafinanzas-campo-7" className="block text-xs font-semibold text-slate-700 mb-1">
                        Costos de cierre y comisión (COP)
                      </label>
                      <input id="calculadorafinanzas-campo-7"
                        type="number"
                        value={ventaParams.costosCierreYComision}
                        onChange={(e) =>
                          setVentaParams({
                            ...ventaParams,
                            costosCierreYComision: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>

                    <div>
                      <label htmlFor="calculadorafinanzas-campo-8" className="block text-xs font-semibold text-slate-700 mb-1">
                        Horizonte estimado (meses)
                      </label>
                      <input id="calculadorafinanzas-campo-8"
                        type="number"
                        min="1"
                        value={ventaParams.mesesProyeccion}
                        onChange={(e) =>
                          setVentaParams({
                            ...ventaParams,
                            mesesProyeccion: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3.5 text-sm">
                  <div>
                    <label htmlFor="calculadorafinanzas-campo-9" className="block text-xs font-semibold text-slate-700 mb-1">
                      Valor comercial del inmueble (COP)
                    </label>
                    <input id="calculadorafinanzas-campo-9"
                      type="number"
                      value={arriendoParams.valorPropiedad}
                      onChange={(e) =>
                        setArriendoParams({
                          ...arriendoParams,
                          valorPropiedad: e.target.value,
                        })
                      }
                      className="w-full px-3.5 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="calculadorafinanzas-campo-10" className="block text-xs font-semibold text-slate-700 mb-1">
                        Canon mensual estimado (COP)
                      </label>
                      <input id="calculadorafinanzas-campo-10"
                        type="number"
                        value={arriendoParams.canonMensual}
                        onChange={(e) =>
                          setArriendoParams({
                            ...arriendoParams,
                            canonMensual: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>

                    <div>
                      <label htmlFor="calculadorafinanzas-campo-11" className="block text-xs font-semibold text-slate-700 mb-1">
                        Administración mensual (COP)
                      </label>
                      <input id="calculadorafinanzas-campo-11"
                        type="number"
                        value={arriendoParams.administracionMensual}
                        onChange={(e) =>
                          setArriendoParams({
                            ...arriendoParams,
                            administracionMensual: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="calculadorafinanzas-campo-12" className="block text-xs font-semibold text-slate-700 mb-1">
                        Impuestos / mantenimiento anual (COP)
                      </label>
                      <input id="calculadorafinanzas-campo-12"
                        type="number"
                        value={arriendoParams.gastosAnuales}
                        onChange={(e) =>
                          setArriendoParams({
                            ...arriendoParams,
                            gastosAnuales: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>

                    <div>
                      <label htmlFor="calculadorafinanzas-campo-13" className="block text-xs font-semibold text-slate-700 mb-1">
                        Ocupación proyectada (%)
                      </label>
                      <input id="calculadorafinanzas-campo-13"
                        type="number"
                        min="0"
                        max="100"
                        value={arriendoParams.ocupacionPorcentaje}
                        onChange={(e) =>
                          setArriendoParams({
                            ...arriendoParams,
                            ocupacionPorcentaje: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Columna Derecha: Resultados y Proyección Financiera + Retorno de Inversión */}
            <div className="p-6 flex flex-col justify-between space-y-6 bg-slate-50/40">
              <div className="space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Resultados y proyección financiera
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="bg-white rounded-xl border border-slate-200 p-4">
                    <span className="text-xs text-slate-500 block">
                      Inversión / Base calculada
                    </span>
                    <span className="text-base font-bold text-slate-900 mt-1 block">
                      {formatoCOP(resultadosRoi.inversionTotal)}
                    </span>
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200 p-4">
                    <span className="text-xs text-slate-500 block">
                      {modoOperacion === 'venta'
                        ? 'Ingreso bruto por venta'
                        : 'Ingreso anual proyectado'}
                    </span>
                    <span className="text-base font-bold text-slate-900 mt-1 block">
                      {formatoCOP(resultadosRoi.ingresoAnual)}
                    </span>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                      <TrendingUp className="w-4 h-4 text-blue-600" />
                      Retorno de inversión
                    </span>
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700">
                      ROI Anualizado: {resultadosRoi.roiAnualizado}%
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between pt-1">
                    <div>
                      <span className="text-xs text-slate-500 block">Utilidad neta</span>
                      <span
                        className={`text-xl font-extrabold ${
                          resultadosRoi.utilidadNeta >= 0
                            ? 'text-slate-900'
                            : 'text-red-600'
                        }`}
                      >
                        {formatoCOP(resultadosRoi.utilidadNeta)}
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="text-xs text-slate-500 block">ROI Estimado</span>
                      <span
                        className={`text-3xl font-black ${
                          Number(resultadosRoi.roiPorcentaje) >= 0
                            ? 'text-emerald-600'
                            : 'text-red-600'
                        }`}
                      >
                        {resultadosRoi.roiPorcentaje}%
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  disabled={!tienePermiso('exportar_fichas_roi')}
                  onClick={() => { if (tienePermiso('exportar_fichas_roi')) window.print(); }}
                  className="inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold px-5 py-2.5 rounded-lg text-sm transition cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  Exportar PDF
                </button>
              </div>
            </div>
          </div>
        </div>

 <section className={panel}><h2 className="font-bold text-slate-900 mb-1">Simulador de comisiones</h2><p className="text-xs text-slate-500 mb-4">Estimación independiente. No registra operaciones.</p><div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3"><Campo label="Tipo"><select className={campo} value={sim.tipo_operacion} onChange={e=>setSim({...sim,tipo_operacion:e.target.value})}><option>Venta</option><option>Arriendo</option></select></Campo>{[["monto_total_operacion",sim.tipo_operacion==='Venta'?'Precio de venta':'Canon mensual',null],["porcentaje_comision","Comisión comercial (%)",100],["porcentaje_agencia","Participación agencia (%)",100],["gastos","Gastos agencia (COP)",null]].map(([k,l,max])=><Campo key={k} label={l}><input className={campo} type="number" min="0" max={max??undefined} step="0.01" value={sim[k]} onChange={e=>setSim({...sim,[k]:e.target.value})}/></Campo>)}</div>{Object.entries(sim).some(([k,v])=>k!=='tipo_operacion'&&(v===''||!Number.isFinite(Number(v))||Number(v)<0||(k.startsWith('porcentaje')&&Number(v)>100)))?<p className="text-red-700 text-sm mt-3">Revisa los valores ingresados.</p>:<div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3 mt-4">{[['Comisión total','total'],['Agencia','agencia'],['Agente','agente'],['Utilidad directa','utilidad']].map(([l,k])=><Tarjeta key={k} label={l} valor={calculo(sim,Number(sim.gastos))[k]}/>)}</div>}</section></div>}
 {tabActiva!=='simulador'&&(cargando?<div className="p-12 flex justify-center"><Loader2 className="animate-spin"/></div>:!error&&<div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">{filtros}{tabActiva==='operaciones'?<div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-900 text-white"><tr>{['Código / cierre','Inmueble / agente','Tipo / valor','Comisión agente','Comisión agencia','Gastos','Cobro','Liquidación','Acción'].map(l=><th key={l} className="p-3 text-xs">{l}</th>)}</tr></thead><tbody className="divide-y divide-slate-200">{filas.map(o=><tr key={o.id}><td className="p-3 font-semibold">{o.codigo_negocio}<p className="text-xs text-slate-500">{o.fecha_cierre}</p></td><td className="p-3">{o.inmueble_nombre}<p className="text-xs text-slate-500">{o.agente_nombre}</p></td><td className="p-3">{o.tipo_operacion}<p>{formatoCOP(o.monto_total_operacion)}</p></td><td className="p-3">{formatoCOP(o.valor_comision_agente)}</td><td className="p-3">{formatoCOP(o.valor_comision_agencia)}</td><td className="p-3">{formatoCOP(gastoTotal(o))}</td><td className="p-3">{o.estado_cobro}<p className="text-xs">{o.fecha_cobro}</p></td><td className="p-3">{o.estado_liquidacion}<p className="text-xs">{o.fecha_liquidacion}</p></td><td className="p-3">{puedeGestionar?<button className="text-blue-700 underline" onClick={()=>abrir(o)}>Editar</button>:<details><summary className="cursor-pointer text-blue-700">Detalle</summary><p>{o.observaciones||'Sin observaciones'}</p>{(o.gastos_operacion||[]).map(g=><p key={g.id}>{g.concepto}: {formatoCOP(g.valor)}</p>)}</details>}</td></tr>)}{!filas.length&&<tr><td colSpan={9} className="p-10 text-center text-slate-500">No hay operaciones para los filtros seleccionados.</td></tr>}</tbody></table></div>:<div className="p-5 space-y-4"><h2 className="font-bold">{global?'Balance de agencia':'Balance personal'}</h2><p className="text-xs text-slate-500">{filas.length} operaciones por fecha de cierre. Los estados reflejan su situación actual, no un flujo de caja mensual.</p><div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">{(global?[['Comisión comercial generada',suma(filas,'valor_comision_agencia')+suma(filas,'valor_comision_agente')],['Comisión comercial cobrada',suma(filas.filter(o=>o.estado_cobro==='Cobrado'),'valor_comision_agencia')+suma(filas.filter(o=>o.estado_cobro==='Cobrado'),'valor_comision_agente')],['Participación agencia generada',suma(filas,'valor_comision_agencia')],['Participación agencia cobrada',suma(filas.filter(o=>o.estado_cobro==='Cobrado'),'valor_comision_agencia')],['Participación agencia pendiente',suma(filas.filter(o=>o.estado_cobro==='Pendiente'),'valor_comision_agencia')],['Gastos directos',filas.reduce((a,o)=>a+gastoTotal(o),0)],['Utilidad directa estimada',suma(filas,'valor_comision_agencia')-filas.reduce((a,o)=>a+gastoTotal(o),0)]]:[]).concat([['Comisión agente generada',suma(filas,'valor_comision_agente')],['Comisión agente pendiente',suma(filas.filter(o=>o.estado_liquidacion==='Pendiente'),'valor_comision_agente')],['Comisión agente liquidada',suma(filas.filter(o=>o.estado_liquidacion==='Liquidado'),'valor_comision_agente')]]).map(([l,v])=><Tarjeta key={l} label={l} valor={v}/>)}</div>{global&&<p className="text-xs text-slate-500">La utilidad directa no incluye impuestos ni gastos generales de la empresa.</p>}</div>}</div>)}
 {form&&puedeGestionar&&<div className="fixed inset-0 bg-slate-900/60 z-40 flex items-center justify-center p-4"><div role="dialog" aria-modal="true" aria-label="Operación comercial" className="bg-white rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl"><div className="bg-slate-900 text-white p-4 flex justify-between"><h2 className="font-bold">{form.id?`Editar ${form.codigo_negocio}`:'Registrar operación comercial'}</h2><button disabled={guardando} onClick={()=>setForm(null)} aria-label="Cerrar"><X/></button></div><form onSubmit={guardar} className="p-5 space-y-4"><fieldset disabled={guardando} className="space-y-4"><div className="grid sm:grid-cols-2 gap-3"><Campo label="Inmueble *"><select required className={campo} value={form.inmueble_id} onChange={e=>{const i=datos.inmuebles.find(x=>x.id===e.target.value);setForm(f=>({...f,inmueble_id:e.target.value,contrato_id:'',prospecto_id:'',tipo_operacion:['Venta','Arriendo'].includes(i?.tipo_negocio)?i.tipo_negocio:f.tipo_operacion}));}}><option value="">Seleccionar</option>{datos.inmuebles.map(i=><option key={i.id} value={i.id}>{i.codigo} - {i.titulo}</option>)}</select></Campo><Campo label="Agente *"><select required className={campo} value={form.agente_id} onChange={e=>cambiar('agente_id',e.target.value)}><option value="">Seleccionar</option>{datos.agentes.filter(a=>a.activo||a.id===form.agente_id).map(a=><option key={a.id} value={a.id}>{a.nombre_completo}</option>)}</select></Campo><Campo label="Tipo de operación"><select className={campo} value={form.tipo_operacion} onChange={e=>cambiar('tipo_operacion',e.target.value)}><option>Venta</option><option>Arriendo</option></select></Campo><Campo label="Fecha de cierre *"><input required type="date" className={campo} value={form.fecha_cierre} onChange={e=>cambiar('fecha_cierre',e.target.value)}/></Campo><Campo label="Prospecto (opcional)"><select className={campo} value={form.prospecto_id||''} onChange={e=>cambiar('prospecto_id',e.target.value)}><option value="">Sin prospecto</option>{datos.prospectos.map(p=><option key={p.id} value={p.id}>{p.nombre_completo||p.nombre||p.id}</option>)}</select></Campo><Campo label="Contrato (opcional)"><select className={campo} value={form.contrato_id||''} onChange={e=>cambiar('contrato_id',e.target.value)}><option value="">Sin contrato</option>{datos.contratos.filter(c=>c.inmueble_id===form.inmueble_id).map(c=><option key={c.id} value={c.id}>{c.tipo_contrato} - {c.nombre_arrendatario_comprador} ({c.fecha_inicio})</option>)}</select></Campo>{[['monto_total_operacion',form.tipo_operacion==='Venta'?'Precio de venta (COP)':'Canon mensual (COP)',0.01,undefined],['porcentaje_comision','Comisión comercial (%)',0,100],['porcentaje_agencia','Participación agencia (%)',0,100]].map(([k,l,min,max])=><Campo key={k} label={l}><input required className={campo} type="number" min={min} max={max} step="0.01" value={form[k]} onChange={e=>cambiar(k,e.target.value)}/></Campo>)}{[['estado_cobro','fecha_cobro','Cobro','Cobrado'],['estado_liquidacion','fecha_liquidacion','Liquidación','Liquidado']].map(([k,d,l,fin])=><div key={k} className="space-y-2"><Campo label={l}><select className={campo} value={form[k]} onChange={e=>setForm(f=>({...f,[k]:e.target.value,[d]:e.target.value===fin?(f[d]||hoy()):''}))}><option>Pendiente</option><option>{fin}</option></select></Campo>{form[k]===fin&&<Campo label={`Fecha de ${l.toLowerCase()}`}><input required className={campo} type="date" value={form[d]||''} onChange={e=>cambiar(d,e.target.value)}/></Campo>}</div>)}</div><div className="border-t border-slate-200 pt-3 space-y-2"><div className="flex justify-between"><h3 className="font-semibold text-sm">Gastos directos de la agencia</h3><button type="button" className="text-blue-700 text-sm" onClick={()=>setGastos(g=>[...g,{concepto:'',valor:''}])}>+ Añadir gasto</button></div>{gastos.map((g,i)=><div key={i} className="flex gap-2 items-end"><Campo label="Concepto"><input required maxLength={150} className={campo} value={g.concepto} onChange={e=>setGastos(gs=>gs.map((x,j)=>j===i?{...x,concepto:e.target.value}:x))}/></Campo><Campo label="Valor (COP)"><input required type="number" min="0.01" step="0.01" className={campo} value={g.valor} onChange={e=>setGastos(gs=>gs.map((x,j)=>j===i?{...x,valor:e.target.value}:x))}/></Campo><button type="button" aria-label="Eliminar gasto" className="p-2 text-red-700" onClick={()=>setGastos(gs=>gs.filter((_,j)=>j!==i))}><X className="w-4 h-4"/></button></div>)}</div><div className="bg-slate-50 rounded-xl p-3 grid sm:grid-cols-2 gap-2 text-sm">{[['Comisión total','total'],['Agencia','agencia'],['Agente','agente'],['Utilidad directa','utilidad']].map(([l,k])=><p key={k}>{l}: <strong>{formatoCOP(calculo(form,suma(gastos,'valor'))[k])}</strong></p>)}</div><Campo label="Observaciones"><textarea className={campo} value={form.observaciones||''} onChange={e=>cambiar('observaciones',e.target.value)}/></Campo></fieldset>{error&&<p role="alert" className="text-red-700 text-sm">{error}</p>}<div className="flex justify-end gap-3"><button type="button" disabled={guardando} onClick={()=>{setForm(null);setError('');}} className="px-4 py-2 border rounded-lg">Cancelar</button><button disabled={guardando} className={boton} type="submit">{guardando?'Guardando…':'Guardar operación'}</button></div></form></div></div>}
 </div>;
}
