/**
 * AddPositionWizardHost — mounts the guided placement wizard on desktop and
 * opens it on demand (starter guide, toolbar). Mobile owns its own instance in
 * MobileTabBar, which listens to the same event.
 */
import { useEffect, useState } from 'react';
import AddPositionWizard from './AddPositionWizard';
import { OPEN_ADD_POSITION_WIZARD } from '@/lib/addPositionWizardEvents';

export default function AddPositionWizardHost() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_ADD_POSITION_WIZARD, onOpen);
    return () => window.removeEventListener(OPEN_ADD_POSITION_WIZARD, onOpen);
  }, []);
  return <AddPositionWizard open={open} onClose={() => setOpen(false)} />;
}
