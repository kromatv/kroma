import { useT } from '@kromatv/ui';
import {
  Box,
  Button,
  FocusRegion,
  FocusScope,
  fontSizes,
  IconButton,
  Logo,
  styles,
  Text,
  useFocusNav,
  Veil,
} from '@kromatv/ui/kit';
import { type Installation, useInstallation } from './installation.hook';
import { InstallerScene } from './installer-scene.component';
import type { AppsPlace, InstallerHost, InstallerPictures, Mood } from './types';

export interface InstallerProps {
  host: InstallerHost;
  pictures: InstallerPictures;
  place: AppsPlace;
}

const SHADE = 'linear-gradient(90deg, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0) 62%)';

const MOODS: Readonly<Record<Installation, Mood>> = {
  waiting: 'hello',
  running: 'busy',
  installed: 'ready',
  addedToSteam: 'ready',
  missingInSteam: 'ready',
  refused: 'hello',
  failed: 'hello',
};

/** KROMA's own installer, the whole of its window. */
export function Installer(props: Readonly<InstallerProps>) {
  const { installation, start } = useInstallation(props.host.install);
  return (
    <FocusScope entryKey={installation}>
      <InstallerPanel {...props} installation={installation} onInstall={() => void start()} />
    </FocusScope>
  );
}

function CloseButton({ onPress }: Readonly<{ onPress: () => void }>) {
  const t = useT();
  return (
    <Box absolute top={16} end={16}>
      <IconButton
        icon="x"
        variant="ghost"
        diameter={36}
        glyph={18}
        label={t('common.close')}
        onPress={onPress}
      />
    </Box>
  );
}

interface PanelProps extends InstallerProps {
  installation: Installation;
  onInstall: () => void;
}

function InstallerPanel({ host, pictures, place, installation, onInstall }: Readonly<PanelProps>) {
  const close = () => host.finish('close');
  const isRunning = installation === 'running';
  useFocusNav({ onBack: isRunning ? undefined : close });
  return (
    <Box fill bg="black">
      <InstallerScene mood={MOODS[installation]} pictures={pictures} />
      <Veil ramp={SHADE} />
      <Box fill px={52} pt={44} pb={48} justify="space-between" align="flex-start">
        <Logo size={26} />
        <Box gap={30} align="flex-start">
          <Words installation={installation} place={place} />
          <Actions installation={installation} host={host} onInstall={onInstall} />
        </Box>
      </Box>
      {isRunning ? null : <CloseButton onPress={close} />}
    </Box>
  );
}

const PLACES = {
  startMenu: 'installer.inStartMenu',
  applicationsMenu: 'installer.inApplicationsMenu',
  applicationsFolder: 'installer.inApplicationsFolder',
} as const;

function useWords(installation: Installation, place: AppsPlace) {
  const t = useT();
  switch (installation) {
    case 'waiting':
      return { title: t('installer.line') };
    case 'running':
      return { title: t('installer.running') };
    case 'installed':
      return { title: t('installer.ready'), note: t(PLACES[place]) };
    case 'addedToSteam':
      return { title: t('installer.ready'), note: t('installer.inSteam') };
    case 'missingInSteam':
      return { title: t('installer.ready'), note: t('installer.missingInSteam') };
    case 'refused':
      return { title: t('installer.failed'), note: t('installer.refusedNote') };
    default:
      return { title: t('installer.failed'), note: t('installer.failedNote') };
  }
}

function Words({
  installation,
  place,
}: Readonly<{ installation: Installation; place: AppsPlace }>) {
  const { title, note } = useWords(installation, place);
  return (
    <Box gap={12} accessibilityLiveRegion="polite">
      <Text variant="h1" style={s.title}>
        {title}
      </Text>
      {note ? (
        <Text variant="body" style={s.note} color="textMuted">
          {note}
        </Text>
      ) : null}
    </Box>
  );
}

interface ActionsProps {
  installation: Installation;
  host: InstallerHost;
  onInstall: () => void;
}

function Actions(props: Readonly<ActionsProps>) {
  const { installation, host } = props;
  const t = useT();
  if (installation === 'running') {
    return <Box h={BUTTON_HEIGHT} />;
  }
  if (MOODS[installation] !== 'ready') {
    return <InstallActions {...props} />;
  }
  return (
    <Button
      autoFocus
      focusScale={1}
      label={t('installer.open')}
      onPress={() => host.finish('open')}
    />
  );
}

function InstallActions({ installation, host, onInstall }: Readonly<ActionsProps>) {
  const t = useT();
  return (
    <FocusRegion style={s.actions}>
      <Button
        key={installation}
        autoFocus
        focusScale={1}
        label={t(installation === 'waiting' ? 'installer.install' : 'error.retry')}
        onPress={onInstall}
      />
      {host.canOpenOnce ? (
        <Button
          variant="ghost"
          focusScale={1}
          label={t('installer.openOnce')}
          onPress={() => host.finish('openOnce')}
        />
      ) : null}
    </FocusRegion>
  );
}

const BUTTON_HEIGHT = 50;

const s = styles({
  title: { fontSize: fontSizes.pageTitleMedium, lineHeight: 49, maxW: 470 },
  note: { maxW: 440 },
  actions: { row: true, align: 'center', gap: 16 },
});
