#!/usr/bin/env bash
# Ejecuta todas las pruebas de la sección 6 y deja los reportes en reportes/
set -e
cd "$(dirname "$0")"
export GOLOSINAS_REPETICIONES="${1:-30}"
rm -rf reportes
python3 -m pytest --cov=app --cov-branch --cov-report=term --cov-report=html:reportes/cobertura \
    --junitxml=reportes/junit.xml --html=reportes/reporte_pruebas.html --self-contained-html
echo "Reportes generados en reportes/"
