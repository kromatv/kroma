import { useLocalSearchParams, useRouter } from 'expo-router';
import { InvitedAccount } from '#mobile/components/join/invited-account.component';
import { JoinLink } from '#mobile/components/join/join-link.component';
import { useInvitation } from '#mobile/components/join/use-invitation.hook';
import { OnboardingScreen } from '#mobile/components/onboarding-screen.component';
import { invitationLink } from '#mobile/lib/invitation';

function Join({ link }: Readonly<{ link: string }>) {
  const router = useRouter();
  const invitation = useInvitation(link);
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
 *  the one the web page handed to the app. */
export default function JoinScreen() {
  const { server, invite } = useLocalSearchParams<{ server?: string; invite?: string }>();
  const link = server && invite ? invitationLink(server, invite) : '';
  return <Join key={link} link={link} />;
}
