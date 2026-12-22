import type { ItemId } from '@kromatv/client/media';
import { useCast } from '@kromatv/ui';
import { useNavigate } from '@tanstack/react-router';

/** Plays an item on the television the viewer is driving, or here. */
export function usePlayTitle(): (id: ItemId) => void {
  const navigate = useNavigate();
  const { active, playOn } = useCast();
  return (id) => {
    if (active) {
      void playOn(active.id, id);
      return;
    }
    void navigate({ to: '/watch/$id', params: { id } });
  };
}
