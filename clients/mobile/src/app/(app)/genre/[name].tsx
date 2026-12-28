import { genreOfSegment } from '@kromatv/core';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { titleFilterOf } from '#mobile/lib/home-filter';
import { routeParam } from '#mobile/lib/nav';
import { GenreScreen } from '#mobile/screens/genre-screen.component';

export default function GenreRoute() {
  const params = useLocalSearchParams<{ name?: string; kind?: string }>();
  const name = routeParam(params.name);
  if (!name) {
    return <Redirect href="/" />;
  }
  return (
    <GenreScreen
      genre={genreOfSegment(decodeURIComponent(name))}
      kind={titleFilterOf(params.kind)}
    />
  );
}
