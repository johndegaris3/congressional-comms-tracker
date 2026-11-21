import {fileURLToPath} from 'node:url';
export default (phase)=>({ poweredByHeader: false, outputFileTracingRoot:fileURLToPath(new URL('.',import.meta.url)), distDir:process.env.NEXT_BUILD_DIR||(phase==='phase-development-server'?'.next-dev':'.next'), webpack(config) { config.externals.push({'node:sqlite':'commonjs node:sqlite'}); return config; } });
