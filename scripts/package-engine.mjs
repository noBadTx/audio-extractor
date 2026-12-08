import fs from 'node:fs';import {gzipSync} from 'node:zlib';
const target='dist/engine';fs.mkdirSync(target,{recursive:true});const root='node_modules/@ffmpeg/core/dist/umd/ffmpeg-core';fs.copyFileSync(root+'.js',target+'/core.js');fs.writeFileSync(target+'/core.bin',gzipSync(fs.readFileSync(root+'.wasm'),{level:9}));
