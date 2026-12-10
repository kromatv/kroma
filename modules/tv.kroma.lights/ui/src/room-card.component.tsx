import { useT } from '@kromatv/module-sdk';
import {
  Box,
  Button,
  Card,
  Divider,
  Field,
  IconButton,
  IconWell,
  Row,
  Select,
  Text,
} from '@kromatv/ui/kit';
import { Fragment, useState } from 'react';
import { type HueGroup, type Rule, useCinema, useRemoveRule } from './api.gen';
import { MomentDialog } from './moment-dialog.component';
import { lightOf, type Room } from './rooms';
import { EVENTS, effectText, momentIcon, momentName, type ViewingEvent } from './rule-text';

interface Lit {
  room: string;
  group: HueGroup;
}

/** One room: the Hue lights it drives and what they do at each moment of a title. */
export function RoomCard({
  room,
  groups,
  rules,
}: Readonly<{ room: Room; groups: readonly HueGroup[]; rules: readonly Rule[] }>) {
  const [light, setLight] = useState(() => lightOf(room.name, groups, rules));
  const group = groups.find((one) => one.id === light);

  return (
    <Card.Root elevated>
      <Card.Body>
        <Box gap={20}>
          <Row gap={16} align="center" wrap>
            <RoomName room={room} />
            <Box flex={1} minW={220} maxW={320}>
              <LightPicker groups={groups} light={light} onPick={setLight} />
            </Box>
          </Row>
          {group ? <Moments lit={{ room: room.name, group }} rules={rules} /> : null}
        </Box>
      </Card.Body>
    </Card.Root>
  );
}

function RoomName({ room }: Readonly<{ room: Room }>) {
  return (
    <Row flex={1} gap={14} align="center" minW={220}>
      <IconWell name="sofa" tone="accent" />
      <Box flex={1} gap={2}>
        <Text variant="cardTitle">{room.name}</Text>
        <Text variant="meta" color="textDim">
          {room.televisions.join(', ')}
        </Text>
      </Box>
    </Row>
  );
}

function LightPicker({
  groups,
  light,
  onPick,
}: Readonly<{ groups: readonly HueGroup[]; light: string; onPick: (light: string) => void }>) {
  const t = useT();
  return (
    <Field.Root label={t('lights.light')} size="sm">
      <Select.Root
        label={t('lights.light')}
        placeholder={t('lights.pickLight')}
        value={light}
        onValueChange={onPick}
      >
        <Select.Trigger size="sm" block />
        {groups.map((one) => (
          <Select.Item key={one.id} value={one.id} label={one.name} />
        ))}
      </Select.Root>
    </Field.Root>
  );
}

function Moments({ lit, rules }: Readonly<{ lit: Lit; rules: readonly Rule[] }>) {
  const [editing, setEditing] = useState<ViewingEvent>();

  return (
    <>
      {rules.length === 0 ? <CinemaOffer lit={lit} /> : null}
      <Box>
        {EVENTS.map((event, index) => (
          <Fragment key={event}>
            {index > 0 ? <Divider /> : null}
            <MomentRow
              event={event}
              rules={rules.filter((rule) => rule.event === event)}
              onSet={() => setEditing(event)}
            />
          </Fragment>
        ))}
      </Box>
      {rules.length > 0 ? <CinemaAgain lit={lit} /> : null}
      {editing ? (
        <MomentDialog
          moment={{ ...lit, event: editing }}
          current={rules.filter((rule) => rule.event === editing)}
          onClose={() => setEditing(undefined)}
        />
      ) : null}
    </>
  );
}

function useCinemaFor(lit: Lit) {
  const cinema = useCinema();
  const apply = () => {
    void cinema.run({ room: lit.room, light: lit.group.id, lightName: lit.group.name });
  };
  return { apply, busy: cinema.busy };
}

function CinemaOffer({ lit }: Readonly<{ lit: Lit }>) {
  const t = useT();
  const cinema = useCinemaFor(lit);

  return (
    <Row gap={16} p={18} radius="lg" bg="accent/8" border="accent/20" align="center" wrap>
      <IconWell name="movie" tone="accent" />
      <Box flex={1} gap={4} minW={200}>
        <Text variant="cardTitle">{t('lights.cinemaTitle')}</Text>
        <Text variant="meta" color="textMuted">
          {t('lights.cinemaHint')}
        </Text>
      </Box>
      <Button
        label={t('lights.useCinema')}
        icon="sparkles"
        size="sm"
        onPress={cinema.apply}
        disabled={cinema.busy}
      />
    </Row>
  );
}

function CinemaAgain({ lit }: Readonly<{ lit: Lit }>) {
  const t = useT();
  const cinema = useCinemaFor(lit);

  return (
    <Box align="flex-start">
      <Button
        label={t('lights.cinemaAgain')}
        icon="movie"
        variant="ghost"
        size="sm"
        onPress={cinema.apply}
        disabled={cinema.busy}
      />
    </Box>
  );
}

function MomentRow({
  event,
  rules,
  onSet,
}: Readonly<{ event: ViewingEvent; rules: readonly Rule[]; onSet: () => void }>) {
  const t = useT();

  return (
    <Row gap={14} py={12} align="center" wrap>
      <IconWell name={momentIcon(event)} size="xs" tone={rules.length > 0 ? 'accent' : 'neutral'} />
      <Box w={150}>
        <Text variant="label">{momentName(t, event)}</Text>
      </Box>
      <Box flex={1} gap={6} minW={180}>
        <Effects rules={rules} />
      </Box>
      <Button
        label={t('lights.setMoment')}
        icon={rules.length > 0 ? 'pencil' : 'plus'}
        variant="ghost"
        size="sm"
        onPress={onSet}
      />
    </Row>
  );
}

function Effects({ rules }: Readonly<{ rules: readonly Rule[] }>) {
  const t = useT();
  if (rules.length === 0) {
    return (
      <Text variant="meta" color="textDim">
        {t('lights.nothingChanges')}
      </Text>
    );
  }
  return rules.map((rule) => <RuleLine key={rule.id} rule={rule} />);
}

function RuleLine({ rule }: Readonly<{ rule: Rule }>) {
  const t = useT();
  const remove = useRemoveRule();

  return (
    <Row gap={8} align="center">
      <Box flex={1}>
        <Text variant="meta">{effectText(t, rule)}</Text>
      </Box>
      <IconButton
        control="sm"
        radius="sm"
        variant="ghost"
        icon="trash"
        label={t('lights.removeRule')}
        onPress={() => void remove.run({ id: rule.id })}
        disabled={remove.busy}
      />
    </Row>
  );
}
