import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom';
import AppLayout from '@/components/layout/AppLayout';
import { ToastProvider } from '@/components/ui/Toast';
import CategoriasPage from '@/pages/CategoriasPage';
import HistorialVentasPage from '@/pages/HistorialVentasPage';
import ProductosPage from '@/pages/ProductosPage';
import PuntoDeVentaPage from '@/pages/PuntoDeVentaPage';

const router = createBrowserRouter(
  [
    {
      path: '/',
      element: <AppLayout />,
      children: [
        { index: true, element: <PuntoDeVentaPage /> },
        { path: 'productos', element: <ProductosPage /> },
        { path: 'categorias', element: <CategoriasPage /> },
        { path: 'historial', element: <HistorialVentasPage /> },
        { path: '*', element: <Navigate to="/" replace /> },
      ],
    },
  ],
  {
    basename: import.meta.env.BASE_URL,
  },
);

export default function App() {
  return (
    <ToastProvider>
      <RouterProvider router={router} />
    </ToastProvider>
  );
}
