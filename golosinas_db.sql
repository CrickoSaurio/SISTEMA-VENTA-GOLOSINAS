-- =====================================================================
--  Sistema de Venta de Golosinas - Script de creación de la base de datos
--  Motor: PostgreSQL 14 o superior
--  Modelo: diagrama de clases v6 y reglas de negocio RN-01 a RN-11
--
--  Ejecución (psql):
--      psql -U postgres -f golosinas_db.sql
--  El script crea la base golosinas_db, se conecta a ella y crea el
--  esquema "golosinas" con sus tipos, tablas, restricciones, triggers,
--  índices y vistas.
-- =====================================================================

DROP DATABASE IF EXISTS golosinas_db;
CREATE DATABASE golosinas_db
    WITH ENCODING 'UTF8'
         TEMPLATE template0;

\connect golosinas_db

CREATE EXTENSION IF NOT EXISTS pg_trgm;   -- búsqueda parcial por nombre (REQ-F02, REQ-NF02)

CREATE SCHEMA golosinas;
SET search_path TO golosinas, public;   -- public contiene pg_trgm

-- ---------------------------------------------------------------------
--  1. Tipos enumerados (enumeraciones del dominio, sección 4.3)
-- ---------------------------------------------------------------------
-- EstadoVenta se persiste. EstadoStock no se guarda: es el resultado
-- calculado de Producto.validarStock() y vive solo en el backend.
CREATE TYPE estado_venta AS ENUM ('PENDIENTE', 'COMPLETADA', 'ANULADA');

-- ---------------------------------------------------------------------
--  2. Categoria
-- ---------------------------------------------------------------------
CREATE TABLE categoria (
    id_categoria            VARCHAR(20)  PRIMARY KEY,
    nombre                  VARCHAR(80)  NOT NULL,
    descripcion             VARCHAR(255),
    requiere_refrigeracion  BOOLEAN      NOT NULL DEFAULT FALSE,
    creado_en               TIMESTAMP    NOT NULL DEFAULT NOW(),
    -- RN-05: los códigos se guardan en mayúsculas, así la unicidad
    -- de la clave primaria no distingue mayúsculas.
    CONSTRAINT ck_categoria_id_mayus   CHECK (id_categoria = UPPER(id_categoria)),
    CONSTRAINT ck_categoria_id_vacio   CHECK (BTRIM(id_categoria) <> ''),
    -- RN-10: nombre no vacío
    CONSTRAINT ck_categoria_nombre     CHECK (BTRIM(nombre) <> '')
);

COMMENT ON TABLE categoria IS 'Clase Categoria. REQ-F01, RN-05, RN-10.';

-- ---------------------------------------------------------------------
--  3. Producto
-- ---------------------------------------------------------------------
CREATE TABLE producto (
    id_producto      VARCHAR(30)    PRIMARY KEY,
    nombre           VARCHAR(100)   NOT NULL,
    id_categoria     VARCHAR(20)    NOT NULL
                     REFERENCES categoria (id_categoria)
                     ON UPDATE CASCADE ON DELETE RESTRICT,     -- RN-10: categoría existente
    precio_unitario  NUMERIC(10,2)  NOT NULL,
    stock_actual     INTEGER        NOT NULL DEFAULT 0,
    stock_minimo     INTEGER        NOT NULL DEFAULT 0,
    activo           BOOLEAN        NOT NULL DEFAULT TRUE,     -- RN-11: activo al registrarse
    creado_en        TIMESTAMP      NOT NULL DEFAULT NOW(),
    actualizado_en   TIMESTAMP      NOT NULL DEFAULT NOW(),
    CONSTRAINT ck_producto_id_mayus   CHECK (id_producto = UPPER(id_producto)),   -- RN-05
    CONSTRAINT ck_producto_id_vacio   CHECK (BTRIM(id_producto) <> ''),
    CONSTRAINT ck_producto_nombre     CHECK (BTRIM(nombre) <> ''),                -- RN-10
    CONSTRAINT ck_producto_precio     CHECK (precio_unitario > 0),                -- RN-10
    CONSTRAINT ck_producto_stock      CHECK (stock_actual >= 0),                  -- RN-10
    CONSTRAINT ck_producto_stock_min  CHECK (stock_minimo >= 0)                   -- RN-10
);

COMMENT ON TABLE producto IS 'Clase Producto. REQ-F01, REQ-NF01, RN-01, RN-05, RN-10, RN-11.';

CREATE INDEX ix_producto_categoria   ON producto (id_categoria);
-- Sobre la columna tal cual: gin_trgm_ops sirve para ILIKE, que es lo que usa la búsqueda.
-- Un índice sobre LOWER(nombre) solo serviría para consultas escritas con LOWER().
CREATE INDEX ix_producto_nombre_trgm ON producto USING GIN (nombre gin_trgm_ops);

-- RN-01 / REQ-NF01: el catálogo admite como máximo 500 productos,
-- activos o inactivos. El backend valida primero; este trigger es la
-- segunda barrera.
CREATE FUNCTION fn_producto_limite_catalogo() RETURNS TRIGGER AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(500);   -- evita superar el límite con inserciones simultáneas
    IF (SELECT COUNT(*) FROM producto) >= 500 THEN
        RAISE EXCEPTION 'RN-01: el catálogo ya tiene 500 productos'
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tg_producto_limite_catalogo
    BEFORE INSERT ON producto
    FOR EACH ROW EXECUTE FUNCTION fn_producto_limite_catalogo();

CREATE FUNCTION fn_producto_actualizado_en() RETURNS TRIGGER AS $$
BEGIN
    NEW.actualizado_en := NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tg_producto_actualizado_en
    BEFORE UPDATE ON producto
    FOR EACH ROW EXECUTE FUNCTION fn_producto_actualizado_en();

-- ---------------------------------------------------------------------
--  4. Venta
-- ---------------------------------------------------------------------
-- RN-05: el código de venta lo genera el sistema (contadorVentas).
CREATE SEQUENCE seq_venta START 1;

CREATE TABLE venta (
    id_venta              VARCHAR(20)    PRIMARY KEY
                          DEFAULT ('VEN-' || LPAD(NEXTVAL('seq_venta')::TEXT, 6, '0')),
    fecha_hora            TIMESTAMP      NOT NULL DEFAULT NOW(),
    subtotal              NUMERIC(12,2)  NOT NULL DEFAULT 0,
    porcentaje_descuento  NUMERIC(4,2)   NOT NULL DEFAULT 0,
    descuento_aplicado    NUMERIC(12,2)  NOT NULL DEFAULT 0,
    total_final           NUMERIC(12,2)  NOT NULL DEFAULT 0,
    estado                estado_venta   NOT NULL DEFAULT 'PENDIENTE',
    fecha_confirmacion    TIMESTAMP,
    fecha_anulacion       TIMESTAMP,
    CONSTRAINT ck_venta_montos CHECK (subtotal >= 0 AND descuento_aplicado >= 0 AND total_final >= 0),
    -- RN-04: un solo porcentaje según el tramo del subtotal
    CONSTRAINT ck_venta_tramo_descuento CHECK (
           (subtotal <= 2000                    AND porcentaje_descuento = 0.00)
        OR (subtotal >  2000 AND subtotal <= 5000 AND porcentaje_descuento = 0.03)
        OR (subtotal >  5000                    AND porcentaje_descuento = 0.06)
    ),
    -- RN-09: descuento redondeado y total = subtotal - descuento
    CONSTRAINT ck_venta_descuento CHECK (descuento_aplicado = ROUND(subtotal * porcentaje_descuento, 2)),
    CONSTRAINT ck_venta_total     CHECK (total_final = subtotal - descuento_aplicado),
    CONSTRAINT ck_venta_fechas CHECK (
        (estado <> 'COMPLETADA' OR fecha_confirmacion IS NOT NULL) AND
        (estado <> 'ANULADA'    OR fecha_anulacion    IS NOT NULL)
    )
);

COMMENT ON TABLE venta IS 'Clase Venta. REQ-F03, REQ-F04, RN-04, RN-05, RN-06, RN-07, RN-09.';

CREATE INDEX ix_venta_estado     ON venta (estado);
CREATE INDEX ix_venta_fecha_hora ON venta (fecha_hora DESC);

-- RN-07: transiciones válidas del ciclo de vida de la venta
--   PENDIENTE  -> COMPLETADA | ANULADA
--   COMPLETADA -> ANULADA
--   ANULADA    -> (ninguna)
CREATE FUNCTION fn_venta_ciclo_de_vida() RETURNS TRIGGER AS $$
BEGIN
    IF OLD.estado = 'ANULADA' THEN
        RAISE EXCEPTION 'RN-07: la venta % está ANULADA y no admite cambios', OLD.id_venta
            USING ERRCODE = 'check_violation';
    END IF;

    IF OLD.estado = 'COMPLETADA' THEN
        IF NEW.estado <> 'ANULADA'
           OR NEW.subtotal <> OLD.subtotal
           OR NEW.descuento_aplicado <> OLD.descuento_aplicado
           OR NEW.total_final <> OLD.total_final THEN
            RAISE EXCEPTION 'RN-07: una venta COMPLETADA solo puede anularse'
                USING ERRCODE = 'check_violation';
        END IF;
    END IF;

    IF OLD.estado = 'PENDIENTE' AND NEW.estado = 'COMPLETADA' THEN
        -- RN-06: no se confirma una venta sin líneas
        IF NOT EXISTS (SELECT 1 FROM detalle_venta WHERE id_venta = NEW.id_venta) THEN
            RAISE EXCEPTION 'RN-06: la venta % no tiene líneas', NEW.id_venta
                USING ERRCODE = 'check_violation';
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tg_venta_ciclo_de_vida
    BEFORE UPDATE ON venta
    FOR EACH ROW EXECUTE FUNCTION fn_venta_ciclo_de_vida();

-- El historial se conserva: no se borran ventas completadas ni anuladas.
CREATE FUNCTION fn_venta_no_borrar() RETURNS TRIGGER AS $$
BEGIN
    IF OLD.estado <> 'PENDIENTE' THEN
        RAISE EXCEPTION 'RN-07: la venta % pertenece al historial y no puede borrarse', OLD.id_venta
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tg_venta_no_borrar
    BEFORE DELETE ON venta
    FOR EACH ROW EXECUTE FUNCTION fn_venta_no_borrar();

-- ---------------------------------------------------------------------
--  5. DetalleVenta (composición: las líneas no existen sin su venta)
-- ---------------------------------------------------------------------
CREATE TABLE detalle_venta (
    id_venta         VARCHAR(20)    NOT NULL
                     REFERENCES venta (id_venta) ON DELETE CASCADE,
    id_detalle       INTEGER        NOT NULL,
    id_producto      VARCHAR(30)    NOT NULL
                     REFERENCES producto (id_producto)
                     ON UPDATE CASCADE ON DELETE RESTRICT,
    cantidad         INTEGER        NOT NULL,
    precio_aplicado  NUMERIC(10,2)  NOT NULL,                  -- RN-02: precio congelado
    subtotal_linea   NUMERIC(12,2)  NOT NULL,
    PRIMARY KEY (id_venta, id_detalle),
    -- RN-02: un producto aparece una sola vez por venta; si se repite,
    -- se suma la cantidad a la línea existente.
    CONSTRAINT uq_detalle_producto  UNIQUE (id_venta, id_producto),
    CONSTRAINT ck_detalle_id        CHECK (id_detalle > 0),
    CONSTRAINT ck_detalle_cantidad  CHECK (cantidad > 0),                          -- RN-08
    CONSTRAINT ck_detalle_precio    CHECK (precio_aplicado > 0),
    CONSTRAINT ck_detalle_subtotal  CHECK (subtotal_linea = ROUND(cantidad * precio_aplicado, 2))  -- RN-09
);

COMMENT ON TABLE detalle_venta IS 'Clase DetalleVenta. REQ-F03, REQ-F04, RN-02, RN-08, RN-09.';

CREATE INDEX ix_detalle_producto ON detalle_venta (id_producto);

-- RN-07: solo una venta PENDIENTE admite agregar o modificar líneas.
CREATE FUNCTION fn_detalle_venta_pendiente() RETURNS TRIGGER AS $$
DECLARE
    v_estado estado_venta;
    v_id     VARCHAR(20);
BEGIN
    v_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.id_venta ELSE NEW.id_venta END;
    SELECT estado INTO v_estado FROM venta WHERE id_venta = v_id;

    -- Al borrar una venta PENDIENTE en cascada, la venta ya no existe
    IF v_estado IS NULL AND TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;

    IF v_estado <> 'PENDIENTE' THEN
        RAISE EXCEPTION 'RN-07: la venta % está % y no admite cambios en sus líneas', v_id, v_estado
            USING ERRCODE = 'check_violation';
    END IF;

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tg_detalle_venta_pendiente
    BEFORE INSERT OR UPDATE OR DELETE ON detalle_venta
    FOR EACH ROW EXECUTE FUNCTION fn_detalle_venta_pendiente();

-- ---------------------------------------------------------------------
--  6. Vistas de apoyo
-- ---------------------------------------------------------------------
-- Catálogo con el nombre de la categoría, para buscarPorNombreOCategoria()
-- y para marcar el stock bajo en la interfaz (RN-03, RN-11).
CREATE VIEW v_catalogo AS
SELECT p.id_producto,
       p.nombre,
       p.id_categoria,
       c.nombre                          AS categoria,
       p.precio_unitario,
       p.stock_actual,
       p.stock_minimo,
       p.activo,
       (p.stock_actual <= p.stock_minimo) AS stock_bajo
FROM producto p
JOIN categoria c ON c.id_categoria = p.id_categoria;

-- Historial de ventas con la cantidad de líneas y unidades
CREATE VIEW v_historial_ventas AS
SELECT v.id_venta,
       v.fecha_hora,
       v.estado,
       COUNT(d.id_detalle)            AS lineas,
       COALESCE(SUM(d.cantidad), 0)   AS unidades,
       v.subtotal,
       v.porcentaje_descuento,
       v.descuento_aplicado,
       v.total_final,
       v.fecha_confirmacion,
       v.fecha_anulacion
FROM venta v
LEFT JOIN detalle_venta d ON d.id_venta = v.id_venta
GROUP BY v.id_venta;