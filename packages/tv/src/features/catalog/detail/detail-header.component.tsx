import { styles, Text, typeSpec as textRoles, useStyles } from '@kromatv/ui/kit';
import {
  TitleFacts,
  type TitleFactsProps,
} from '#tv/features/catalog/detail/title-facts.component';

export interface DetailHeaderProps extends Omit<TitleFactsProps, 'gap' | 'mb'> {
  kind: string;
  title: string;
  overview: string | null | undefined;
}

/** The words of a title page: what kind of title it is, its name, its facts on
 * one line and its synopsis. */
export function DetailHeader({ kind, title, overview, ...facts }: Readonly<DetailHeaderProps>) {
  const s = useStyles(sDefinition);
  return (
    <>
      <Text variant="overlineTv" color="accentText">
        {kind}
      </Text>
      <Text variant="hero" style={s.title}>
        {title}
      </Text>
      <TitleFacts {...facts} gap={13} mb={18} />
      {overview ? (
        <Text lines={3} variant="bodyTv" maxW={680} mb={26} color="text/82">
          {overview}
        </Text>
      ) : null}
    </>
  );
}

const sDefinition = styles({
  title: {
    mt: 14,
    mb: 16,
    fontSize: textRoles.heroTv.size,
    lineHeight: 78,
    fontWeight: '700',
    letterSpacing: -1.64,
  },
});
