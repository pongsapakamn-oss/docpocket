import {writeFileSync} from 'node:fs';
import {defineConfig} from 'vite';
import {fileURLToPath} from 'node:url';
const r=p=>fileURLToPath(new URL(p,import.meta.url));
// `npm run build` -> production build with the real Supabase backend (dist/).
// `npm run build:mock` (tools/build-mock.mjs) -> single-file test build with an in-memory fake backend.
const locked = process.env.VITE_DEMO_ONLY==='1' && (process.env.SITE_LOCK==='1'||process.env.VERCEL==='1'||process.env.VERCEL_ENV==='preview');
export default defineConfig({
  define:{__DEMO_LOCKED__:JSON.stringify(locked)},
  // An installed PWA must recheck the invite cookie on each locked navigation.
  // Replace the caching worker during locked builds, including for previous installs.
  plugins:locked?[{
    name:'network-only-locked-site',
    writeBundle({dir}){
      writeFileSync(dir+'/sw.js',`self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));`)
    }
  }]:[],
  resolve:{alias:{'@backend':r('./src/backend.js'),'@fonts':r('./src/fonts.js')}},
  build:{target:'es2020',assetsInlineLimit:4096}
});
