"""Reglas monetarias: redondeo (RN-09) y tramos de descuento (RN-04)."""

from decimal import ROUND_HALF_UP, Decimal

CERO = Decimal("0.00")
CENTAVO = Decimal("0.01")

LIMITE_TRAMO_3 = Decimal("2000.00")  # mayor que este monto: 3 %
LIMITE_TRAMO_6 = Decimal("5000.00")  # mayor que este monto: 6 %
PORCENTAJE_0 = Decimal("0.00")
PORCENTAJE_3 = Decimal("0.03")
PORCENTAJE_6 = Decimal("0.06")


def redondear(monto: Decimal) -> Decimal:
    """Redondea al centavo más cercano, con las mitades hacia arriba (RN-09)."""
    return monto.quantize(CENTAVO, rounding=ROUND_HALF_UP)
