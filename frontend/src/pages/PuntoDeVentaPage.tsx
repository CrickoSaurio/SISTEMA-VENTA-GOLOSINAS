import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Plus, ShoppingCart, XCircle } from 'lucide-react';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import ConnectionErrorBanner from '@/components/ui/ConnectionErrorBanner';
import Modal from '@/components/ui/Modal';
import NumberInput from '@/components/ui/NumberInput';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import Tooltip from '@/components/ui/Tooltip';
import {
  agregarProductoAVenta,
  anularVenta,
  ApiError,
  confirmarVenta,
  getErrorMessage,
  getEstadoPuntoDeVenta,
  iniciarVenta,
  listarProductos,
} from '@/services';
import type { ProblemaStockConfirmacion, Producto, Venta } from '@/types';
import { calcularDescuento, formatCurrency, formatDateTime } from '@/utils/format';

export default function PuntoDeVentaPage() {
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [connectionError, setConnectionError] = useState(false);
  const [venta, setVenta] = useState<Venta | null>(null);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [startingSale, setStartingSale] = useState(false);

  // Agregar producto
  const [productQuery, setProductQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [cantidad, setCantidad] = useState(1);
  const [productError, setProductError] = useState<string | undefined>(undefined);
  const [cantidadError, setCantidadError] = useState<string | undefined>(undefined);
  const [addingLine, setAddingLine] = useState(false);
  const [mergedDetalleId, setMergedDetalleId] = useState<number | null>(null);
  const autocompleteRef = useRef<HTMLDivElement>(null);
  const mergeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Modales de confirmación / resultado / anulación
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [completedSale, setCompletedSale] = useState<Venta | null>(null);
  const [stockErrors, setStockErrors] = useState<ProblemaStockConfirmacion[] | null>(null);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const loadState = useCallback(async () => {
    setLoading(true);
    setConnectionError(false);
    try {
      const res = await getEstadoPuntoDeVenta();
      setVenta(res.ventaEnCurso);
      setProductos(res.productos);
    } catch {
      setConnectionError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (autocompleteRef.current && !autocompleteRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    return () => {
      if (mergeTimerRef.current) clearTimeout(mergeTimerRef.current);
    };
  }, []);

  const filteredProductos = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return productos;
    return productos.filter(
      (p) =>
        p.idProducto.toLowerCase().includes(q) || p.nombre.toLowerCase().includes(q),
    );
  }, [productos, productQuery]);

  const handleIniciarVenta = async () => {
    setStartingSale(true);
    try {
      const nueva = await iniciarVenta();
      setVenta(nueva);
      setProductQuery('');
      setCantidad(1);
      setProductError(undefined);
      setCantidadError(undefined);
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Error',
        message: getErrorMessage(err),
      });
    } finally {
      setStartingSale(false);
    }
  };

  const handleSelectProducto = (p: Producto) => {
    setProductQuery(p.idProducto);
    setProductError(undefined);
    setCantidadError(undefined);
    setDropdownOpen(false);
  };

  const handleAgregarProducto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!venta) return;

    setProductError(undefined);
    setCantidadError(undefined);

    const cleanQuery = productQuery.trim();
    if (!cleanQuery) {
      setProductError('No existe un producto con el código ingresado.');
      return;
    }

    setAddingLine(true);
    try {
      const res = await agregarProductoAVenta(venta, cleanQuery, cantidad, productos);
      if (!res.ok) {
        if (res.errorCampo === 'producto') {
          setProductError(res.mensajeError);
        } else {
          setCantidadError(res.mensajeError);
        }
        return;
      }

      if (res.venta) {
        setVenta(res.venta);
      }

      if (res.seSumoALineaExistente && res.detalleIdAfectado !== undefined) {
        setMergedDetalleId(res.detalleIdAfectado);
        if (mergeTimerRef.current) clearTimeout(mergeTimerRef.current);
        mergeTimerRef.current = setTimeout(() => {
          setMergedDetalleId(null);
        }, 3000);
      }

      if (res.estadoStock === 'DISPONIBLE_CON_ALERTA') {
        showToast({
          variant: 'warning',
          title: 'Stock bajo',
          message:
            res.producto && res.stockRestante !== undefined
              ? `Después de esta venta quedarán ${res.stockRestante} ${
                  res.stockRestante === 1 ? 'unidad' : 'unidades'
                } de ${res.producto.idProducto} (mínimo: ${res.producto.stockMinimo}).`
              : res.mensaje,
        });
      } else {
        showToast({
          variant: 'success',
          title: 'Producto agregado',
          message: `${res.cantidadAgregada} × ${res.nombreProducto}`,
        });
      }

      setProductQuery('');
      setCantidad(1);
      setDropdownOpen(false);
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Error',
        message: getErrorMessage(err),
      });
      if (err instanceof ApiError && (err.code === 'ESTADO_VENTA_INVALIDO' || err.isNotFound)) {
        // La venta ya no está pendiente (se anuló o confirmó en otra pestaña).
        await loadState();
      }
    } finally {
      setAddingLine(false);
    }
  };

  const handleConfirmarVenta = async () => {
    if (!venta) return;
    setConfirming(true);
    try {
      const res = await confirmarVenta(venta.idVenta);
      setConfirmOpen(false);
      if (!res.ok && res.problemasStock) {
        setStockErrors(res.problemasStock);
        return;
      }
      if (res.ok && res.venta) {
        setCompletedSale(res.venta);
        setVenta(null);
        try {
          setProductos(await listarProductos());
        } catch {
          // El catálogo se actualizará en la próxima carga de la pantalla.
        }
      }
    } catch (err) {
      setConfirmOpen(false);
      showToast({
        variant: 'error',
        title: 'No se pudo confirmar la venta',
        message: getErrorMessage(err),
      });
      if (err instanceof ApiError && (err.code === 'ESTADO_VENTA_INVALIDO' || err.isNotFound)) {
        await loadState();
      }
    } finally {
      setConfirming(false);
    }
  };

  const handleAnularEnCurso = async () => {
    if (!venta) return;
    setCancelling(true);
    const codigo = venta.idVenta;
    try {
      await anularVenta(codigo);
      setCancelDialogOpen(false);
      setVenta(null);
      showToast({
        variant: 'info',
        title: 'Venta anulada',
        message: `Venta ${codigo} anulada.`,
      });
    } catch (err) {
      setCancelDialogOpen(false);
      showToast({
        variant: 'error',
        title: 'No se pudo anular la venta',
        message: getErrorMessage(err),
      });
      if (err instanceof ApiError && (err.code === 'ESTADO_VENTA_INVALIDO' || err.isNotFound)) {
        await loadState();
      }
    } finally {
      setCancelling(false);
    }
  };

  const handleNuevaVentaDesdeCompletada = async () => {
    setCompletedSale(null);
    await handleIniciarVenta();
  };

  if (loading) {
    return (
      <div className="flex flex-col gap-5">
        <Skeleton className="h-14 w-full" />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[2fr_3fr]">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-80 w-full" />
        </div>
      </div>
    );
  }

  const resumenDescuento = venta ? calcularDescuento(venta.subtotal) : null;
  const totalUnidades = venta
    ? venta.detalles.reduce((acc, d) => acc + d.cantidad, 0)
    : 0;

  return (
    <div className="flex flex-col gap-5">
      {connectionError && (
        <ConnectionErrorBanner onRetry={() => void loadState()} retrying={loading} />
      )}

      {/* Estado A: Sin venta en curso */}
      {!venta && (
        <div className="mx-auto mt-10 flex w-full max-w-md flex-col items-center rounded-lg border border-[#E5E7EB] bg-white px-8 py-12 text-center shadow-xs">
          <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-[#FDF2F6] text-[#E8457A]">
            <ShoppingCart className="h-8 w-8" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-semibold text-[#111827]">No hay una venta en curso</h2>
          <p className="mt-2 text-sm text-[#6B7280]">
            Inicia una venta para agregar productos.
          </p>
          <Button
            variant="primary"
            size="lg"
            className="mt-6"
            onClick={() => void handleIniciarVenta()}
            loading={startingSale}
          >
            Iniciar venta
          </Button>
        </div>
      )}

      {/* Estado B: Venta en curso */}
      {venta && resumenDescuento && (
        <>
          {/* Franja superior */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#E5E7EB] bg-white px-5 py-3.5 shadow-2xs">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-medium uppercase tracking-wide text-[#6B7280]">
                  Venta
                </span>
                <span className="font-mono text-base font-semibold uppercase text-[#111827]">
                  {venta.idVenta}
                </span>
              </div>
              <span className="h-4 w-px bg-[#E5E7EB]" aria-hidden="true" />
              <span className="text-sm text-[#6B7280] tabular-nums">
                Inicio: {formatDateTime(venta.fechaHora)}
              </span>
            </div>
            <Badge variant="warning">PENDIENTE</Badge>
          </div>

          {/* Grid 40% / 60% */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[2fr_3fr] items-start">
            {/* Panel izquierdo: Agregar producto */}
            <section className="rounded-lg border border-[#E5E7EB] bg-white p-5 shadow-2xs">
              <h2 className="mb-4 text-base font-semibold text-[#111827]">Agregar producto</h2>

              <form onSubmit={handleAgregarProducto} className="flex flex-col gap-4" noValidate>
                <div className="relative flex flex-col gap-1.5" ref={autocompleteRef}>
                  <label
                    htmlFor="pos-producto-input"
                    className="text-sm font-medium text-[#111827]"
                  >
                    Producto <span className="text-[#DC2626]" aria-hidden="true">*</span>
                  </label>
                  <input
                    id="pos-producto-input"
                    type="text"
                    autoComplete="off"
                    placeholder="Código o nombre del producto"
                    value={productQuery}
                    aria-invalid={productError ? true : undefined}
                    aria-expanded={dropdownOpen}
                    aria-controls="pos-producto-listbox"
                    onFocus={() => setDropdownOpen(true)}
                    onChange={(e) => {
                      setProductQuery(e.target.value);
                      setDropdownOpen(true);
                      if (productError) setProductError(undefined);
                    }}
                    className={`h-9 w-full rounded-lg border bg-white px-3 text-sm text-[#111827] placeholder:text-[#9CA3AF] transition-colors ${
                      productError
                        ? 'border-[#DC2626] focus:border-[#DC2626]'
                        : 'border-[#E5E7EB] hover:border-[#D1D5DB] focus:border-[#E8457A]'
                    }`}
                  />
                  {productError && (
                    <p className="text-xs text-[#DC2626]" role="alert">
                      {productError}
                    </p>
                  )}

                  {/* Lista desplegable de autocompletado */}
                  {dropdownOpen && (
                    <ul
                      id="pos-producto-listbox"
                      role="listbox"
                      className="absolute top-[calc(100%+4px)] left-0 right-0 z-30 max-h-64 overflow-y-auto rounded-lg border border-[#E5E7EB] bg-white py-1 shadow-lg"
                    >
                      {filteredProductos.length === 0 ? (
                        <li className="px-3.5 py-2.5 text-xs text-[#6B7280]">
                          No hay coincidencias en el catálogo.
                        </li>
                      ) : (
                        filteredProductos.map((p) => {
                          const isLow =
                            p.activo && p.stockActual > 0 && p.stockActual <= p.stockMinimo;
                          const isZero = p.activo && p.stockActual === 0;
                          return (
                            <li key={p.idProducto} role="option" aria-selected={false}>
                              <button
                                type="button"
                                onClick={() => handleSelectProducto(p)}
                                className="flex w-full items-center justify-between gap-3 px-3.5 py-2 text-left text-sm hover:bg-[#F9FAFB] focus:bg-[#FDF2F6]"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono text-xs font-semibold uppercase text-[#111827]">
                                      {p.idProducto}
                                    </span>
                                    {!p.activo && <Badge variant="neutral">Inactivo</Badge>}
                                    {isLow && <Badge variant="warning">Stock bajo</Badge>}
                                    {isZero && <Badge variant="error">Sin stock</Badge>}
                                  </div>
                                  <p className="mt-0.5 truncate text-xs text-[#4B5563]">
                                    {p.nombre}
                                  </p>
                                </div>
                                <div className="shrink-0 text-right">
                                  <p className="text-xs font-semibold text-[#111827] tabular-nums">
                                    {formatCurrency(p.precioUnitario)}
                                  </p>
                                  <p className="text-[11px] text-[#6B7280] tabular-nums">
                                    Stock: {p.stockActual}
                                  </p>
                                </div>
                              </button>
                            </li>
                          );
                        })
                      )}
                    </ul>
                  )}
                </div>

                <NumberInput
                  label="Cantidad"
                  required
                  value={cantidad}
                  onChange={(val) => {
                    setCantidad(val);
                    if (cantidadError) setCantidadError(undefined);
                  }}
                  error={cantidadError}
                />

                <Button
                  type="submit"
                  variant="primary"
                  className="w-full"
                  loading={addingLine}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Agregar
                </Button>
              </form>
            </section>

            {/* Panel derecho: Detalle de la venta + Resumen */}
            <div className="flex flex-col gap-4">
              <section className="overflow-hidden rounded-lg border border-[#E5E7EB] bg-white shadow-2xs">
                <div className="border-b border-[#E5E7EB] px-5 py-3.5">
                  <h2 className="text-base font-semibold text-[#111827]">Detalle de la venta</h2>
                </div>

                {venta.detalles.length === 0 ? (
                  <div className="px-5 py-10 text-center text-sm text-[#6B7280]">
                    Agrega productos para comenzar.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB]">
                          <th className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                            #
                          </th>
                          <th className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                            Código
                          </th>
                          <th className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                            Producto
                          </th>
                          <th className="px-4 py-2.5 text-right text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                            Cantidad
                          </th>
                          <th className="px-4 py-2.5 text-right text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                            Precio unitario
                          </th>
                          <th className="px-4 py-2.5 text-right text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                            Subtotal
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E7EB]">
                        {venta.detalles.map((linea, idx) => {
                          const isMerged = mergedDetalleId === linea.idDetalle;
                          return (
                            <tr
                              key={linea.idDetalle}
                              className={`transition-colors duration-300 ${
                                isMerged ? 'bg-[#FDF2F6]' : 'hover:bg-[#F9FAFB]'
                              }`}
                            >
                              <td className="px-4 py-3 text-xs text-[#6B7280] tabular-nums">
                                {idx + 1}
                              </td>
                              <td className="px-4 py-3">
                                <span className="font-mono text-xs font-semibold uppercase text-[#111827]">
                                  {linea.idProducto}
                                </span>
                              </td>
                              <td className="px-4 py-3 font-medium text-[#111827]">
                                {isMerged ? (
                                  <Tooltip
                                    content="Se sumó a la línea existente; se mantiene el precio original"
                                    forceOpen
                                    placement="top"
                                  >
                                    <span>{linea.nombreProducto}</span>
                                  </Tooltip>
                                ) : (
                                  linea.nombreProducto
                                )}
                              </td>
                              <td className="px-4 py-3 text-right font-medium text-[#111827] tabular-nums">
                                {linea.cantidad}
                              </td>
                              <td className="px-4 py-3 text-right text-[#4B5563] tabular-nums whitespace-nowrap">
                                {formatCurrency(linea.precioAplicado)}
                              </td>
                              <td className="px-4 py-3 text-right font-semibold text-[#111827] tabular-nums whitespace-nowrap">
                                {formatCurrency(linea.subtotalLinea)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* Tarjeta de resumen */}
              <section className="rounded-lg border border-[#E5E7EB] bg-white p-5 shadow-2xs">
                <div className="flex flex-col gap-2.5 text-sm">
                  <div className="flex items-center justify-between text-[#4B5563]">
                    <span>Subtotal</span>
                    <span className="font-medium text-[#111827] tabular-nums">
                      {formatCurrency(venta.subtotal)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[#4B5563]">
                    <span>Descuento ({venta.porcentajeDescuento} %)</span>
                    <span
                      className={`font-medium tabular-nums ${
                        venta.descuentoAplicado > 0 ? 'text-[#16A34A]' : 'text-[#6B7280]'
                      }`}
                    >
                      {venta.descuentoAplicado > 0
                        ? formatCurrency(-venta.descuentoAplicado)
                        : formatCurrency(0)}
                    </span>
                  </div>

                  <div className="my-1 border-t border-[#E5E7EB]" />

                  <div className="flex items-baseline justify-between">
                    <span className="text-base font-semibold text-[#111827]">Total a pagar</span>
                    <span className="text-2xl font-bold text-[#111827] tabular-nums">
                      {formatCurrency(venta.totalFinal)}
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex flex-col gap-1.5 rounded-lg bg-[#F9FAFB] px-3.5 py-2.5 text-xs text-[#6B7280]">
                  <p>
                    Descuento por monto: 0 % hasta Bs 2.000,00 · 3 % desde Bs 2.000,01 · 6 % desde
                    Bs 5.000,01
                  </p>
                  {resumenDescuento.faltanteProximoTramo && (
                    <p className="font-medium text-[#E8457A]">
                      Faltan {formatCurrency(resumenDescuento.faltanteProximoTramo.monto)} para
                      obtener el {resumenDescuento.faltanteProximoTramo.porcentaje} % de descuento
                    </p>
                  )}
                </div>

                <div className="mt-5 flex items-center justify-end gap-3">
                  <Button
                    variant="dangerOutline"
                    onClick={() => setCancelDialogOpen(true)}
                  >
                    Anular venta
                  </Button>

                  <Tooltip
                    content="Agrega al menos un producto"
                    disabled={venta.detalles.length > 0}
                    placement="top"
                  >
                    <Button
                      variant="primary"
                      disabled={venta.detalles.length === 0}
                      onClick={() => setConfirmOpen(true)}
                    >
                      Confirmar venta
                    </Button>
                  </Tooltip>
                </div>
              </section>
            </div>
          </div>
        </>
      )}

      {/* Modal Confirmar venta */}
      <Modal
        open={confirmOpen && Boolean(venta)}
        onClose={() => !confirming && setConfirmOpen(false)}
        title={venta ? `Confirmar venta ${venta.idVenta}` : 'Confirmar venta'}
        size="summary"
        disableClose={confirming}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setConfirmOpen(false)}
              disabled={confirming}
            >
              Volver
            </Button>
            <Button
              variant="primary"
              onClick={() => void handleConfirmarVenta()}
              loading={confirming}
            >
              Confirmar venta
            </Button>
          </>
        }
      >
        {venta && (
          <div className="flex flex-col gap-4">
            <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-3 text-sm font-medium text-[#111827]">
              {venta.detalles.length}{' '}
              {venta.detalles.length === 1 ? 'producto' : 'productos'} · {totalUnidades}{' '}
              {totalUnidades === 1 ? 'unidad' : 'unidades'}
            </div>

            <div className="flex flex-col gap-2 rounded-lg border border-[#E5E7EB] bg-white p-4 text-sm">
              <div className="flex items-center justify-between text-[#4B5563]">
                <span>Subtotal</span>
                <span className="font-medium text-[#111827] tabular-nums">
                  {formatCurrency(venta.subtotal)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#4B5563]">
                <span>Descuento ({venta.porcentajeDescuento} %)</span>
                <span className="font-medium text-[#16A34A] tabular-nums">
                  {venta.descuentoAplicado > 0
                    ? formatCurrency(-venta.descuentoAplicado)
                    : formatCurrency(0)}
                </span>
              </div>
              <div className="my-1 border-t border-[#E5E7EB]" />
              <div className="flex items-baseline justify-between">
                <span className="font-semibold text-[#111827]">Total a pagar</span>
                <span className="text-xl font-bold text-[#111827] tabular-nums">
                  {formatCurrency(venta.totalFinal)}
                </span>
              </div>
            </div>

            <p className="text-sm text-[#6B7280]">
              Al confirmar se descontará el stock de los productos.
            </p>
          </div>
        )}
      </Modal>

      {/* Modal Venta completada */}
      <Modal
        open={Boolean(completedSale)}
        onClose={() => setCompletedSale(null)}
        title="Venta completada"
        size="summary"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setCompletedSale(null);
                navigate('/historial');
              }}
            >
              Ver en historial
            </Button>
            <Button
              variant="primary"
              onClick={() => void handleNuevaVentaDesdeCompletada()}
              loading={startingSale}
            >
              Nueva venta
            </Button>
          </>
        }
      >
        {completedSale && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3 rounded-lg border border-[#BBF7D0] bg-[#DCFCE7]/50 px-4 py-3">
              <CheckCircle2 className="h-6 w-6 shrink-0 text-[#16A34A]" aria-hidden="true" />
              <div>
                <p className="font-mono text-sm font-semibold uppercase text-[#111827]">
                  {completedSale.idVenta}
                </p>
                <p className="text-xs text-[#4B5563] tabular-nums">
                  {formatDateTime(completedSale.fechaConfirmacion ?? completedSale.fechaHora)}
                </p>
              </div>
            </div>

            <div className="overflow-hidden rounded-lg border border-[#E5E7EB]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[#6B7280]">
                    <th className="px-3 py-2 font-semibold uppercase">Código</th>
                    <th className="px-3 py-2 font-semibold uppercase">Producto</th>
                    <th className="px-3 py-2 text-right font-semibold uppercase">Cant.</th>
                    <th className="px-3 py-2 text-right font-semibold uppercase">Precio</th>
                    <th className="px-3 py-2 text-right font-semibold uppercase">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {completedSale.detalles.map((d) => (
                    <tr key={d.idDetalle}>
                      <td className="px-3 py-2 font-mono font-semibold uppercase text-[#111827]">
                        {d.idProducto}
                      </td>
                      <td className="px-3 py-2 text-[#111827]">{d.nombreProducto}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{d.cantidad}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {formatCurrency(d.precioAplicado)}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">
                        {formatCurrency(d.subtotalLinea)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 text-sm">
              <div className="flex justify-between text-[#4B5563]">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatCurrency(completedSale.subtotal)}</span>
              </div>
              <div className="flex justify-between text-[#4B5563]">
                <span>Descuento ({completedSale.porcentajeDescuento} %)</span>
                <span className="tabular-nums">
                  {completedSale.descuentoAplicado > 0
                    ? formatCurrency(-completedSale.descuentoAplicado)
                    : formatCurrency(0)}
                </span>
              </div>
              <div className="my-1 border-t border-[#E5E7EB]" />
              <div className="flex justify-between font-bold text-[#111827]">
                <span>Total</span>
                <span className="text-base tabular-nums">
                  {formatCurrency(completedSale.totalFinal)}
                </span>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal de error: No se pudo confirmar la venta */}
      <Modal
        open={Boolean(stockErrors)}
        onClose={() => setStockErrors(null)}
        title="No se pudo confirmar la venta"
        size="form"
        footer={
          <Button variant="primary" onClick={() => setStockErrors(null)}>
            Entendido
          </Button>
        }
      >
        {stockErrors && (
          <div className="flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FEE2E2] text-[#DC2626]">
                <XCircle className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="text-sm text-[#4B5563]">
                Algunos productos de la venta ya no cuentan con stock suficiente para confirmar:
              </p>
            </div>

            <ul className="flex flex-col gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3.5 text-sm text-[#991B1B]">
              {stockErrors.map((err) => (
                <li key={err.idProducto}>
                  <span className="font-mono font-semibold uppercase">{err.idProducto}</span> ·{' '}
                  {err.nombreProducto}: solicitadas {err.solicitadas}, disponibles{' '}
                  {err.disponibles}
                </li>
              ))}
            </ul>

            <p className="text-sm text-[#6B7280]">
              La venta sigue pendiente y no se descontó stock.
            </p>
          </div>
        )}
      </Modal>

      {/* Diálogo Anular venta en curso */}
      <ConfirmDialog
        open={cancelDialogOpen}
        onClose={() => !cancelling && setCancelDialogOpen(false)}
        onConfirm={() => void handleAnularEnCurso()}
        loading={cancelling}
        destructive
        title="¿Anular la venta en curso?"
        cancelLabel="Volver"
        confirmLabel="Anular venta"
        description={
          venta ? (
            <span>
              <span className="font-mono font-semibold uppercase text-[#111827]">
                {venta.idVenta}
              </span>{' '}
              quedará anulada. El stock no cambia porque la venta no se confirmó.
            </span>
          ) : null
        }
      />
    </div>
  );
}
