import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Candy, Package, Receipt, ShoppingCart, Tags } from 'lucide-react';
import { formatDateTime } from '@/utils/format';

const NAV_ITEMS = [
  { to: '/', label: 'Punto de venta', Icon: ShoppingCart, end: true },
  { to: '/productos', label: 'Productos', Icon: Package, end: false },
  { to: '/categorias', label: 'Categorías', Icon: Tags, end: false },
  { to: '/historial', label: 'Historial de ventas', Icon: Receipt, end: false },
] as const;

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Punto de venta',
  '/productos': 'Catálogo de productos',
  '/categorias': 'Categorías',
  '/historial': 'Historial de ventas',
};

export default function AppLayout() {
  const location = useLocation();
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const interval = setInterval(() => {
      setNow(new Date());
    }, 15000);
    return () => clearInterval(interval);
  }, []);

  const screenTitle = ROUTE_TITLES[location.pathname] ?? 'Punto de venta';

  return (
    <div className="flex min-h-screen w-full bg-[#F9FAFB] text-[#111827]">
      {/* Barra lateral izquierda de 240 px */}
      <aside className="flex w-[240px] shrink-0 flex-col border-r border-[#E5E7EB] bg-white">
        <div className="flex h-16 items-center gap-3 border-b border-[#E5E7EB] px-5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E8457A] text-white shadow-xs">
            <Candy className="h-5 w-5" aria-hidden="true" />
          </div>
          <span className="text-base font-bold tracking-tight text-[#111827]">
            Golosinas POS
          </span>
        </div>

        <nav aria-label="Navegación principal" className="flex-1 px-3 py-4">
          <ul className="flex flex-col gap-1">
            {NAV_ITEMS.map(({ to, label, Icon, end }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[#E8457A] text-white shadow-xs'
                        : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </aside>

      {/* Columna principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Barra superior */}
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-[#E5E7EB] bg-white px-6">
          <h1 className="text-xl font-semibold text-[#111827]">{screenTitle}</h1>
          <time
            dateTime={now.toISOString()}
            className="text-sm font-medium text-[#6B7280] tabular-nums"
          >
            {formatDateTime(now)}
          </time>
        </header>

        {/* Área de contenido */}
        <main className="flex-1 overflow-y-auto p-6">
          <div className="mx-auto w-full max-w-[1200px]">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
