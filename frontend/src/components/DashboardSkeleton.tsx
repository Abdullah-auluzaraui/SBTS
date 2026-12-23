import React from 'react';
import { Skeleton, Surface } from './ui';

/** Shown while a session or a screen loads. Has no data hooks, so it opens no connection. */
const DashboardSkeleton: React.FC = () => (
  <div className="flex-1">
    <div className="h-16 bg-white border-b border-slate-200" />
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
      <Surface><Skeleton rows={6} /></Surface>
    </div>
  </div>
);

export default DashboardSkeleton;
