import { useNavigate } from 'react-router-dom';
import Bell from './Bell';
import Help from './guide/Help';
import SearchBox from './SearchBox';
import { BarButton } from './ui/Bar';
import { BackIcon, ForwardIcon } from './ui/icons';

export default function TopBar({
  solid,
  trail,
}: {
  solid: boolean;
  /** Whether there is a page to go to on either side */
  trail: { back: boolean; forward: boolean };
}) {
  const navigate = useNavigate();

  return (
    <header
      // Stops short of the scrollbar, which belongs to the page below.
      className={`absolute left-0 right-[10px] top-0 z-30 flex h-16 items-center justify-between gap-4 px-8 transition-colors duration-200 ${solid ? 'bg-paper' : ''}`}
    >
      <div className="-ms-2.5 flex gap-1">
        <BarButton
          icon={BackIcon}
          label="Back"
          keys="Esc"
          disabled={!trail.back}
          onClick={() => navigate(-1)}
        />
        <BarButton
          icon={ForwardIcon}
          label="Forward"
          keys="Alt + →"
          disabled={!trail.forward}
          onClick={() => navigate(1)}
        />
      </div>
      <div className="flex items-center gap-2">
        <Help />
        <Bell />
        <SearchBox />
      </div>
    </header>
  );
}
