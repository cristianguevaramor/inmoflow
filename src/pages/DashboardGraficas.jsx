import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, AreaChart, Area, XAxis, YAxis, CartesianGrid, Legend, BarChart, Bar } from 'recharts';
const moneyFormat = new Intl.NumberFormat('es-CO',{style:'currency',currency:'COP',maximumFractionDigits:0});
const compactFormat = new Intl.NumberFormat('es-CO',{notation:'compact'});
const money = n => moneyFormat.format(n);
const compact = n => compactFormat.format(n);

export function PieGraphic({data,pie,currency}){
 return <ResponsiveContainer width="100%" height="100%"><PieChart><Pie isAnimationActive={false} data={data} dataKey="value" nameKey="label" innerRadius={pie?0:53} outerRadius={78} paddingAngle={data.filter(x=>x.value>0).length>1?3:0} stroke="none">{data.map((x,i)=><Cell key={i} fill={x.color}/>)}</Pie><Tooltip formatter={v=>currency?money(v):v}/></PieChart></ResponsiveContainer>;
}

export function TrendGraphic({data,admin}){
 return <ResponsiveContainer width="100%" height="100%"><AreaChart data={data} margin={{top:12,right:12,left:0,bottom:0}}><defs><linearGradient id="incomeFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2563eb" stopOpacity={.3}/><stop offset="100%" stopColor="#2563eb" stopOpacity={.02}/></linearGradient></defs><CartesianGrid stroke="#e2e8f0" strokeDasharray="4 4" vertical={false}/><XAxis dataKey="fecha" tick={{fontSize:10}} tickLine={false}/><YAxis width={58} tick={{fontSize:10}} tickFormatter={compact} tickLine={false}/><Tooltip formatter={v=>money(v)}/><Legend wrapperStyle={{fontSize:11}} formatter={value=><span className="text-slate-700">{value}</span>}/><Area isAnimationActive={false} type="monotone" dataKey="Ingresos" name={admin?'Ingresos':'Comisiones'} stroke="#2563eb" strokeWidth={3} fill="url(#incomeFill)" dot={data.length===1}/>{admin&&<Area isAnimationActive={false} type="monotone" dataKey="Gastos" stroke="#a16207" strokeWidth={2} fill="#fef3c7" fillOpacity={.35} dot={data.length===1}/>}</AreaChart></ResponsiveContainer>;
}

export function TeamGraphic({data}){
 return <ResponsiveContainer width="100%" height="100%"><BarChart layout="vertical" data={data}><XAxis type="number" tickFormatter={compact} tick={{fontSize:10}}/><YAxis type="category" dataKey="nombre" width={100} tick={{fontSize:10}}/><Tooltip formatter={v=>money(v)}/><Bar isAnimationActive={false} dataKey="comision" name="Comisión agencia" fill="#6366f1" radius={[0,6,6,0]}/></BarChart></ResponsiveContainer>;
}
