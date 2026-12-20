import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
process.chdir(path.dirname(fileURLToPath(import.meta.url)));
let connection;
try{connection=JSON.parse(await fs.readFile('game-connection.json','utf8'));if(!/^ks-[a-z0-9-]+$/.test(connection.hostId))throw Error('Invalid saved connection ID');}catch(e){if(e.code!=='ENOENT')throw e;connection={hostId:'ks-'+randomUUID()};await fs.writeFile('game-connection.json',JSON.stringify(connection,null,2));}
const bank=await fs.readFile('data/questions.json','utf8');
const locked=await fs.readFile('data/LOCKED_TICKET_EDITION.json','utf8');
const core=await fs.readFile('tambola-core.js','utf8');
const template=await fs.readFile('tambola-template.html','utf8');
const peerjs=(await fs.readFile('peerjs-1.5.4.min.js','utf8')).replace(/\/\/# sourceMappingURL=.*$/gm,'').replace(/<\/script/gi,'<\\/script');
const sangh='data:image/jpeg;base64,'+(await fs.readFile('assets/Sangh Logo.jpeg')).toString('base64');
const ks='data:image/jpeg;base64,'+(await fs.readFile('assets/KS Logo.jpeg')).toString('base64');
const fill=t=>t.replaceAll('__LIVE_HOST_ID__',()=>connection.hostId).replaceAll('__SANGH_LOGO__',()=>sangh).replaceAll('__KS_LOGO__',()=>ks).replace('/*__PEERJS__*/',()=>peerjs).replace('/*__CORE__*/',()=>core).replace('/*__BANK__*/',()=>bank.replace(/</g,'\\u003c')).replace('/*__LOCKED__*/',()=>locked.replace(/</g,'\\u003c'));
const hostTemplate=template.replace('<div class="field"><label for="role">','<div class="field hidden"><label for="role">').replace('<option value="captain">Bus captain</option>','').replace('<h2>Game console</h2>','<h2>Host control</h2>').replace('<title>કલ્યાણ સ્પર્શી જ્ઞાન તંબોલા | Host & Bus Captains</title>','<title>કલ્યાણ સ્પર્શી જ્ઞાન તંબોલા | Host</title>').replace('The host selects Host and presses Start live room.','Open this Host file and press Start live room.').replace('Each captain selects Bus captain, selects their bus, enters the room code and their PIN, then connects.','Send Kalyan_Sparshi_Captain.html to all four captains. Each captain selects their bus, enters the room code and PIN, then connects.');
await fs.writeFile('../Kalyan_Sparshi_Host.html',fill(hostTemplate));
await fs.writeFile('../Kalyan_Sparshi_Captain.html',fill(await fs.readFile('captain-template.html','utf8')));
console.log('Built the Host and Captain HTML files in the main game folder.');
