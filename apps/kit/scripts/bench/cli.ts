#!/usr/bin/env bun
import { perfUi } from './command';

console.log(await perfUi(process.argv.slice(2)));
