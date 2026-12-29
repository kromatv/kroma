import { z } from 'zod';
import { InviteToken, PasskeyId, SessionId, UserId } from './ids';
import { FlagValues } from '../flags/values';
import { ProviderId } from '../sso/ids';

/** The known capability keys (mirror of the Rust `Permission` enum). */
export const Permission = z.enum([
  'users.manage',
  'library.manage',
  'settings.manage',
  'playback',
  'requests.create',
  'requests.manage',
  'requests.auto',
  'reports.manage',
]);
export type Permission = z.infer<typeof Permission>;

/** How an account reads a time of day: `10:38 PM` or `22:38`. */
export const TimeFormat = z.enum(['12h', '24h']);
export type TimeFormat = z.infer<typeof TimeFormat>;

/** A full account (`GET /auth/me`, login/exchange results). `permissions` is
 * validated as `string[]`, not the closed {@link Permission} enum: this runs in
 * the auth-critical login/exchange path, so a server that adds a capability must
 * not make an older client throw on an unknown key. `libraries` is the ids this
 * account may see, `null` meaning every library. `kids` is `true` while the
 * session wears the KROMA Kids experience, and absent from a server that
 * predates it. `flags` says which features the account has, for `useFlag` to
 * read, and is absent the same way: what cannot be read of it signs nobody out.
 * `timeFormat` is `null` while the account leaves it to each device. */
export const User = z.object({
  id: UserId,
  email: z.string(),
  username: z.string(),
  avatarUrl: z.string().nullish(),
  language: z.string().nullish(),
  audioLanguage: z.string().nullish(),
  subtitleLanguage: z.string().nullish(),
  timeFormat: TimeFormat.nullish().catch(null),
  permissions: z.array(z.string()),
  libraries: z.array(z.string()).nullish(),
  createdAt: z.string(),
  hasPin: z.boolean(),
  kids: z.boolean().optional(),
  flags: FlagValues.optional().catch(undefined),
});
export type User = z.infer<typeof User>;

/** What stands between a person and the deletion of their account: the password
 * they must give, and whether nobody else could run the server, which refuses
 * it. */
export const AccountDeletion = z.object({
  needsPassword: z.boolean(),
  onlyAdmin: z.boolean(),
});
export type AccountDeletion = z.infer<typeof AccountDeletion>;

/** True if the user holds `permission`. Tolerates a missing `permissions` array
 * so a session persisted by an older client (before capabilities existed)
 * degrades to "no permissions" instead of crashing. */
export function hasPermission(user: Pick<User, 'permissions'>, permission: Permission): boolean {
  return user.permissions?.includes(permission) ?? false;
}

/** The public (no-email) profile in the picker roster. */
export const PublicUser = User.pick({ id: true, username: true, avatarUrl: true, hasPin: true });
export type PublicUser = z.infer<typeof PublicUser>;

const BrandColor = z.string().regex(/^#[0-9a-f]{6}$/i);

/** How a provider's button is painted on one screen: its fill, its edge when
 * the provider draws one, the ink of its label, and a server path to the mark
 * that sits on the fill. */
export const ButtonLook = z.object({
  fill: BrandColor,
  stroke: BrandColor.optional(),
  ink: BrandColor,
  logo: z.string(),
});
export type ButtonLook = z.infer<typeof ButtonLook>;

/** A provider's button as its owner asks for it, on a dark screen and on a
 * light one. */
export const ButtonBrand = z.object({ dark: ButtonLook, light: ButtonLook });
export type ButtonBrand = z.infer<typeof ButtonBrand>;

/** One way into a server, as the sign-in screen draws it. `kind` says which
 * control it is: `password` is the form, `passkey` its button, `oidc` a
 * provider's button, which alone carries a label, an icon, and maybe a mark and
 * a look of its own.
 * The kind is an open string: a client built before a new one skips it. */
export const SignInMethod = z.object({
  id: z.string(),
  kind: z.string(),
  label: z.string().optional(),
  icon: z.string().optional(),
  image: z.string().optional(),
  /** A look this client cannot read is dropped, and the button looks like the others. */
  brand: ButtonBrand.optional().catch(undefined),
});
export type SignInMethod = z.infer<typeof SignInMethod>;

/** The ways into a server, in the order the sign-in screen offers them. */
export const SignInMethods = z.object({ methods: z.array(SignInMethod) });
export type SignInMethods = z.infer<typeof SignInMethods>;

/** What a server that predates `signIn` offers. */
export const DEFAULT_SIGN_IN_METHODS: SignInMethods = {
  methods: [
    { id: 'password', kind: 'password' },
    { id: 'passkey', kind: 'passkey' },
  ],
};

/** A provider's button: an `oidc` method, with the fields only it has. */
export interface SignInButton {
  id: ProviderId;
  label: string;
  icon: string;
  image?: string;
  brand?: ButtonBrand;
}

/** Whether `methods` offers a method of `kind`. */
export function offersSignIn(methods: SignInMethods, kind: 'password' | 'passkey'): boolean {
  return methods.methods.some((method) => method.kind === kind);
}

/** The provider buttons of `methods`, in their order. */
export function signInButtons(methods: SignInMethods): SignInButton[] {
  return methods.methods.flatMap((method) => {
    const id = ProviderId.safeParse(method.id);
    if (method.kind !== 'oidc' || !id.success) {
      return [];
    }
    return [
      {
        id: id.data,
        label: method.label ?? '',
        icon: method.icon ?? 'key',
        image: method.image,
        brand: method.brand,
      },
    ];
  });
}

/** Public login-gate config. */
export const AuthConfig = z.object({
  publicUserList: z.boolean(),
  hasAccounts: z.boolean(),
  serverName: z.string().optional(),
  /** Present only while the account mail goes through the kroma.tv relay. */
  mailRelayUrl: z.string().optional(),
  /** Absent from a server too old to know providers. */
  signIn: SignInMethods.optional(),
});
export type AuthConfig = z.infer<typeof AuthConfig>;

/** `{ token, accessToken, mediaTicket, user }` from register/login.
 * `mediaTicket` is what the media byte routes take in a URL, for the players
 * that cannot send a header; absent from a server too old to mint one. */
export const AuthResult = z.object({
  token: z.string(),
  accessToken: z.string(),
  mediaTicket: z.string().optional(),
  user: User,
});
export type AuthResult = z.infer<typeof AuthResult>;

/** `{ token, mediaTicket, user }` from `/auth/token` (session refresh/exchange). */
export const SessionResult = AuthResult.omit({ accessToken: true });
export type SessionResult = z.infer<typeof SessionResult>;

/** The app build a device named itself by: the shell it ships as and its version. */
export const AppBuild = z.object({ shell: z.string(), version: z.string() });
export type AppBuild = z.infer<typeof AppBuild>;

/** The road a device took to the server: its own network, the VPN, the
 * server's tunnel, or the open internet. */
export const SessionVia = z.enum(['lan', 'vpn', 'tunnel', 'internet']);
export type SessionVia = z.infer<typeof SessionVia>;

/** One signed-in device from `GET /auth/me/sessions`, this device first and
 * then the one seen last. `id` is a non-secret handle used to revoke it;
 * `current` marks the device making the request. `app` is absent for a device
 * that never named its build, and `outdated` says the build is older than the
 * oldest its server serves. `address` and `via` say where it last reached the
 * server from, absent for a device last seen before they were kept. */
export const SessionInfo = z.object({
  id: SessionId,
  userAgent: z.string().nullish(),
  createdAt: z.string(),
  lastSeen: z.string().nullish(),
  app: AppBuild.nullish(),
  outdated: z.boolean().optional(),
  address: z.string().nullish(),
  via: SessionVia.nullish().catch(null),
  current: z.boolean(),
});
export type SessionInfo = z.infer<typeof SessionInfo>;

/** One registered passkey from `GET /auth/me/passkeys`. `id` revokes it. */
export const PasskeyInfo = z.object({
  id: PasskeyId,
  name: z.string(),
  createdAt: z.string(),
  lastUsed: z.string().nullish(),
});
export type PasskeyInfo = z.infer<typeof PasskeyInfo>;

/** `POST /auth/quickconnect/initiate` a device-pairing request. */
export const QuickConnectInit = z.object({
  code: z.string(),
  secret: z.string(),
  expiresInSec: z.number(),
  authorizeUrl: z.string().nullable(),
});
export type QuickConnectInit = z.infer<typeof QuickConnectInit>;

/** The status-tagged union both pairing polls answer with
 * (`/auth/quickconnect/poll`, `/handoff/poll`). `expired` covers an unknown
 * secret too: a device that cannot tell them apart simply starts over. */
export const PairingStatus = z.discriminatedUnion('status', [
  z.object({ status: z.literal('pending') }),
  z.object({ status: z.literal('expired') }),
  AuthResult.extend({ status: z.literal('authorized') }),
]);
export type PairingStatus = z.infer<typeof PairingStatus>;

/** `inactive`: nobody has allowed this server at the relay yet, so nothing went out. `refused`: the
 * mailbox is closed to this server there. */
const Delivery = z.enum(['manual', 'smtp', 'relay', 'inactive', 'refused']).catch('manual');
export type Delivery = z.infer<typeof Delivery>;

/** `POST /api/admin/users/:id/reset` the link plus the one-time code the owner
 * reads to the user. */
export const ResetCreated = z.object({
  token: z.string(),
  code: z.string(),
  url: z.string().nullable(),
  expiresAt: z.number(),
  delivered: Delivery,
});
export type ResetCreated = z.infer<typeof ResetCreated>;

/** `POST /api/invites/:token/mail`: how one invitation left for one address. */
export const InviteMailed = z.object({ delivered: Delivery });
export type InviteMailed = z.infer<typeof InviteMailed>;

/** `POST /api/admin/users/:id/email-verification` the verification link. No
 * code: reaching the mailbox is itself the proof. */
export const VerificationCreated = ResetCreated.omit({ code: true });
export type VerificationCreated = z.infer<typeof VerificationCreated>;

/** `GET /api/auth/reset/:token` the public check before the reset form.
 * Reused by `/api/auth/verify-email/:token`, same shape. */
export const ResetCheck = z.object({
  valid: z.boolean(),
  username: z.string().nullish(),
});
export type ResetCheck = z.infer<typeof ResetCheck>;

/** A registration invitation created by a user with `users.manage`. `createdBy`
 * is a nullable display string, not a branded id. */
export const Invite = z.object({
  token: InviteToken,
  permissions: z.array(Permission),
  createdBy: z.string().nullish(),
  createdAt: z.string(),
  expiresAt: z.number(),
  used: z.boolean(),
});
export type Invite = z.infer<typeof Invite>;

/** `POST /api/invites` result the invite plus a ready-to-share join URL. */
export const InviteCreated = Invite.pick({
  token: true,
  permissions: true,
  expiresAt: true,
}).extend({ url: z.string().nullable() });
export type InviteCreated = z.infer<typeof InviteCreated>;

/** `GET /api/invites/:token` the public check before the join form. `username`
 * and `email` are set for the invitation of an account that waits: what that
 * account is known by, for the person to keep or correct. Redeeming it gives
 * that same account its credential instead of creating one. */
export const InviteCheck = z.object({
  valid: z.boolean(),
  expiresAt: z.number().optional(),
  username: z.string().optional(),
  email: z.string().optional(),
});
export type InviteCheck = z.infer<typeof InviteCheck>;

/** A patch of the signed-in account's own profile. Omitted keys are left
 * unchanged; a `null` clears the field (only the language prefs, the
 * time format and the avatar are clearable server-side, username and email must be non-empty). `avatar` is
 * the id of one of the server's own, in place of whatever picture there was. */
export const AccountPatch = User.pick({
  username: true,
  email: true,
  language: true,
  audioLanguage: true,
  subtitleLanguage: true,
  timeFormat: true,
})
  .extend({ avatar: z.string().nullable() })
  .exactPartial();
export type AccountPatch = z.infer<typeof AccountPatch>;
