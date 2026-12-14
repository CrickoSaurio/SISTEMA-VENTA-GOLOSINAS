"""Pruebas de integración complementarias: flujo completo, validación y resistencia a inyección SQL."""

import pytest
from sqlalchemy import text

pytestmark = pytest.mark.integracion

API = "/api/v1"


def crear_categoria(cliente, codigo="CAT-01", nombre="Chocolates"):
    r = cliente.post(f"{API}/categorias", json={"idCategoria": codigo, "nombre": nombre})
    assert r.status_code == 201, r.text
    return r.json()


def crear_producto(cliente, codigo="GOL-001", precio=2.5, stock=10, minimo=3, categoria="CAT-01", nombre=None):
    r = cliente.post(f"{API}/productos", json={
        "idProducto": codigo, "nombre": nombre or f"Golosina {codigo}", "idCategoria": categoria,
        "precioUnitario": precio, "stockActual": stock, "stockMinimo": minimo,
    })
    assert r.status_code == 201, r.text
    return r.json()


# --- Categorías y productos (REQ-F01) -----------------------------------
def test_registrar_categoria_y_duplicado_sin_distinguir_mayusculas(cliente):
    crear_categoria(cliente, "cat-01")
    r = cliente.post(f"{API}/categorias", json={"idCategoria": "CAT-01", "nombre": "Otra"})
    assert r.status_code == 409
    assert r.json()["error"] == {
        "codigo": "CODIGO_DUPLICADO", "mensaje": "Ya existe una categoría con el código CAT-01.",
        "regla": "RN-05", "detalles": None,
    }


def test_registrar_producto(cliente):
    crear_categoria(cliente)
    p = crear_producto(cliente, "gol-001", precio="3.50")
    assert p == {
        "idProducto": "GOL-001", "nombre": "Golosina gol-001", "idCategoria": "CAT-01", "categoria": "Chocolates",
        "precioUnitario": 3.5, "stockActual": 10, "stockMinimo": 3, "activo": True, "stockBajo": False,
    }


def test_producto_con_categoria_inexistente(cliente):
    r = cliente.post(f"{API}/productos", json={
        "idProducto": "GOL-001", "nombre": "X", "idCategoria": "CAT-99",
        "precioUnitario": 1, "stockActual": 1, "stockMinimo": 0,
    })
    assert (r.status_code, r.json()["error"]["regla"]) == (409, "RN-10")


def test_validacion_devuelve_campos(cliente):
    r = cliente.post(f"{API}/productos", json={"idProducto": "GOL-001", "precioUnitario": True, "extra": 1})
    assert r.status_code == 422
    cuerpo = r.json()["error"]
    assert cuerpo["codigo"] == "VALIDACION"
    campos = {d["campo"] for d in cuerpo["detalles"]}
    assert {"precioUnitario", "extra", "nombre", "idCategoria"} <= campos


def test_limite_de_500_productos(cliente, sesiones):
    crear_categoria(cliente)
    with sesiones() as s:
        s.execute(text(
            "INSERT INTO golosinas.producto (id_producto, nombre, id_categoria, precio_unitario, stock_actual, stock_minimo) "
            "SELECT 'P-' || g, 'Producto ' || g, 'CAT-01', 1, 1, 0 FROM generate_series(1, 499) g"
        ))
        s.commit()
    crear_producto(cliente, "GOL-500")
    assert cliente.get(f"{API}/productos/capacidad").json() == {"total": 500, "maximo": 500, "disponible": 0}
    r = cliente.post(f"{API}/productos", json={
        "idProducto": "GOL-501", "nombre": "X", "idCategoria": "CAT-01",
        "precioUnitario": 1, "stockActual": 1, "stockMinimo": 0,
    })
    assert (r.status_code, r.json()["error"]["codigo"]) == (409, "CATALOGO_LLENO")


def test_precio_reposicion_y_estado(cliente):
    crear_categoria(cliente)
    crear_producto(cliente)
    assert cliente.patch(f"{API}/productos/gol-001/precio", json={"nuevoPrecio": 4}).json()["precioUnitario"] == 4.0
    assert cliente.post(f"{API}/productos/GOL-001/reposiciones", json={"cantidad": 5}).json()["stockActual"] == 15
    assert cliente.patch(f"{API}/productos/GOL-001/estado", json={"activo": False}).json()["activo"] is False
    assert cliente.post(f"{API}/productos/GOL-001/reposiciones", json={"cantidad": 0}).status_code == 422


# --- Búsqueda (REQ-F02) e inyección SQL ---------------------------------
def test_busqueda_por_nombre_categoria_y_codigo(cliente):
    crear_categoria(cliente, "CAT-01", "Chocolates")
    crear_categoria(cliente, "CAT-02", "Gomitas")
    crear_producto(cliente, "GOL-001", nombre="Bombón de maní")
    crear_producto(cliente, "GOL-002", nombre="Ositos", categoria="CAT-02")
    assert [p["idProducto"] for p in cliente.get(f"{API}/productos", params={"criterio": "CHOCO"}).json()["items"]] == ["GOL-001"]
    assert [p["idProducto"] for p in cliente.get(f"{API}/productos", params={"criterio": "osit"}).json()["items"]] == ["GOL-002"]
    assert [p["idProducto"] for p in cliente.get(f"{API}/productos", params={"criterio": "gol-002"}).json()["items"]] == ["GOL-002"]


def test_busqueda_vacia_y_sin_resultados(cliente):
    assert cliente.get(f"{API}/productos", params={"criterio": "   "}).status_code == 422
    assert cliente.get(f"{API}/productos", params={"criterio": "zzz"}).json()["total"] == 0


@pytest.mark.parametrize("criterio", ["%", "_", "' OR '1'='1", "'; DROP TABLE golosinas.producto; --", "\\"])
def test_busqueda_resiste_inyeccion_y_comodines(cliente, criterio):
    crear_categoria(cliente)
    crear_producto(cliente)
    r = cliente.get(f"{API}/productos", params={"criterio": criterio})
    assert (r.status_code, r.json()["total"]) == (200, 0)
    assert cliente.get(f"{API}/productos").json()["total"] == 1


def test_codigo_en_ruta_con_inyeccion_se_rechaza(cliente):
    r = cliente.get(f"{API}/productos/GOL-001' OR '1'='1")
    assert r.status_code == 422


# --- Ventas (REQ-F03, REQ-F04) ------------------------------------------
def test_flujo_completo_de_venta(cliente):
    crear_categoria(cliente)
    crear_producto(cliente, "GOL-001", precio=1000, stock=10, minimo=7)
    venta = cliente.post(f"{API}/ventas").json()
    assert (venta["idVenta"], venta["estado"]) == ("VEN-000001", "PENDIENTE")

    r = cliente.post(f"{API}/ventas/VEN-000001/detalles", json={"idProducto": "gol-001", "cantidad": 2})
    assert r.json()["estadoStock"] == "DISPONIBLE_OK"
    r = cliente.post(f"{API}/ventas/VEN-000001/detalles", json={"idProducto": "GOL-001", "cantidad": 1})
    cuerpo = r.json()
    assert (cuerpo["estadoStock"], cuerpo["alertaStockBajo"]) == ("DISPONIBLE_CON_ALERTA", True)
    assert len(cuerpo["venta"]["detalles"]) == 1
    assert (cuerpo["venta"]["subtotal"], cuerpo["venta"]["porcentajeDescuento"], cuerpo["venta"]["totalFinal"]) == (
        3000.0, 0.03, 2910.0)

    r = cliente.post(f"{API}/ventas/VEN-000001/detalles", json={"idProducto": "GOL-001", "cantidad": 8})
    assert (r.status_code, r.json()["error"]["detalles"]["estadoStock"]) == (409, "STOCK_INSUFICIENTE")

    r = cliente.post(f"{API}/ventas/VEN-000001/confirmar")
    assert r.json()["estado"] == "COMPLETADA"
    assert cliente.get(f"{API}/productos/GOL-001").json()["stockActual"] == 7

    assert cliente.post(f"{API}/ventas/VEN-000001/detalles", json={"idProducto": "GOL-001", "cantidad": 1}).status_code == 409
    assert cliente.post(f"{API}/ventas/VEN-000001/anular").json()["estado"] == "ANULADA"
    assert cliente.get(f"{API}/productos/GOL-001").json()["stockActual"] == 10
    assert cliente.post(f"{API}/ventas/VEN-000001/anular").status_code == 409

    historial = cliente.get(f"{API}/ventas", params={"estado": "ANULADA"}).json()
    assert historial["total"] == 1 and historial["items"][0]["unidades"] == 3


def test_confirmar_sin_lineas_y_producto_inactivo(cliente):
    crear_categoria(cliente)
    crear_producto(cliente)
    cliente.patch(f"{API}/productos/GOL-001/estado", json={"activo": False})
    cliente.post(f"{API}/ventas")
    r = cliente.post(f"{API}/ventas/VEN-000001/detalles", json={"idProducto": "GOL-001", "cantidad": 1})
    assert r.json()["error"]["detalles"]["estadoStock"] == "PRODUCTO_INACTIVO"
    r = cliente.post(f"{API}/ventas/VEN-000001/confirmar")
    assert (r.status_code, r.json()["error"]["regla"]) == (409, "RN-06")


def test_confirmar_revalida_stock(cliente):
    crear_categoria(cliente)
    crear_producto(cliente, stock=5, minimo=0)
    cliente.post(f"{API}/ventas")
    cliente.post(f"{API}/ventas")
    cliente.post(f"{API}/ventas/VEN-000001/detalles", json={"idProducto": "GOL-001", "cantidad": 4})
    cliente.post(f"{API}/ventas/VEN-000002/detalles", json={"idProducto": "GOL-001", "cantidad": 3})
    assert cliente.post(f"{API}/ventas/VEN-000002/confirmar").status_code == 200
    r = cliente.post(f"{API}/ventas/VEN-000001/confirmar")
    assert (r.status_code, r.json()["error"]["codigo"]) == (409, "STOCK_INSUFICIENTE_AL_CONFIRMAR")
    assert cliente.get(f"{API}/ventas/VEN-000001").json()["estado"] == "PENDIENTE"
    assert cliente.get(f"{API}/productos/GOL-001").json()["stockActual"] == 2


def test_codigo_de_venta_invalido_y_rutas_desconocidas(cliente):
    assert cliente.get(f"{API}/ventas/VEN-1").status_code == 422
    assert cliente.get(f"{API}/ventas/VEN-999999").status_code == 404
    assert cliente.get(f"{API}/inexistente").json()["error"]["codigo"] == "RUTA_NO_ENCONTRADA"


# --- Lecturas con bloqueo -----------------------------------------------
def test_lectura_bloqueada_trae_el_stock_vigente(cliente, sesiones):
    """FOR UPDATE debe devolver el valor confirmado más reciente aunque la
    sesión ya tenga el producto en memoria (lo cargó junto con la venta)."""
    from app.db.modelos import ProductoORM
    from app.repositories.producto_repo import ProductoRepositorio
    from app.repositories.venta_repo import VentaRepositorio

    crear_categoria(cliente)
    crear_producto(cliente, stock=10)
    id_venta = cliente.post(f"{API}/ventas").json()["idVenta"]
    cliente.post(f"{API}/ventas/{id_venta}/detalles", json={"idProducto": "GOL-001", "cantidad": 2})

    s = sesiones()
    try:
        venta = VentaRepositorio(s).obtener(id_venta, bloquear=True)
        assert venta.detalles[0].producto.stock_actual == 10
        # La fila ORM sigue en el mapa de identidad de la sesión mientras algo
        # la referencie (por ejemplo, un ciclo venta <-> detalle aún no recolectado).
        en_memoria = s.get(ProductoORM, "GOL-001")
        assert en_memoria.stock_actual == 10

        with sesiones() as otra, otra.begin():
            otra.execute(text("UPDATE golosinas.producto SET stock_actual = 4 WHERE id_producto = 'GOL-001'"))

        producto = ProductoRepositorio(s).obtener("GOL-001", bloquear=True)
        assert producto.stock_actual == 4
    finally:
        s.rollback()
        s.close()


# --- Precio con más de 2 decimales (RN-09) ------------------------------
@pytest.mark.parametrize("precio", [12.555, 1.999, "3.501", 0.001])
def test_registrar_producto_rechaza_mas_de_dos_decimales(cliente, precio):
    crear_categoria(cliente)
    r = cliente.post(f"{API}/productos", json={
        "idProducto": "GOL-001", "nombre": "X", "idCategoria": "CAT-01",
        "precioUnitario": precio, "stockActual": 1, "stockMinimo": 0,
    })
    assert r.status_code == 422, r.text
    error = r.json()["error"]
    assert error["codigo"] == "VALIDACION"
    assert {"campo": "precioUnitario", "mensaje": "Usa como máximo 2 decimales.",
            "tipo": "decimal_max_places"} in error["detalles"]
    assert cliente.get(f"{API}/productos/capacidad").json()["total"] == 0   # no se registró nada


def test_actualizar_precio_rechaza_mas_de_dos_decimales(cliente):
    crear_categoria(cliente)
    crear_producto(cliente, precio="2.50")
    r = cliente.patch(f"{API}/productos/GOL-001/precio", json={"nuevoPrecio": 4.125})
    assert r.status_code == 422
    assert r.json()["error"]["detalles"][0]["mensaje"] == "Usa como máximo 2 decimales."
    assert cliente.get(f"{API}/productos/GOL-001").json()["precioUnitario"] == 2.5   # no se redondeó ni guardó
