import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const itemSetData = JSON.parse(readFileSync(resolve('public/data', 'item-sets.json'), 'utf8'));
