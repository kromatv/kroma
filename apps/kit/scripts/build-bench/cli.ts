#!/usr/bin/env bun
import { perfBuild } from './command';

process.once('SIGINT', () => process.exit(130));

console.log(await perfBuild(process.argv.slice(2)));
