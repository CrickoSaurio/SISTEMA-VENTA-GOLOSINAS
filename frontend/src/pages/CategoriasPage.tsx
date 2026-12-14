import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Snowflake, Tags } from 'lucide-react';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import ConnectionErrorBanner from '@/components/ui/ConnectionErrorBanner';
import DataTable, { type DataTableColumn } from '@/components/ui/DataTable';
import EmptyState from '@/components/ui/EmptyState';
import Input from '@/components/ui/Input';
import Modal from '@/components/ui/Modal';
import Textarea from '@/components/ui/Textarea';
import { useToast } from '@/components/ui/Toast';
import Toggle from '@/components/ui/Toggle';
import Tooltip from '@/components/ui/Tooltip';
import {
  ApiError,
  createCategoria,
  getCategorias,
  LIMITES,
  reglas,
  updateCategoriaDescripcion,
} from '@/services';
import type { CategoriaConConteo } from '@/types';
import { sugerirSiguienteCodigo } from '@/utils/codigos';

export default function CategoriasPage() {
  const { showToast } = useToast();
  const [categorias, setCategorias] = useState<CategoriaConConteo[]>([]);
  const [loading, setLoading] = useState(true);
  const [connectionError, setConnectionError] = useState(false);

  // Modal Nueva categoría
  const [createOpen, setCreateOpen] = useState(false);
  const [codigo, setCodigo] = useState('');
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [requiereRefrigeracion, setRequiereRefrigeracion] = useState(false);
  const [createErrors, setCreateErrors] = useState<{ idCategoria?: string; nombre?: string }>({});
  const [createServerError, setCreateServerError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Modal Editar descripción
  const [editingCat, setEditingCat] = useState<CategoriaConConteo | null>(null);
  const [editDescripcion, setEditDescripcion] = useState('');
  const [editServerError, setEditServerError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const loadCategorias = useCallback(async () => {
    setLoading(true);
    setConnectionError(false);
    try {
      const data = await getCategorias();
      setCategorias(data);
    } catch {
      setConnectionError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCategorias();
  }, [loadCategorias]);

  const resetCreateForm = () => {
    setCodigo('');
    setNombre('');
    setDescripcion('');
    setRequiereRefrigeracion(false);
    setCreateErrors({});
    setCreateServerError(null);
  };

  const openCreateModal = () => {
    resetCreateForm();
    // Sugerencia editable: el código más reciente + 1.
    setCodigo(
      sugerirSiguienteCodigo(
        categorias.map((c) => c.idCategoria),
        LIMITES.codigoCategoria,
      ),
    );
    setCreateOpen(true);
  };

  const validateCodigo = (val: string): string | undefined => {
    const clean = val.trim().toUpperCase();
    const formato = reglas.codigoCategoria(clean);
    if (formato) return formato;
    if (categorias.some((c) => c.idCategoria.toUpperCase() === clean)) {
      return `Ya existe una categoría con el código ${clean}`;
    }
    return undefined;
  };

  const validateNombre = (val: string): string | undefined => reglas.nombreCategoria(val);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errCodigo = validateCodigo(codigo);
    const errNombre = validateNombre(nombre);
    if (errCodigo || errNombre) {
      setCreateErrors({ idCategoria: errCodigo, nombre: errNombre });
      return;
    }

    setCreating(true);
    setCreateServerError(null);
    try {
      const creada = await createCategoria({
        idCategoria: codigo,
        nombre,
        descripcion,
        requiereRefrigeracion,
      });
      setCreateOpen(false);
      await loadCategorias();
      showToast({
        variant: 'success',
        title: 'Categoría registrada',
        message: `${creada.idCategoria} · ${creada.nombre} se agregó correctamente.`,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.field === 'idCategoria' || err.field === 'nombre') {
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

  const openEditModal = (cat: CategoriaConConteo) => {
    setEditingCat(cat);
    setEditDescripcion(cat.descripcion ?? '');
    setEditServerError(null);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCat) return;
    setSavingEdit(true);
    setEditServerError(null);
    try {
      const actualizada = await updateCategoriaDescripcion(editingCat.idCategoria, editDescripcion);
      setEditingCat(null);
      await loadCategorias();
      showToast({
        variant: 'success',
        title: 'Descripción actualizada',
        message: `Se actualizó la descripción de ${actualizada.idCategoria} · ${actualizada.nombre}.`,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setEditServerError(err.message);
      } else {
        showToast({
          variant: 'error',
          title: 'Error',
          message: 'Ocurrió un error inesperado. Intenta de nuevo.',
        });
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const columns: DataTableColumn<CategoriaConConteo>[] = [
    {
      key: 'idCategoria',
      header: 'Código',
      render: (cat) => (
        <span className="font-mono text-xs font-semibold uppercase text-[#111827]">
          {cat.idCategoria}
        </span>
      ),
    },
    {
      key: 'nombre',
      header: 'Nombre',
      render: (cat) => <span className="font-medium text-[#111827]">{cat.nombre}</span>,
    },
    {
      key: 'descripcion',
      header: 'Descripción',
      render: (cat) =>
        cat.descripcion ? (
          <Tooltip content={cat.descripcion} placement="top">
            <span className="block max-w-[320px] truncate text-[#6B7280]">{cat.descripcion}</span>
          </Tooltip>
        ) : (
          <span className="text-[#9CA3AF]">—</span>
        ),
    },
    {
      key: 'refrigeracion',
      header: 'Refrigeración',
      render: (cat) =>
        cat.requiereRefrigeracion ? (
          <Badge variant="info">
            <Snowflake className="h-3 w-3" aria-hidden="true" />
            Requiere frío
          </Badge>
        ) : (
          <span className="text-sm text-[#6B7280]">No</span>
        ),
    },
    {
      key: 'productos',
      header: 'Productos',
      align: 'right',
      render: (cat) => (
        <span className="font-medium text-[#111827] tabular-nums">{cat.cantidadProductos}</span>
      ),
    },
    {
      key: 'acciones',
      header: 'Acciones',
      align: 'right',
      render: (cat) => (
        <div className="flex justify-end">
          <Tooltip content="Editar descripción" placement="left">
            <Button
              variant="icon"
              size="sm"
              aria-label={`Editar descripción de ${cat.nombre}`}
              onClick={() => openEditModal(cat)}
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Tooltip>
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      {connectionError && (
        <ConnectionErrorBanner onRetry={() => void loadCategorias()} retrying={loading} />
      )}

      <div className="flex items-center justify-between gap-4">
        <h2 className="text-lg font-semibold text-[#111827]">Categorías</h2>
        <Button variant="primary" onClick={openCreateModal}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Nueva categoría
        </Button>
      </div>

      <DataTable
        columns={columns}
        data={categorias}
        rowKey={(c) => c.idCategoria}
        loading={loading}
        emptyState={
          <EmptyState
            icon={<Tags className="h-6 w-6" aria-hidden="true" />}
            title="Aún no hay categorías"
            description="Crea la primera categoría para poder registrar productos."
            actionLabel="Nueva categoría"
            onAction={openCreateModal}
          />
        }
      />

      {/* Modal Nueva categoría */}
      <Modal
        open={createOpen}
        onClose={() => !creating && setCreateOpen(false)}
        title="Nueva categoría"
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
              form="form-nueva-categoria"
              variant="primary"
              loading={creating}
            >
              Guardar categoría
            </Button>
          </>
        }
      >
        <form
          id="form-nueva-categoria"
          onSubmit={handleCreateSubmit}
          className="flex flex-col gap-4"
          noValidate
        >
          <Input
            label="Código"
            required
            monospace
            maxLength={LIMITES.codigoCategoria}
            placeholder="CAT-01"
            value={codigo}
            onChange={(e) => {
              const next = e.target.value.toUpperCase();
              setCodigo(next);
              if (createErrors.idCategoria) {
                setCreateErrors((prev) => ({ ...prev, idCategoria: validateCodigo(next) }));
              }
            }}
            onBlur={() =>
              setCreateErrors((prev) => ({ ...prev, idCategoria: validateCodigo(codigo) }))
            }
            error={createErrors.idCategoria}
          />

          <Input
            label="Nombre"
            required
            maxLength={LIMITES.nombreCategoria}
            placeholder="Chocolates"
            value={nombre}
            onChange={(e) => {
              const next = e.target.value;
              setNombre(next);
              if (createErrors.nombre) {
                setCreateErrors((prev) => ({ ...prev, nombre: validateNombre(next) }));
              }
            }}
            onBlur={() =>
              setCreateErrors((prev) => ({ ...prev, nombre: validateNombre(nombre) }))
            }
            error={createErrors.nombre}
          />

          <Textarea
            label="Descripción"
            rows={3}
            maxLength={LIMITES.descripcion}
            placeholder="Golosinas a base de cacao"
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
          />

          <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5">
            <Toggle
              label="Requiere refrigeración"
              checked={requiereRefrigeracion}
              onChange={setRequiereRefrigeracion}
            />
          </div>
        </form>
      </Modal>

      {/* Modal Editar descripción */}
      <Modal
        open={Boolean(editingCat)}
        onClose={() => !savingEdit && setEditingCat(null)}
        title="Editar descripción"
        size="form"
        serverError={editServerError}
        disableClose={savingEdit}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setEditingCat(null)}
              disabled={savingEdit}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form="form-editar-descripcion"
              variant="primary"
              loading={savingEdit}
            >
              Guardar cambios
            </Button>
          </>
        }
      >
        {editingCat && (
          <form
            id="form-editar-descripcion"
            onSubmit={handleEditSubmit}
            className="flex flex-col gap-4"
          >
            <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5">
              <p className="text-xs font-medium text-[#6B7280]">Categoría</p>
              <p className="mt-0.5 text-sm font-medium text-[#111827]">
                <span className="font-mono uppercase">{editingCat.idCategoria}</span> ·{' '}
                {editingCat.nombre}
              </p>
            </div>

            <Textarea
              label="Descripción"
              rows={3}
              maxLength={LIMITES.descripcion}
              placeholder="Golosinas a base de cacao"
              value={editDescripcion}
              onChange={(e) => setEditDescripcion(e.target.value)}
            />
          </form>
        )}
      </Modal>
    </div>
  );
}
