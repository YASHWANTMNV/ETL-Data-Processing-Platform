import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { DashboardPage } from '../pages/DashboardPage';
import { DatasetsPage } from '../pages/DatasetsPage';
import { PipelinesPage } from '../pages/PipelinesPage';
import { ProcessingPage } from '../pages/ProcessingPage';
import { ReportsPage } from '../pages/ReportsPage';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'datasets', element: <DatasetsPage /> },
      { path: 'pipelines', element: <PipelinesPage /> },
      { path: 'processing', element: <ProcessingPage /> },
      { path: 'reports', element: <ReportsPage /> },
      // Aliases and fallbacks for backward compatibility
      { path: 'upload', element: <Navigate to="/datasets" replace /> },
      { path: 'runs', element: <Navigate to="/processing" replace /> },
      { path: 'quality', element: <Navigate to="/reports" replace /> },
      { path: 'integrations', element: <Navigate to="/reports" replace /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);
