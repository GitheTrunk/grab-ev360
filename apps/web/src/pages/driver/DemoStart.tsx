// http://localhost:5173/demo signs Sok Dara in at once, for a presentation. Only on a local server: a real driver signs in at /app.
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LoadState } from '@/components/ui/LoadState';
import { enter } from '@/features/onboarding/enter';

export const DEMO_DRIVER = 'drv_test_dara';

export default function DemoStart() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  const open = () => { setError(null); enter(DEMO_DRIVER).then(() => navigate('/driver', { replace: true }), (e: Error) => setError(e.message)); };
  useEffect(() => { if (!started.current) { started.current = true; open(); } });
  return <LoadState error={error} retry={open} />;
}
