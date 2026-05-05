import React from 'react';
                    import { useDashboardStore } from './state/useDashboardStore';

                    export default function App() {
                      const selected = useDashboardStore((s) => s.selected);
                      return <main><h1>财务对账前端</h1><p>Selected: {selected || 'none'}</p></main>;
                    }
