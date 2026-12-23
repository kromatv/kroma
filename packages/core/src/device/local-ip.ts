// Best-effort local IPv4 through whatever the platform offers: the Tizen and
// webOS network bridges, then WebRTC.

/** Best-effort local IPv4: Tizen/webOS network APIs, then a WebRTC fallback. */
export async function getLocalIPv4(): Promise<string | null> {
  return (await tizenLocalIp()) ?? (await webosLocalIp()) ?? (await webrtcLocalIp());
}

const ANSWER_MS = 1500;

function inTime(answer: Promise<string | null>): Promise<string | null> {
  return new Promise((resolve) => {
    setTimeout(() => resolve(null), ANSWER_MS);
    answer.then(resolve, () => resolve(null));
  });
}

function tizenLocalIp(): Promise<string | null> {
  const info = (globalThis as { tizen?: TizenSystemInfo }).tizen?.systeminfo;
  if (!info?.getPropertyValue) {
    return Promise.resolve(null);
  }
  const addressOn = (network: TizenNetworkName) =>
    new Promise<string | null>((resolve) => {
      info.getPropertyValue(
        network,
        (found) => resolve(assigned(found?.ipAddress)),
        () => resolve(null),
      );
    });
  return inTime(
    addressOn('WIFI_NETWORK').then((address) => address ?? addressOn('ETHERNET_NETWORK')),
  );
}

const assigned = (ip?: string) => (ip && ip !== '0.0.0.0' ? ip : null);

function webosLocalIp(): Promise<string | null> {
  const service = (globalThis as { webOS?: WebOSBridge }).webOS?.service;
  if (!service?.request) {
    return Promise.resolve(null);
  }
  return inTime(
    new Promise((resolve) => {
      service.request('luna://com.palm.connectionmanager', {
        method: 'getStatus',
        parameters: {},
        onSuccess: (status) => resolve(connectedAddress(status)),
        onFailure: () => resolve(null),
      });
    }),
  );
}

const connectedAddress = (status?: WebOSStatus) =>
  status?.wired?.ipAddress ?? status?.wifi?.ipAddress ?? null;

async function webrtcLocalIp(): Promise<string | null> {
  const RTC = (globalThis as { RTCPeerConnection?: typeof RTCPeerConnection }).RTCPeerConnection;
  if (!RTC) {
    return null;
  }
  try {
    const connection = new RTC({ iceServers: [] });
    const address = await inTime(offeredAddress(connection));
    connection.close();
    return address;
  } catch {
    return null;
  }
}

function offeredAddress(connection: RTCPeerConnection): Promise<string | null> {
  return new Promise((resolve, reject) => {
    connection.createDataChannel('kroma');
    connection.onicecandidate = (event) => {
      const address = privateAddressIn(event.candidate?.candidate ?? '');
      if (address) {
        resolve(address);
      }
    };
    connection
      .createOffer()
      .then((offer) => connection.setLocalDescription(offer))
      .catch(reject);
  });
}

// An mDNS-obfuscated candidate (`*.local`) carries no address at all.
function privateAddressIn(candidate: string): string | null {
  const ip = /\b(\d{1,3}(?:\.\d{1,3}){3})\b/.exec(candidate)?.[1];
  return ip && isPrivateIPv4(ip) ? ip : null;
}

function isPrivateIPv4(ip: string): boolean {
  return ip.startsWith('10.') || ip.startsWith('192.168.') || /^172\.(1[6-9]|2\d|3[01])\./.test(ip);
}

interface TizenNetwork {
  ipAddress?: string;
}
type TizenNetworkName = 'WIFI_NETWORK' | 'ETHERNET_NETWORK';
interface TizenSystemInfo {
  systeminfo?: {
    getPropertyValue(
      prop: TizenNetworkName,
      onSuccess: (data: TizenNetwork) => void,
      onError?: () => void,
    ): void;
  };
}
interface WebOSStatus {
  wired?: TizenNetwork;
  wifi?: TizenNetwork;
}
interface WebOSBridge {
  service?: {
    request(
      uri: string,
      params: {
        method: string;
        parameters?: unknown;
        onSuccess?: (status?: WebOSStatus) => void;
        onFailure?: () => void;
      },
    ): void;
  };
}
