import { ChevronLeft } from 'lucide-react';
import controls from '../common/controls.module.css';

export function BackButton({ onBack }: { onBack: () => void }) {
  return (
    <button type="button" className={`${controls.button} ${controls.start}`} onClick={onBack}>
      <ChevronLeft size={16} />
      All settings
    </button>
  );
}
