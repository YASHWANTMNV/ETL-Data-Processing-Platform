import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { DashboardPage } from '../pages/DashboardPage';
import { UploadPage } from '../pages/UploadPage';
import { DatasetsPage } from '../pages/DatasetsPage';
import { PipelinesPage } from '../pages/PipelinesPage';
import { ProcessingPage } from '../pages/ProcessingPage';
import { ReportsPage } from '../pages/ReportsPage';
import { DataProfilingPage } from '../pages/DataProfilingPage';
import { QualityRulesPage } from '../pages/QualityRulesPage';
import { QualityDashboardPage } from '../pages/QualityDashboardPage';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'upload', element: <UploadPage /> },
      { path: 'datasets', element: <DatasetsPage /> },
      { path: 'pipelines', element: <PipelinesPage /> },
      { path: 'processing', element: <ProcessingPage /> },
      { path: 'profiling', element: <DataProfilingPage /> },
      { path: 'quality-rules', element: <QualityRulesPage /> },
      { path: 'quality-dashboard', element: <QualityDashboardPage /> },
      { path: 'reports', element: <ReportsPage /> },
      // Aliases and fallbacks for backward compatibility
      { path: 'runs', element: <Navigate to="/processing" replace /> },
      { path: 'quality', element: <Navigate to="/reports" replace /> },
      { path: 'integrations', element: <Navigate to="/reports" replace /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);
