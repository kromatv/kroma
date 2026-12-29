import type { User } from '@kromatv/client/accounts';
import { sizedImageUrl } from '@kromatv/core';
import { intlLocale } from '@kromatv/i18n';
import { useLocale, useT } from '@kromatv/ui';
import {
  Box,
  Button,
  type StyleScope,
  sharedStyle,
  styles,
  Text,
  useStyleScope,
} from '@kromatv/ui/kit';
import { AccountPhoto, AVATAR } from '#web/features/accounts/account/account-photo.component';
import { imageUrl } from '#web/shared/lib/connection/api';
import { useAuth } from '#web/shared/lib/providers/auth';
import { avatarGradient } from '#web/shared/ui/accounts/user-avatar.component';

const COVER = 132;

const s = styles({
  cover: { height: COVER, opacity: 0.55 },
  photo: {
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    filter: 'blur(36px) saturate(1.4)',
    transform: 'scale(1.5)',
  },
  fade: { backgroundImage: 'linear-gradient(to bottom, transparent 30%, var(--kroma-bg))' },
  identity: {
    row: true,
    wrap: true,
    align: 'flex-end',
    gap: 20,
    px: 4,
    mt: -(AVATAR / 2),
    '@md': { px: 20 },
  },
});

interface AccountProps {
  user: User;
}

const coverOf = (seed: string, photo: string | null, scope: StyleScope) => {
  const image = photo ? `url("${photo}")` : avatarGradient(seed);
  return sharedStyle(`account:cover:${image}`, { backgroundImage: image }, scope);
};

function Cover({ user }: Readonly<AccountProps>) {
  const scope = useStyleScope();
  const photoUrl = sizedImageUrl(imageUrl(user.avatarUrl), 160);
  return (
    <Box radius="xl" overflow="hidden">
      <Box style={[s.cover, photoUrl ? s.photo : null, coverOf(user.id, photoUrl, scope)]} />
      <Box fill style={s.fade} />
    </Box>
  );
}

function MemberSince({ user }: Readonly<AccountProps>) {
  const t = useT();
  const locale = useLocale();
  const joined = new Date(user.createdAt);
  if (Number.isNaN(joined.getTime())) {
    return null;
  }
  const month = new Intl.DateTimeFormat(intlLocale(locale), { month: 'long', year: 'numeric' });
  return (
    <Text variant="meta" color="textDim" mt={6}>
      {t('account.memberSince', { date: month.format(joined) })}
    </Text>
  );
}

function Identity({ user }: Readonly<AccountProps>) {
  return (
    <Box flex minW={200} pb={4}>
      <Text variant="heading" level={1} lines={1}>
        {user.username}
      </Text>
      <Text variant="body" color="textMuted" lines={1} mt={2}>
        {user.email}
      </Text>
      <MemberSince user={user} />
    </Box>
  );
}

/** The account's identity at the top of its page: a band in the account's own
 * colours, the photo with the control that replaces it, who this is and since
 * when, and the way out. */
export function AccountHeader() {
  const t = useT();
  const { user, logout } = useAuth();
  if (!user) {
    return null;
  }
  return (
    <Box>
      <Cover user={user} />
      <Box style={s.identity}>
        <AccountPhoto user={user} />
        <Identity user={user} />
        <Box pb={8}>
          <Button
            variant="glass"
            size="sm"
            icon="logout"
            label={t('auth.logout')}
            onPress={() => void logout()}
          />
        </Box>
      </Box>
    </Box>
  );
}
