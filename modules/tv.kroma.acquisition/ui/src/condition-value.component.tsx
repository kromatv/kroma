import { useT } from '@kromatv/module-sdk';
import { Box, Row } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { Choice, Count, Entry } from './condition-fields.component';
import { ConditionLanguage } from './condition-language.component';
import {
  AudioCodec,
  type Condition,
  type ConditionType,
  HdrFormat,
  IndexerFlag,
  ReleaseType,
  Resolution,
  Source,
  VideoCodec,
} from './rules-schemas';

const VALUE_W = 210;

type Of<Type extends ConditionType> = { [One in Type]: Extract<Condition, { type: One }> }[Type];

type ValueProps<One extends Condition> = Readonly<{
  condition: One;
  onChange: (next: Condition) => void;
}>;

type ValueEditor<Type extends ConditionType> = (props: ValueProps<Of<Type>>) => ReactNode;

type PatternType = 'releaseTitle' | 'releaseGroup' | 'edition';
type ListedType = 'source' | 'resolution' | 'videoCodec' | 'indexerFlag' | 'releaseType';

function PatternValue({ condition, onChange }: ValueProps<Of<PatternType>>) {
  const t = useT();
  return (
    <Box flex minW={220}>
      <Entry
        label={t('acq.conditionPattern')}
        placeholder="VFF|TRUEFRENCH"
        value={condition.pattern}
        onPick={(pattern) => onChange({ ...condition, pattern })}
      />
    </Box>
  );
}

function LanguageValue({ condition, onChange }: ValueProps<Of<'language' | 'subtitle'>>) {
  const t = useT();
  return (
    <ConditionLanguage
      key={condition.type}
      label={t(`acq.condition.${condition.type}`)}
      value={condition.value}
      onPick={(value) => onChange({ ...condition, value })}
    />
  );
}

function listed<One extends Of<ListedType>>(options: readonly One['value'][], labels?: string) {
  return function ListedValue({ condition, onChange }: ValueProps<One>) {
    const t = useT();
    const pick = (value: One['value'] | null) => {
      if (value) {
        const next: One = { ...condition, value };
        onChange(next);
      }
    };
    return (
      <Box w={VALUE_W}>
        <Choice
          label={t('acq.conditionValue')}
          options={options}
          value={condition.value}
          labelOf={labels ? (option) => t(`${labels}.${option}`) : undefined}
          onPick={pick}
        />
      </Box>
    );
  };
}

function HdrValue({ condition, onChange }: ValueProps<Of<'hdr'>>) {
  const t = useT();
  return (
    <Box w={VALUE_W}>
      <Choice
        label={t('acq.conditionValue')}
        anyLabel={t('acq.anyHdr')}
        options={HdrFormat.options}
        value={condition.value}
        onPick={(value) => onChange({ ...condition, value })}
      />
    </Box>
  );
}

function AudioValue({ condition, onChange }: ValueProps<Of<'audio'>>) {
  const t = useT();
  return (
    <Row wrap gap={10} align="flex-end">
      <Box w={170}>
        <Choice
          label={t('acq.conditionAudioCodec')}
          anyLabel={t('acq.anyValue')}
          options={AudioCodec.options}
          value={condition.codec}
          onPick={(codec) => onChange({ ...condition, codec })}
        />
      </Box>
      <Box w={130}>
        <Count
          label={t('acq.conditionMinChannels')}
          placeholder="6"
          value={condition.minChannels}
          onPick={(minChannels) => onChange({ ...condition, minChannels })}
        />
      </Box>
    </Row>
  );
}

interface Bound<Field extends string> {
  field: Field;
  label: string;
  placeholder: string;
}

type Bounded<Field extends string> = Condition & Record<Field, number | null>;

function bounded<Field extends string>(w: number, bounds: readonly Bound<Field>[]) {
  return function BoundedValue({ condition, onChange }: ValueProps<Bounded<Field>>) {
    const t = useT();
    return (
      <Row wrap gap={10} align="flex-end">
        {bounds.map(({ field, label, placeholder }) => (
          <Box key={field} w={w}>
            <Count
              label={t(label)}
              placeholder={placeholder}
              value={condition[field]}
              onPick={(value) => onChange({ ...condition, [field]: value })}
            />
          </Box>
        ))}
      </Row>
    );
  };
}

const EDITORS: { [Type in ConditionType]: ValueEditor<Type> } = {
  releaseTitle: PatternValue,
  releaseGroup: PatternValue,
  edition: PatternValue,
  language: LanguageValue,
  subtitle: LanguageValue,
  source: listed(Source.options),
  resolution: listed(Resolution.options),
  videoCodec: listed(VideoCodec.options),
  hdr: HdrValue,
  audio: AudioValue,
  size: bounded(140, [
    { field: 'minGb', label: 'acq.conditionMinGb', placeholder: '0' },
    { field: 'maxGb', label: 'acq.conditionMaxGb', placeholder: '80' },
  ]),
  indexerFlag: listed(IndexerFlag.options, 'acq.flag'),
  releaseType: listed(ReleaseType.options, 'acq.releaseType'),
  year: bounded(120, [
    { field: 'min', label: 'acq.conditionMinYear', placeholder: '2010' },
    { field: 'max', label: 'acq.conditionMaxYear', placeholder: '2026' },
  ]),
};

/** The fields a condition of this type is written with. */
export function ConditionValue<Type extends ConditionType>({
  condition,
  onChange,
}: ValueProps<Of<Type>>) {
  const type: Type = condition.type;
  const Editor: ValueEditor<Type> = EDITORS[type];
  return <Editor condition={condition} onChange={onChange} />;
}
