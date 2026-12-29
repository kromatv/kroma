import { Box, radius, Icon, styles, Text } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { Pressable } from 'react-native';
import { Avatar } from '#mobile/components/avatar.component';
import type { ProfileIdentity } from '#mobile/lib/profile-identity';
import { useClient } from '#mobile/lib/session';
import { spacing, type } from '#mobile/lib/theme';

/** Who is signed in, and the way to edit it where the profile may. */
export function ProfileHead({ identity }: Readonly<{ identity: ProfileIdentity }>) {
  const router = useRouter();
  const { artwork } = useClient().media;
  const { name, addresses, avatarPath, editable } = identity;

  return (
    <Pressable
      accessibilityRole={editable ? 'button' : undefined}
      disabled={!editable}
      onPress={() => router.push('/edit-profile')}
      style={({ pressed }) => [s.head, pressed && s.pressed]}
    >
      <Box>
        <Avatar uri={artwork.resolve(avatarPath)} name={name} size={96} />
        {editable ? (
          <Box style={s.badge}>
            <Icon name="pencil" size={13} thickness={1.8} color="accentInk" />
          </Box>
        ) : null}
      </Box>
      <Text style={s.name}>{name}</Text>
      {addresses.map((address) => (
        <Text key={address} style={s.address}>
          {address}
        </Text>
      ))}
    </Pressable>
  );
}

const s = styles({
  head: { align: 'center', gap: 3, mb: spacing.md },
  pressed: { opacity: 0.85 },
  badge: {
    absolute: true,
    end: -2,
    bottom: -2,
    center: true,
    w: 28,
    h: 28,
    bg: 'accent',
    radius: radius.mobile,
    border: 'bg',
    borderWidth: 3,
  },
  name: { ...type.heading, mt: spacing.sm },
  address: { ...type.caption },
});
