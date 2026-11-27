import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import styles from './Condiciones.module.css';
import CambiosPrecios from '../cambiosPrecios/CambiosPrecios';
import ColectarPrecios from '../colectar/ColectarPrecios';
import ColectarCenefas from '../colectarCenefas/ColectarCenefas';
import OfertasComparativa from '../ofertasComparativas/OfertasComparativas';
import Etiqueta from '../etiqueta/Etiqueta';
import { useNotification } from '../../utilidades/useNotification';
import { API_URL, ENDPOINTS } from "../../config";

function Condiciones() {
  const [pestanaActiva, setPestanaActiva] = useState('CONDICIONES');
  const { showToast, NotificationComponent } = useNotification();

  // Estados Datos
  const [datosCondiciones, setDatosCondiciones] = useState([]);
  const [datosPrecios, setDatosPrecios] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);

  // Filtros Pestaña 1
  const [busquedaInput, setBusquedaInput] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('TODOS');
  const [sucursal, setSucursal] = useState('ALAMEDA');
  const [listasSeleccionadas, setListasSeleccionadas] = useState([]);
  const [menuListasAbierto, setMenuListasAbierto] = useState(false);
  const dropdownListasRef = useRef(null);

  const [tipoFiltroFecha, setTipoFiltroFecha] = useState('FechaModif');
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');

  // Paginación Pestaña 1
  const [paginaActual, setPaginaActual] = useState(1);
  const filasPorPagina = 50;

  // Estado Modal compartido
  const [modalData, setModalData] = useState(null);

  // --- Selección para impresión de etiquetas (clave única por fila/barra) ---
  const [seleccionados, setSeleccionados] = useState({});
  const [mostrarImpresion, setMostrarImpresion] = useState(false);

  const opcionesListas = ['Lista 5', 'Lista 7', 'Lista 12', 'Lista 14', 'Lista 15'];

  // Carga inicial paralela
  useEffect(() => {
    setCargando(true);
    Promise.all([
      fetch(ENDPOINTS.condiciones).then(res => {
        if (!res.ok) throw new Error("Error cargando condiciones");
        return res.json();
      }),
      fetch(ENDPOINTS.cambiosPrecios).then(res => {
        if (!res.ok) throw new Error("Error cargando cambios de precios");
        return res.json();
      }).catch(() => [])
    ])
    .then(([dataCondiciones, dataPrecios]) => {
      setDatosCondiciones(dataCondiciones);
      setDatosPrecios(dataPrecios);
      setCargando(false);
      showToast("Sincronización Exitosa", "Los datos comerciales de Blow Max se han actualizado correctamente.", "success");
    })
    .catch((err) => {
      setError(err.message);
      setCargando(false);
      showToast("Error de Conexión", `No se pudieron obtener los datos de la sucursal: ${err.message}`, "error", 6000);
    });
  }, [showToast]);

  // Cierra el menú desplegable si se hace clic fuera de él
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownListasRef.current && !dropdownListasRef.current.contains(event.target)) {
        setMenuListasAbierto(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    setPaginaActual(1);
  }, [busquedaInput, filtroEstado, listasSeleccionadas, fechaDesde, fechaHasta, tipoFiltroFecha, sucursal, pestanaActiva]);

  // Cierra el portal de impresión al terminar
  useEffect(() => {
    const afterPrint = () => setMostrarImpresion(false);
    window.addEventListener('afterprint', afterPrint);
    return () => window.removeEventListener('afterprint', afterPrint);
  }, []);

  // 🌟 FUNCIÓN PARA BUSCAR EN EL HISTÓRICO DESDE EL ALMANAQUE
  const cargarPreciosPorFecha = async (fechaSeleccionada) => {
    if (!fechaSeleccionada) return;
    
    setCargando(true);
    try {
      const url = `${ENDPOINTS.cambiosPrecios}?fecha=${fechaSeleccionada}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Error cargando precios históricos");
      const data = await res.json();
      
      setDatosPrecios(data); 
      
      if (data.length === 0) {
        showToast("Sin resultados", "No hay cambios de precios para la fecha seleccionada.", "info");
      }
    } catch (err) {
      showToast("Error", `No se pudo cargar el histórico: ${err.message}`, "error");
    } finally {
      setCargando(false);
    }
  };

  // Lógica Semáforo Pestaña 1
  const obtenerEstadoVigencia = (fechaLimite) => {
    if (!fechaLimite) return { id: 'SIN_LIMITE', texto: 'Sin Límite', clase: styles.statusSinLimite };
    const hoy = new Date();
    const fechaVence = new Date(fechaLimite);
    const diferenciaDias = Math.ceil((fechaVence.getTime() - hoy.getTime()) / (1000 * 60 * 60 * 24));

    if (diferenciaDias < 0) return { id: 'VENCIDO', texto: '🔴 Vencido', clase: styles.statusVencido };
    if (diferenciaDias <= 30) return { id: 'POR_VENCER', texto: `🟡 Por Vencer (${diferenciaDias}d)`, clase: styles.statusPorVencer };
    return { id: 'AL_DIA', texto: '🟢 Al Día', clase: styles.statusVigente };
  };

  // Lógica Precios Cascadas Pestaña 1
  const calcularPrecioSucursal = (item, suc) => {
    let precioBase = 0;
    let listaUtilizada = 'Lista 5';
    if (suc === 'ALAMEDA') {
      if (item.PrecioL12 > 0) { precioBase = item.PrecioL12; listaUtilizada = 'Lista 12'; }
      else { precioBase = item.PrecioL5; listaUtilizada = 'Lista 5'; }
    } else if (suc === 'ACCESO') {
      if (item.PrecioL14 > 0) { precioBase = item.PrecioL14; listaUtilizada = 'Lista 14'; }
      else if (item.PrecioL12 > 0) { precioBase = item.PrecioL12; listaUtilizada = 'Lista 12'; }
      else { precioBase = item.PrecioL5; listaUtilizada = 'Lista 5'; }
    } else if (suc === 'BASTILLA') {
      if (item.PrecioL7 > 0) { precioBase = item.PrecioL7; listaUtilizada = 'Lista 7'; }
      else if (item.PrecioL12 > 0) { precioBase = item.PrecioL12; listaUtilizada = 'Lista 12'; }
      else { precioBase = item.PrecioL5; listaUtilizada = 'Lista 5'; }
    } else if (suc === 'ALBERDI') {
      if (item.PrecioL15 > 0) { precioBase = item.PrecioL15; listaUtilizada = 'Lista 15'; }
      else if (item.PrecioL12 > 0) { precioBase = item.PrecioL12; listaUtilizada = 'Lista 12'; }
      else { precioBase = item.PrecioL5; listaUtilizada = 'Lista 5'; }
    }
    return {
      base: precioBase,
      final: Math.round((precioBase * (1 - (item.PorDescRec / 100.0))) * 100) / 100,
      lista: listaUtilizada
    };
  };

  const toggleSeleccionLista = (lista) => {
    setListasSeleccionadas(prev =>
      prev.includes(lista)
        ? prev.filter(item => item !== lista)
        : [...prev, lista]
    );
  };

  const seleccionarTodasLasListas = () => setListasSeleccionadas([]);

  // --- Clave única por fila para seleccionar de forma independiente cada barra/artículo ---
  const getClaveUnica = (item, idx = 0) => [
    item.IDCondicionComercial ?? 'sinCond',
    item.IDArticuloReal ?? 'sinArt',
    String(item.ScannerReal ?? '').trim() || 'sinBar',
    item.Desde ?? 0,
    idx
  ].join('__');

  // --- Funciones de selección e impresión ---
  const toggleSeleccion = (claveUnica, item, calc) => {
    setSeleccionados(prev => {
      const copia = { ...prev };
      if (copia[claveUnica]) {
        delete copia[claveUnica];
      } else {
        copia[claveUnica] = { item, calc, cantidad: 1 };
      }
      return copia;
    });
  };

  const cambiarCantidad = (claveUnica, delta) => {
    setSeleccionados(prev => {
      const actual = prev[claveUnica];
      if (!actual) return prev;
      const nuevaCantidad = Math.max(1, (actual.cantidad || 1) + delta);
      return { ...prev, [claveUnica]: { ...actual, cantidad: nuevaCantidad } };
    });
  };

  const limpiarSeleccion = () => setSeleccionados({});

  const totalEtiquetas = useMemo(
    () => Object.values(seleccionados).reduce((acc, s) => acc + s.cantidad, 0),
    [seleccionados]
  );

  const estaSeleccionado = (claveUnica) => !!seleccionados[claveUnica];

  const imprimirEtiquetas = () => {
    if (totalEtiquetas === 0) {
      showToast("Sin selección", "Seleccioná al menos un producto para imprimir.", "warning");
      return;
    }
    setMostrarImpresion(true);
    setTimeout(() => {
      window.print();
    }, 300);
  };

  const etiquetasAImprimir = useMemo(() => {
    const lista = [];
    Object.values(seleccionados).forEach(({ item, calc, cantidad }) => {
      const precioLista = calc.base;
      const precioUnitarioConDesc = calc.final; // 👈 Precio por unidad llevando el volumen

      for (let i = 0; i < cantidad; i++) {
        lista.push({
          tipo: 'CONDICION',
          datos: {
            descripcion: item.Descripcion || item.DescripcionCondicion || '',
            codigoInterno: item.IDArticuloReal || item.IDCondicionComercial || '',
            codigoBarras: item.ScannerReal || '',

            // 👇 Ahora muestra a cuánto queda cada unidad en PRECIO X VOLUMEN
            precioCantidad: Number(precioUnitarioConDesc).toLocaleString('es-AR', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            }),

            precioUnitario: Number(precioLista).toLocaleString('es-AR', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            }),

            precioSinImpuesto: Number(precioUnitarioConDesc).toLocaleString('es-AR', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            }),

            compraMinima: item.Desde ? `${item.Desde} un.` : '',
            CantUni: 1,
          },
        });
      }
    });
    return lista;
  }, [seleccionados]);

  const hojas = useMemo(() => {
    const POR_HOJA = 12;
    const agrupadas = [];
    for (let i = 0; i < etiquetasAImprimir.length; i += POR_HOJA) {
      agrupadas.push(etiquetasAImprimir.slice(i, i + POR_HOJA));
    }
    return agrupadas;
  }, [etiquetasAImprimir]);

  const condicionesFiltradas = useMemo(() => {
    let res = [...datosCondiciones];
    const termino = busquedaInput.toLowerCase().trim();

    if (termino) {
      res = res.filter(i =>
        i.IDCondicionComercial?.toString().includes(termino) ||
        i.IDArticuloReal?.toString().includes(termino) ||
        i.Descripcion?.toLowerCase().includes(termino) ||
        i.DescripcionCondicion?.toLowerCase().includes(termino) ||
        i.ScannerReal?.toString().includes(termino)
      );
    }
    if (filtroEstado !== 'TODOS') {
      res = res.filter(i => obtenerEstadoVigencia(i.VigenciaHasta).id === filtroEstado);
    }

    if (listasSeleccionadas.length > 0) {
      res = res.filter(i => {
        const calc = calcularPrecioSucursal(i, sucursal);
        return listasSeleccionadas.includes(calc.lista);
      });
    }

    if (fechaDesde) res = res.filter(i => i[tipoFiltroFecha] && i[tipoFiltroFecha].substring(0, 10) >= fechaDesde);
    if (fechaHasta) res = res.filter(i => i[tipoFiltroFecha] && i[tipoFiltroFecha].substring(0, 10) <= fechaHasta);

    res.sort((a, b) => new Date(b.FechaModif) - new Date(a.FechaModif));

    return {
      total: res.length,
      paginados: res.slice((paginaActual - 1) * filasPorPagina, paginaActual * filasPorPagina)
    };
  }, [datosCondiciones, busquedaInput, filtroEstado, listasSeleccionadas, fechaDesde, fechaHasta, tipoFiltroFecha, paginaActual, sucursal]);

  const totalPaginasP1 = Math.ceil(condicionesFiltradas.total / filasPorPagina);

  return (
    <div className={styles.container}>

      {/* --- SELECTOR DE PESTAÑAS --- */}
      <div className={styles.tabsContainer}>
        <button
          onClick={() => setPestanaActiva('CONDICIONES')}
          className={`${styles.tabLink} ${pestanaActiva === 'CONDICIONES' ? styles.tabLinkActive : ''}`}
        >
          Panel Supervisor de Condiciones Comerciales
        </button>
        <button
          onClick={() => setPestanaActiva('CAMBIOS_DIA')}
          className={`${styles.tabLink} ${pestanaActiva === 'CAMBIOS_DIA' ? styles.tabLinkActive : ''}`}
        >
          Cambios de Precios del Día
        </button>
        <button
          onClick={() => setPestanaActiva('COLECTOR')}
          className={`${styles.tabLink} ${pestanaActiva === 'COLECTOR' ? styles.tabLinkActive : ''}`}
        >
          Colector de Precios
        </button>
        <button
          onClick={() => setPestanaActiva('CENEFAS')}
          className={`${styles.tabLink} ${pestanaActiva === 'CENEFAS' ? styles.tabLinkActive : ''}`}
        >
          Colector de Cenefas
        </button>
        <button
          onClick={() => setPestanaActiva('OFERTAS')}
          className={`${styles.tabLink} ${pestanaActiva === 'OFERTAS' ? styles.tabLinkActive : ''}`}
        >
          Ofertas Comparativas
        </button>
      </div>

      {/* --- CONTENIDO DE PESTAÑA 1 --- */}
      {pestanaActiva === 'CONDICIONES' && (
        <>
          <div className={styles.filterPanel}>
            <div className={styles.filterGroup}>
              <label className={styles.filterLabel}>🏢 Sucursal:</label>
              <select className={styles.selectDropdown} value={sucursal} onChange={(e) => {
                setSucursal(e.target.value);
                showToast("Sucursal cambiada", `Ahora viendo los precios aplicados a ${e.target.value}`, "info");
              }}>
                <option value="ALAMEDA"> Alameda (L12 ➔ L5)</option>
                <option value="ALBERDI"> Alberdi (L15 ➔ L12 ➔ L5)</option>
                <option value="ACCESO"> Acceso (L14 ➔ L12 ➔ L5)</option>
                <option value="BASTILLA"> Bastilla (L7 ➔ L12 ➔ L5)</option>
              </select>
            </div>

            <div className={styles.filterGroup} ref={dropdownListasRef} style={{ position: 'relative' }}>
              <label className={styles.filterLabel}>📋 Listas de Precios:</label>
              <button
                type="button"
                className={styles.selectDropdown}
                style={{ textAlign: 'left', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                onClick={() => setMenuListasAbierto(prev => !prev)}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {listasSeleccionadas.length === 0
                    ? 'Todas las Listas'
                    : listasSeleccionadas.length === 1
                      ? listasSeleccionadas[0]
                      : `${listasSeleccionadas.length} listas sel.`}
                </span>
                <span style={{ fontSize: '0.7rem', marginLeft: '5px' }}>{menuListasAbierto ? '▲' : '▼'}</span>
              </button>

              {menuListasAbierto && (
                <div style={{
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  right: 0,
                  backgroundColor: '#ffffff',
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
                  zIndex: 50,
                  padding: '8px',
                  marginTop: '4px'
                }}>
                  <div
                    onClick={seleccionarTodasLasListas}
                    style={{
                      padding: '4px 6px',
                      cursor: 'pointer',
                      fontWeight: listasSeleccionadas.length === 0 ? 'bold' : 'normal',
                      backgroundColor: listasSeleccionadas.length === 0 ? '#f1f5f9' : 'transparent',
                      borderRadius: '4px',
                      fontSize: '0.85rem'
                    }}
                  >
                    <input type="checkbox" checked={listasSeleccionadas.length === 0} readOnly style={{ marginRight: '8px' }} />
                    Todas las Listas
                  </div>
                  <hr style={{ margin: '6px 0', borderColor: '#e2e8f0' }} />
                  {opcionesListas.map(lista => (
                    <div
                      key={lista}
                      onClick={() => toggleSeleccionLista(lista)}
                      style={{
                        padding: '4px 6px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        fontSize: '0.85rem'
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={listasSeleccionadas.includes(lista)}
                        readOnly
                        style={{ marginRight: '8px' }}
                      />
                      {lista}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className={styles.filterGroup}>
              <label className={styles.filterLabel}>🔍 Buscar Artículo:</label>
              <input type="text" placeholder="ID Condición, ID Artículo..." className={styles.searchInput} value={busquedaInput} onChange={(e) => setBusquedaInput(e.target.value)} />
            </div>
            <div className={styles.filterGroup}>
              <label className={styles.filterLabel}>🚦 Filtra por Estados:</label>
              <select className={styles.selectDropdown} value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)}>
                <option value="TODOS">Todos los Estados</option>
                <option value="AL_DIA">🟢 Al Día</option>
                <option value="POR_VENCER">🟡 Por Vencer (≤30d)</option>
                <option value="VENCIDO">🔴 Vencidos</option>
                <option value="SIN_LIMITE">⚪ Sin Límite</option>
              </select>
            </div>
            <div className={styles.filterGroup}>
              <label className={styles.filterLabel}>Fechas por:</label>
              <select className={styles.selectDropdown} value={tipoFiltroFecha} onChange={(e) => setTipoFiltroFecha(e.target.value)}>
                <option value="FechaModif">Modificación</option>
                <option value="VigenciaHasta">Vencimiento</option>
              </select>
            </div>
            <div className={styles.filterGroup}>
              <label className={styles.filterLabel}>Desde:</label>
              <input type="date" className={styles.dateInput} value={fechaDesde} onChange={(e) => setFechaDesde(e.target.value)} />
            </div>
            <div className={styles.filterGroup}>
              <label className={styles.filterLabel}>Hasta:</label>
              <input type="date" className={styles.dateInput} value={fechaHasta} onChange={(e) => setFechaHasta(e.target.value)} />
            </div>
          </div>

          <div className={styles.tableContainer}>
            <table className={styles.table}>
              <thead className={styles.thead}>
                <tr>
                  <th className={styles.th} style={{ width: '40px', textAlign: 'center' }}>✓</th>
                  <th className={styles.th} style={{ width: '90px', textAlign: 'center' }}>Cant.</th>
                  <th className={styles.th}>Código</th>
                  <th className={styles.th}>Scanner (PLU)</th>
                  <th className={styles.th}>Descripción</th>
                  <th className={styles.th} style={{textAlign: 'center'}}>Mínimo</th>
                  <th className={styles.th}>Desc.</th>
                  <th className={styles.th}>Precio Base</th>
                  <th className={styles.th}>Precio Final</th>
                  <th className={styles.th}>Modificado</th>
                  <th className={styles.th}>Vence Hasta</th>
                  <th className={styles.th}>Estado</th>
                </tr>
              </thead>
              <tbody>
                {condicionesFiltradas.paginados.map((item, idx) => {
                  const estado = obtenerEstadoVigencia(item.VigenciaHasta);
                  const calc = calcularPrecioSucursal(item, sucursal);
                  const claveUnica = getClaveUnica(item, idx);
                  const sel = estaSeleccionado(claveUnica);
                  const cantActual = seleccionados[claveUnica]?.cantidad || 1;

                  return (
                    <tr
                      key={claveUnica}
                      className={`${styles.tr} ${sel ? styles.trSeleccionada : ''}`}
                      onClick={() => setModalData({ type: 'CONDICION', data: item, calc })}
                    >
                      <td className={styles.td} style={{ textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={sel}
                          onChange={() => toggleSeleccion(claveUnica, item, calc)}
                          style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: '#C41E3A' }}
                        />
                      </td>
                      <td className={styles.td} style={{ textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                        {sel ? (
                          <div className={styles.incrementador}>
                            <button
                              className={styles.incBtn}
                              onClick={() => cambiarCantidad(claveUnica, -1)}
                              disabled={cantActual <= 1}
                            >
                              −
                            </button>
                            <span className={styles.incValor}>{cantActual}</span>
                            <button
                              className={styles.incBtn}
                              onClick={() => cambiarCantidad(claveUnica, +1)}
                            >
                              +
                            </button>
                          </div>
                        ) : (
                          <span style={{ color: '#cbd5e1' }}>—</span>
                        )}
                      </td>
                      <td className={styles.td}>{item.IDCondicionComercial}</td>
                      <td className={styles.td} style={{fontFamily: 'monospace'}}>{item.ScannerReal || '—'}</td>
                      <td className={`${styles.td} ${styles.tdBold}`}>{item.Descripcion || item.DescripcionCondicion}</td>
                      <td className={styles.td} style={{textAlign: 'center'}}>{item.Desde} un.</td>
                      <td className={styles.td} style={{color: '#d97706', fontWeight: 'bold'}}>{item.PorDescRec}%</td>
                      <td className={styles.td} style={{fontSize: '0.85rem'}}>
                        ${calc.base.toLocaleString('es-AR', {minimumFractionDigits: 2})}
                        <span style={{display: 'block', fontSize: '0.7rem', color: '#C41E3A', fontWeight: 'bold'}}>{calc.lista}</span>
                      </td>
                      <td className={styles.td} style={{color: '#C41E3A', fontWeight: '700'}}>${calc.final.toLocaleString('es-AR', {minimumFractionDigits: 2})}</td>
                      <td className={styles.td}>{item.FechaModif && new Date(item.FechaModif).toLocaleDateString('es-AR')}</td>
                      <td className={styles.td}>{item.VigenciaHasta && new Date(item.VigenciaHasta).toLocaleDateString('es-AR')}</td>
                      <td className={styles.td}><span className={estado.clase}>{estado.texto}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalPaginasP1 > 1 && (
            <div className={styles.paginationContainer}>
              <button disabled={paginaActual === 1} onClick={() => setPaginaActual(p => p - 1)} className={styles.pageButton}>◀ Anterior</button>
              <span style={{ fontSize: '0.9rem', color: '#475569', fontWeight: '600' }}>
                Página {paginaActual} de {totalPaginasP1} ({condicionesFiltradas.total} registros)
              </span>
              <button disabled={paginaActual === totalPaginasP1} onClick={() => setPaginaActual(p => p + 1)} className={styles.pageButton}>Siguiente ▶</button>
            </div>
          )}

          {totalEtiquetas > 0 && (
            <div className={styles.barraImpresion}>
              <div className={styles.barraInfo}>
                <span className={styles.barraBadge}>{Object.keys(seleccionados).length}</span>
                productos seleccionados ·
                <span className={styles.barraBadge}>{totalEtiquetas}</span>
                etiquetas a imprimir
              </div>
              <div className={styles.barraBotones}>
                <button className={styles.btnLimpiar} onClick={limpiarSeleccion}>
                  Limpiar
                </button>
                <button className={styles.btnImprimir} onClick={imprimirEtiquetas}>
                  🖨️ Imprimir Etiquetas
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* --- CONTENIDO DE PESTAÑA 2 --- */}
      {pestanaActiva === 'CAMBIOS_DIA' && (
        <CambiosPrecios
          datosPrecios={datosPrecios}
          datosCondiciones={datosCondiciones}
          cargando={cargando}
          error={error}
          onOpenModal={setModalData}
          onFechaChange={cargarPreciosPorFecha}
        />
      )}

      {/* --- CONTENIDO DE PESTAÑA 3: COLECTOR --- */}
      {pestanaActiva === 'COLECTOR' && (
        <ColectarPrecios apiBase={API_URL} />
      )}

      {/* --- CONTENIDO DE PESTAÑA 4: CENEFAS --- */}
      {pestanaActiva === 'CENEFAS' && (
        <ColectarCenefas />
      )}

      {/* --- CONTENIDO DE PESTAÑA 5: OFERTAS COMPARATIVAS --- */}
      {pestanaActiva === 'OFERTAS' && (
        <OfertasComparativa />
      )}

      {/* --- MODAL COMPARTIDO Y DINÁMICO --- */}
      {modalData && (
        <div className={styles.modalOverlay} onClick={() => setModalData(null)}>
          <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2>{modalData.type === 'CONDICION' ? `Ficha Condición - ${sucursal}` : 'Auditoría de Cambio de Precio'}</h2>
              <button className={styles.closeButton} onClick={() => setModalData(null)}>×</button>
            </div>
            <div className={styles.modalBody}>
              <div className={styles.modalBlockFull}>
                <div className={styles.modalBlockLabel}>Artículo Comercial</div>
                <div className={styles.modalBlockValue}>
                  {modalData.data.Descripcion || modalData.data.DescripcionCondicion}
                  <span className={styles.badgePlu}>
                    ID Art: {modalData.data.IDArticuloReal || modalData.data.IDArticulo || modalData.data.IDCondicionComercial || '—'} |
                    Ref Scanner: {modalData.data.ScannerReal || modalData.data.Scanner || modalData.data.PLU || '—'}
                  </span>
                </div>
              </div>

              {modalData.type === 'CONDICION' ? (
                <div className={styles.modalGrid}>
                  <div className={styles.modalBlock}><div className={styles.modalBlockLabel}>Lista Base</div><div className={styles.modalBlockValue}>{modalData.calc.lista}</div></div>
                  <div className={styles.modalBlock}><div className={styles.modalBlockLabel}>Precio Lista</div><div className={styles.modalBlockValue}>${modalData.calc.base}</div></div>
                  <div className={styles.modalBlock}><div className={styles.modalBlockLabel}>Descuento</div><div className={styles.modalBlockValue} style={{color: '#dc2626'}}>{modalData.data.PorDescRec}%</div></div>
                  <div className={styles.modalBlock}><div className={styles.modalBlockLabel}>Precio Final</div><div className={styles.modalPrecioDestacado}>${modalData.calc.final}</div></div>
                </div>
              ) : (
                <div className={styles.modalGrid}>
                  <div className={styles.modalBlock}><div className={styles.modalBlockLabel}>Familia / Depto</div><div className={styles.modalBlockValue} style={{fontSize:'0.85rem'}}>{modalData.data.Familia} / {modalData.data.Departamento}</div></div>
                  <div className={styles.modalBlock}><div className={styles.modalBlockLabel}>N° Lista </div><div className={styles.modalBlockValue}>Lista {modalData.data.Lista}</div></div>
                  <div className={styles.modalBlock}><div className={styles.modalBlockLabel}>Hora del Cambio</div><div className={styles.modalBlockValue}>{new Date(modalData.data.FechaPrecio).toLocaleTimeString('es-AR')} hs</div></div>
                  <div className={styles.modalBlock}><div className={styles.modalBlockLabel}>Precio Venta Final</div><div className={styles.modalPrecioDestacado} style={{color: '#16a34a'}}>${modalData.data.PrecioVentaTotal}</div></div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* --- PORTAL DE IMPRESIÓN DE ETIQUETAS (CONDICIONES) --- */}
      {mostrarImpresion && createPortal(
        <div className="seccion-impresion-portal">
          {hojas.map((hoja, idx) => (
            <div className="hoja-a4" key={idx}>
              <div className="grid-etiquetas">
                {hoja.map((etq, i) => (
                  <Etiqueta key={i} tipo={etq.tipo} datos={etq.datos} />
                ))}
              </div>
            </div>
          ))}
        </div>,
        document.body
      )}

      <NotificationComponent />

    </div>
  );
}

export default Condiciones;