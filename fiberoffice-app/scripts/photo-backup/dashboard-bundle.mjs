import {readFile,writeFile} from 'node:fs/promises';
const core=await readFile(new URL('./worker.mjs',import.meta.url),'utf8');
const handler=await readFile(new URL('../../supabase/functions/photo-archive/index.ts',import.meta.url),'utf8');
await writeFile(process.argv[2],core+'\n'+handler.replace(/^import .*?;\n/,''));
