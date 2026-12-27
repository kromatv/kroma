import { Redirect, useLocalSearchParams } from 'expo-router';
import { NoAnswer } from '#mobile/components/no-answer.component';
import { RoomGoneScreen } from '#mobile/screens/room-gone-screen.component';
import { keyParam, playerInRoom, roomParam } from '#mobile/lib/room-routes';
import { useEnteredRoom } from '#mobile/lib/use-entered-room.hook';

export default function TogetherRoute() {
  const link = useLocalSearchParams<{ roomId?: string; key?: string }>();
  const entered = useEnteredRoom(roomParam(link.roomId), keyParam(link.key));
  if (entered.data === undefined) {
    return <NoAnswer lookups={[entered]} />;
  }
  return entered.data ? <Redirect href={playerInRoom(entered.data)} /> : <RoomGoneScreen />;
}
