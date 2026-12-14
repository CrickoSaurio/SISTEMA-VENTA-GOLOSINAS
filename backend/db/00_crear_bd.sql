-- =====================================================================
--  Sistema de Venta de Golosinas - 00: creación de la base de datos
--  Ejecutar como superusuario:
--      psql -U postgres -f db/00_crear_bd.sql
-- =====================================================================

DROP DATABASE IF EXISTS golosinas_db;
CREATE DATABASE golosinas_db
    WITH ENCODING 'UTF8'
         TEMPLATE template0;
