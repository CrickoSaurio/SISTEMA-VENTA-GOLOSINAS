"""Caja negra: gestión del catálogo (REQ-F01, REQ-NF01). CN-01 a CN-07."""

import pytest

from tests.apoyo import API, cargar_productos_sql, crear_categoria, crear_producto, http

pytestmark = pytest.mark.integracion

PRODUCTO = {
    "idProducto": "gol-001", "nombre": "Chocolate Breick", "idCategoria": "CAT-01",
    "precioUnitario": "3.50", "stockActual": 40, "stockMinimo": 10,
}


def test_cn01_registrar_producto_valido(cliente, caso):
    crear_categoria(cliente)
    r = cliente.post(f"{API}/productos", json=PRODUCTO)
    p = r.json()
    caso.verificar(
        "CN-01", "REQ-F01",
        "Código gol-001, nombre Chocolate Breick, CAT-01, precio 3.50, stock 40, mínimo 10",
        "HTTP 201; código GOL-001; activo; precio 3.50",
        f"{http(r)}; código {p.get('idProducto')}; {'activo' if p.get('activo') else 'inactivo'}; precio {p.get('precioUnitario', 0):.2f}",
    )


def test_cn02_codigo_duplicado(cliente, caso):
    crear_categoria(cliente)
    crear_producto(cliente, "GOL-001")
    for codigo in ("GOL-001", "gol-001"):
        r = cliente.post(f"{API}/productos", json={**PRODUCTO, "idProducto": codigo})
        caso.verificar("CN-02", "REQ-F01", f"Existe GOL-001; registrar código {codigo}",
                       "HTTP 409 CODIGO_DUPLICADO (RN-05)", http(r))


@pytest.mark.parametrize(("descripcion", "cambio", "esperado"), [
    ("Nombre vacío", {"nombre": "   "}, "HTTP 422 VALIDACION"),
    ("Nombre de 101 caracteres", {"nombre": "A" * 101}, "HTTP 422 VALIDACION"),
    ("Código con espacio (GOL 001)", {"idProducto": "GOL 001"}, "HTTP 422 VALIDACION"),
    ("Precio 0", {"precioUnitario": "0"}, "HTTP 422 VALIDACION"),
    ("Precio 0.01 (frontera válida)", {"precioUnitario": "0.01"}, "HTTP 201"),
    ("Precio -1", {"precioUnitario": "-1"}, "HTTP 422 VALIDACION"),
    ("Precio con 3 decimales (1.234)", {"precioUnitario": "1.234"}, "HTTP 422 VALIDACION"),
    ("Stock -1", {"stockActual": -1}, "HTTP 422 VALIDACION"),
    ("Stock 0 (frontera válida)", {"stockActual": 0}, "HTTP 201"),
    ("Stock mínimo -1", {"stockMinimo": -1}, "HTTP 422 VALIDACION"),
    ("Categoría inexistente (CAT-99)", {"idCategoria": "CAT-99"}, "HTTP 409 CATEGORIA_INEXISTENTE (RN-10)"),
])
def test_cn03_datos_invalidos(cliente, caso, descripcion, cambio, esperado):
    crear_categoria(cliente)
    r = cliente.post(f"{API}/productos", json={**PRODUCTO, **cambio})
    caso.verificar("CN-03", "REQ-F01", descripcion, esperado, http(r))


@pytest.mark.parametrize(("cargados", "esperado"), [
    (0, "HTTP 201; quedan 1"),
    (1, "HTTP 201; quedan 2"),
    (499, "HTTP 201; quedan 500"),
    (500, "HTTP 409 CATALOGO_LLENO (RN-01); quedan 500"),
])
def test_cn04_limite_del_catalogo(cliente, sesiones, caso, cargados, esperado):
    crear_categoria(cliente)
    cargar_productos_sql(sesiones, cargados)
    r = cliente.post(f"{API}/productos", json={**PRODUCTO, "idProducto": "GOL-NUEVO"})
    total = cliente.get(f"{API}/productos/capacidad").json()["total"]
    entrada = (f"{cargados} {'producto cargado' if cargados == 1 else 'productos cargados'}; registrar uno más"
               + (" (sería el 501)" if cargados == 500 else ""))
    caso.verificar("CN-04", "REQ-F01, REQ-NF01", entrada, esperado, f"{http(r)}; quedan {total}")


def test_cn05_categoria_valida_y_duplicada(cliente, caso):
    datos = {"idCategoria": "cat-06", "nombre": "Helados", "descripcion": "Paletas y conos", "requiereRefrigeracion": True}
    r = cliente.post(f"{API}/categorias", json=datos)
    c = r.json()
    caso.verificar("CN-05", "REQ-F01", "Categoría cat-06 Helados, refrigerada",
                   "HTTP 201; código CAT-06; refrigerada",
                   f"{http(r)}; código {c.get('idCategoria')}; {'refrigerada' if c.get('requiereRefrigeracion') else 'sin refrigeración'}")
    r = cliente.post(f"{API}/categorias", json={**datos, "idCategoria": "CAT-06", "nombre": "Otra"})
    caso.verificar("CN-05", "REQ-F01", "Existe CAT-06; registrar CAT-06 otra vez",
                   "HTTP 409 CODIGO_DUPLICADO (RN-05)", http(r))


def test_cn06_precio_descripcion_y_reposicion(cliente, caso):
    crear_categoria(cliente)
    crear_producto(cliente, "GOL-001", precio="2.50", stock=10)
    casos = [
        ("Nuevo precio 4.00", "patch", "productos/GOL-001/precio", {"nuevoPrecio": "4.00"}, "HTTP 200; precio 4.00",
         lambda j: f"precio {j['precioUnitario']:.2f}"),
        ("Nuevo precio 0", "patch", "productos/GOL-001/precio", {"nuevoPrecio": "0"}, "HTTP 422 VALIDACION", None),
        ("Reponer 5 unidades (stock 10)", "post", "productos/GOL-001/reposiciones", {"cantidad": 5}, "HTTP 200; stock 15",
         lambda j: f"stock {j['stockActual']}"),
        ("Reponer 0 unidades", "post", "productos/GOL-001/reposiciones", {"cantidad": 0}, "HTTP 422 VALIDACION", None),
        ("Nueva descripción de CAT-01", "patch", "categorias/CAT-01/descripcion", {"descripcion": "Tabletas y bombones"},
         "HTTP 200; Tabletas y bombones", lambda j: j["descripcion"]),
        ("Descripción de 256 caracteres", "patch", "categorias/CAT-01/descripcion", {"descripcion": "x" * 256},
         "HTTP 422 VALIDACION", None),
        ("Precio de un producto inexistente", "patch", "productos/GOL-999/precio", {"nuevoPrecio": "1.00"},
         "HTTP 404 PRODUCTO_NO_ENCONTRADO", None),
    ]
    for entrada, metodo, ruta, cuerpo, esperado, extra in casos:
        r = getattr(cliente, metodo)(f"{API}/{ruta}", json=cuerpo)
        obtenido = http(r) + (f"; {extra(r.json())}" if extra and r.status_code < 400 else "")
        caso.verificar("CN-06", "REQ-F01", entrada, esperado, obtenido)


def test_cn07_desactivar_y_reactivar(cliente, caso):
    crear_categoria(cliente)
    crear_producto(cliente, "GOL-001")
    for activo, texto in ((False, "inactivo"), (True, "activo")):
        r = cliente.patch(f"{API}/productos/GOL-001/estado", json={"activo": activo})
        visible = cliente.get(f"{API}/productos", params={"criterio": "GOL-001"}).json()["total"] == 1
        caso.verificar("CN-07", "REQ-F01", f"Cambiar GOL-001 a {texto}",
                       f"HTTP 200; {texto}; sigue en el catálogo",
                       f"{http(r)}; {'activo' if r.json().get('activo') else 'inactivo'}; "
                       f"{'sigue en el catálogo' if visible else 'no aparece'}")
