import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  DollarSign,
  Info,
  Package,
  PackagePlus,
  Plus,
  Power,
  PowerOff,
  SearchX,
} from 'lucide-react';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import ConnectionErrorBanner from '@/components/ui/ConnectionErrorBanner';
import CurrencyInput from '@/components/ui/CurrencyInput';
import DataTable, { type DataTableColumn } from '@/components/ui/DataTable';
import EmptyState from '@/components/ui/EmptyState';
import Input from '@/components/ui/Input';
import Modal from '@/components/ui/Modal';
import NumberInput from '@/components/ui/NumberInput';
import ProgressBar from '@/components/ui/ProgressBar';
import SearchBar from '@/components/ui/SearchBar';
import Select from '@/components/ui/Select';
import { useToast } from '@/components/ui/Toast';
import Tooltip from '@/components/ui/Tooltip';
import {
  ApiError,
  createProducto,
  getErrorMessage,
  getProductos,
  LIMITES,
  listarProductos,
  MAX_PRODUCTOS_CATALOGO,
  reglas,
  reponerProductoStock,
  toggleProductoActivo,
  updateProductoPrecio,
} from '@/services';
import type { Categoria, Producto } from '@/types';
import { sugerirSiguienteCodigo } from '@/utils/codigos';
import { formatCurrency } from '@/utils/format';

export default function ProductosPage() {
  const { showToast } = useToast();
  const [productos, setProductos] = useState<Producto[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [totalCatalogo, setTotalCatalogo] = useState(0);
  const [maxCatalogo, setMaxCatalogo] = useState(MAX_PRODUCTOS_CATALOGO);
  const [loading, setLoading] = useState(true);
  const [connectionError, setConnectionError] = useState(false);

  // Búsqueda
  const [searchInput, setSearchInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [searchError, setSearchError] = useState<string | undefined>(undefined);

  // Modal Nuevo producto
  const [createOpen, setCreateOpen] = useState(false);
  const [newCodigo, setNewCodigo] = useState('');
  const [newNombre, setNewNombre] = useState('');
  const [newCategoria, setNewCategoria] = useState('');
  const [newPrecio, setNewPrecio] = useState(0);
  const [newStockActual, setNewStockActual] = useState(0);
  const [newStockMinimo, setNewStockMinimo] = useState(0);
  const [createErrors, setCreateErrors] = useState<{
    idProducto?: string;
    nombre?: string;
    idCategoria?: string;
    precioUnitario?: string;
    stockActual?: string;
    stockMinimo?: string;
  }>({});
  const [createServerError, setCreateServerError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Modal Actualizar precio
  const [priceTarget, setPriceTarget] = useState<Producto | null>(null);
  const [nuevoPrecio, setNuevoPrecio] = useState(0);
  const [priceError, setPriceError] = useState<string | undefined>(undefined);
  const [savingPrice, setSavingPrice] = useState(false);

  // Modal Reponer stock
  const [stockTarget, setStockTarget] = useState<Producto | null>(null);
  const [cantidadReponer, setCantidadReponer] = useState(1);
  const [stockError, setStockError] = useState<string | undefined>(undefined);
  const [savingStock, setSavingStock] = useState(false);

  // ConfirmDialog Activar / Desactivar
  const [toggleTarget, setToggleTarget] = useState<Producto | null>(null);
  const [toggling, setToggling] = useState(false);

  const loadData = useCallback(async (query?: string) => {
    setLoading(true);
    setConnectionError(false);
    try {
      const res = await getProductos(query);
      setProductos(res.productos);
      setCategorias(res.categorias);
      setTotalCatalogo(res.totalCatalogo);
      setMaxCatalogo(res.maximoCatalogo);
    } catch {
      setConnectionError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData(activeQuery);
  }, [loadData, activeQuery]);

  const categoriaMap = useMemo(
    () => new Map(categorias.map((c) => [c.idCategoria, c])),
    [categorias],
  );

  const isCatalogFull = totalCatalogo >= maxCatalogo;
  const capacityVariant =
    totalCatalogo >= maxCatalogo
      ? 'error'
      : totalCatalogo >= maxCatalogo * 0.9
        ? 'warning'
        : 'primary';

  // Handlers de búsqueda
  const handleSearch = () => {
    const trimmed = searchInput.trim();
    const error = reglas.criterioBusqueda(trimmed);
    if (error) {
      setSearchError(error);
      return;
    }
    setSearchError(undefined);
    setActiveQuery(trimmed);
  };

  const handleClearSearch = () => {
    setSearchInput('');
    setSearchError(undefined);
    setActiveQuery('');
  };

  // Handlers Nuevo producto
  const openCreateModal = () => {
    // Sugerencia editable: el código más reciente + 1.
    const sugerir = (lista: Producto[]) =>
      sugerirSiguienteCodigo(
        lista.map((p) => p.idProducto),
        LIMITES.codigoProducto,
      );
    setNewCodigo(activeQuery ? '' : sugerir(productos));
    if (activeQuery) {
      // Con una búsqueda activa la tabla está filtrada: se calcula con el catálogo completo
      // y solo se precarga si el usuario todavía no escribió un código.
      void listarProductos()
        .then((todos) => {
          const sugerencia = sugerir(todos);
          setNewCodigo((actual) => (actual === '' ? sugerencia : actual));
        })
        .catch(() => {
          // Sin sugerencia: el campo queda vacío para escribir el código.
        });
    }
    setNewNombre('');
    setNewCategoria('');
    setNewPrecio(0);
    setNewStockActual(0);
    setNewStockMinimo(0);
    setCreateErrors({});
    setCreateServerError(null);
    setCreateOpen(true);
  };

  const validateNewCodigo = (val: string): string | undefined => {
    const clean = val.trim().toUpperCase();
    const formato = reglas.codigoProducto(clean);
    if (formato) return formato;
    if (productos.some((p) => p.idProducto.toUpperCase() === clean) && !activeQuery) {
      return `Ya existe un producto con el código ${clean}`;
    }
    return undefined;
  };

  const validateNewNombre = (val: string): string | undefined => reglas.nombreProducto(val);
  const validateNewCategoria = (val: string): string | undefined =>
    reglas.categoriaSeleccionada(val);
  const validateNewPrecio = (val: number): string | undefined => reglas.precio(val);
  const validateNewStockActual = (val: number): string | undefined => reglas.stockActual(val);
  const validateNewStockMinimo = (val: number): string | undefined => reglas.stockMinimo(val);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors = {
      idProducto: validateNewCodigo(newCodigo),
      nombre: validateNewNombre(newNombre),
      idCategoria: validateNewCategoria(newCategoria),
      precioUnitario: validateNewPrecio(newPrecio),
      stockActual: validateNewStockActual(newStockActual),
      stockMinimo: validateNewStockMinimo(newStockMinimo),
    };
    if (Object.values(errors).some(Boolean)) {
      setCreateErrors(errors);
      return;
    }

    setCreating(true);
    setCreateServerError(null);
    try {
      const creado = await createProducto({
        idProducto: newCodigo,
        nombre: newNombre,
        idCategoria: newCategoria,
        precioUnitario: newPrecio,
        stockActual: newStockActual,
        stockMinimo: newStockMinimo,
      });
      setCreateOpen(false);
      await loadData(activeQuery);
      showToast({
        variant: 'success',
        title: 'Producto registrado',
        message: `${creado.idProducto} · ${creado.nombre} se agregó al catálogo.`,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.field && err.field in errors) {
          setCreateErrors((prev) => ({ ...prev, [err.field!]: err.message }));
        } else {
          setCreateServerError(err.message);
        }
      } else {
        showToast({
          variant: 'error',
          title: 'Error',
          message: 'Ocurrió un error inesperado. Intenta de nuevo.',
        });
      }
    } finally {
      setCreating(false);
    }
  };

  // Handlers Actualizar precio
  const openPriceModal = (producto: Producto) => {
    setPriceTarget(producto);
    setNuevoPrecio(producto.precioUnitario);
    setPriceError(undefined);
  };

  const handlePriceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!priceTarget) return;
    const err = validateNewPrecio(nuevoPrecio);
    if (err) {
      setPriceError(err);
      return;
    }
    setSavingPrice(true);
    try {
      const actualizado = await updateProductoPrecio(priceTarget.idProducto, nuevoPrecio);
      setPriceTarget(null);
      await loadData(activeQuery);
      showToast({
        variant: 'success',
        title: 'Precio actualizado',
        message: `${actualizado.idProducto} ahora cuesta ${formatCurrency(actualizado.precioUnitario)}.`,
      });
    } catch (err) {
      if (err instanceof ApiError && err.field === 'nuevoPrecio') {
        setPriceError(err.message);
      } else {
        showToast({ variant: 'error', title: 'Error', message: getErrorMessage(err) });
      }
    } finally {
      setSavingPrice(false);
    }
  };

  // Handlers Reponer stock
  const openStockModal = (producto: Producto) => {
    setStockTarget(producto);
    setCantidadReponer(1);
    setStockError(undefined);
  };

  const validateCantidadReponer = (val: number): string | undefined =>
    reglas.cantidadReposicion(val);

  const handleStockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockTarget) return;
    const err = validateCantidadReponer(cantidadReponer);
    if (err) {
      setStockError(err);
      return;
    }
    setSavingStock(true);
    try {
      const actualizado = await reponerProductoStock(stockTarget.idProducto, cantidadReponer);
      setStockTarget(null);
      await loadData(activeQuery);
      showToast({
        variant: 'success',
        title: 'Stock repuesto',
        message: `Se agregaron ${cantidadReponer} ${cantidadReponer === 1 ? 'unidad' : 'unidades'} a ${actualizado.idProducto}.`,
      });
    } catch (err) {
      if (err instanceof ApiError && err.field === 'cantidad') {
        setStockError(err.message);
      } else {
        showToast({ variant: 'error', title: 'Error', message: getErrorMessage(err) });
      }
    } finally {
      setSavingStock(false);
    }
  };

  // Handlers Activar / Desactivar
  const handleToggleActivo = async () => {
    if (!toggleTarget) return;
    setToggling(true);
    const nextActive = !toggleTarget.activo;
    try {
      await toggleProductoActivo(toggleTarget.idProducto, nextActive);
      setToggleTarget(null);
      await loadData(activeQuery);
      showToast({
        variant: 'success',
        title: nextActive ? 'Producto activado' : 'Producto desactivado',
      });
    } catch (err) {
      setToggleTarget(null);
      showToast({ variant: 'error', title: 'Error', message: getErrorMessage(err) });
    } finally {
      setToggling(false);
    }
  };

  const columns: DataTableColumn<Producto>[] = [
    {
      key: 'idProducto',
      header: 'Código',
      render: (p) => (
        <span
          className={`font-mono text-xs font-semibold uppercase ${
            p.activo ? 'text-[#111827]' : 'text-[#9CA3AF]'
          }`}
        >
          {p.idProducto}
        </span>
      ),
    },
    {
      key: 'nombre',
      header: 'Nombre',
      render: (p) => (
        <span className={`font-medium ${p.activo ? 'text-[#111827]' : 'text-[#9CA3AF]'}`}>
          {p.nombre}
        </span>
      ),
    },
    {
      key: 'categoria',
      header: 'Categoría',
      render: (p) => (
        <span className={p.activo ? 'text-[#4B5563]' : 'text-[#9CA3AF]'}>
          {categoriaMap.get(p.idCategoria)?.nombre ?? p.nombreCategoria}
        </span>
      ),
    },
    {
      key: 'precioUnitario',
      header: 'Precio',
      align: 'right',
      render: (p) => (
        <span
          className={`font-medium tabular-nums whitespace-nowrap ${
            p.activo ? 'text-[#111827]' : 'text-[#9CA3AF]'
          }`}
        >
          {formatCurrency(p.precioUnitario)}
        </span>
      ),
    },
    {
      key: 'stockActual',
      header: 'Stock',
      render: (p) => (
        <div className="flex items-center gap-2">
          <span
            className={`font-medium tabular-nums ${
              p.activo ? 'text-[#111827]' : 'text-[#9CA3AF]'
            }`}
          >
            {p.stockActual}
          </span>
          {p.stockActual === 0 ? (
            <Badge variant="error">Sin stock</Badge>
          ) : p.stockActual <= p.stockMinimo ? (
            <Badge variant="warning">Stock bajo</Badge>
          ) : null}
        </div>
      ),
    },
    {
      key: 'stockMinimo',
      header: 'Stock mín.',
      align: 'right',
      render: (p) => (
        <span className={`tabular-nums ${p.activo ? 'text-[#6B7280]' : 'text-[#9CA3AF]'}`}>
          {p.stockMinimo}
        </span>
      ),
    },
    {
      key: 'activo',
      header: 'Estado',
      render: (p) =>
        p.activo ? (
          <Badge variant="success">Activo</Badge>
        ) : (
          <Badge variant="neutral">Inactivo</Badge>
        ),
    },
    {
      key: 'acciones',
      header: 'Acciones',
      align: 'right',
      render: (p) => (
        <div className="flex items-center justify-end gap-1">
          <Tooltip content="Actualizar precio" placement="top">
            <Button
              variant="icon"
              size="sm"
              aria-label={`Actualizar precio de ${p.nombre}`}
              onClick={() => openPriceModal(p)}
            >
              <DollarSign className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Tooltip>
          <Tooltip content="Reponer stock" placement="top">
            <Button
              variant="icon"
              size="sm"
              aria-label={`Reponer stock de ${p.nombre}`}
              onClick={() => openStockModal(p)}
            >
              <PackagePlus className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Tooltip>
          <Tooltip content={p.activo ? 'Desactivar' : 'Activar'} placement="left">
            <Button
              variant="icon"
              size="sm"
              aria-label={`${p.activo ? 'Desactivar' : 'Activar'} ${p.nombre}`}
              onClick={() => setToggleTarget(p)}
            >
              {p.activo ? (
                <PowerOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Power className="h-4 w-4 text-[#16A34A]" aria-hidden="true" />
              )}
            </Button>
          </Tooltip>
        </div>
      ),
    },
  ];

  const noCategories = categorias.length === 0;

  return (
    <div className="flex flex-col gap-5">
      {connectionError && (
        <ConnectionErrorBanner onRetry={() => void loadData(activeQuery)} retrying={loading} />
      )}

      {/* Encabezado */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h2 className="text-lg font-semibold text-[#111827]">Catálogo de productos</h2>
          <div className="flex items-center gap-3">
            <div className="w-56">
              <ProgressBar
                value={totalCatalogo}
                max={maxCatalogo}
                variant={capacityVariant}
              />
            </div>
            <span className="text-xs font-medium text-[#6B7280] tabular-nums">
              {totalCatalogo} / {maxCatalogo} productos
            </span>
            {isCatalogFull && (
              <span className="text-xs font-semibold text-[#DC2626]">Catálogo lleno</span>
            )}
          </div>
        </div>

        <Tooltip
          content={`Se alcanzó el límite de ${maxCatalogo} productos del catálogo`}
          disabled={!isCatalogFull}
          placement="left"
        >
          <Button variant="primary" onClick={openCreateModal} disabled={isCatalogFull}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nuevo producto
          </Button>
        </Tooltip>
      </div>

      {/* Búsqueda */}
      <div className="rounded-lg border border-[#E5E7EB] bg-white p-4 shadow-2xs">
        <SearchBar
          value={searchInput}
          onChange={(val) => {
            setSearchInput(val);
            if (searchError && val.trim()) {
              setSearchError(undefined);
            }
          }}
          onSearch={handleSearch}
          onClear={handleClearSearch}
          placeholder="Buscar por código, nombre o categoría"
          error={searchError}
          hasActiveSearch={Boolean(activeQuery)}
        />
      </div>

      {/* Conteo de resultados */}
      {!loading && activeQuery && productos.length > 0 && (
        <p className="text-sm text-[#6B7280]">
          {productos.length} {productos.length === 1 ? 'resultado' : 'resultados'} para &quot;
          <span className="font-medium text-[#111827]">{activeQuery}</span>&quot;
        </p>
      )}

      {/* Tabla */}
      <DataTable
        columns={columns}
        data={productos}
        rowKey={(p) => p.idProducto}
        loading={loading}
        pageSize={20}
        rowClassName={(p) => (p.activo ? '' : 'bg-[#F9FAFB]/60')}
        emptyState={
          activeQuery ? (
            <EmptyState
              icon={<SearchX className="h-6 w-6" aria-hidden="true" />}
              title="No se encontraron productos"
              description={`No hay coincidencias para "${activeQuery}". Revisa el código o prueba con otro nombre.`}
              actionLabel="Limpiar búsqueda"
              actionVariant="secondary"
              onAction={handleClearSearch}
            />
          ) : (
            <EmptyState
              icon={<Package className="h-6 w-6" aria-hidden="true" />}
              title="Aún no hay productos"
              description="Registra el primer producto para comenzar a vender."
              actionLabel="Nuevo producto"
              onAction={openCreateModal}
            />
          )
        }
      />

      {/* Modal Nuevo producto */}
      <Modal
        open={createOpen}
        onClose={() => !creating && setCreateOpen(false)}
        title="Nuevo producto"
        size="form"
        serverError={createServerError}
        disableClose={creating}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setCreateOpen(false)}
              disabled={creating}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form="form-nuevo-producto"
              variant="primary"
              loading={creating}
            >
              Registrar producto
            </Button>
          </>
        }
      >
        <form
          id="form-nuevo-producto"
          onSubmit={handleCreateSubmit}
          className="flex flex-col gap-4"
          noValidate
        >
          <Input
            label="Código"
            required
            monospace
            maxLength={LIMITES.codigoProducto}
            placeholder="GOL-001"
            value={newCodigo}
            onChange={(e) => {
              const next = e.target.value.toUpperCase();
              setNewCodigo(next);
              if (createErrors.idProducto) {
                setCreateErrors((prev) => ({ ...prev, idProducto: validateNewCodigo(next) }));
              }
            }}
            onBlur={() =>
              setCreateErrors((prev) => ({ ...prev, idProducto: validateNewCodigo(newCodigo) }))
            }
            error={createErrors.idProducto}
          />

          <Input
            label="Nombre"
            required
            maxLength={LIMITES.nombreProducto}
            placeholder="Chocolate con leche 30 g"
            value={newNombre}
            onChange={(e) => {
              const next = e.target.value;
              setNewNombre(next);
              if (createErrors.nombre) {
                setCreateErrors((prev) => ({ ...prev, nombre: validateNewNombre(next) }));
              }
            }}
            onBlur={() =>
              setCreateErrors((prev) => ({ ...prev, nombre: validateNewNombre(newNombre) }))
            }
            error={createErrors.nombre}
          />

          <Select
            label="Categoría"
            required
            disabled={noCategories}
            placeholder="Selecciona una categoría"
            value={newCategoria}
            options={categorias.map((c) => ({
              value: c.idCategoria,
              label: `${c.idCategoria} · ${c.nombre}`,
            }))}
            onChange={(e) => {
              const next = e.target.value;
              setNewCategoria(next);
              if (createErrors.idCategoria) {
                setCreateErrors((prev) => ({
                  ...prev,
                  idCategoria: validateNewCategoria(next),
                }));
              }
            }}
            onBlur={() =>
              setCreateErrors((prev) => ({
                ...prev,
                idCategoria: validateNewCategoria(newCategoria),
              }))
            }
            error={createErrors.idCategoria}
            helperText={
              noCategories ? (
                <span>
                  Primero registra una categoría.{' '}
                  <Link
                    to="/categorias"
                    onClick={() => setCreateOpen(false)}
                    className="font-medium text-[#E8457A] underline hover:text-[#D63368]"
                  >
                    Ir a Categorías
                  </Link>
                </span>
              ) : undefined
            }
          />

          <CurrencyInput
            label="Precio unitario"
            required
            value={newPrecio}
            onChange={(val) => {
              setNewPrecio(val);
              if (createErrors.precioUnitario) {
                setCreateErrors((prev) => ({
                  ...prev,
                  precioUnitario: validateNewPrecio(val),
                }));
              }
            }}
            onBlur={() =>
              setCreateErrors((prev) => ({
                ...prev,
                precioUnitario: validateNewPrecio(newPrecio),
              }))
            }
            error={createErrors.precioUnitario}
          />

          <div className="grid grid-cols-2 gap-4">
            <NumberInput
              label="Stock actual"
              required
              value={newStockActual}
              onChange={(val) => {
                setNewStockActual(val);
                if (createErrors.stockActual) {
                  setCreateErrors((prev) => ({
                    ...prev,
                    stockActual: validateNewStockActual(val),
                  }));
                }
              }}
              onBlur={() =>
                setCreateErrors((prev) => ({
                  ...prev,
                  stockActual: validateNewStockActual(newStockActual),
                }))
              }
              error={createErrors.stockActual}
            />

            <NumberInput
              label="Stock mínimo"
              required
              value={newStockMinimo}
              onChange={(val) => {
                setNewStockMinimo(val);
                if (createErrors.stockMinimo) {
                  setCreateErrors((prev) => ({
                    ...prev,
                    stockMinimo: validateNewStockMinimo(val),
                  }));
                }
              }}
              onBlur={() =>
                setCreateErrors((prev) => ({
                  ...prev,
                  stockMinimo: validateNewStockMinimo(newStockMinimo),
                }))
              }
              error={createErrors.stockMinimo}
            />
          </div>
          <p className="-mt-2 text-xs text-[#6B7280]">
            Se mostrará una alerta cuando el stock quede en este nivel o por debajo.
          </p>

          <div className="flex items-center gap-2 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2 text-xs text-[#1D4ED8]">
            <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>El producto se registrará como activo.</span>
          </div>
        </form>
      </Modal>

      {/* Modal Actualizar precio */}
      <Modal
        open={Boolean(priceTarget)}
        onClose={() => !savingPrice && setPriceTarget(null)}
        title="Actualizar precio"
        size="form"
        disableClose={savingPrice}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setPriceTarget(null)}
              disabled={savingPrice}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form="form-actualizar-precio"
              variant="primary"
              loading={savingPrice}
            >
              Actualizar precio
            </Button>
          </>
        }
      >
        {priceTarget && (
          <form
            id="form-actualizar-precio"
            onSubmit={handlePriceSubmit}
            className="flex flex-col gap-4"
            noValidate
          >
            <div className="flex items-center justify-between rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5">
              <div>
                <p className="text-xs font-medium text-[#6B7280]">Producto</p>
                <p className="mt-0.5 text-sm font-medium text-[#111827]">
                  <span className="font-mono uppercase">{priceTarget.idProducto}</span> ·{' '}
                  {priceTarget.nombre}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs font-medium text-[#6B7280]">Precio actual</p>
                <p className="mt-0.5 text-sm font-semibold text-[#111827] tabular-nums">
                  {formatCurrency(priceTarget.precioUnitario)}
                </p>
              </div>
            </div>

            <CurrencyInput
              label="Nuevo precio"
              required
              value={nuevoPrecio}
              onChange={(val) => {
                setNuevoPrecio(val);
                if (priceError) setPriceError(validateNewPrecio(val));
              }}
              onBlur={() => setPriceError(validateNewPrecio(nuevoPrecio))}
              error={priceError}
            />

            <div className="flex items-center gap-2 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2 text-xs text-[#1D4ED8]">
              <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Las ventas ya registradas conservan el precio con el que se vendieron.</span>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Reponer stock */}
      <Modal
        open={Boolean(stockTarget)}
        onClose={() => !savingStock && setStockTarget(null)}
        title="Reponer stock"
        size="form"
        disableClose={savingStock}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setStockTarget(null)}
              disabled={savingStock}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form="form-reponer-stock"
              variant="primary"
              loading={savingStock}
            >
              Reponer stock
            </Button>
          </>
        }
      >
        {stockTarget && (
          <form
            id="form-reponer-stock"
            onSubmit={handleStockSubmit}
            className="flex flex-col gap-4"
            noValidate
          >
            <div className="flex items-center justify-between rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5">
              <div>
                <p className="text-xs font-medium text-[#6B7280]">Producto</p>
                <p className="mt-0.5 text-sm font-medium text-[#111827]">
                  <span className="font-mono uppercase">{stockTarget.idProducto}</span> ·{' '}
                  {stockTarget.nombre}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs font-medium text-[#6B7280]">Stock actual</p>
                <p className="mt-0.5 text-sm font-semibold text-[#111827] tabular-nums">
                  {stockTarget.stockActual} unidades
                </p>
              </div>
            </div>

            <NumberInput
              label="Cantidad a reponer"
              required
              value={cantidadReponer}
              onChange={(val) => {
                setCantidadReponer(val);
                if (stockError) setStockError(validateCantidadReponer(val));
              }}
              onBlur={() => setStockError(validateCantidadReponer(cantidadReponer))}
              error={stockError}
            />

            <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-sm text-[#111827]">
              Stock resultante:{' '}
              <span className="font-semibold tabular-nums">
                {stockTarget.stockActual + (cantidadReponer > 0 ? cantidadReponer : 0)} unidades
              </span>
            </div>
          </form>
        )}
      </Modal>

      {/* Diálogo Desactivar / Activar producto */}
      <ConfirmDialog
        open={Boolean(toggleTarget)}
        onClose={() => !toggling && setToggleTarget(null)}
        onConfirm={() => void handleToggleActivo()}
        loading={toggling}
        destructive={Boolean(toggleTarget?.activo)}
        title={toggleTarget?.activo ? '¿Desactivar producto?' : '¿Activar producto?'}
        confirmLabel={toggleTarget?.activo ? 'Desactivar' : 'Activar'}
        description={
          toggleTarget ? (
            toggleTarget.activo ? (
              <span>
                <span className="font-mono font-semibold text-[#111827]">
                  {toggleTarget.idProducto}
                </span>{' '}
                · {toggleTarget.nombre} no podrá venderse mientras esté inactivo. Seguirá
                apareciendo en el catálogo y en las búsquedas.
              </span>
            ) : (
              <span>
                <span className="font-mono font-semibold text-[#111827]">
                  {toggleTarget.idProducto}
                </span>{' '}
                · {toggleTarget.nombre} volverá a estar disponible para la venta.
              </span>
            )
          ) : null
        }
      />
    </div>
  );
}
