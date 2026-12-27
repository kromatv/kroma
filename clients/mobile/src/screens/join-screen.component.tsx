import { useLocalSearchParams, useRouter } from 'expo-router';
import { InvitedAccount } from '#mobile/components/join/invited-account.component';
import { JoinLink } from '#mobile/components/join/join-link.component';
import {
  type ArrivingInvitation,
  useInvitation,
} from '#mobile/components/join/use-invitation.hook';
import { OnboardingScreen } from '#mobile/components/onboarding-screen.component';
import { invitationLink } from '#mobile/lib/invitation';
import { hasAgreedTo } from '#mobile/lib/links/agreed-servers';
import { useSession } from '#mobile/lib/session';

const NO_LINK: ArrivingInvitation = { link: '', agreed: false };

function Join({ arriving }: Readonly<{ arriving: ArrivingInvitation }>) {
  const router = useRouter();
  const invitation = useInvitation(arriving);
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <OnboardingScreen onBack={leave}>
      {invitation.opened ? (
        <InvitedAccount invitation={invitation.opened} />
      ) : (
        <JoinLink invitation={invitation} />
      )}
    </OnboardingScreen>
  );
}

/** Where an invited person makes their account, from the link they paste or
 *  the one that opened the app. */
export default function JoinScreen() {
  const { server, invite } = useLocalSearchParams<{ server?: string; invite?: string }>();
  const { servers } = useSession();
  if (!server || !invite) {
    return <Join arriving={NO_LINK} />;
  }
  const link = invitationLink(server, invite);
  const agreed = hasAgreedTo(server) || servers.some(({ url }) => url === server);
  return <Join key={link} arriving={{ link, agreed }} />;
}
