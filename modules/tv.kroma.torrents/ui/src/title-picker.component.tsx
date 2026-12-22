import { Box } from '@kromatv/ui/kit';
import { useState } from 'react';
import { CandidateList } from './candidate-list.component';
import { CandidateSearch } from './candidate-search.component';
import type { MatchCandidateView } from './schemas';
import { useTitleCandidates } from './use-title-candidates.hook';

interface TitlePickerProps {
  initialQuery: string;
  kind: string;
  year: number | null;
  onPick: (candidate: MatchCandidateView) => void;
}

/** Chooses which title a torrent is for, searching `initialQuery` at once.
 *  `kind` `movie` narrows to films, anything else to shows. */
export function TitlePicker({ initialQuery, kind, year, onPick }: Readonly<TitlePickerProps>) {
  const [words, setWords] = useState(initialQuery);
  const { searching, candidates, search } = useTitleCandidates(initialQuery, kind, year);
  return (
    <Box gap={10}>
      <CandidateSearch
        words={words}
        onWordsChange={setWords}
        searching={searching}
        onSearch={() => search(words)}
        hideLabel
      />
      <CandidateList searching={searching} candidates={candidates} maxH={320} onPick={onPick} />
    </Box>
  );
}
