import {useState,useEffect} from 'react';
import {Building2,Palette,Settings,Save,Upload,Sun,Moon,Monitor,Check,RotateCcw} from 'lucide-react';
import {useAuth,PREFERENCIAS_BASE} from '../context/AuthContext';
import {supabase} from '../lib/supabaseClient';
const campo='w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:ring-2 focus:ring-blue-600 outline-none';
const panel='rounded-2xl border border-slate-200 bg-white p-5 space-y-5';
const colores=['#2563EB','#7C3AED','#047857','#BE185D','#B45309','#0F766E'];
const modulos=[['dashboard','Dashboard BI'],['inmuebles','Inmuebles'],['prospectos','Prospectos Kanban'],['contratos','Gestión Documental'],['finanzas','Gestión Financiera'],['configuracion-portal','Portal Web Público','configurar_portal_web'],['usuarios-roles','Usuarios y Roles','gestionar_usuarios_roles'],['configuracion','Configuración']];
const identidad=a=>({nombre_administrativo:a?.nombre_administrativo||a?.nombre||'',logo_administrativo_url:a?.logo_administrativo_url||'',correo_administrativo:a?.correo_administrativo||'',telefono_administrativo:a?.telefono_administrativo||''});

// Reduce the public logo before upload without stretching it or adding a background.
const LOGO_EXT={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'};
async function optimizarLogo(archivo){
 if(!LOGO_EXT[archivo.type]||archivo.size>5*1024*1024)throw new Error('Selecciona una imagen PNG, JPG o WebP de máximo 5 MB.');
 const url=URL.createObjectURL(archivo);
 try{
  const imagen=new Image();
  await new Promise((resolve,reject)=>{
   imagen.onload=resolve;
   imagen.onerror=()=>reject(new Error('No fue posible leer la imagen seleccionada.'));
   imagen.src=url;
  });
  const ancho=imagen.naturalWidth,alto=imagen.naturalHeight;
  if(!ancho||!alto)throw new Error('La imagen seleccionada no tiene dimensiones válidas.');
  const escala=Math.min(1,256/Math.max(ancho,alto));
  // Already optimized: preserve the original encoding and quality.
  if(escala===1&&archivo.size<=50*1024)return archivo;
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(ancho*escala));
  canvas.height=Math.max(1,Math.round(alto*escala));
  const ctx=canvas.getContext('2d');
  if(!ctx)return archivo;
  ctx.imageSmoothingEnabled=true;
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(imagen,0,0,canvas.width,canvas.height);
  const convertir=calidad=>new Promise(resolve=>canvas.toBlob(resolve,'image/webp',calidad));
  let blob=await convertir(0.9);
  if(blob&&blob.type==='image/webp'&&blob.size>50*1024){
   const menor=await convertir(0.8);
   if(menor&&menor.size<blob.size)blob=menor;
  }
  if(!blob||!LOGO_EXT[blob.type])return archivo;
  if(escala===1&&blob.size>=archivo.size)return archivo;
  return blob;
 }finally{URL.revokeObjectURL(url);}
}

export default function Configuracion(){
 const {agencia,perfil,tienePermiso,preferencias,guardarPreferencias,errorPreferencias,recargarPerfil}=useAuth();
 const admin=tienePermiso('configurar_agencia');
 const [tab,setTab]=useState(admin?'general':'apariencia');
 const [form,setForm]=useState(()=>identidad(agencia));
 const [pref,setPref]=useState(preferencias);
 const [ocupado,setOcupado]=useState(false),[mensaje,setMensaje]=useState(null),[archivo,setArchivo]=useState(null);
 useEffect(()=>{setForm(identidad(agencia));setArchivo(null);},[agencia?.id]);
 useEffect(()=>{setPref(preferencias);},[perfil?.id,preferencias.tema,preferencias.color_acento,preferencias.menu_contraido,preferencias.densidad_tablas,preferencias.modulo_inicio]);
 useEffect(()=>{if(!admin&&tab==='general')setTab('apariencia');},[admin,tab]);
 const cambiar=(k,v)=>setPref(p=>({...p,[k]:v}));
 const guardar=async e=>{e.preventDefault();if(ocupado)return;setOcupado(true);setMensaje(null);try{
 if(tab==='general'){
 if(!admin)throw new Error('No tienes permiso para configurar la agencia.');
 const payload={...form,nombre_administrativo:form.nombre_administrativo.trim()};
 if(!payload.nombre_administrativo)throw new Error('El nombre administrativo es obligatorio.');
 if(archivo){const optimizado=await optimizarLogo(archivo);const ext=LOGO_EXT[optimizado.type];const ruta=`${agencia.id}/logos-administrativos/${crypto.randomUUID()}.${ext}`;const {error}=await supabase.storage.from('inmuebles-media').upload(ruta,optimizado,{upsert:false,contentType:optimizado.type,cacheControl:'31536000'});if(error)throw error;payload.logo_administrativo_url=supabase.storage.from('inmuebles-media').getPublicUrl(ruta).data.publicUrl;}
 const {error}=await supabase.from('agencias').update(payload).eq('id',agencia.id).select('id').single();if(error)throw error;setForm(payload);setArchivo(null);await recargarPerfil();
 }else{const permitido=modulos.some(([id,,perm])=>id===pref.modulo_inicio&&(!perm||tienePermiso(perm)));await guardarPreferencias({...pref,modulo_inicio:permitido?pref.modulo_inicio:'dashboard'});}
 setMensaje({ok:true,texto:'Cambios guardados correctamente.'});
 }catch(e){setMensaje({ok:false,texto:e.message});}finally{setOcupado(false);}};
 const tabs=[...(admin?[['general','General',Building2]]:[]),['apariencia','Apariencia',Palette],['preferencias','Preferencias',Settings]];
 return <div className="space-y-6"><div><h1 className="text-2xl font-bold text-slate-900">Configuración</h1><p className="text-sm text-slate-500">Personaliza tu entorno de trabajo en InmoFlow.</p></div><div className="flex flex-wrap gap-2 border-b border-slate-200">{tabs.map(([id,label,Icon])=><button type="button" key={id} disabled={ocupado} onClick={()=>{setTab(id);setMensaje(null);}} className={`flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 ${tab===id?'border-blue-600 text-blue-600':'border-transparent text-slate-500'}`}><Icon size={17}/>{label}</button>)}</div>
 {errorPreferencias&&<p role="alert" className="bg-red-50 text-red-700 p-3 rounded-lg">No se pudieron consultar las preferencias: {errorPreferencias}</p>}{mensaje&&<p role={mensaje.ok?'status':'alert'} className={`p-3 rounded-lg ${mensaje.ok?'bg-emerald-50 text-emerald-800':'bg-red-50 text-red-700'}`}>{mensaje.texto}</p>}
 <form onSubmit={guardar} className={panel}><fieldset disabled={ocupado} className="space-y-5 min-w-0">
 {tab==='general'&&admin&&<><div><h2 className="font-bold text-slate-900">Identidad corporativa</h2><p className="text-sm text-slate-500">Estos datos solo identifican el panel administrativo.</p></div><div className="flex flex-wrap items-center gap-4"><div className="w-20 h-20 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden">{form.logo_administrativo_url?<img src={form.logo_administrativo_url} alt="Logo administrativo" className="w-full h-full object-contain"/>:<Building2 size={32}/>}</div><div className="space-y-2"><label className="inline-flex items-center gap-2 text-sm font-semibold text-blue-600 cursor-pointer"><Upload size={16}/> Seleccionar logo<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={e=>setArchivo(e.target.files?.[0]||null)}/></label>{archivo&&<p className="text-xs break-all">{archivo.name}</p>}<button type="button" className="block text-xs text-red-700" onClick={()=>{setArchivo(null);setForm(f=>({...f,logo_administrativo_url:''}));}}>Quitar logo</button></div></div><div className="grid sm:grid-cols-2 gap-4">{[['nombre_administrativo','Nombre administrativo','text'],['correo_administrativo','Correo corporativo','email'],['telefono_administrativo','Teléfono corporativo','tel']].map(([k,label,t])=><label key={k} className="block text-sm font-medium space-y-1"><span>{label}</span><input className={campo} type={t} required={k==='nombre_administrativo'} maxLength={150} value={form[k]} onChange={e=>setForm(f=>({...f,[k]:e.target.value}))}/></label>)}</div></>}
 {tab==='apariencia'&&<><h2 className="font-bold text-slate-900">Tema visual</h2><div className="grid sm:grid-cols-3 gap-3">{[['claro','Claro',Sun],['oscuro','Oscuro',Moon],['sistema','Automático',Monitor]].map(([id,label,Icon])=><button type="button" key={id} aria-pressed={pref.tema===id} onClick={()=>cambiar('tema',id)} className={`rounded-xl border p-5 flex flex-col items-center gap-2 ${pref.tema===id?'border-blue-600 bg-blue-50 text-blue-700':'border-slate-200'}`}><Icon size={25}/>{label}{pref.tema===id&&<Check size={16}/>}</button>)}</div><h2 className="font-bold text-slate-900">Color de acento</h2><div className="flex flex-wrap gap-3">{colores.map(c=><button type="button" key={c} aria-label={c} aria-pressed={pref.color_acento.toUpperCase()===c} onClick={()=>cambiar('color_acento',c)} style={{background:c}} className="w-10 h-10 rounded-full flex items-center justify-center text-white">{pref.color_acento.toUpperCase()===c&&<Check size={18}/>}</button>)}<label className="flex items-center gap-2 text-sm"><input type="color" value={pref.color_acento} onChange={e=>cambiar('color_acento',e.target.value)} /> Personalizado</label></div><p className="text-xs text-slate-500">Los cambios se aplican al guardar.</p></>}
 {tab==='preferencias'&&<><h2 className="font-bold text-slate-900">Entorno de trabajo</h2><label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={pref.menu_contraido} onChange={e=>cambiar('menu_contraido',e.target.checked)}/> Contraer menú lateral en escritorio</label><label className="block text-sm space-y-1">Densidad de tablas<select className={campo} value={pref.densidad_tablas} onChange={e=>cambiar('densidad_tablas',e.target.value)}><option value="comoda">Cómoda</option><option value="compacta">Compacta</option></select></label><label className="block text-sm space-y-1">Módulo de inicio<select className={campo} value={modulos.some(([id,,p])=>id===pref.modulo_inicio&&(!p||tienePermiso(p)))?pref.modulo_inicio:'dashboard'} onChange={e=>cambiar('modulo_inicio',e.target.value)}>{modulos.filter(([,,p])=>!p||tienePermiso(p)).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label></>}
 </fieldset><div className="flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-4">{tab!=='general'&&<button type="button" disabled={ocupado} onClick={()=>setPref({...PREFERENCIAS_BASE})} className="flex items-center gap-2 border border-slate-300 rounded-lg px-4 py-2 text-sm"><RotateCcw size={16}/> Restablecer preferencias</button>}<button disabled={ocupado} type="submit" className="flex items-center gap-2 bg-blue-600 text-white rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"><Save size={16}/>{ocupado?'Guardando...':'Guardar cambios'}</button></div></form></div>;
}
