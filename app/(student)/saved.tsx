import { ScreenState } from '@/components/ui/ScreenState';

export default function SavedScreen() {
  return (
    <ScreenState
      mode="empty"
      title="Saved offline"
      message="No offline materials saved yet. Offline caching will be built in Sprint 2."
    />
  );
}
