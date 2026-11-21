// Package only the committed source tree; never filter folders by generic names such as "data".
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
const output=resolve(process.argv[2]||'../congressional-tracker.zip');
execFileSync('git',['ls-files','--error-unmatch','app/api/records/route.ts','app/api/data/route.ts','app/api/discover/route.ts'],{stdio:'ignore'});
execFileSync('git',['archive','--format=zip','--prefix=congressional-tracker/','-o',output,'HEAD']);
console.log(output);
