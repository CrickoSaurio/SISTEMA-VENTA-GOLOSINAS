import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Ban, Eye, Receipt, Search, SearchX, X } from 'lucide-react';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import ConnectionErrorBanner from '@/components/ui/ConnectionErrorBanner';
import DataTable, { type DataTableColumn } from '@/components/ui/DataTable';
import Drawer from '@/components/ui/Drawer';
import EmptyState from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import Tooltip from '@/components/ui/Tooltip';
import {
  ApiError,
  anularVenta,
  filtrarVentas,
  getErrorMessage,
  getHistorialVentas,
  getVenta,
} from '@/services';
import type { EstadoVenta, Venta, VentaResumen } from '@/types';
import { formatCurrency, formatDateTime } from '@/utils/format';

type FiltroEstado = 'TODAS' | 'COMPLETADA' | 'ANULADA';

const SEGMENTED_OPTIONS: { value: FiltroEstado; label: string }[] = [
  { value: 'TODAS', label: 'Todas' },
  { value: 'COMPLETADA', label: 'Completadas' },
  { value: 'ANULADA', label: 'Anuladas' },
];

function renderEstadoBadge(estado: EstadoVenta) {
  if (estado === 'COMPLETADA') {
    return <Badge variant="success">COMPLETADA</Badge>;
  }
  if (estado === 'ANULADA') {
    return <Badge variant="neutral">ANULADA</Badge>;
  }
  return <Badge variant="warning">PENDIENTE</Badge>;
}

export default function HistorialVentasPage() {
  const { showToast } = useToast();
  const [historial, setHistorial] = useState<VentaResumen[]>([]);
  const [loading, setLoading] = useState(true);
  const [connectionError, setConnectionError] = useState(false);

  // Filtros
  const [codigoQuery, setCodigoQuery] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState<FiltroEstado>('TODAS');

  // Drawer y anulación
  const [selectedResumen, setSelectedResumen] = useState<VentaResumen | null>(null);
  const [selectedVenta, setSelectedVenta] = useState<Venta | null>(null);
  const [detalleError, setDetalleError] = useState<string | null>(null);
  const detalleSolicitadoRef = useRef<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<VentaResumen | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const loadVentas = useCallback(async () => {
    setLoading(true);
    setConnectionError(false);
    try {
      setHistorial(await getHistorialVentas());
    } catch {
      setConnectionError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadVentas();
  }, [loadVentas]);

  // Los filtros se aplican en memoria: escribir en el buscador no consulta la API.
  const ventas = useMemo(
    () => filtrarVentas(historial, { codigo: codigoQuery, estado: estadoFiltro }),
    [historial, codigoQuery, estadoFiltro],
  );
  const totalSinFiltros = historial.length;

  // El listado no incluye las líneas: se piden al abrir el detalle.
  const openDetalle = async (resumen: VentaResumen) => {
    detalleSolicitadoRef.current = resumen.idVenta;
    setSelectedResumen(resumen);
    setSelectedVenta(null);
    setDetalleError(null);
    try {
      const venta = await getVenta(resumen.idVenta);
      if (detalleSolicitadoRef.current !== venta.idVenta) return;
      setSelectedResumen(venta);
      setSelectedVenta(venta);
    } catch (err) {
      if (detalleSolicitadoRef.current !== resumen.idVenta) return;
      setDetalleError(getErrorMessage(err));
    }
  };

  const closeDetalle = () => {
    detalleSolicitadoRef.current = null;
    setSelectedResumen(null);
    setSelectedVenta(null);
    setDetalleError(null);
  };

  const handleConfirmAnular = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      const actualizada = await anularVenta(cancelTarget.idVenta);
      setCancelTarget(null);
      if (selectedResumen && selectedResumen.idVenta === actualizada.idVenta) {
        setSelectedResumen(actualizada);
        setSelectedVenta(actualizada);
      }
      await loadVentas();
      showToast({
        variant: 'success',
        title: 'Venta anulada',
        message: `${actualizada.idVenta} se anuló y se repuso el stock.`,
      });
    } catch (err) {
      setCancelTarget(null);
      if (err instanceof ApiError && (err.isConflict || err.isNotFound)) {
        showToast({
          variant: 'error',
          title: 'No se pudo anular',
          message: err.message,
        });
        await loadVentas();
      } else {
        showToast({
          variant: 'error',
          title: 'Error',
          message: getErrorMessage(err),
        });
      }
    } finally {
      setCancelling(false);
    }
  };

  const columns: DataTableColumn<VentaResumen>[] = [
    {
      key: 'idVenta',
      header: 'Código',
      render: (v) => (
        <span className="font-mono text-xs font-semibold uppercase text-[#111827]">
          {v.idVenta}
        </span>
      ),
    },
    {
      key: 'fechaHora',
      header: 'Fecha y hora',
      render: (v) => (
        <span className="text-sm text-[#4B5563] tabular-nums whitespace-nowrap">
          {formatDateTime(v.fechaHora)}
        </span>
      ),
    },
    {
      key: 'productos',
      header: 'Productos',
      align: 'right',
      render: (v) => <span className="tabular-nums">{v.lineas}</span>,
    },
    {
      key: 'unidades',
      header: 'Unidades',
      align: 'right',
      render: (v) => (
        <span className="tabular-nums">{v.unidades}</span>
      ),
    },
    {
      key: 'subtotal',
      header: 'Subtotal',
      align: 'right',
      render: (v) => (
        <span className="text-[#4B5563] tabular-nums whitespace-nowrap">
          {formatCurrency(v.subtotal)}
        </span>
      ),
    },
    {
      key: 'descuento',
      header: 'Descuento',
      render: (v) => (
        <span className="text-xs text-[#6B7280] tabular-nums whitespace-nowrap">
          {v.porcentajeDescuento} % · {formatCurrency(v.descuentoAplicado)}
        </span>
      ),
    },
    {
      key: 'totalFinal',
      header: 'Total',
      align: 'right',
      render: (v) => (
        <span className="font-bold text-[#111827] tabular-nums whitespace-nowrap">
          {formatCurrency(v.totalFinal)}
        </span>
      ),
    },
    {
      key: 'estado',
      header: 'Estado',
      render: (v) => renderEstadoBadge(v.estado),
    },
    {
      key: 'acciones',
      header: 'Acciones',
      align: 'right',
      render: (v) => (
        <div className="flex items-center justify-end gap-1">
          <Tooltip content="Ver detalle" placement="top">
            <Button
              variant="icon"
              size="sm"
              aria-label={`Ver detalle de ${v.idVenta}`}
              onClick={() => void openDetalle(v)}
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Tooltip>
          {v.estado === 'COMPLETADA' && (
            <Tooltip content="Anular" placement="left">
              <Button
                variant="icon"
                size="sm"
                aria-label={`Anular venta ${v.idVenta}`}
                onClick={() => setCancelTarget(v)}
              >
                <Ban className="h-4 w-4 text-[#DC2626]" aria-hidden="true" />
              </Button>
            </Tooltip>
          )}
        </div>
      ),
    },
  ];

  const trimmedQuery = codigoQuery.trim().toUpperCase();
  const cancelUnits = cancelTarget ? cancelTarget.unidades : 0;

  return (
    <div className="flex flex-col gap-5">
      {connectionError && (
        <ConnectionErrorBanner onRetry={() => void loadVentas()} retrying={loading} />
      )}

      {/* Filtros */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#E5E7EB] bg-white p-4 shadow-2xs">
        <div className="relative min-w-[280px] flex-1 max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={codigoQuery}
            onChange={(e) => setCodigoQuery(e.target.value.toUpperCase())}
            placeholder="Buscar por código de venta, por ejemplo VEN-000118"
            aria-label="Buscar por código de venta"
            className="h-9 w-full rounded-lg border border-[#E5E7EB] bg-white pl-9 pr-8 font-mono text-sm uppercase text-[#111827] placeholder:font-sans placeholder:normal-case placeholder:text-[#9CA3AF] hover:border-[#D1D5DB] focus:border-[#E8457A]"
          />
          {codigoQuery && (
            <button
              type="button"
              onClick={() => setCodigoQuery('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Control segmentado */}
        <div
          role="tablist"
          aria-label="Filtrar por estado"
          className="inline-flex rounded-lg border border-[#E5E7EB] bg-[#F3F4F6] p-1"
        >
          {SEGMENTED_OPTIONS.map((opt) => {
            const active = estadoFiltro === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setEstadoFiltro(opt.value)}
                className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-white text-[#111827] shadow-2xs'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tabla de ventas */}
      <DataTable
        columns={columns}
        data={ventas}
        rowKey={(v) => v.idVenta}
        loading={loading}
        pageSize={20}
        emptyState={
          totalSinFiltros === 0 ? (
            <EmptyState
              icon={<Receipt className="h-6 w-6" aria-hidden="true" />}
              title="Todavía no hay ventas registradas."
              description="Las ventas confirmadas y anuladas aparecerán aquí."
            />
          ) : trimmedQuery ? (
            <EmptyState
              icon={<SearchX className="h-6 w-6" aria-hidden="true" />}
              title={`No existe una venta con el código ${trimmedQuery}`}
              description="Verifica el código o limpia la búsqueda para ver todas las ventas."
              actionLabel="Limpiar búsqueda"
              actionVariant="secondary"
              onAction={() => {
                setCodigoQuery('');
                setEstadoFiltro('TODAS');
              }}
            />
          ) : (
            <EmptyState
              icon={<Receipt className="h-6 w-6" aria-hidden="true" />}
              title="No hay ventas con el filtro seleccionado"
              description="Prueba cambiando el filtro de estado a Todas."
              actionLabel="Ver todas"
              actionVariant="secondary"
              onAction={() => setEstadoFiltro('TODAS')}
            />
          )
        }
      />

      {/* Drawer lateral Detalle de venta */}
      <Drawer
        open={Boolean(selectedResumen)}
        onClose={closeDetalle}
        title={
          selectedResumen ? (
            <span className="font-mono uppercase">{selectedResumen.idVenta}</span>
          ) : (
            'Detalle de venta'
          )
        }
        headerExtra={selectedResumen ? renderEstadoBadge(selectedResumen.estado) : undefined}
        footer={
          selectedResumen ? (
            selectedResumen.estado === 'COMPLETADA' ? (
              <div className="flex justify-end">
                <Button
                  variant="destructive"
                  onClick={() => setCancelTarget(selectedResumen)}
                >
                  Anular venta
                </Button>
              </div>
            ) : (
              <div className="rounded-lg border border-[#E5E7EB] bg-[#F3F4F6] px-3.5 py-2.5 text-center text-xs font-medium text-[#6B7280]">
                Esta venta está anulada y no admite cambios.
              </div>
            )
          ) : undefined
        }
      >
        {selectedResumen && !selectedVenta && (
          detalleError ? (
            <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
              <p>{detalleError}</p>
              <button
                type="button"
                onClick={() => void openDetalle(selectedResumen)}
                className="mt-2 text-xs font-semibold underline hover:text-[#7F1D1D]"
              >
                Reintentar
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-5" aria-busy="true">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-40 w-full" />
              <Skeleton className="h-28 w-full" />
            </div>
          )
        )}

        {selectedVenta && (
          <div className="flex flex-col gap-5">
            {/* Fechas */}
            <dl className="grid grid-cols-1 gap-2.5 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-4 text-sm">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[#6B7280]">Fecha de la venta</dt>
                <dd className="font-medium text-[#111827] tabular-nums">
                  {formatDateTime(selectedVenta.fechaHora)}
                </dd>
              </div>
              {selectedVenta.fechaConfirmacion && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#6B7280]">Fecha de confirmación</dt>
                  <dd className="font-medium text-[#111827] tabular-nums">
                    {formatDateTime(selectedVenta.fechaConfirmacion)}
                  </dd>
                </div>
              )}
              {selectedVenta.fechaAnulacion && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#6B7280]">Fecha de anulación</dt>
                  <dd className="font-medium text-[#DC2626] tabular-nums">
                    {formatDateTime(selectedVenta.fechaAnulacion)}
                  </dd>
                </div>
              )}
            </dl>

            {/* Tabla de líneas */}
            <div>
              <h3 className="mb-2.5 text-sm font-semibold text-[#111827]">Detalle de productos</h3>
              <div className="overflow-hidden rounded-lg border border-[#E5E7EB]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[#6B7280]">
                      <th className="px-3 py-2 font-semibold uppercase">Código</th>
                      <th className="px-3 py-2 font-semibold uppercase">Producto</th>
                      <th className="px-3 py-2 text-right font-semibold uppercase">Cant.</th>
                      <th className="px-3 py-2 text-right font-semibold uppercase">
                        Precio aplicado
                      </th>
                      <th className="px-3 py-2 text-right font-semibold uppercase">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {selectedVenta.detalles.map((d) => (
                      <tr key={d.idDetalle}>
                        <td className="px-3 py-2.5 font-mono font-semibold uppercase text-[#111827] whitespace-nowrap">
                          {d.idProducto}
                        </td>
                        <td className="px-3 py-2.5 text-[#111827]">{d.nombreProducto}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{d.cantidad}</td>
                        <td className="px-3 py-2.5 text-right text-[#4B5563] tabular-nums whitespace-nowrap">
                          {formatCurrency(d.precioAplicado)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-[#111827] tabular-nums whitespace-nowrap">
                          {formatCurrency(d.subtotalLinea)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Bloque de totales */}
            <div className="flex flex-col gap-2 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-4 text-sm">
              <div className="flex items-center justify-between text-[#4B5563]">
                <span>Subtotal</span>
                <span className="font-medium text-[#111827] tabular-nums">
                  {formatCurrency(selectedVenta.subtotal)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#4B5563]">
                <span>Descuento ({selectedVenta.porcentajeDescuento} %)</span>
                <span className="font-medium text-[#111827] tabular-nums">
                  {selectedVenta.descuentoAplicado > 0
                    ? formatCurrency(-selectedVenta.descuentoAplicado)
                    : formatCurrency(0)}
                </span>
              </div>
              <div className="my-1 border-t border-[#E5E7EB]" />
              <div className="flex items-baseline justify-between">
                <span className="font-semibold text-[#111827]">Total</span>
                <span className="text-lg font-bold text-[#111827] tabular-nums">
                  {formatCurrency(selectedVenta.totalFinal)}
                </span>
              </div>
            </div>
          </div>
        )}
      </Drawer>

      {/* Diálogo Anular venta completada */}
      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => !cancelling && setCancelTarget(null)}
        onConfirm={() => void handleConfirmAnular()}
        loading={cancelling}
        destructive
        title={cancelTarget ? `¿Anular la venta ${cancelTarget.idVenta}?` : '¿Anular venta?'}
        cancelLabel="Cancelar"
        confirmLabel="Anular y reponer stock"
        description={
          cancelTarget ? (
            <span>
              Se repondrá el stock de {cancelTarget.lineas}{' '}
              {cancelTarget.lineas === 1 ? 'producto' : 'productos'} ({cancelUnits}{' '}
              {cancelUnits === 1 ? 'unidad' : 'unidades'}). La venta quedará en el historial como
              anulada. Esta acción no se puede deshacer.
            </span>
          ) : null
        }
      />
    </div>
  );
}
