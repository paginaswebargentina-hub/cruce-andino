import React, { useState, useEffect, useRef } from 'react';
import { RefreshCw, ArrowRight, DollarSign, Copy, History, Trash2, TrendingUp, Info, AlertCircle, ShieldCheck, Building2 } from 'lucide-react';

// Componente Principal
export default function App() {
  // --- Estados de la Aplicación ---
  const [amountCLP, setAmountCLP] = useState('');
  const [rates, setRates] = useState({ ars: null, clp: null }); // Cambiado 'mep' a 'ars' genérico
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [history, setHistory] = useState([]);
  const [copySuccess, setCopySuccess] = useState(false);
  
  // Estados de Diagnóstico
  const [dataSource, setDataSource] = useState(null); // Nombre de la fuente
  const [rateType, setRateType] = useState('MEP');    // 'MEP' o 'OFICIAL'

  // Referencia para debounce del historial
  const inputRef = useRef(null);

  // --- Función auxiliar para obtener Tasa ARS con Multi-Fallback ---
  const fetchArsRate = async () => {
    // Helper para validar números
    const validate = (val) => {
      const parsed = parseFloat(val);
      return !isNaN(parsed) && parsed > 0 ? parsed : null;
    };

    // 1. Intento Principal: MEP via DolarApi
    try {
      const res = await fetch('https://dolarapi.com/v1/dolares/mep');
      if (res.ok) {
        const data = await res.json();
        const rate = validate(data.venta);
        if (rate) return { rate, source: 'DolarApi', type: 'MEP' };
      }
    } catch (e) { console.warn("Falló MEP DolarApi", e); }

    // 2. Intento Respaldo: MEP via ArgentinaDatos
    try {
      const res = await fetch('https://api.argentinadatos.com/v1/cotizaciones/dolares/mep');
      if (res.ok) {
        const data = await res.json();
        const rate = validate(data.venta);
        if (rate) return { rate, source: 'ArgDatos', type: 'MEP' };
      }
    } catch (e) { console.warn("Falló MEP ArgDatos", e); }

    // 3. Intento Emergencia: MEP via CriptoYa
    try {
      const res = await fetch('https://criptoya.com/api/dolar');
      if (res.ok) {
        const data = await res.json();
        const rate = validate(data.mep);
        if (rate) return { rate, source: 'CriptoYa', type: 'MEP' };
      }
    } catch (e) { console.warn("Falló MEP CriptoYa", e); }

    // 4. ULTIMO RECURSO: Dólar Oficial (Para asegurar funcionamiento)
    try {
      const res = await fetch('https://dolarapi.com/v1/dolares/oficial');
      if (res.ok) {
        const data = await res.json();
        const rate = validate(data.venta);
        if (rate) return { rate, source: 'DolarApi', type: 'OFICIAL' };
      }
    } catch (e) { console.warn("Falló Oficial DolarApi", e); }

    throw new Error('No se pudo obtener ninguna cotización válida (ni MEP ni Oficial).');
  };

  // --- Lógica de APIs ---
  const fetchData = async () => {
    setLoading(true);
    setError(null);
    setDataSource(null);
    
    try {
      const [arsResult, clpResponse] = await Promise.all([
        fetchArsRate(),
        fetch('https://open.er-api.com/v6/latest/USD').catch(err => ({ ok: false, statusText: 'Error de red ExchangeAPI' }))
      ]);

      // Validar respuesta CLP
      if (!clpResponse.ok) {
        throw new Error(`Falla en ExchangeRate: ${clpResponse.statusText || 'Servicio no disponible'}`);
      }

      const clpData = await clpResponse.json();
      const clpRate = clpData.rates?.CLP ? parseFloat(clpData.rates.CLP) : null;

      // Validamos datos internos numéricos
      if (!clpRate || isNaN(clpRate)) throw new Error('ExchangeAPI no devolvió una tasa CLP numérica');

      setRates({
        ars: arsResult.rate,
        clp: clpRate
      });
      
      setDataSource(arsResult.source);
      setRateType(arsResult.type);

    } catch (err) {
      console.error("Error crítico obteniendo tasas:", err);
      setError('Hubo un problema cargando los valores. Verifica tu conexión.');
      setRates({ ars: null, clp: null });
    } finally {
      setLoading(false);
    }
  };

  // Cargar datos al montar el componente
  useEffect(() => {
    fetchData();
  }, []);

  // --- Lógica de Conversión ---
  // 1. CLP a USD
  const usdValue = amountCLP && rates.clp ? parseFloat(amountCLP) / rates.clp : 0;
  
  // 2. USD a ARS
  const arsValue = usdValue && rates.ars ? usdValue * rates.ars : 0;

  // --- Formateadores ---
  const formatCurrency = (value, currency) => {
    if (value === null || value === undefined || isNaN(value)) return '$ -';
    return new Intl.NumberFormat('es-AR', {
      style: 'currency',
      currency: currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(value);
  };

  const formatCLP = (value) => {
    if (!value) return '$0';
    return new Intl.NumberFormat('es-CL', {
      style: 'currency',
      currency: 'CLP',
      minimumFractionDigits: 0
    }).format(value);
  };

  // --- Manejadores ---
  const handleInputChange = (e) => {
    const value = e.target.value;
    if (value === '' || /^\d*\.?\d*$/.test(value)) {
      setAmountCLP(value);
    }
  };

  const copyToClipboard = () => {
    if (!amountCLP || parseFloat(amountCLP) === 0) return;
    const tipoCambio = rateType === 'OFICIAL' ? 'Oficial' : 'MEP';
    const textToCopy = `🇨🇱 CLP Ingresados: ${formatCLP(amountCLP)}\n🇺🇸 USD Equivalentes: ${formatCurrency(usdValue, 'USD')}\n🇦🇷 ARS Recibidos (${tipoCambio}): ${formatCurrency(arsValue, 'ARS')}\n\nCotización: 1 USD = ${formatCLP(rates.clp)} CLP | USD/${tipoCambio} = ${formatCurrency(rates.ars, 'ARS')}`;
    
    if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(textToCopy).then(() => {
            setCopySuccess(true);
            setTimeout(() => setCopySuccess(false), 2000);
        });
    } else {
        // Fallback
        const textArea = document.createElement("textarea");
        textArea.value = textToCopy;
        textArea.style.position = "fixed";
        textArea.style.left = "-9999px";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        try { document.execCommand('copy'); setCopySuccess(true); setTimeout(() => setCopySuccess(false), 2000); } 
        catch (err) {}
        document.body.removeChild(textArea);
    }
  };

  const addToHistory = () => {
    if (!amountCLP || parseFloat(amountCLP) <= 0) return;
    const newEntry = {
      id: Date.now(),
      clp: parseFloat(amountCLP),
      ars: arsValue,
      type: rateType,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    setHistory(prev => [newEntry, ...prev].slice(0, 5));
  };

  const clearHistory = () => setHistory([]);
  const handleKeyDown = (e) => { if (e.key === 'Enter') { addToHistory(); e.target.blur(); } };

  // --- Renderizado ---
  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans selection:bg-blue-100">
      
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-lg mx-auto px-4 py-4 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <div className="bg-blue-600 p-2 rounded-lg text-white">
              <TrendingUp size={20} />
            </div>
            <h1 className="text-lg font-bold text-slate-900 tracking-tight">Cruce Andino</h1>
          </div>
          <button 
            onClick={fetchData} 
            disabled={loading}
            className={`p-2 rounded-full hover:bg-slate-100 transition-colors ${loading ? 'animate-spin text-blue-500' : 'text-slate-500'}`}
            title="Actualizar cotizaciones"
          >
            <RefreshCw size={20} />
          </button>
        </div>
      </header>

      <main className="max-w-lg mx-auto p-4 space-y-6 pb-20">
        
        {/* Tarjeta de Cotizaciones (Info Bar) */}
        <div className="grid grid-cols-2 gap-3">
          
          {/* Tarjeta Dinámica (MEP u Oficial) */}
          <div className={`p-3 rounded-xl border shadow-sm flex flex-col items-center justify-center text-center relative overflow-hidden transition-colors
            ${rateType === 'OFICIAL' ? 'bg-amber-50 border-amber-200' : 'bg-white border-slate-200'}`}>
            
            {/* Etiqueta de Fuente */}
            {dataSource && (
               <div className={`absolute top-0 right-0 px-2 py-0.5 rounded-bl-lg text-[10px] font-bold
                 ${rateType === 'OFICIAL' ? 'bg-amber-200 text-amber-800' : 'bg-slate-100 text-slate-500'}`} 
                 title={`Fuente: ${dataSource}`}>
                 {dataSource}
               </div>
            )}

            <span className={`text-xs font-medium uppercase tracking-wider flex items-center gap-1
                ${rateType === 'OFICIAL' ? 'text-amber-700' : 'text-slate-500'}`}>
                {rateType === 'OFICIAL' ? (
                    <><Building2 size={12}/> Dólar Oficial</>
                ) : (
                    'Dólar MEP'
                )}
            </span>

            {loading ? (
              <div className="h-6 w-16 bg-slate-200 animate-pulse rounded mt-1"></div>
            ) : (
              <span className={`text-lg font-bold ${rateType === 'OFICIAL' ? 'text-amber-700' : 'text-blue-600'}`}>
                {rates.ars && !isNaN(rates.ars) ? `$${Math.floor(rates.ars)}` : '-'}
              </span>
            )}
            
            <span className="text-[10px] text-slate-400 mt-1 flex items-center gap-1">
                ARS / USD 
                {rateType === 'OFICIAL' && <Info size={10} className="text-amber-500" title="Valor oficial del banco" />}
            </span>
          </div>

          {/* Tarjeta CLP */}
          <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm flex flex-col items-center justify-center text-center">
            <span className="text-xs text-slate-500 font-medium uppercase tracking-wider">Paridad Int.</span>
            {loading ? (
              <div className="h-6 w-16 bg-slate-200 animate-pulse rounded mt-1"></div>
            ) : (
              <span className="text-lg font-bold text-emerald-600">
                {rates.clp && !isNaN(rates.clp) ? `$${Math.floor(rates.clp)}` : '-'}
              </span>
            )}
            <span className="text-[10px] text-slate-400 mt-1">CLP / USD</span>
          </div>
        </div>

        {error && (
          <div className="bg-red-50 text-red-600 p-4 rounded-xl border border-red-100 flex items-center gap-3 text-sm animate-fade-in">
            <AlertCircle size={18} className="flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* INPUT SECTION */}
        <div className="bg-white p-5 rounded-2xl shadow-lg border border-slate-100 ring-1 ring-slate-200/50">
          <label className="block text-sm font-semibold text-slate-700 mb-2 ml-1">
            Monto en Pesos Chilenos (CLP)
          </label>
          <div className="relative group">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
              <span className="text-slate-400 font-bold">CLP</span>
            </div>
            <input
              ref={inputRef}
              type="number"
              inputMode="decimal"
              placeholder="0"
              value={amountCLP}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              disabled={loading}
              className="block w-full pl-14 pr-4 py-4 bg-slate-50 border border-slate-200 rounded-xl text-2xl font-bold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all placeholder:text-slate-300"
            />
          </div>
          <p className="text-xs text-slate-400 mt-2 text-right">
            Presiona <span className="font-mono bg-slate-100 px-1 rounded">Enter</span> para guardar en historial
          </p>
        </div>

        {/* OUTPUT SECTION (Resultados) */}
        <div className="space-y-3">
            {/* ARS Card (Primary) */}
            <div className={`relative overflow-hidden rounded-2xl shadow-xl text-white p-6 transition-all duration-300
                ${rateType === 'OFICIAL' 
                    ? 'bg-gradient-to-br from-amber-500 to-orange-600 shadow-orange-200' 
                    : 'bg-gradient-to-br from-blue-600 to-blue-700 shadow-blue-200'
                }`}>
                
                <div className="absolute top-0 right-0 p-4 opacity-10">
                    <DollarSign size={80} />
                </div>
                <p className="text-white/90 text-sm font-medium mb-1 flex items-center gap-1">
                    🇦🇷 Recibes en Argentina {rateType === 'OFICIAL' && '(Oficial)'}
                </p>
                <h2 className="text-4xl font-bold tracking-tight break-words">
                    {amountCLP ? formatCurrency(arsValue, 'ARS') : '$0,00'}
                </h2>
                <div className="mt-4 pt-4 border-t border-white/20 flex justify-between items-center">
                    <span className="text-xs text-white/80">Tipo de Cambio Compuesto</span>
                    <span className="text-xs font-mono bg-black/20 px-2 py-1 rounded text-white/90">
                        1.000 CLP ≈ {rates.clp && rates.ars && !isNaN(rates.clp) && !isNaN(rates.ars) ? formatCurrency((1000 / rates.clp) * rates.ars, 'ARS') : '...'}
                    </span>
                </div>
            </div>

            {/* USD Card (Secondary) */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 flex justify-between items-center shadow-sm">
                <div>
                    <p className="text-xs text-slate-500 font-semibold uppercase mb-1">Equivalente en Dólares</p>
                    <p className="text-xl font-bold text-slate-700">
                        {amountCLP ? formatCurrency(usdValue, 'USD') : 'US$ 0.00'}
                    </p>
                </div>
                <div className="bg-slate-50 p-2 rounded-full text-slate-400">
                    <ArrowRight size={20} />
                </div>
            </div>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-3">
            <button 
                onClick={addToHistory}
                disabled={!amountCLP || parseFloat(amountCLP) === 0}
                className="flex-1 bg-white border border-slate-200 text-slate-700 py-3 rounded-xl font-medium flex items-center justify-center gap-2 hover:bg-slate-50 active:scale-95 transition-all disabled:opacity-50"
            >
                <History size={18} />
                <span>Guardar</span>
            </button>
            <button 
                onClick={copyToClipboard}
                disabled={!amountCLP || parseFloat(amountCLP) === 0}
                className={`flex-1 py-3 rounded-xl font-medium flex items-center justify-center gap-2 text-white transition-all active:scale-95 shadow-sm
                    ${copySuccess ? 'bg-emerald-500' : 'bg-slate-800 hover:bg-slate-900'} disabled:opacity-50 disabled:cursor-not-allowed`}
            >
                {copySuccess ? (
                    <>Copiado!</>
                ) : (
                    <>
                        <Copy size={18} />
                        <span>Copiar</span>
                    </>
                )}
            </button>
        </div>

        {/* Historial Section */}
        {history.length > 0 && (
            <div className="mt-8 animate-fade-in-up">
                <div className="flex justify-between items-center mb-3 px-1">
                    <h3 className="text-sm font-bold text-slate-600 flex items-center gap-2">
                        <History size={16} /> Últimos Cálculos
                    </h3>
                    <button 
                        onClick={clearHistory}
                        className="text-xs text-red-400 hover:text-red-600 flex items-center gap-1 px-2 py-1 rounded hover:bg-red-50 transition-colors"
                    >
                        <Trash2 size={12} /> Borrar
                    </button>
                </div>
                <div className="space-y-2">
                    {history.map((item) => (
                        <div key={item.id} className="bg-white border border-slate-100 p-3 rounded-lg shadow-sm flex justify-between items-center text-sm">
                            <div className="flex flex-col">
                                <span className="font-medium text-slate-800">{formatCLP(item.clp)}</span>
                                <span className="text-[10px] text-slate-400">{item.time} - {item.type}</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <ArrowRight size={14} className="text-slate-300" />
                                <span className={`font-bold ${item.type === 'OFICIAL' ? 'text-amber-600' : 'text-blue-600'}`}>
                                    {formatCurrency(item.ars, 'ARS')}
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        )}
        
        {/* Footer Info */}
        <div className="pt-8 pb-4 text-center">
            <div className="inline-flex items-start gap-2 text-[10px] text-slate-400 max-w-xs mx-auto leading-relaxed bg-slate-100 p-3 rounded-lg">
                <Info size={14} className="flex-shrink-0 mt-0.5" />
                <p>
                    Los valores son referenciales.
                    Fuente Actual: <strong>{dataSource || 'Cargando...'}</strong>.
                    {rateType === 'OFICIAL' && ' Se está usando cotización oficial por falta de datos financieros.'}
                    No incluye comisiones bancarias ni impuestos.
                </p>
            </div>
        </div>

      </main>

      <style dangerouslySetInnerHTML={{__html: `
        @keyframes fade-in {
          from { opacity: 0; transform: translateY(-10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-fade-in {
          animation: fade-in 0.3s ease-out forwards;
        }
        .animate-fade-in-up {
            animation: fade-in 0.5s ease-out forwards;
        }
      `}} />
    </div>
  );
}