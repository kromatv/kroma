import { describe, expect, it } from 'vitest';
import {
  FlowsView,
  InboundSummary,
  ListenersView,
  NetworkSummary,
  PublicRoute,
  RelayRoute,
  RulesView,
} from './schemas';

const FLOW = {
  id: 1029,
  at: 1_761_820_800_000,
  caller: 'tv.kroma.torrents',
  purpose: 'trackers',
  method: 'GET',
  host: 'tracker.opentrackr.org',
  port: 443,
  route: 'vpn',
  status: 200,
  bytesIn: 18_432,
  bytesOut: 912,
  durationMs: 238,
  error: null,
  rule: 'r-downloads',
};

const SUMMARY = {
  since: 1_761_216_000_000,
  totals: { flows: 4210, blocked: 37, bytesIn: 5_368_709_120, bytesOut: 104_857_600 },
  rows: [
    {
      caller: 'core',
      purpose: 'metadata',
      host: 'api.themoviedb.org',
      route: 'direct',
      verdict: 'allowed',
      count: 1820,
      bytesIn: 73_400_320,
      bytesOut: 1_048_576,
      lastAt: 1_761_820_700_000,
    },
  ],
};

const RULES = {
  defaultAction: 'allow',
  rules: [
    {
      id: 'r-downloads',
      caller: 'tv.kroma.torrents',
      purpose: null,
      host: null,
      action: 'vpn',
      note: 'Les pairs ne voient que le VPN',
    },
    {
      id: 'r-ads',
      caller: null,
      purpose: null,
      host: '*.doubleclick.net',
      action: 'block',
      note: null,
    },
  ],
  purposes: [
    { caller: 'core', purpose: 'metadata' },
    { caller: 'tv.kroma.torrents', purpose: 'trackers' },
  ],
};

const LISTENERS = {
  listeners: [
    {
      owner: 'core',
      protocol: 'tcp',
      address: '0.0.0.0',
      port: 4040,
      purpose: 'http',
      exposure: 'network',
    },
    {
      owner: 'tv.kroma.torrents',
      protocol: 'udp',
      address: '127.0.0.1',
      port: 6881,
      purpose: 'dht',
      exposure: 'loopback',
    },
  ],
};

describe('the connection journal', () => {
  it('reads a connection the VPN carried', () => {
    expect(FlowsView.parse({ flows: [FLOW], total: 1 })).toEqual({ flows: [FLOW], total: 1 });
  });

  it('reads a refused connection that never got a status', () => {
    const refused = { ...FLOW, route: 'blocked', status: null, bytesIn: 0, error: 'refused' };

    expect(FlowsView.parse({ flows: [refused], total: 1 }).flows[0]).toMatchObject({
      status: null,
    });
  });

  it('drops fields this build does not know rather than failing', () => {
    const parsed = FlowsView.parse({ flows: [{ ...FLOW, tlsVersion: '1.3' }], total: 1 });

    expect(parsed.flows[0]).not.toHaveProperty('tlsVersion');
  });

  it('refuses a route the page cannot draw', () => {
    expect(() => FlowsView.parse({ flows: [{ ...FLOW, route: 'tor' }], total: 1 })).toThrow();
  });

  it('refuses a connection with no destination port', () => {
    const { port: _port, ...portless } = FLOW;

    expect(() => FlowsView.parse({ flows: [portless], total: 1 })).toThrow();
  });
});

describe('the destinations summary', () => {
  it('reads the totals and the groups', () => {
    expect(NetworkSummary.parse(SUMMARY)).toEqual(SUMMARY);
  });

  it('refuses a verdict that is neither allowed nor blocked', () => {
    const row = { ...SUMMARY.rows[0], verdict: 'maybe' };

    expect(() => NetworkSummary.parse({ ...SUMMARY, rows: [row] })).toThrow();
  });
});

describe('the firewall rules', () => {
  it('reads the default action, the ordered rules and the declared purposes', () => {
    expect(RulesView.parse(RULES)).toEqual(RULES);
  });

  it('keeps the rules in the order the server sent', () => {
    expect(RulesView.parse(RULES).rules.map((rule) => rule.id)).toEqual(['r-downloads', 'r-ads']);
  });

  it('refuses an action that could not name a network', () => {
    const rules = [{ ...RULES.rules[0], action: 'a b' }];

    expect(() => RulesView.parse({ ...RULES, rules })).toThrow();
  });

  it('refuses a default action other than allow or block', () => {
    expect(() => RulesView.parse({ ...RULES, defaultAction: 'vpn' })).toThrow();
  });
});

describe('the listening sockets', () => {
  it('reads a socket open to the network and one kept to this machine', () => {
    expect(ListenersView.parse(LISTENERS)).toEqual(LISTENERS);
  });

  it('reads a module socket by its path, with no port', () => {
    const socket = {
      owner: 'tv.kroma.vpn',
      protocol: 'unix',
      address: '/data/run/modules/tv.kroma.vpn/module.sock',
      purpose: 'component',
      exposure: 'loopback',
    };

    expect(ListenersView.parse({ listeners: [socket] })).toEqual({ listeners: [socket] });
  });

  it('refuses a protocol other than tcp, udp or unix', () => {
    const listener = { ...LISTENERS.listeners[0], protocol: 'sctp' };

    expect(() => ListenersView.parse({ listeners: [listener] })).toThrow();
  });
});

describe('the incoming tally', () => {
  const ROW = {
    address: '203.0.113.9',
    via: 'tunnel',
    userAgent: 'Kroma/1.0 (iPhone 17 Pro; iOS 26.0)',
    count: 12,
    bytesIn: 1024,
    bytesOut: 1_048_576,
    lastAt: 1_761_820_800_000,
  };
  const INBOUND_SUMMARY = {
    since: 1_761_782_400_000,
    totals: { requests: 12, addresses: 1, bytesIn: 1024, bytesOut: 1_048_576 },
    rows: [ROW],
  };

  it('reads a client that came over the tunnel', () => {
    expect(InboundSummary.parse(INBOUND_SUMMARY)).toEqual(INBOUND_SUMMARY);
  });

  it('refuses a road it does not know', () => {
    const rows = [{ ...ROW, via: 'carrier-pigeon' }];

    expect(() => InboundSummary.parse({ ...INBOUND_SUMMARY, rows })).toThrow();
  });
});

describe('the public route', () => {
  it('reads every state the server answers with', () => {
    for (const route of [
      { state: 'closed' },
      { state: 'asking' },
      { state: 'refused', why: 'nothing answered on port 443', retryMs: 1_761_820_800_000 },
      { state: 'open', ip: '81.2.69.160', untilMs: 1_761_820_800_000 },
    ]) {
      expect(PublicRoute.parse(route)).toEqual(route);
    }
  });
});

describe('the relay', () => {
  const address = 'https://abcdefghij234567klmn.kroma.test';

  it('reads every state the server answers with', () => {
    for (const route of [
      { state: 'off' },
      { state: 'connecting', address },
      { state: 'refused', address, why: 'blocked' },
      { state: 'unreachable', address, why: 'connection refused' },
      { state: 'unsigned', address, why: null },
      { state: 'unsigned', address, why: 'the authority refused the order' },
      { state: 'connected', address },
      { state: 'connected', address, takesNames: true },
      { state: 'connected', address, takesNames: true, domain: null },
      { state: 'connected', address, domain: { address, signed: true, why: null } },
      { state: 'connected', address, domain: { address, signed: false, why: 'too late' } },
    ]) {
      expect(RelayRoute.parse(route)).toEqual(route);
    }
  });

  it('refuses a no it does not know', () => {
    expect(() => RelayRoute.parse({ state: 'refused', address, why: 'later' })).toThrow();
  });
});
