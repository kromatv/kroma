import type { ButtonBrand, SignInButton } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import {
  Button,
  hasGlyph,
  ProviderMark,
  sharedStyle,
  styles,
  Text,
  typeSpec as textRoles,
  useGround,
  useStyleScope,
  useStyles,
} from '@kromatv/ui/kit';
import { useAppPlatform } from '#app/shared/platform/app-platform';

const sDefinition = styles({ label: { fontSize: textRoles.body.size, fontWeight: '700' } });

interface Press {
  disabled?: boolean;
  loading?: boolean;
  onPress: () => void;
}

interface ProviderButtonProps extends Press {
  provider: SignInButton;
  primary?: boolean;
}

interface FaceProps {
  provider: SignInButton;
  label: string;
  press: Press;
}

function useButtonLook(brand: ButtonBrand) {
  const scope = useStyleScope();
  const ground = useGround();
  const look = brand[ground];
  const edge = look.stroke ?? look.fill;
  return {
    logo: look.logo,
    surface: sharedStyle(
      `provider:surface:${look.fill}:${edge}`,
      { backgroundColor: look.fill, borderWidth: 1, borderColor: edge },
      scope,
    ),
    ink: sharedStyle(`provider:ink:${look.ink}`, { color: look.ink }, scope),
  };
}

function BrandedButton({
  provider,
  label,
  press,
  brand,
}: Readonly<FaceProps & { brand: ButtonBrand }>) {
  const s = useStyles(sDefinition);
  const { imageUrl } = useAppPlatform();
  const look = useButtonLook(brand);
  return (
    <Button block size="md" variant="primary" style={look.surface} {...press}>
      <ProviderMark icon={provider.icon} src={imageUrl(look.logo)} size={20} plain />
      <Text variant="label" style={[s.label, look.ink]}>
        {label}
      </Text>
    </Button>
  );
}

function OwnButton({
  provider,
  label,
  press,
  primary,
}: Readonly<FaceProps & { primary: boolean }>) {
  const s = useStyles(sDefinition);
  const { imageUrl } = useAppPlatform();
  const mark = provider.image ? imageUrl(provider.image) : null;
  const variant = primary ? 'primary' : 'glass';
  if (!mark) {
    const icon = hasGlyph(provider.icon) ? provider.icon : 'key';
    return <Button block size="md" variant={variant} icon={icon} label={label} {...press} />;
  }
  return (
    <Button block size="md" variant={variant} {...press}>
      <ProviderMark icon={provider.icon} src={mark} size={24} />
      <Text variant="label" color={primary ? 'accentInk' : 'text'} style={s.label}>
        {label}
      </Text>
    </Button>
  );
}

/** A provider's "Continue with" button. One whose owner says how its button
 *  looks wears that look for the ground it sits on: Google's and Microsoft's
 *  follow their published guidelines. Any other shows its logo on a white
 *  tile, or its icon, on the screen's own button, and `primary` makes that one
 *  the screen's main action. */
export function ProviderButton({
  provider,
  primary = false,
  ...press
}: Readonly<ProviderButtonProps>) {
  const t = useT();
  const label = t('auth.continueWith', { provider: provider.label });
  const face = { provider, label, press };
  return provider.brand ? (
    <BrandedButton {...face} brand={provider.brand} />
  ) : (
    <OwnButton {...face} primary={primary} />
  );
}
