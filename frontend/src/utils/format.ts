export function formatCurrency(amount: number): string {
  const isNegative = amount < 0;
  const abs = Math.abs(amount);
  const fixed = abs.toFixed(2);
  const [intPart, decPart] = fixed.split('.');
  const withThousands = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const formatted = `Bs ${withThousands},${decPart}`;
  return isNegative ? `-${formatted}` : formatted;
}

export function formatDateTime(value: string | Date): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) {
    return typeof value === 'string' ? value : '';
  }
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} ${hours}:${minutes}`;
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface CalculoDescuento {
  porcentajeDescuento: number;
  descuentoAplicado: number;
  totalFinal: number;
  faltanteProximoTramo?: {
    monto: number;
    porcentaje: number;
  };
}

export function calcularDescuento(subtotalRaw: number): CalculoDescuento {
  const subtotal = roundCurrency(subtotalRaw);
  let porcentajeDescuento = 0;
  let faltanteProximoTramo: { monto: number; porcentaje: number } | undefined;

  if (subtotal > 5000) {
    porcentajeDescuento = 6;
  } else if (subtotal > 2000) {
    porcentajeDescuento = 3;
    faltanteProximoTramo = {
      monto: roundCurrency(5000.01 - subtotal),
      porcentaje: 6,
    };
  } else {
    porcentajeDescuento = 0;
    if (subtotal > 0) {
      faltanteProximoTramo = {
        monto: roundCurrency(2000.01 - subtotal),
        porcentaje: 3,
      };
    }
  }

  const descuentoAplicado = roundCurrency(subtotal * (porcentajeDescuento / 100));
  const totalFinal = roundCurrency(subtotal - descuentoAplicado);

  return {
    porcentajeDescuento,
    descuentoAplicado,
    totalFinal,
    faltanteProximoTramo,
  };
}
