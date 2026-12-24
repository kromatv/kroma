// A direct route to the server, across the household's own network or at its
// public address, proved before it is trusted and dropped when it stops
// answering.

export type { ConnectDirectOptions, DirectOutcome } from './connect-direct';
export { connectDirect } from './connect-direct';
export type { DirectConnection } from './direct-connection';
export { startDirectConnection } from './direct-connection';
export type { DirectConnectionOptions, DirectState, LanPermission } from './direct-watch';
export { isLanBase, isLanRoute } from './lan-base';
export type { Timers } from './recheck-timer';
export { isFarAway, isKnownFarAway } from './far-away';
