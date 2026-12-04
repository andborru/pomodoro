import { Timer } from '../components/Timer';
import { TaskList } from '../components/TaskList';
import { useUiStore } from '../store/useUiStore';

export function MainPage() {
  const zenMode = useUiStore((s) => s.zenMode);

  return (
    <div
      className={`mx-auto flex w-full flex-col items-center gap-6 px-4 pb-8 sm:px-6 ${
        zenMode ? 'pt-4' : 'pt-2 sm:pt-6'
      }`}
    >
      <div className="flex w-full max-w-md justify-center lg:max-w-none lg:flex-1">
        <Timer />
      </div>
      {!zenMode && (
        <div className="w-full max-w-md lg:max-w-xl">
          <TaskList />
        </div>
      )}
    </div>
  );
}
