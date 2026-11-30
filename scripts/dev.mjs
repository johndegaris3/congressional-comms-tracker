import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
// Polling avoids macOS EMFILE watcher exhaustion and missing dynamic routes.
const child=spawn(process.execPath,[require.resolve('next/dist/bin/next'),'dev','--hostname','127.0.0.1',...process.argv.slice(2)],{stdio:'inherit',env:{...process.env,WATCHPACK_POLLING:process.env.WATCHPACK_POLLING||'1000'}});
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>child.kill(signal));
child.on('exit',code=>{process.exitCode=code??1;});
