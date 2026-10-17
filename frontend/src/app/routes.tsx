import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { DashboardPage } from '../pages/DashboardPage';
import { UploadPage } from '../pages/UploadPage';
import { DatasetsPage } from '../pages/DatasetsPage';
import { DatasetDetailPage } from '../pages/DatasetDetailPage';
import { PipelineRunsPage } from '../pages/PipelineRunsPage';
import { DataQualityPage } from '../pages/DataQualityPage';
import { IntegrationsPage } from '../pages/IntegrationsPage';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'upload', element: <UploadPage /> },
      { path: 'datasets', element: <DatasetsPage /> },
      { path: 'datasets/:datasetId', element: <DatasetDetailPage /> },
      { path: 'runs', element: <PipelineRunsPage /> },
      { path: 'quality', element: <DataQualityPage /> },
      { path: 'integrations', element: <IntegrationsPage /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);
