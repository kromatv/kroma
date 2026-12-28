#!/usr/bin/env bun
import { defineCommand, runMain } from 'citty';
import { ownVersion } from './scaffold/versions';
import { audit } from './subcommands/audit';
import { create } from './subcommands/create';
import { dev } from './subcommands/dev';
import { build } from './subcommands/build';
import { check } from './subcommands/check';
import { install } from './subcommands/install';
import { login } from './subcommands/login';
import { cargo } from './subcommands/cargo';
import { registry } from './subcommands/registry';
import { serve } from './subcommands/serve';
import { release } from './subcommands/release';
import { publish } from './subcommands/publish';
import { stamp } from './subcommands/stamp';
import { i18n } from './subcommands/i18n';
import { icon } from './subcommands/icon';
import { init } from './subcommands/init';
import { point } from './subcommands/point';
import { test } from './subcommands/test';
import { upgrade } from './subcommands/upgrade';

const main = defineCommand({
  meta: { name: 'kroma', version: ownVersion(), description: 'Build KROMA modules.' },
  subCommands: {
    create,
    init,
    dev,
    build,
    test,
    check,
    audit,
    i18n,
    icon,
    point,
    install,
    login,
    cargo,
    registry,
    serve,
    stamp,
    release,
    publish,
    upgrade,
  },
});

void runMain(main);
