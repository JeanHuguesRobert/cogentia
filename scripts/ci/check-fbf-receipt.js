import {readFileSync} from 'node:fs';
const file=process.argv[2];
try {
 const r=JSON.parse(readFileSync(file,'utf8'));
 if(r.schema!=='cogentia.ci-suite-result.v1'||r.phase!=='test-suite'||
    r.status!=='completed'||!Array.isArray(r.errors)||r.errors.length!==0||
    !Array.isArray(r.entries)||!r.entries.length||r.entries.some(e=>
      e.status!=='completed'||e.exit_code!==0||e.error_code!==null))
   throw Error('FBF qualification failed or receipt inconsistent');
 console.log(`FBF qualification: ${r.entries.length}/${r.entries.length} passed`);
}catch(e){console.error(e.message);process.exitCode=1;}
