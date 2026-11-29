import { type ReactNode, useState } from 'react';
import { useWindowDimensions } from 'react-native';

import { Badge } from '#ui/components/atoms/badge';

import { Box } from '#ui/components/atoms/box';

import { Button } from '#ui/components/atoms/button';

import { Text } from '#ui/components/atoms/text';

import { ChoiceList } from '#ui/components/molecules/choice-list';

import { Field } from '#ui/components/molecules/field';

import { Dialog } from '#ui/components/organisms/dialog/dialog.component';

import { Drawer, type DrawerRootProps } from './drawer.component';

export type DemoProps = Omit<DrawerRootProps, 'open' | 'onClose' | 'children'>;

export const LONG_LIST = Array.from({ length: 24 }, (_, i) => `tv.kroma.module${i}`);

export function Demo({
  body,
  trigger,
  ...props
}: Readonly<DemoProps & { body: (close: () => void) => ReactNode; trigger?: string }>) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <Box>
      <Button
        variant="glass"
        label={trigger ?? `Open ${props.side ?? 'end'} drawer`}
        onPress={() => setOpen(true)}
      />
      <Drawer.Root {...props} open={open} onClose={close}>
        {body(close)}
      </Drawer.Root>
    </Box>
  );
}

export function TitledHeader({
  title,
  subtitle,
  closes = true,
}: Readonly<{ title: string; subtitle: string; closes?: boolean }>) {
  return (
    <>
      <Box row between gap={12}>
        <Text variant="h2">{title}</Text>
        {closes ? <Drawer.Close /> : null}
      </Box>
      <Text color="textMuted" mt={4}>
        {subtitle}
      </Text>
    </>
  );
}

export function Placeholder({ height }: Readonly<{ height?: number }>) {
  return <Box flex={height === undefined} h={height} minH={160} radius="xl" bg="tint/5" />;
}

const DELIVERY_TIMES = [
  {
    value: 'asap',
    label: 'Standard delivery',
    hint: '25-35 min · Driver assigned now',
    badge: 'Fastest',
  },
  { value: '5-00', label: '5:00 PM - 5:15 PM', hint: 'Prep starts at 4:45 PM' },
  { value: '5-30', label: '5:30 PM - 5:45 PM', hint: "Good if you're heading home" },
  { value: '6-00', label: '6:00 PM - 6:15 PM', hint: 'Most popular · High demand' },
  { value: '6-30', label: '6:30 PM - 6:45 PM', hint: 'Last slot before kitchen closes' },
] as const;

function DeliverySlots({
  time,
  onTimeChange,
}: Readonly<{ time: string; onTimeChange: (next: string) => void }>) {
  return (
    <ChoiceList.Root label="Delivery time" value={time} onValueChange={onTimeChange}>
      {DELIVERY_TIMES.map((slot) => (
        <ChoiceList.Item key={slot.value} value={slot.value}>
          <Box row align="center" gap={8}>
            <ChoiceList.Label>{slot.label}</ChoiceList.Label>
            {'badge' in slot ? <Badge tone="neutral">{slot.badge}</Badge> : null}
          </Box>
          <ChoiceList.Hint>{slot.hint}</ChoiceList.Hint>
        </ChoiceList.Item>
      ))}
    </ChoiceList.Root>
  );
}

export function DeliveryTime() {
  const [open, setOpen] = useState(false);
  const [time, setTime] = useState('asap');
  const [confirmed, setConfirmed] = useState<string | null>(null);
  const close = () => setOpen(false);
  const confirm = () => {
    setConfirmed(DELIVERY_TIMES.find((slot) => slot.value === time)?.label ?? null);
    close();
  };
  return (
    <Box gap={12}>
      <Button variant="glass" label="Open Drawer" onPress={() => setOpen(true)} />
      {confirmed ? <Text color="textMuted">Delivery time confirmed: {confirmed}</Text> : null}
      <Drawer.Root open={open} onClose={close} side="bottom" title="Pick a delivery time">
        <Drawer.Header>
          <TitledHeader
            title="Pick a delivery time"
            subtitle="We'll prepare your order as soon as possible."
          />
        </Drawer.Header>
        <DeliverySlots time={time} onTimeChange={setTime} />
        <Drawer.Footer>
          <StackedActions confirm="Confirm Delivery Time" onConfirm={confirm} onCancel={close} />
        </Drawer.Footer>
      </Drawer.Root>
    </Box>
  );
}

export function StackedActions({
  confirm,
  onConfirm,
  cancel = 'Cancel',
  onCancel,
}: Readonly<{ confirm: string; onConfirm: () => void; cancel?: string; onCancel: () => void }>) {
  return (
    <Box gap={8}>
      <Button block label={confirm} onPress={onConfirm} />
      <Button block variant="outline" label={cancel} onPress={onCancel} />
    </Box>
  );
}

function ProfileForm({ onSave }: Readonly<{ onSave: () => void }>) {
  return (
    <>
      <Field.Root label="Email" defaultValue="shadcn@example.com">
        <Field.Input type="email" />
      </Field.Root>
      <Field.Root label="Username" defaultValue="@shadcn" />
      <Button block label="Save changes" onPress={onSave} />
    </>
  );
}

const DESKTOP = 768;

export function ResponsiveProfile() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const desktop = useWindowDimensions().width >= DESKTOP;
  const subtitle = "Make changes to your profile here. Click save when you're done.";
  return (
    <Box>
      <Button variant="outline" label="Edit Profile" onPress={() => setOpen(true)} />
      {desktop ? (
        <Dialog.Root
          open={open}
          onClose={close}
          width="sm"
          title="Edit profile"
          description={subtitle}
        >
          <ProfileForm onSave={close} />
        </Dialog.Root>
      ) : (
        <Drawer.Root open={open} onClose={close} side="bottom" title="Edit profile">
          <Drawer.Header>
            <TitledHeader title="Edit profile" subtitle={subtitle} />
          </Drawer.Header>
          <ProfileForm onSave={close} />
        </Drawer.Root>
      )}
    </Box>
  );
}
