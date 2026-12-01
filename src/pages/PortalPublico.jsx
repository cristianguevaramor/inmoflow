import { useEffect, useState, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Building2, Phone, Mail, MapPin, Loader2, ArrowRight, X, ChevronLeft, ChevronRight, BedDouble, Bath, Car, Maximize } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';

function FotoInmueble({ fotos, titulo }) {
  const url = Array.isArray(fotos) && typeof fotos[0] === 'string' ? fotos[0] : '';
  const [urlFallida, setUrlFallida] = useState(null);

  return (
    <div className="h-44 bg-slate-200 flex items-center justify-center text-slate-400 overflow-hidden">
      {url && urlFallida !== url ? (
        <img
          src={url}
          alt={titulo || 'Fotografía del inmueble'}
          className="w-full h-full object-cover"
          loading="lazy"
          onError={() => setUrlFallida(url)}
        />
      ) : (
        <Building2 className="w-10 h-10" />
      )}
    </div>
  );
}

function DetalleInmueble({ item, agencia, primario, secundario, cerrar }) {
  const dialogo = useRef(null);
  const [indice, setIndice] = useState(0);
  const [fallidas, setFallidas] = useState([]);
  const fotos = Array.isArray(item.fotos) ? item.fotos.filter(url => typeof url === 'string' && url.trim()) : [];
  const titulo = item.titulo || 'Inmueble disponible';
  const mover = (paso) => setIndice(i => fotos.length ? (i + paso + fotos.length) % fotos.length : 0);
  useEffect(() => {
    const dialog = dialogo.current;
    const previo = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    return () => { dialog.close(); document.body.style.overflow = previo; };
  }, []);
  const correo = agencia.correo_contacto;
  const telefono = String(agencia.telefono_contacto || '').replace(/[^\d+]/g, '');
  const asunto = encodeURIComponent(`Información sobre ${titulo}`);
  return (
    <dialog ref={dialogo} aria-labelledby="titulo-detalle" onCancel={e => { e.preventDefault(); cerrar(); }}
      onClick={e => { if (e.target === e.currentTarget) cerrar(); }}
      onKeyDown={e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); mover(e.key === 'ArrowLeft' ? -1 : 1); } }}
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-3xl max-h-[90dvh] rounded-2xl bg-white p-0 shadow-2xl backdrop:bg-black/60 overflow-y-auto">
      <div>
        <div className="sticky top-0 z-10 flex items-center justify-between bg-white border-b border-slate-200 px-5 py-3">
          <h2 id="titulo-detalle" className="font-bold text-slate-900">Detalle del inmueble</h2>
          <button autoFocus type="button" onClick={cerrar} aria-label="Cerrar detalle" className="p-2 rounded-lg hover:bg-slate-100 cursor-pointer"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-4 sm:p-6 space-y-5">
          <div className="relative h-56 sm:h-96 bg-slate-100 rounded-xl overflow-hidden flex items-center justify-center">
            {fotos[indice] && !fallidas.includes(fotos[indice]) ? <img key={fotos[indice]} src={fotos[indice]} alt={`${titulo} - foto ${indice + 1}`} className="w-full h-full object-contain" onError={() => setFallidas(prev => [...prev, fotos[indice]])} /> : <Building2 className="w-12 h-12 text-slate-400" />}
            {fotos.length > 1 && <>
              <button type="button" aria-label="Foto anterior" onClick={() => mover(-1)} className="absolute left-2 top-1/2 -translate-y-1/2 bg-white/90 rounded-full p-2 shadow cursor-pointer"><ChevronLeft /></button>
              <button type="button" aria-label="Foto siguiente" onClick={() => mover(1)} className="absolute right-2 top-1/2 -translate-y-1/2 bg-white/90 rounded-full p-2 shadow cursor-pointer"><ChevronRight /></button>
            </>}
          </div>
          {fotos.length > 0 && <p aria-live="polite" className="text-center text-xs text-slate-500">Fotografía {indice + 1} de {fotos.length}</p>}
          {fotos.length > 1 && <div className="flex gap-2 overflow-x-auto pb-2">
            {fotos.map((url, i) => <button key={`${url}-${i}`} type="button" aria-label={`Ver fotografía ${i + 1}`} aria-pressed={indice === i} onClick={() => setIndice(i)} style={{ borderColor: indice === i ? secundario : 'transparent' }} className="shrink-0 w-24 h-16 border-2 rounded-lg overflow-hidden bg-slate-100 cursor-pointer">
              {fallidas.includes(url) ? <Building2 className="mx-auto text-slate-400" /> : <img src={url} alt="" loading="lazy" className="w-full h-full object-cover" onError={() => setFallidas(prev => [...prev, url])} />}
            </button>)}
          </div>}
          <div className="flex flex-wrap gap-2">{[item.tipo_negocio, item.tipo_inmueble].filter(Boolean).map((valor, i) => <span key={i} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">{valor}</span>)}</div>
          <h3 className="text-2xl font-bold text-slate-900">{titulo}</h3>
          {(item.ciudad || item.direccion) && <p className="flex items-center gap-2 text-sm text-slate-500"><MapPin className="w-4 h-4 shrink-0" />{[item.ciudad, item.direccion].filter(Boolean).join(' • ')}</p>}
          {item.precio != null && <p style={{ color: primario }} className="text-2xl font-bold">${Number(item.precio).toLocaleString('es-CO')}</p>}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-y border-slate-200 py-4">
            {[[BedDouble, item.habitaciones, 'Habitaciones'], [Bath, item.banos, 'Baños'], [Car, item.parqueaderos, 'Parqueaderos'], [Maximize, item.area_m2 == null ? null : `${item.area_m2} m²`, 'Área']].map(([Icono, valor, etiqueta]) => <div key={etiqueta} className="text-center text-slate-700"><Icono className="w-5 h-5 mx-auto mb-1 text-slate-500" /><p className="font-bold">{valor ?? '—'}</p><p className="text-xs">{etiqueta}</p></div>)}
          </div>
          <div><h4 className="font-bold text-slate-900 mb-2">Descripción del inmueble</h4><p className="text-sm text-slate-600 whitespace-pre-wrap break-words">{item.descripcion || 'Sin descripción disponible.'}</p></div>
          <div className="space-y-2"><h4 className="font-bold text-slate-900">Solicitar información</h4><div className="flex flex-wrap gap-2">
            {telefono && <a href={`tel:${telefono}`} style={{ backgroundColor: secundario }} className="inline-flex items-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold text-white"><Phone className="w-4 h-4" /> Llamar</a>}
            {correo && <a href={`mailto:${correo}?subject=${asunto}`} style={{ backgroundColor: secundario }} className="inline-flex items-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold text-white"><Mail className="w-4 h-4" /> Enviar correo</a>}
            {!telefono && !correo && <p className="text-sm text-slate-500">La agencia aún no ha registrado datos de contacto.</p>}
          </div></div>
        </div>
      </div>
    </dialog>
  );
}

export default function PortalPublico() {
  const { slug } = useParams();
  const [agenciaPublica, setAgenciaPublica] = useState(null);
  const [inmuebles, setInmuebles] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [noEncontrada, setNoEncontrada] = useState(false);

  const [errorPortal, setErrorPortal] = useState(false);
  const [seleccionado, setSeleccionado] = useState(null);

  useEffect(() => {
    let vigente = true;
    const cargarPortal = async () => {
      setCargando(true);
      setNoEncontrada(false);
      setErrorPortal(false);
      setAgenciaPublica(null);
      setInmuebles([]);
      setSeleccionado(null);

      try {
        const { data: agenciaData, error: agenciaError } = await supabase
          .from('agencias')
          .select(
            'id, nombre, slug, logo_url, color_primario, color_secundario, texto_banner, telefono_contacto, correo_contacto'
          )
          .eq('slug', slug)
          .maybeSingle();

        if (!vigente) return;
        if (agenciaError) throw agenciaError;

        if (!agenciaData) {
          setNoEncontrada(true);
          return;
        }

        setAgenciaPublica(agenciaData);

        const { data: propsData, error: propsError } = await supabase
          .rpc('obtener_inmuebles_publicos', { p_agencia_id: agenciaData.id });

        if (!vigente) return;
        if (propsError) throw propsError;
        setInmuebles(Array.isArray(propsData) ? propsData : []);
      } catch (err) {
        if (!vigente) return;
        console.error('Error cargando portal público:', err.message);
        setErrorPortal(true);
      } finally {
        if (vigente) setCargando(false);
      }
    };

    if (slug) {
      cargarPortal();
    } else {
      setNoEncontrada(true);
      setCargando(false);
    }
    return () => { vigente = false; };
  }, [slug]);

  if (cargando) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-slate-700" />
      </div>
    );
  }

  if (errorPortal) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
        <Building2 className="w-12 h-12 text-slate-400 mb-3" />
        <h1 className="text-xl font-bold text-slate-900">No se pudo cargar el portal</h1>
        <p className="text-sm text-slate-500 mt-1">Intenta nuevamente en unos momentos.</p>
        <button type="button" onClick={() => window.location.reload()} className="mt-5 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium">
          Reintentar
        </button>
      </div>
    );
  }

  if (noEncontrada || !agenciaPublica) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
        <Building2 className="w-12 h-12 text-slate-400 mb-3" />
        <h1 className="text-xl font-bold text-slate-900">Portal inmobiliario no encontrado</h1>
        <p className="text-sm text-slate-500 mt-1 max-w-md">
          No existe una agencia registrada con el identificador <span className="font-mono">/p/{slug}</span>.
        </p>
        <Link
          to="/login"
          className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800"
        >
          Ir al acceso administrativo
        </Link>
      </div>
    );
  }

  const primario = agenciaPublica.color_primario || '#0F172A';
  const secundario = agenciaPublica.color_secundario || '#2563EB';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Encabezado y Banner del Portal Público */}
      <header style={{ backgroundColor: primario }} className="text-white">
        <div className="max-w-6xl mx-auto px-6 py-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {agenciaPublica.logo_url ? (
              <img
                src={agenciaPublica.logo_url}
                alt={agenciaPublica.nombre}
                className="w-11 h-11 rounded-xl bg-white object-contain p-1"
              />
            ) : (
              <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center">
                <Building2 className="w-6 h-6 text-white" />
              </div>
            )}
            <div>
              <h1 className="text-lg font-bold tracking-tight">{agenciaPublica.nombre}</h1>
              <p className="text-xs text-white/75">Portal Inmobiliario Oficial</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-white/90">
            {agenciaPublica.telefono_contacto && (
              <span className="inline-flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5" />
                {agenciaPublica.telefono_contacto}
              </span>
            )}
            {agenciaPublica.correo_contacto && (
              <span className="inline-flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5" />
                {agenciaPublica.correo_contacto}
              </span>
            )}
          </div>
        </div>

        <div className="max-w-6xl mx-auto px-6 py-12 border-t border-white/10">
          <div className="max-w-2xl">
            <h2 className="text-3xl sm:text-4xl font-bold leading-tight">
              {agenciaPublica.texto_banner ||
                'Encuentra tu próxima propiedad con asesoría profesional'}
            </h2>
            <p className="text-sm sm:text-base text-white/80 mt-3">
              Explora nuestro portafolio disponible y agenda una visita con un asesor de {agenciaPublica.nombre}.
            </p>
          </div>
        </div>
      </header>

      {/* Catálogo Público de Inmuebles */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-xl font-bold text-slate-900">Propiedades disponibles</h3>
          <span className="text-xs font-medium text-slate-500">
            {inmuebles.length} {inmuebles.length === 1 ? 'inmueble' : 'inmuebles'}
          </span>
        </div>

        {inmuebles.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
            <Building2 className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-700">
              Aún no hay inmuebles publicados en este portal.
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Cuando se registren inmuebles en la agencia, aparecerán aquí automáticamente.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {inmuebles.map((item) => (
              <article
                key={item.id}
                className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-md transition flex flex-col justify-between"
              >
                <div>
                  <button type="button" onClick={() => setSeleccionado(item)} aria-label={`Ver detalle de ${item.titulo || 'inmueble'}`} className="block w-full cursor-pointer">
                    <FotoInmueble fotos={item.fotos} titulo={item.titulo} />
                  </button>
                  <div className="p-5">
                    <h4 className="font-bold text-slate-900 text-base">
                      <button type="button" onClick={() => setSeleccionado(item)} className="text-left hover:underline cursor-pointer">{item.titulo || item.nombre || 'Inmueble disponible'}</button>
                    </h4>
                    {(item.ciudad || item.direccion) && (
                      <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        {[item.ciudad, item.direccion].filter(Boolean).join(' • ')}
                      </p>
                    )}
                    {item.precio && (
                      <p style={{ color: primario }} className="text-lg font-bold mt-3">
                        ${Number(item.precio).toLocaleString('es-CO')}
                      </p>
                    )}
                  </div>
                </div>

                <div className="px-5 pb-5">
                  <button
                    type="button"
                    onClick={() => setSeleccionado(item)}
                    style={{ backgroundColor: secundario }}
                    className="w-full py-2.5 px-4 rounded-lg text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-95 transition cursor-pointer"
                  >
                    <span>Ver detalles</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      {seleccionado && <DetalleInmueble key={seleccionado.id} item={seleccionado} agencia={agenciaPublica} primario={primario} secundario={secundario} cerrar={() => setSeleccionado(null)} />}

      {/* Pie de Página Público */}
      <footer className="bg-white border-t border-slate-200 py-6 px-6 text-xs text-slate-500">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>© {new Date().getFullYear()} {agenciaPublica.nombre}. Todos los derechos reservados.</span>
          <span>Impulsado por InmoFlow</span>
        </div>
      </footer>
    </div>
  );
}