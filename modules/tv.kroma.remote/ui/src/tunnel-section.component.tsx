import { useT } from '@kromatv/module-sdk';
import { Box, Field, Icon, Row, Section, Surface, Switch, Text } from '@kromatv/ui/kit';
import { type CSSProperties, useState } from 'react';
import { type RemoteAccessView, useSave } from './api.gen';
import { SaveRow } from './save-row.component';

const CF_TUNNELS_URL = 'https://one.dash.cloudflare.com/?to=/:account/networks/tunnels';

const TOKEN_LINK: CSSProperties = {
  display: 'inline-flex',
  alignSelf: 'flex-start',
  alignItems: 'center',
  gap: 6,
  marginBottom: 16,
  textDecoration: 'none',
};

/** The Cloudflare tunnel of a server that already has one, and what to use once it is gone. */
export function TunnelSection({ view }: Readonly<{ view: RemoteAccessView }>) {
  const t = useT();
  const tunnel = useTunnel(view);
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('admin.remoteManaged')}</Section.Title>
      </Section.Header>
      <Text variant="meta" color="accentText" mt={-8} mb={16}>
        {t('admin.remoteManagedHint')}
      </Text>
      <Surface elevated border="border" pad="none" px={22} py={20}>
        <TunnelToggle isOn={tunnel.isOn} onChange={(enabled) => tunnel.turn({ enabled })} />
        <TunnelToken value={tunnel.token} onChange={tunnel.setToken} />
        <SaveRow isBusy={tunnel.isBusy} onSave={() => tunnel.persist({ enabled: tunnel.isOn })} />
      </Surface>
    </Section.Root>
  );
}

function useTunnel(view: RemoteAccessView) {
  const save = useSave();
  const [isOn, setIsOn] = useState(view.enabled);
  const [token, setToken] = useState('');
  const persist = async (change: { enabled: boolean }) => {
    const saved = await save.run({ ...change, url: view.url, token });
    if (saved) {
      setToken('');
    }
    return saved;
  };
  const turn = (change: { enabled: boolean }) => {
    setIsOn(change.enabled);
    void persist(change);
  };
  return { isOn, token, setToken, turn, persist, isBusy: save.busy };
}

interface TunnelToggleProps {
  isOn: boolean;
  onChange: (isOn: boolean) => void;
}

function TunnelToggle({ isOn, onChange }: Readonly<TunnelToggleProps>) {
  const t = useT();
  return (
    <Row between gap={16} mb={16}>
      <Row shrink={1} minW={0} gap={14}>
        <Row center w={40} h={40} shrink={0} radius="md" bg="info/16">
          <Icon name="cloud" size={20} thickness={1.8} color="info" />
        </Row>
        <Box shrink={1} minW={0}>
          <Text variant="cardTitle">{t('admin.enableRemoteAccess')}</Text>
          <Text variant="meta" color="textDim" mt={2}>
            {t('admin.remoteAccessDesc')}
          </Text>
        </Box>
      </Row>
      <Switch checked={isOn} onCheckedChange={onChange} label={t('admin.enableRemoteAccess')} />
    </Row>
  );
}

interface TunnelTokenProps {
  value: string;
  onChange: (value: string) => void;
}

function TunnelToken({ value, onChange }: Readonly<TunnelTokenProps>) {
  const t = useT();
  return (
    <>
      <Field.Root label={t('admin.remoteToken')} value={value} onValueChange={onChange} mb={12}>
        <Field.Input type="password" placeholder={t('admin.remoteTokenKeep')} />
        <Field.Hint>{t('admin.remoteTokenHint')}</Field.Hint>
      </Field.Root>
      <a href={CF_TUNNELS_URL} target="_blank" rel="noopener noreferrer" style={TOKEN_LINK}>
        <Icon name="external-link" size={13} thickness={2} color="accentText" />
        <Text variant="meta" color="accentText">
          {t('admin.remoteGetToken')}
        </Text>
      </a>
    </>
  );
}
