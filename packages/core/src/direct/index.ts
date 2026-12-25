// Proved before it is trusted, and dropped when it stops answering.

export type { ConnectDirectOptions, DirectOutcome } from './connect-direct';
export { connectDirect } from './connect-direct';
export type { DirectConnection } from './direct-connection';
export { startDirectConnection } from './direct-connection';
export type { DirectConnectionOptions, DirectState, LanPermission } from './direct-watch';
export { isLanBase, isLanRoute } from './lan-base';
export type { Timers } from './recheck-timer';
export { isFarAway, isKnownFarAway } from './far-away';
