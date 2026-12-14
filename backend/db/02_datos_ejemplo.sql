-- =====================================================================
--  Sistema de Venta de Golosinas - 02: datos de ejemplo (opcional)
--      psql -U postgres -d golosinas_db -f db/02_datos_ejemplo.sql
-- =====================================================================
SET search_path TO golosinas, public;

INSERT INTO categoria (id_categoria, nombre, descripcion, requiere_refrigeracion) VALUES
    ('CAT-01', 'Chocolates', 'Golosinas a base de cacao', FALSE),
    ('CAT-02', 'Gomitas',    'Gomitas y caramelos de goma', FALSE),
    ('CAT-03', 'Caramelos',  'Caramelos duros y blandos', FALSE),
    ('CAT-04', 'Galletas',   'Galletas dulces y rellenas', FALSE),
    ('CAT-05', 'Helados',    'Productos que requieren frío', TRUE);

INSERT INTO producto (id_producto, nombre, id_categoria, precio_unitario, stock_actual, stock_minimo, activo) VALUES
    ('GOL-001', 'Chocolate con leche 30 g',      'CAT-01',  3.00, 120, 20, TRUE),
    ('GOL-002', 'Bombón relleno de maní',        'CAT-01',  1.50,   9,  5, TRUE),
    ('GOL-003', 'Gomitas ácidas 100 g',          'CAT-02',  6.50,  45, 10, FALSE),
    ('GOL-004', 'Ositos de goma 250 g',          'CAT-02', 12.00,  60, 15, TRUE),
    ('GOL-005', 'Caramelo de leche (bolsa x50)', 'CAT-03', 18.00,  30,  8, TRUE),
    ('GOL-006', 'Chupetín de frutilla',          'CAT-03',  1.00,   0, 25, TRUE),
    ('GOL-007', 'Galletas de chocolate 6 un.',   'CAT-04',  5.50,  80, 20, TRUE),
    ('GOL-008', 'Galletas de vainilla rellenas', 'CAT-04',  4.00,  18, 20, TRUE),
    ('GOL-009', 'Helado de paleta de frutilla',  'CAT-05',  4.50,  40, 10, TRUE),
    ('GOL-010', 'Caja de bombones surtidos',     'CAT-01', 85.00,  25,  5, TRUE);
