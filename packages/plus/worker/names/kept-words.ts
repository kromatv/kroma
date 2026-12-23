const words = (text: string) => text.trim().split(/\s+/);

/** Names that mean something in a zone, or to the programs and people who look for one. */
export const WHOLE = words(`
  www web app apps api cdn static assets media download downloads mail email webmail smtp imap
  pop pop3 mta-sts autoconfig autodiscover wpad isatap localhost local internal gateway proxy
  vpn dns ns1 ns2 ns3 ns4 ntp ftp ssh relay relays eu1 us1 status test dev beta demo staging
  example info about blog docs news legal terms privacy store shop home server null undefined
`);

/** Words that make a name look like the page of somebody a visitor trusts with a password or
 *  their money, whatever stands beside them. */
export const TRUSTED = words(`
  admin administrator root hostmaster postmaster webmaster abuse noreply support helpdesk
  official security secure staff account accounts login logon signin signup auth oauth sso
  password verify wallet bank banking billing checkout invoice payment payments pay refund
  apple google gmail amazon aws azure meta visa plex emby steam ubs bcge twint swisscom post
  poste dhl ups fedex irs gov
`);

/** Names of others that no ordinary word holds. */
export const BRANDS = words(`
  kroma icloud microsoft outlook office365 facebook instagram whatsapp telegram tiktok youtube
  netflix disneyplus primevideo spotify jellyfin cloudflare letsencrypt github dropbox paypal
  stripe mastercard revolut postfinance raiffeisen coinbase binance metamask blockchain
  playstation
`);

/** What nobody should have to read in an address. The first are looked for as words of their
 *  own, because ordinary words hold them, the others anywhere. */
export const RUDE_WORDS = words(`
  rape rapist nazi nazis kkk ss heil kike spic coon gook fag cum anal sex tits dick cock slut
  nude nudes pedo cp milf pute putes putain bite viol negre nique ntm fdp pd tapette puta puto
  polla zorra fotze nutte schwanz cazzo troia merda
`);
export const RUDE = words(`
  nigger nigga faggot hitler fuck cunt whore bitch asshole porn pedophil paedophil childsex
  bougnoul youpin encule connard connasse salope hurensohn kanake maricon gilipollas vaffanculo
  puttana
`);
