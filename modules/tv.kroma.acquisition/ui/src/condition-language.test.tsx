// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ConditionLanguage } from './condition-language.component';
import { fieldOf, fill, onStage, openSelect, pick } from './stage.fixture';

function openLanguage(value: string) {
  const picked: string[] = [];
  onStage(<ConditionLanguage label="Audio" value={value} onPick={(next) => picked.push(next)} />);
  return picked;
}

describe('the language of a condition', () => {
  it('is one of the known ones, or another tag', () => {
    openLanguage('fr-CA');

    expect(openSelect('Audio')).toEqual([
      'acq.langOriginal',
      'acq.langVff',
      'acq.langVfq',
      'acq.langFrench',
      'acq.langEnglish',
      'acq.langOther',
    ]);
    expect(screen.queryByLabelText('acq.conditionTag')).toBeNull();
  });

  it('becomes the one picked', () => {
    const picked = openLanguage('fr-CA');

    pick('Audio', 'acq.langOriginal');

    expect(picked).toEqual(['original']);
  });

  it('is typed as a tag when the list does not hold it', () => {
    const picked = openLanguage('pt');
    expect(fieldOf('acq.conditionTag').value).toBe('pt');

    fill('acq.conditionTag', 'pt-BR');

    expect(picked).toEqual(['pt-BR']);
  });
});
